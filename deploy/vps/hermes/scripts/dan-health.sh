#!/bin/bash
# Daily Dan Autopilot health report for Hermes cron (--no-agent: stdout goes to Telegram as is).
# Read-only: uses the hermes_ro database role. Exit non-zero = Hermes sends an error alert.
# The same text is also posted to the WhatsApp alert chats through the wa-bridge, when set up.
set -uo pipefail
if [ -z "${DAN_HEALTH_INNER:-}" ]; then
  OUT=$(DAN_HEALTH_INNER=1 bash "$0"); RC=$?
  printf '%s\n' "$OUT"
  if [ -n "${WA_NOTIFY_URL:-}" ] && [ -n "${WA_BRIDGE_TOKEN:-}" ]; then
    python3 - "$OUT" <<'PY' >/dev/null 2>&1 || true
import json, os, sys, urllib.request
req = urllib.request.Request(os.environ["WA_NOTIFY_URL"], data=json.dumps({"text": sys.argv[1]}).encode(),
                             headers={"Content-Type": "application/json", "X-Bridge-Token": os.environ["WA_BRIDGE_TOKEN"]})
urllib.request.urlopen(req, timeout=15)
PY
  fi
  exit $RC
fi
DB="${DAN_RO_DATABASE_URL:?DAN_RO_DATABASE_URL not set}"
q() { psql "$DB" -X -A -t -F ' ' -c "$1"; }

if ! q "select 1" >/dev/null 2>&1; then
  echo "Dan Autopilot health: DATABASE UNREACHABLE"
  exit 1
fi

echo "Dan Autopilot - daily health ($(date -u +%Y-%m-%d))"
echo
echo "Feed now:"
q "select '  ' || status || ': ' || count(*) from pieces group by status order by status"
echo
echo "Last 24 h:"
q "select '  new sources: ' || count(*) from sources where created_at > now() - interval '24 hours'"
q "select '  pieces ready: ' || count(*) from pieces where status='ready' and updated_at > now() - interval '24 hours'"
q "select '  posted: ' || count(*) from pieces where status='posted' and updated_at > now() - interval '24 hours'"
q "select '  failed jobs: ' || count(*) from jobs where status='failed' and updated_at > now() - interval '24 hours'"
echo
echo "Calendar, next 24 h (${TZ:-UTC}):"
CAL=$(q "select '  ' || to_char(scheduled_at at time zone '${TZ:-UTC}', 'Dy HH24:MI') || '  ' || brand || ' ' || format
          || ' ' || coalesce(array_to_string(platforms, '/'), '') || '  ' || left(coalesce(title, hook, ''), 60)
         from pieces where status in ('scheduled','approved') and scheduled_at between now() and now() + interval '24 hours'
         order by scheduled_at limit 20")
echo "${CAL:-  nothing scheduled}"
[ -n "${APP_URL:-}" ] && echo "  full calendar: ${APP_URL}/calendar"
echo
STUCK=$(q "select count(*) from jobs where status='running' and updated_at < now() - interval '3 hours'")
QAF=$(q "select count(*) from pieces where status='qa_failed' and attempts > 2")
SRCF=$(q "select count(*) from sources where status='failed'")
WAIT=$(q "select count(*) from pieces where status='ready'")
[ "${STUCK:-0}" -gt 0 ] && echo "WARNING: $STUCK job(s) running for more than 3 h"
[ "${QAF:-0}" -gt 0 ] && echo "WARNING: $QAF piece(s) failed QA 3 times and need a look"
[ "${SRCF:-0}" -gt 0 ] && echo "WARNING: $SRCF source(s) failed"
for svc in watcher orchestrator; do
  AGE=$(q "select coalesce(extract(epoch from now()-updated_at)::int, 999999) from autopilot_state where key='${svc}_heartbeat'")
  [ -z "$AGE" ] && echo "WARNING: $svc has never reported in" && continue
  [ "$AGE" -gt 600 ] && echo "WARNING: $svc silent for $((AGE/60)) min (docker compose logs $svc)"
done
# the disk the containers write to (alert at DISK_ALERT_PCT, default 80)
DISK=$(df -P / | awk 'NR==2 {gsub("%","",$5); print $5}')
echo "Disk: ${DISK:-?}% used ($(df -Ph / | awk 'NR==2 {print $4}') free)"
[ "${DISK:-0}" -ge "${DISK_ALERT_PCT:-80}" ] && echo "WARNING: disk ${DISK}% full: run deploy/vps/maintenance.sh on the server"
[ "${WAIT:-0}" -gt 0 ] && echo "$WAIT piece(s) waiting for your swipe."
exit 0
