#!/bin/bash
# Host security + health watch (deploy/SECURITY-DASHBOARD.md). Runs on the server as root every 10 minutes:
#   install:  echo '*/10 * * * * root /opt/creator-os/deploy/vps/security-watch.sh >/dev/null 2>&1' > /etc/cron.d/creatoros-watch
#   now:      bash /opt/creator-os/deploy/vps/security-watch.sh -v
#   accept:   bash /opt/creator-os/deploy/vps/security-watch.sh --accept   (after YOU changed .env / compose / ssh)
# It stores what it finds in Postgres (security_events, read by the app's Security sheet) and sends the
# important ones to the WhatsApp alert chats. It never prints or stores secret values: files are hashed.
#  - CrowdSec alerts of the last run (scenario, attacker IP, country) -> kind crowdsec
#  - file integrity: hashes of .env, secrets/, compose files, sshd/sudoers/passwd/crontabs + git drift of the
#    code in /opt/creator-os -> kind integrity (high, WhatsApp)
#  - container restarts (autoheal) -> kind heal
#  - disk over 85 % / 95 %, TLS certificate under 14 days, newest backup older than 26 h -> disk/cert/backup
set -uo pipefail
VPS="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$VPS/../.." && pwd)"
STATE="${CREATOROS_STATE:-/var/lib/creatoros}"
BACKUP_DIR="${BACKUP_DIR:-/opt/creator-os-backups}"
VERBOSE=0; ACCEPT=0
for a in "$@"; do case "$a" in -v) VERBOSE=1 ;; --accept) ACCEPT=1 ;; esac; done
mkdir -p "$STATE"; chmod 700 "$STATE"
say() { [ "$VERBOSE" = 1 ] && echo "$*"; return 0; }
dc() { docker compose --project-directory "$VPS" "$@"; }
envval() { grep -E "^$1=" "$ROOT/deploy/.env" 2>/dev/null | tail -1 | cut -d= -f2- | tr -d "'\""; }

EVENTS="$STATE/events.jsonl"; : > "$EVENTS"
event() { # kind severity scenario detail-json [dedupe]
  python3 -c 'import json,sys; k,s,sc,d,dd=sys.argv[1:6]; print(json.dumps({"kind":k,"severity":s,"scenario":sc,"detail":json.loads(d or "{}"),"dedupe":dd or None}))' \
    "$1" "$2" "$3" "${4:-}" "${5:-}" >> "$EVENTS"
}
ALERTS=()

# ---- CrowdSec alerts since the last run
if dc ps --status running --services 2>/dev/null | grep -qx crowdsec; then
  dc exec -T crowdsec cscli alerts list -o json --since 15m -l 500 2>/dev/null | python3 -c '
import json, sys
try: alerts = json.load(sys.stdin) or []
except Exception: alerts = []
for a in alerts:
    s = a.get("source") or {}
    print(json.dumps({"kind": "crowdsec", "severity": "warn" if a.get("decisions") else "info",
        "scenario": a.get("scenario"), "ip": s.get("ip") or s.get("value"), "country": s.get("cn") or None,
        "at": a.get("created_at"), "detail": {"as": s.get("as_name"), "events": a.get("events_count"),
        "banned": bool(a.get("decisions")), "simulated": a.get("simulated", False)},
        "dedupe": "cs:%s" % a.get("id")}))' >> "$EVENTS"
  say "crowdsec: $(grep -c '"crowdsec"' "$EVENTS") alert(s)"
fi

