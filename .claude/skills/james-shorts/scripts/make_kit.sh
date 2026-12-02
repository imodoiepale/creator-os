#!/bin/bash
# Stage James' render kit, the fixed assets every short uses, and optionally pack it for R2.
#
#   bash .claude/skills/james-shorts/scripts/make_kit.sh                 -> Assets/james-kit/ (used by local renders)
#   bash .claude/skills/james-shorts/scripts/make_kit.sh --tar 1         -> also Assets/james-kit-1.tar.gz (R2 key kit/james-kit-1.tar.gz)
#
# Kit root: render_short.py, fonts/ (static Inter Tight 700/900 made from the variable font, Gloock, Elsie Swash Caps),
# mesh_v.mp4 (the grey grunge wall), end_v.mp4 (2.6 s EPALE end screen), textures/ (stage, flare), sfx/ (brand-safe
# picks), music/ (original bed), models/ (RNNoise model for his voice chain). Run from the workspace root.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
HERE="$ROOT/.claude/skills/james-shorts/scripts"
KIT="${KIT:-$ROOT/Assets/james-kit}"
PY="${PY:-$ROOT/Pipeline/.venv/bin/python}"   # needs fontTools
SFXL="$ROOT/Assets/sfx/library"
mkdir -p "$KIT"/{fonts,textures,sfx,music,models}

cp "$HERE/render_short.py" "$HERE/house.py" "$HERE/../house.json" "$KIT/"; mkdir -p "$KIT/logos"; cp "$HERE/../logos/"* "$KIT/logos/"
cp "$ROOT/Assets/fonts/Gloock-Regular.ttf" "$ROOT/Assets/fonts/ElsieSwashCaps-Black.ttf" "$KIT/fonts/"
for w in 700:Bold 900:Black; do
  [ -f "$KIT/fonts/InterTight-${w#*:}.ttf" ] || "$PY" -I -m fontTools.varLib.instancer "$ROOT/Assets/fonts/InterTight-Variable.ttf" \
    wght=${w%%:*} --update-name-table -q -o "$KIT/fonts/InterTight-${w#*:}.ttf"
done
cp "${MESH:-$ROOT/Projects/epale-adblock/shared/assets/mesh_v.mp4}" "$KIT/mesh_v.mp4"
cp "${END_CARD:-$ROOT/Projects/epale-adblock/card/end-v/renders/end.mp4}" "$KIT/end_v.mp4"
cp "$ROOT/Assets/textures/plaster_dark.jpg" "$ROOT/Assets/textures/flare.png" "$KIT/textures/"
cp "$ROOT/Pipeline/models/rnnoise-bd.rnnn" "$KIT/models/"
cp "$ROOT/Assets/music/epale-cobalt-arp.wav" "$KIT/music/"
# the SFX the EPALE builders use (all brand_safe in Assets/sfx/index.json)
while IFS= read -r rel; do cp -L "$SFXL/$rel" "$KIT/sfx/"; done <<'EOF'
450 cinematic sound effects/Swishes/Fast swish.wav
450 cinematic sound effects/Swishes/Sharp swoosh.wav
450 cinematic sound effects/Swishes/Short whip.wav
450 cinematic sound effects/Clicks/Click_04.wav
336 SFX/MIX/typing_keyboard.mp3
336 SFX/RISERS/03 BELL RISER/Flare.wav
450 cinematic sound effects/Glitch transition sounds/T1.wav
450 cinematic sound effects/Cinematic Sub Drop/Cinematic Sub Drop - 03.wav
EOF
find "$KIT" -name .DS_Store -delete
echo "kit: $KIT ($(du -sh "$KIT" | cut -f1))"
if [ "${1:-}" = "--tar" ]; then
  V="${2:?version}"; OUT="${OUT:-$ROOT/Assets/james-kit-$V.tar.gz}"
  tar -czf "$OUT" -C "$KIT" render_short.py house.py house.json logos fonts mesh_v.mp4 end_v.mp4 textures sfx music models
  echo "$OUT ($(du -h "$OUT" | cut -f1)) -> R2 key kit/james-kit-$V.tar.gz"
fi
