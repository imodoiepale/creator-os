#!/usr/bin/env bash
# A fake "R2 bucket" for the DepthMe pipeline on handler.py --local:
#   bash deploy/runpod/sample/depthme/make_dm_sample.sh <root>
# 1. job_tts.json   kind tts: the sample script -> pieces/<piece>/voice.wav + words.json   (TTS_MOCK=1 locally)
# 2. job_render.json  the dm-hook-captions bundle (template copy + vars.json + render.sh) on that voice
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; ROOT="$1"
TPL="$HERE/../../../../.claude/skills/depthme-daily-10/templates/dm-hook-captions"
JOB=$(python3 -c "import json;print(json.load(open('$HERE/job_render.json'))['job_id'])")
B="$ROOT/bundles/$JOB"; rm -rf "$B"; mkdir -p "$B"
rsync -a --exclude 'assets/audio/sample-voice.wav' --exclude '.hyperframes' --exclude 'renders' "$TPL/" "$B/dm-hook-captions/"
cp "$HERE/render.sh" "$HERE/vars.json" "$HERE/job_render.json" "$B/" && mv "$B/job_render.json" "$B/job.json"
echo "sample root: $ROOT (tts job + render bundle $JOB)"
