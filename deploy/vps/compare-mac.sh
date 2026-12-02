#!/bin/bash
# Run on the MAC that made the Claude edits (the one with the full engine folder and DAN FREE MIND HUB).
# Shows what the VPS / GPU asset library lacks compared with the Mac, without copying anything:
#   bash deploy/vps/compare-mac.sh                 # dry run: list missing / different files
#   bash deploy/vps/compare-mac.sh --push          # copy the missing files to the VPS mirror (/opt/creator-os/assets)
# Needs the `hermes` SSH host on the Mac (~/.ssh/config). Optional: copy the server's key file to the Mac with
#   scp hermes:/opt/creator-os/deploy/.env ~/creator-os-vps.env && chmod 600 ~/creator-os-vps.env
# (over SSH only: never paste it into a chat, never commit it).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HUB="${DAN_HUB:-$HOME/Documents/DAN FREE MIND HUB}"
DEST="hermes:/opt/creator-os/assets"
MODE=(--dry-run); [ "${1:-}" = "--push" ] && MODE=()
R=(rsync -rltz --itemize-changes --exclude ".DS_Store" --exclude "__pycache__" "${MODE[@]}")
pair() { # <mac folder> <folder under /assets>
  if [ -d "$1" ]; then
    n=$("${R[@]}" "$1/" "$DEST/$2/" | grep -c '^<' || true)
    echo "== $2: $n file(s) missing or different on the VPS"
    "${R[@]}" "$1/" "$DEST/$2/" | grep '^<' | head -15 | sed 's/^/   /'
  else
    echo "-- $1 not on this Mac (skipped)"
  fi
}
for d in fonts sfx_dan sound graphics dan-text styles vfx thumbnails models; do pair "$ROOT/library/$d" "$d"; done
for d in "DAN SOUNDTRAX" "DAN SFX" "VIRAL SFX PACK" "ALL BROLLS" "DAN ESSENTIALS"; do pair "$HUB/$d" "hub/$d"; done
pair "$ROOT/edits/lumpi-river/mg" "edits/lumpi-river/mg"
pair "$HOME/.ai-video-editor/models" "home-models"
[ "${#MODE[@]}" -eq 0 ] && echo "pushed. On the VPS the planner sees it at once (/assets); for the GPU also run deploy/runpod/upload_library.sh"
