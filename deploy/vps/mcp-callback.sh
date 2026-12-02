#!/bin/bash
# Finish an MCP sign-in (Storyblocks etc.) for the server's Claude from any computer, in one command.
# The server's Claude waits for the OAuth code on localhost:<port> INSIDE the orchestrator container, which no
# browser can reach. After approving in your browser, copy the "localhost refused to connect" address and run:
#   ssh hermes "bash /opt/creator-os/deploy/vps/mcp-callback.sh 'http://localhost:58760/callback?code=...&state=...'"
# (single quotes around the URL). It delivers the code to the waiting sign-in and shows the MCP status.
set -euo pipefail
URL="${1:-}"
[[ "$URL" =~ ^http://(localhost|127\.0\.0\.1):[0-9]{2,5}/callback\?.*code= ]] || {
  echo "give the full http://localhost:<port>/callback?code=... address in single quotes"; exit 1; }
cd "$(dirname "$0")"
docker compose exec -T -u agent orchestrator python3 - "$URL" <<'PY'
import sys, urllib.request, urllib.error
try:
    r = urllib.request.urlopen(sys.argv[1], timeout=20)
    print("delivered:", r.status)
except urllib.error.HTTPError as e:
    print("the sign-in rejected it:", e.code, "- start a new /mcp Authenticate (each code works once, for about a minute)")
except Exception as e:
    print("nothing is waiting on that port:", e, "- keep the /mcp Authenticate screen open in the server terminal")
PY
sleep 3
docker compose exec -T -u agent -w /engine orchestrator sh -c "HOME=/home/agent timeout 90 /usr/local/bin/claude mcp list 2>&1 | tail -n +3"
