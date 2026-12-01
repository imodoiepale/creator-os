#!/bin/bash
# Fill the blank keys in deploy/.env one by one. Run it in YOUR terminal on the server:
#   bash /opt/creator-os/deploy/vps/fill-env.sh            # every blank key
#   bash /opt/creator-os/deploy/vps/fill-env.sh TELEGRAM   # only keys whose name contains TELEGRAM
# Input is hidden; Enter on an empty line skips a key (fill it later). Nothing is printed or logged.
set -euo pipefail
ENV="$(cd "$(dirname "$0")/.." && pwd)/.env"
[ -f "$ENV" ] || { echo "no $ENV"; exit 1; }
FILTER="${1:-}"
declare -A HELP=(
  [CLAUDE_CODE_OAUTH_TOKEN]="on your PC: claude setup-token"
  [RUNPOD_API_KEY]="runpod.io/console/user/settings -> API Keys"
  [RUNPOD_ENDPOINT_ID]="runpod.io/console/serverless -> your endpoint id"
  [TELEGRAM_BOT_TOKEN]="t.me/BotFather -> /newbot"
  [TELEGRAM_CHAT_ID]="t.me/userinfobot -> your Id"
  [DRIVE_INBOX_FOLDER_ID]="Dan inbox folder URL, part after /folders/"
  [DRIVE_INBOX_FOLDER_ID_DEPTHME]="DepthMe inbox folder URL, part after /folders/"
  [DRIVE_OUTPUT_FOLDER_ID]="output folder URL, part after /folders/"
  [POSTIZ_API_KEY]="Dan/DepthMe Postiz login -> Settings -> Public API"
  [POSTIZ_API_KEY_JAMES]="James Postiz login -> Settings -> Public API"
  [YOUTUBE_CLIENT_ID]="console.cloud.google.com/apis/credentials"
  [YOUTUBE_CLIENT_SECRET]="same OAuth client"
  [FACEBOOK_APP_ID]="developers.facebook.com/apps -> App settings -> Basic"
  [FACEBOOK_APP_SECRET]="same page"
  [TIKTOK_CLIENT_ID]="developers.tiktok.com/apps -> Client key"
  [TIKTOK_CLIENT_SECRET]="same page"
  [WA_ALLOWED_SENDERS]="your WhatsApp number(s), country code, no +, comma separated"
  [ANTHROPIC_API_KEY]="console.anthropic.com/settings/keys (set a spend limit)"
)
mapfile -t KEYS < <(grep -E '^[A-Z][A-Z0-9_]*=$' "$ENV" | cut -d= -f1 | grep -- "$FILTER" || true)
[ ${#KEYS[@]} -gt 0 ] || { echo "nothing blank${FILTER:+ matching $FILTER}"; exit 0; }
n=0
for k in "${KEYS[@]}"; do
  if [ "$k" = APP_PASSWORD_HASH ]; then
    printf 'Swipe app password (10+ characters, hidden): '; IFS= read -rs pw; echo
    [ ${#pw} -ge 10 ] || { echo "  too short, skipped"; continue; }
    # bcrypt inside the app image (it ships bcryptjs); the password goes in via env, never argv
    v="'$(cd "$(dirname "$0")" && PW="$pw" docker compose run --rm --no-deps -e PW -T app \
         node -e "process.stdout.write(require('bcryptjs').hashSync(process.env.PW,12))")'"
    unset pw
  else
    printf '%s%s: ' "$k" "${HELP[$k]:+  (${HELP[$k]})}"
  IFS= read -rs v; echo
  fi
  [ -z "$v" ] && continue
  python3 - "$ENV" "$k" "$v" <<'PY'
import sys, pathlib
p, k, v = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3].strip()
p.write_text("".join(f"{k}={v}\n" if l.rstrip("\n") == f"{k}=" else l for l in p.read_text().splitlines(True)))
PY
  n=$((n+1))
done
chmod 600 "$ENV"
echo "saved $n value(s). Still blank: $(grep -cE '^[A-Z][A-Z0-9_]*=$' "$ENV")"
