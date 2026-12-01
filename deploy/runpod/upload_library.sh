#!/bin/bash
# Push Dan's media library to the RunPod network volume the GPU workers mount at /runpod-volume.
# Run on the Mac that has the full engine folder (library/ + edits/ + ~/.ai-video-editor):
#
#   deploy/runpod/upload_library.sh            # upload (re-run any time: only changed files go up)
#   deploy/runpod/upload_library.sh --dryrun   # show what would go
#
# Needs: aws CLI (brew install awscli) and a RunPod S3 API key (console.runpod.io/user/credentials ->
# S3 API keys). It asks for the key; nothing is stored in the repo.
# Layout on the volume mirrors the worker's /assets (handler.py link_volume_assets merges it in).
set -euo pipefail
VOL="${RUNPOD_VOLUME_ID:-08x2ind38y}"            # creator-os-assets, 20 GB
DC="${RUNPOD_VOLUME_DC:-EUR-IS-1}"
EP="https://s3api-$(printf '%s' "$DC" | tr 'A-Z' 'a-z').runpod.io/"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

# Saved once with `aws configure --profile runpod` (stored in ~/.aws/credentials, never in the repo).
if [ -z "${AWS_ACCESS_KEY_ID:-}" ] && aws configure get aws_access_key_id --profile "${AWS_PROFILE:-runpod}" >/dev/null 2>&1; then
  export AWS_PROFILE="${AWS_PROFILE:-runpod}"
fi
if [ -z "${AWS_ACCESS_KEY_ID:-}" ] && [ -z "${AWS_PROFILE:-}" ]; then
  read -rp  "RunPod S3 access key (user_...): " AWS_ACCESS_KEY_ID
  read -rsp "RunPod S3 secret (rps_...): " AWS_SECRET_ACCESS_KEY; echo
  export AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY
fi
export AWS_RETRY_MODE=standard AWS_MAX_ATTEMPTS=10
S3=(aws s3 sync --region "$DC" --endpoint-url "$EP" --cli-read-timeout 7200 --exclude ".DS_Store" --exclude "*/__pycache__/*" "$@")

# the read-only copies the image used to bake in (matte model, textures, HUB, face model)
[ -x deploy/runpod/stage_assets.sh ] && deploy/runpod/stage_assets.sh || echo "stage_assets.sh skipped/failed: build-assets/ may be incomplete"

push() { [ -d "$1" ] && { echo "== $1 -> assets/$2"; "${S3[@]}" "$1" "s3://$VOL/assets/$2"; } || echo "-- missing $1 (skipped)"; }
# Storyblocks clips and B-roll stay OFF the volume: each bundle carries the clips it uses (job inputs from R2).
for d in fonts sfx_dan sound graphics dan-text styles vfx thumbnails models; do push "library/$d" "$d"; done
# birefnet-portrait.onnx (928 MB) is not pushed: RunPod's S3 API rejects it (multipart SignatureDoesNotMatch, single
# PUT 524). The worker fetches it from the BiRefNet release onto the volume itself, verified (handler.ensure_model).
S3+=(--exclude "birefnet-portrait.onnx")
push deploy/runpod/build-assets/models      models
push deploy/runpod/build-assets/edits       edits
push deploy/runpod/build-assets/hub         hub
push deploy/runpod/build-assets/home-models home-models
echo "done. Check:  aws s3 ls --region $DC --endpoint-url $EP s3://$VOL/assets/"
