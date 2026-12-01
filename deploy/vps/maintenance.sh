#!/bin/bash
# Weekly VPS clean-up for Dan Autopilot (runs on the host, as root). Safe: never touches volumes,
# so the databases, Postiz uploads, Hermes and WhatsApp sessions are kept.
#
# Install once (README "Disk space"):
#   ln -sf /opt/dan/deploy/vps/maintenance.sh /etc/cron.weekly/dan-maintenance
# Run now:     bash /opt/dan/deploy/vps/maintenance.sh
# Dry run:     DRY=1 bash /opt/dan/deploy/vps/maintenance.sh
set -uo pipefail
run() { if [ -n "${DRY:-}" ]; then echo "would run: $*"; else "$@"; fi; }

echo "== before"; df -h / | tail -1; docker system df 2>/dev/null || true

# images and build cache not used for a week (the running stack's images are always kept)
run docker image prune -af --filter "until=168h"
run docker builder prune -af --filter "until=168h"
# stopped one-off containers (docker compose run --rm leaves none, but be sure)
run docker container prune -f --filter "until=168h"
# the host's own logs (container logs rotate themselves: 20 MB x 5 per service, see docker-compose.yml)
command -v journalctl >/dev/null && run journalctl --vacuum-time=14d
# leftovers of the orchestrator's planner work folders older than 7 days (normally deleted after archive)
run docker compose -f "$(dirname "$0")/docker-compose.yml" exec -T orchestrator \
    find /work -mindepth 1 -maxdepth 1 -type d -mtime +7 -exec rm -rf {} + 2>/dev/null || true

echo "== after"; df -h / | tail -1
