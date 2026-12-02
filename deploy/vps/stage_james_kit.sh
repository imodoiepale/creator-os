#!/bin/bash
# Stage James' render kit with HIS make_kit.sh (unchanged) and put it in R2 at kit/james-kit-<v>.tar.gz,
# the key his make_bundle.py writes into every james-shorts job. Run on the VPS:
#
#   MESH=/path/mesh_v.mp4 END_CARD=/path/end.mp4 MUSIC=/path/epale-cobalt-arp.wav \
#     bash /opt/creator-os/engine/deploy/vps/stage_james_kit.sh 1
#
# mesh_v.mp4, the end card and the music bed live only in James' Mac workspace (not in git).
# STANDIN=1 builds clearly-labelled stand-ins instead (plaster-texture wall, plain EPALE end card, music from his
# make_music.py) so the pipeline can be tested; such a kit does NOT match his approved look.
# SFX come from the same purchased pack on the asset library (/opt/creator-os/assets/hub/DAN SFX/...);
# the RNNoise model from /opt/creator-os/assets/models. Nothing of Dan's content goes in the kit.
set -euo pipefail
V="${1:?kit version, e.g. 1}"
ENGINE="${ENGINE:-/opt/creator-os/engine}"
ASSETS="${ASSETS:-/opt/creator-os/assets}"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
mkdir -p "$T/.claude/skills" "$T/Projects/epale-adblock/shared/assets" "$T/Projects/epale-adblock/card/end-v/renders" \
         "$T/Pipeline/models" "$T/Assets/music" "$T/Assets/sfx"
cp -r "$ENGINE/.claude/skills/james-shorts" "$T/.claude/skills/"
sed -i 's/\r$//' "$T"/.claude/skills/james-shorts/scripts/*   # a Windows checkout adds CRLF
cp -r "$ENGINE/james/Assets/fonts" "$ENGINE/james/Assets/textures" "$T/Assets/"
ln -s "$ASSETS/hub/DAN SFX/1000+UR.FASTEDITOR SFX" "$T/Assets/sfx/library"
cp "$ASSETS/models/rnnoise-bd.rnnn" "$T/Pipeline/models/"
# fontTools + numpy in a throwaway container (the host python has neither, nor venv)
mkdir -p "$T/venv/bin"; printf '#!/bin/sh
exec docker run --rm -v "%s:%s" -v "%s:%s:ro" -w "$PWD" -e HOME=/tmp python:3.12-slim sh -c "pip -q install fonttools numpy >/dev/null 2>&1; python \\"\$@\\"" _ "$@"
'   "$T" "$T" "$ENGINE" "$ENGINE" > "$T/venv/bin/python"; chmod +x "$T/venv/bin/python"

if [ "${STANDIN:-0}" = 1 ]; then
  echo "WARNING: stand-in kit (no James mesh/end card): not his approved look" >&2
  P="$ENGINE/james/Assets/textures/plaster_dark.jpg"
  : "${MESH:=$T/mesh_standin.mp4}" "${END_CARD:=$T/end_standin.mp4}" "${MUSIC:=$T/music_standin.wav}"
  [ -f "$MESH" ] || ffmpeg -v error -loop 1 -i "$P" -t 20 -vf "scale=-2:2100,crop=1080:1920:'(iw-1080)/2+40*sin(t/6)':'(ih-1920)/2',hue=s=0,format=yuv420p" -r 30 -c:v libx264 "$MESH"
  [ -f "$END_CARD" ] || ffmpeg -v error -loop 1 -i "$P" -f lavfi -i anullsrc=r=48000:cl=stereo -t 2.6 \
     -vf "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,eq=brightness=-0.25,drawtext=fontfile=$ENGINE/james/Assets/fonts/Gloock-Regular.ttf:text=Epale:fontsize=180:fontcolor=white:x=(w-tw)/2:y=(h-th)/2,format=yuv420p" \
     -r 30 -c:v libx264 -c:a aac -shortest "$END_CARD"
  [ -f "$MUSIC" ] || "$T/venv/bin/python" -I "$ENGINE/james/Pipeline/make_music.py" "$MUSIC" 90
fi
cp "${MESH:?MESH=<mesh_v.mp4> (or STANDIN=1)}" "$T/Projects/epale-adblock/shared/assets/mesh_v.mp4"
cp "${END_CARD:?END_CARD=<end.mp4>}" "$T/Projects/epale-adblock/card/end-v/renders/end.mp4"
cp "${MUSIC:?MUSIC=<epale-cobalt-arp.wav>}" "$T/Assets/music/epale-cobalt-arp.wav"

PY="$T/venv/bin/python" OUT="$T/james-kit-$V.tar.gz" bash "$T/.claude/skills/james-shorts/scripts/make_kit.sh" --tar "$V"
cd /opt/creator-os/deploy/vps
docker compose -p dan-autopilot cp "$T/james-kit-$V.tar.gz" orchestrator:/tmp/james-kit.tar.gz
docker compose -p dan-autopilot exec -T orchestrator python -c \
  "from common import Storage; Storage().put_file('/tmp/james-kit.tar.gz', 'kit/james-kit-$V.tar.gz'); print('R2 kit/james-kit-$V.tar.gz')"
