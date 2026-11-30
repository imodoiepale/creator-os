#!/bin/bash
# One-time (and safe to re-run) Hermes setup inside the hermes container:
#   docker compose exec hermes bash /opt/dan-hermes/setup.sh
# Copies our config, skill and health script into the Hermes home and registers the daily health cron.
set -euo pipefail
SRC=/opt/dan-hermes
HOME_DIR=${HERMES_HOME:-/opt/data}

cp "$SRC/config.yaml" "$HOME_DIR/config.yaml"
# Groq as the last fallback. Hermes reads a fallback's key from config, so it is written into the
# private data volume (never into the repo).
if [ -n "${GROQ_API_KEY:-}" ]; then
  printf '  - provider: "custom"
    model: "%s"
    base_url: "https://api.groq.com/openai/v1"
    api_key: "%s"
'     "${GROQ_MODEL:-llama-3.3-70b-versatile}" "$GROQ_API_KEY" >> "$HOME_DIR/config.yaml"
  chmod 600 "$HOME_DIR/config.yaml"
fi
mkdir -p "$HOME_DIR/skills/dan" "$HOME_DIR/scripts"
rm -rf "$HOME_DIR/skills/dan/dan-status"
cp -r "$SRC/skills/dan-status" "$HOME_DIR/skills/dan/dan-status"
cp "$SRC/scripts/dan-health.sh" "$HOME_DIR/scripts/dan-health.sh"
chmod +x "$HOME_DIR/scripts/dan-health.sh"

if hermes cron list 2>/dev/null | grep -q "dan-daily-health"; then
  echo "cron dan-daily-health already registered"
else
  # script-only job: no LLM tokens, stdout goes to Dan's Telegram DM
  hermes cron create "every day at 8am" --no-agent --script dan-health.sh \
         --deliver "$( [ -n "${TELEGRAM_BOT_TOKEN:-}" ] && echo telegram || echo local )" --name "dan-daily-health"
  # (the script itself also posts the report to WhatsApp via WA_NOTIFY_URL)
fi

echo "Hermes set up. Test the alert path:  hermes send --to telegram \"Dan Autopilot: Hermes is connected\""
echo "Restart once so the gateway reads the new config:  docker compose restart hermes"
