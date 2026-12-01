#!/bin/bash
# Prepares Claude Code's home before the loop starts. Keys come from the environment only.
set -euo pipefail
umask 002   # job folders in /work stay writable for the agent user (group "work")
mkdir -p "$HOME/.claude"
# the Drive token must be readable by dan only: Claude (agent) must never be able to read it
if [ -e /secrets/drive.json ] && [ "$(stat -c %a /secrets/drive.json)" != 600 ] && [ "$(stat -c %a /secrets/drive.json)" != 400 ]; then
  echo "WARNING: /secrets/drive.json is mode $(stat -c %a /secrets/drive.json); on the server run: chown 1000:1000 deploy/vps/secrets/drive.json && chmod 600 deploy/vps/secrets/drive.json" >&2
fi
# headless defaults: no telemetry prompts, no auto-update, the API key from the env is used
if [ ! -f "$HOME/.claude/settings.json" ]; then
  cat > "$HOME/.claude/settings.json" <<'JSON'
{
  "$schema": "https://json.schemastore.org/claude-code-settings.json",
  "env": { "DISABLE_AUTOUPDATER": "1" },
  "permissions": { "defaultMode": "default" }
}
JSON
fi
# Claude runs on your Claude account, not API credits (see README "Claude account")
if [ "${CLAUDE_AUTH:-subscription}" != "api" ] && [ -z "${CLAUDE_CODE_OAUTH_TOKEN:-}" ] \
   && [ ! -f "$HOME/.claude/.credentials.json" ]; then
  echo "WARNING: Claude CLI not logged in. Plan jobs will wait/fail until you set CLAUDE_CODE_OAUTH_TOKEN" \
       "(claude setup-token) or run: docker compose exec -it orchestrator claude  then /login" >&2
fi
if [ ! -d /engine/.claude/skills/dan-autopilot ]; then
  echo "WARNING: /engine has no dan-autopilot skill. Run deploy/vps/sync_engine.sh from the Mac first." >&2
fi
exec "$@"