# ---- file integrity (hashes only)
LIST=("$ROOT/deploy/.env" "$VPS"/secrets/* "$VPS"/docker-compose*.yml "$VPS"/Caddyfile* "$VPS/crowdsec/acquis.yaml"
      /etc/ssh/sshd_config /etc/sudoers /etc/passwd /etc/group /etc/crontab /etc/cron.d/* /root/.ssh/authorized_keys)
NEW="$STATE/integrity.new"; BASE="$STATE/integrity.sha256"
for f in "${LIST[@]}"; do [ -f "$f" ] && sha256sum "$f"; done > "$NEW" 2>/dev/null
git -C "$ROOT" status --porcelain --untracked-files=no 2>/dev/null | sed 's/^/git-drift /' >> "$NEW"
if [ "$ACCEPT" = 1 ] || [ ! -s "$BASE" ]; then
  mv "$NEW" "$BASE"; chmod 600 "$BASE"; say "integrity: baseline saved ($(wc -l < "$BASE") entries)"
elif ! cmp -s "$NEW" "$BASE"; then
  CHANGED=$(diff "$BASE" "$NEW" | grep -E '^[<>]' | sed -E 's/^[<>] ([0-9a-f]{64}  |git-drift )//' | sort -u | head -20)
  HASH=$(sha256sum "$NEW" | cut -c1-16)
  event integrity high file_changed "$(python3 -c 'import json,sys; print(json.dumps({"files": sys.argv[1].splitlines()}))' "$CHANGED")" "int:$HASH"
  ALERTS+=("🔴 Files changed on the server: $(echo "$CHANGED" | tr '\n' ' ' | cut -c1-400). If this was you: security-watch.sh --accept. If not: see SECURITY-DASHBOARD.md 'Integrity alert'.")
  mv "$NEW" "$BASE"; chmod 600 "$BASE"   # alert once per change
fi
rm -f "$NEW"

# ---- self-heal: restarts autoheal did (it already told WhatsApp; this puts them in the sheet)
docker events --since 10m --until 0s --filter type=container --filter event=restart     --format '{{.Actor.Attributes.name}} {{.TimeNano}}' 2>/dev/null | while read -r name ns; do
  event heal warn container_restarted "{\"container\": \"$name\"}" "heal:$name:$ns"
done

# ---- disk
USE=$(df -P / | awk 'NR==2 {gsub("%","",$5); print $5}')
if [ "${USE:-0}" -ge 85 ]; then
  SEV=$([ "$USE" -ge 95 ] && echo high || echo warn)
  event disk "$SEV" disk_full "{\"used_pct\": $USE}" "disk:$(date +%F):$SEV"
  ALERTS+=("🟠 Disk $USE% full. Run: bash $VPS/maintenance.sh")
fi

# ---- TLS certificate of the app
HOST="$(envval APP_HOST)"; [ -n "$HOST" ] || { D="$(envval DOMAIN)"; [ -n "$D" ] && HOST="app.$D"; }
if [ -n "$HOST" ]; then
  END=$(echo | timeout 10 openssl s_client -servername "$HOST" -connect "$HOST:443" 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)
  if [ -n "$END" ]; then
    DAYS=$(( ( $(date -d "$END" +%s) - $(date +%s) ) / 86400 ))
    say "cert: $HOST $DAYS days left"
    if [ "$DAYS" -lt 14 ]; then
      event cert "$([ "$DAYS" -lt 5 ] && echo high || echo warn)" cert_expiring "{\"host\": \"$HOST\", \"days\": $DAYS}" "cert:$(date +%F)"
      ALERTS+=("🟠 HTTPS certificate for $HOST ends in $DAYS days. Check the Caddy/Traefik logs (DNS still pointing here?).")
    fi
  fi
fi

# ---- backups
if [ -d "$BACKUP_DIR" ]; then
  NEWEST=$(find "$BACKUP_DIR" -maxdepth 2 -type f -name '*.sql*' -printf '%T@\n' 2>/dev/null | sort -n | tail -1 | cut -d. -f1)
  AGE=$(( ($(date +%s) - ${NEWEST:-0}) / 3600 ))
  say "backup: newest is ${AGE} h old"
  if [ "$AGE" -gt 26 ]; then
    event backup warn backup_stale "{\"hours\": $AGE}" "backup:$(date +%F)"
    ALERTS+=("🟠 Newest backup is ${AGE} h old. Run: creatoros backup")
  fi
fi

# ---- store (one psql call; values travel as one JSON document, never spliced into SQL)
if [ -s "$EVENTS" ]; then
  TAG="j$(head -c8 /dev/urandom | od -An -tx1 | tr -d ' \n')"
  { echo "INSERT INTO security_events (at, kind, severity, scenario, ip, country, detail, dedupe)"
    echo "SELECT coalesce(at, now()), kind, severity, scenario, ip, country, detail, dedupe FROM jsonb_to_recordset(\$$TAG\$["
    paste -sd, "$EVENTS"
    echo "]\$$TAG\$::jsonb) AS x(at timestamptz, kind text, severity text, scenario text, ip text, country text, detail jsonb, dedupe text)"
    echo "ON CONFLICT (dedupe) DO NOTHING;"
  } | dc exec -T postgres psql -q -U dan -d dan -v ON_ERROR_STOP=1 >/dev/null && say "stored $(wc -l < "$EVENTS") event(s)"
fi

# ---- WhatsApp (through the bridge inside its container; the token never leaves the container env)
for msg in "${ALERTS[@]}"; do
  say "alert: $msg"
  printf '%s' "$msg" | dc exec -T wa-bridge python -c '
import json, os, sys, urllib.request
r = urllib.request.Request("http://127.0.0.1:8090/notify", data=json.dumps({"text": "🛡 Security: " + sys.stdin.read()}).encode(),
    headers={"Content-Type": "application/json", "X-Bridge-Token": os.environ.get("WA_BRIDGE_TOKEN", "")})
urllib.request.urlopen(r, timeout=20)' >/dev/null 2>&1 || say "  (WhatsApp bridge not reachable)"
done
exit 0
