#!/bin/bash
# Creator OS on a fresh Ubuntu server (22.04 / 24.04), as root, from YOUR terminal:
#   curl -fsSLo install.sh https://raw.githubusercontent.com/imodoiepale/creator-os/main/deploy/install.sh
#   less install.sh          # read it first
#   sudo bash install.sh
# Options (env): REPO=<git url> (a deploy key for a private repo: put it in /root/.ssh first), BRANCH=main,
#                DIR=/opt/creator-os, EDGE=caddy|traefik|auto (auto: Caddy when nothing listens on :80).
# It installs Docker from Docker's apt repo, clones the repo, runs `creatoros init` (random internal secrets,
# domain, first login), turns on the firewall, the security watch, nightly backups and weekly clean-up, and
# starts the stack. API keys come after, one by one: `creatoros connect <provider>` or the app's /setup page.
set -euo pipefail
REPO="${REPO:-https://github.com/imodoiepale/creator-os.git}"
BRANCH="${BRANCH:-main}"
DIR="${DIR:-/opt/creator-os}"
EDGE="${EDGE:-auto}"
step() { echo; echo "== $*"; }

[ "$(id -u)" = 0 ] || { echo "run as root: sudo bash install.sh"; exit 1; }
. /etc/os-release
[ "${ID:-}" = ubuntu ] || echo "warning: tested on Ubuntu, this is ${PRETTY_NAME:-unknown}"

step "packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl git gnupg openssl python3 ufw cron age unattended-upgrades >/dev/null

if ! command -v docker >/dev/null; then
  step "Docker (official apt repo)"
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -qq
  apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin >/dev/null
fi
systemctl enable --now docker >/dev/null

step "code -> $DIR"
if [ -d "$DIR/.git" ]; then git -C "$DIR" pull --ff-only origin "$BRANCH"
else git clone --branch "$BRANCH" --depth 50 "$REPO" "$DIR"; fi
ln -sf "$DIR/deploy/vps/creatoros" /usr/local/bin/creatoros
chmod +x "$DIR/deploy/vps/creatoros" "$DIR/deploy/vps/"*.sh

step "settings (creatoros init)"
creatoros init

step "firewall"
ufw default deny incoming >/dev/null; ufw default allow outgoing >/dev/null
ufw allow 22/tcp >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw allow 443/udp >/dev/null
ufw --force enable >/dev/null
echo "ufw: 22, 80, 443 open. Docker publishes ports past ufw; only Caddy publishes (Evolution stays on 127.0.0.1)."
if grep -qiE '^\s*PasswordAuthentication\s+yes' /etc/ssh/sshd_config /etc/ssh/sshd_config.d/*.conf 2>/dev/null; then
  echo "SSH still accepts passwords. Once your key login works: set 'PasswordAuthentication no' and restart ssh."
fi

step "scheduled jobs"
cat > /etc/cron.d/creatoros-watch <<EOF
# security + health watch (deploy/SECURITY-DASHBOARD.md)
*/10 * * * * root $DIR/deploy/vps/security-watch.sh >/dev/null 2>&1
EOF
cat > /etc/cron.d/creatoros-backup <<EOF
# nightly database backup to /opt/creator-os-backups (30 days kept)
30 3 * * * root /usr/local/bin/creatoros backup >/var/log/creatoros-backup.log 2>&1
EOF
ln -sf "$DIR/deploy/vps/maintenance.sh" /etc/cron.weekly/creatoros-maintenance
chmod 644 /etc/cron.d/creatoros-*

step "start"
cd "$DIR/deploy/vps"
if [ "$EDGE" = auto ]; then
  if ss -ltn '( sport = :80 )' | grep -q LISTEN; then EDGE=traefik; else EDGE=caddy; fi
fi
echo "edge: $EDGE"
# remembered in .env so every later plain `docker compose` includes Caddy too
if [ "$EDGE" = caddy ] && ! grep -q '^COMPOSE_PROFILES=' ../.env; then echo COMPOSE_PROFILES=caddy >> ../.env; fi
[ -f /var/log/auth.log ] || touch /var/log/auth.log   # CrowdSec reads it (a missing file would be mounted as a dir)
docker compose up -d --build
bash security-watch.sh --accept

DOMAIN="$(grep -E '^DOMAIN=' ../.env | cut -d= -f2-)"
step "done"
creatoros doctor || true
cat <<EOF

Next:
  1. DNS: app.$DOMAIN and post.$DOMAIN -> this server (A records, DNS-only).
  2. Open https://app.$DOMAIN/setup and follow the checklist. Each step shows the command to run here,
     e.g.  creatoros connect runpod   (keys are typed into this terminal, hidden; never into a chat).
  3. WhatsApp: creatoros connect whatsapp, then scan the QR on the /setup page.
EOF
