#!/bin/bash
# Mirror the RunPod network volume (creator-os-assets, the GPU's /assets) onto this VPS, so the planner plans and
# test-renders with the SAME fonts, music, SFX, textures and models the GPU uses. Run it in YOUR terminal:
#   ssh -t hermes bash /opt/creator-os/deploy/vps/sync-assets.sh          # re-run any time: only changes copy
# Needs a RunPod S3 API key (console.runpod.io/user/settings -> S3 API keys); asked hidden, never stored.
# Result: /opt/creator-os/assets (mounted read-only into the orchestrator at /assets, see docker-compose.yml).
set -euo pipefail
VOL="${RUNPOD_VOLUME_ID:-08x2ind38y}"; DC="${RUNPOD_VOLUME_DC:-EUR-IS-1}"
EP="https://s3api-$(printf '%s' "$DC" | tr 'A-Z' 'a-z').runpod.io/"
OUT="${ASSETS_DIR:-/opt/creator-os/assets}"
mkdir -p "$OUT"
read -rp  "RunPod S3 access key (user_...): " AK
read -rsp "RunPod S3 secret (rps_...): " SK; echo
docker run --rm -e AWS_ACCESS_KEY_ID="$AK" -e AWS_SECRET_ACCESS_KEY="$SK" -e AWS_RETRY_MODE=standard -e AWS_MAX_ATTEMPTS=10 \
  -v "$OUT":/out amazon/aws-cli:2.22.35 s3 sync "s3://$VOL/assets/" /out/ --region "$DC" --endpoint-url "$EP" \
  --exclude "*/__pycache__/*" --no-progress | tail -3
unset AK SK
# RunPod's S3 can store names URL-encoded ("DAN%20SFX"): give every file and folder its real name
python3 - "$OUT" <<'PY'
import os, sys, urllib.parse
root = sys.argv[1]; n = 0
for d, dirs, files in os.walk(root, topdown=False):
    for name in files + dirs:
        real = urllib.parse.unquote(name)
        if real != name:
            src, dst = os.path.join(d, name), os.path.join(d, real)
            if not os.path.exists(dst):
                os.rename(src, dst); n += 1
print(f"renamed {n} URL-encoded name(s)")
PY
chmod -R a+rX "$OUT"
du -sh "$OUT"; ls "$OUT"
cd "$(dirname "$0")" && docker compose up -d orchestrator >/dev/null 2>&1 && echo "orchestrator restarted with /assets"
