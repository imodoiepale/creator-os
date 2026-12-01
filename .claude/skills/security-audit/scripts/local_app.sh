#!/usr/bin/env bash
# Starts a THROWAWAY copy of the swipe app on 127.0.0.1 for the dynamic tests: PGlite Postgres (WASM,
# test data from scripts/seed-local.mjs), the mock Postiz, the standalone build with STORAGE_MODE=local and
# random test secrets. Nothing here talks to a real service.
#   local_app.sh start <app_dir> <state_dir>   -> prints export lines (APP_URL, test password file, ...)
#   local_app.sh stop <state_dir>
# <app_dir> must already be built (`npm run build`, .next/standalone present).
set -euo pipefail
cmd=${1:?start|stop}; shift

if [ "$cmd" = stop ]; then
  st=${1:?state dir}
  for f in "$st"/*.pid; do [ -f "$f" ] && kill "$(cat "$f")" 2>/dev/null || true; rm -f "$f"; done
  # wait until our ports are free (a next-server may take a moment to exit)
  for p in ${SEC_DB_PORT:-5533} ${SEC_POSTIZ_PORT:-5155} ${SEC_APP_PORT:-3310}; do
    for _ in $(seq 1 20); do nc -z 127.0.0.1 $p 2>/dev/null || break; sleep 0.5; done
  done
  exit 0
fi

APP=$(cd "${1:?app dir}" && pwd); ST=${2:?state dir}
# schema + seed always come from this repo (the seed resolves deploy/schema.sql and out/ from its own path)
REPO=${SEC_REPO:-$(cd "$(dirname "$0")/../../../.." && pwd)}
mkdir -p "$ST" && ST=$(cd "$ST" && pwd)
DB_PORT=${SEC_DB_PORT:-5533}; PZ_PORT=${SEC_POSTIZ_PORT:-5155}; APP_PORT=${SEC_APP_PORT:-3310}
[ -f "$APP/.next/standalone/server.js" ] || { echo "build first: (cd $APP && npm run build)" >&2; exit 2; }
for p in $DB_PORT $PZ_PORT $APP_PORT; do nc -z 127.0.0.1 $p 2>/dev/null && { echo "port $p is busy: stop the old stack first (local_app.sh stop <state>)" >&2; exit 3; }; done

wait_port() { for _ in $(seq 1 120); do nc -z 127.0.0.1 "$1" 2>/dev/null && return 0; sleep 0.5; done; echo "port $1 did not open" >&2; return 1; }

# 1. database (fresh every run)
rm -rf "$ST/pgdata" "$ST/storage"; mkdir -p "$ST/storage"
(cd "$APP" && { LOCAL_PGDATA="$ST/pgdata" LOCAL_PGPORT=$DB_PORT nohup node scripts/dev-db.mjs >"$ST/db.log" 2>&1 </dev/null & echo $! >"$ST/db.pid"; })
wait_port $DB_PORT
DB_URL="postgres://postgres:postgres@127.0.0.1:$DB_PORT/postgres"
(cd "$REPO/deploy/app" && DATABASE_URL=$DB_URL LOCAL_STORAGE_DIR="$ST/storage" node scripts/seed-local.mjs >"$ST/seed.log" 2>&1 </dev/null) || { echo "seed failed, see $ST/seed.log" >&2; tail -5 "$ST/seed.log" >&2; }

# 2. mock Postiz
PZ_KEY=$(openssl rand -hex 16)
(cd "$ST" && { MOCK_POSTIZ_PORT=$PZ_PORT MOCK_POSTIZ_KEY=$PZ_KEY nohup node "$APP/scripts/mock-postiz.mjs" >"$ST/postiz.log" 2>&1 </dev/null & echo $! >"$ST/postiz.pid"; })
wait_port $PZ_PORT

# 3. the app, with random test secrets (the password only lives in $ST/test-password, mode 600)
umask 077
openssl rand -base64 18 | tr -d '/+=' >"$ST/test-password"
HASH=$(cd "$APP" && node -e "const b=require('bcryptjs');process.stdout.write(b.hashSync(require('fs').readFileSync(process.argv[1],'utf8').trim(),12))" "$ST/test-password")
WEBHOOK=$(openssl rand -hex 24); echo "$WEBHOOK" >"$ST/webhook-secret"
cp -R "$APP/.next/static" "$APP/.next/standalone/.next/" 2>/dev/null || true
cp -R "$APP/public" "$APP/.next/standalone/" 2>/dev/null || true
(cd "$APP/.next/standalone" && { env -i PATH="$PATH" HOME="$HOME" NODE_ENV=production PORT=$APP_PORT HOSTNAME=127.0.0.1 \
  DATABASE_URL=$DB_URL PG_POOL_MAX=5 APP_PASSWORD_HASH="$HASH" STORAGE_MODE=local LOCAL_STORAGE_DIR="$ST/storage" \
  POSTIZ_API_URL="http://127.0.0.1:$PZ_PORT/api/public/v1" POSTIZ_API_KEY=$PZ_KEY PUBLISHER_ENABLED=false ANALYTICS_ENABLED=false \
  NOTIFY_ENABLED=false APP_PUBLIC_URL="http://127.0.0.1:$APP_PORT" CONVERSION_TARGET_URL="https://example.invalid/landing" \
  CONVERSION_WEBHOOK_SECRET=$WEBHOOK \
  nohup node server.js >"$ST/app.log" 2>&1 </dev/null & echo $! >"$ST/app.pid"; })
wait_port $APP_PORT
for _ in $(seq 1 60); do curl -fs "http://127.0.0.1:$APP_PORT/api/health" >/dev/null && break; sleep 0.5; done
echo "export APP_URL=http://127.0.0.1:$APP_PORT SEC_STATE=$ST SEC_PASSWORD_FILE=$ST/test-password SEC_WEBHOOK_FILE=$ST/webhook-secret"
