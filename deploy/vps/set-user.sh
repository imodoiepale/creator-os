#!/bin/bash
# Add or change one swipe-app login. Run it in YOUR terminal on the server:
#   bash /opt/creator-os/deploy/vps/set-user.sh danmejia
# The password is typed hidden, hashed with bcrypt inside the app image and stored in APP_USERS
# in deploy/.env ('name:hash,name:hash'). Nothing is printed or logged. Restarts the app.
set -euo pipefail
cd "$(dirname "$0")"
ENV="$(cd .. && pwd)/.env"
u="$(printf '%s' "${1:-}" | tr 'A-Z' 'a-z')"
[[ "$u" =~ ^[a-z0-9._-]{3,32}$ ]] || { echo "usage: set-user.sh <username>  (3-32 of a-z 0-9 . _ -)"; exit 1; }
printf 'Password for %s (10+ characters, hidden): ' "$u"; IFS= read -rs pw; echo
[ ${#pw} -ge 10 ] || { echo "too short, nothing changed"; exit 1; }
h="$(PW="$pw" docker compose run --rm --no-deps -e PW -T app \
     node -e "process.stdout.write(require('bcryptjs').hashSync(process.env.PW,12))")"
unset pw
python3 - "$ENV" "$u" "$h" <<'PY'
import sys, pathlib
p, u, h = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]
lines = p.read_text().splitlines(True)
cur = next((l for l in lines if l.startswith("APP_USERS=")), None)
pairs = {}
if cur:
    for part in cur.split("=", 1)[1].strip().strip("'").split(","):
        if ":" in part:
            k, v = part.split(":", 1); pairs[k] = v
pairs[u] = h
new = "APP_USERS='" + ",".join(f"{k}:{v}" for k, v in pairs.items()) + "'\n"
lines = [new if l.startswith("APP_USERS=") else l for l in lines] if cur else lines + [new]
p.write_text("".join(lines))
print("saved login for", u, "- users:", ", ".join(pairs))
PY
chmod 600 "$ENV"
docker compose up -d app >/dev/null 2>&1 && echo "app restarted"
