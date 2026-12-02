#!/bin/zsh
# Render every edit and format, copy finals to Exported Media. Run from James Workspace.
OUT="Exported Media/epale-adblock"; mkdir -p "$OUT"
typeset -A NAMES; NAMES=(v1 split-screen v2 cobalt-noir v3 glitch-signal v4 editorial-collage v5 kinetic-slam)
for e in v1 v2 v3 v4 v5; do for f in v h; do
  lblx=vertical; [ $f = h ] && lblx=horizontal; [ -f "$OUT/$e-${NAMES[$e]}-$lblx.mp4" ] && continue
  free=$(df -g . | tail -1 | awk '{print $4}'); if [ "$free" -lt 12 ]; then rm -rf "${TMPDIR%/}"/hyperframes-extract-cache-*; free=$(df -g . | tail -1 | awk '{print $4}'); fi
  if [ "$free" -lt 7 ]; then echo "STOP low disk ${free}G"; exit 3; fi
  d=Projects/epale-adblock/out/$e-$f; lbl=vertical; [ $f = h ] && lbl=horizontal
  ( cd $d && npx --yes hyperframes render -o renders/final.mp4 > render.log 2>&1 ) || { echo "FAIL $e-$f"; continue; }
  cp $d/renders/final.mp4 "$OUT/$e-${NAMES[$e]}-$lbl.mp4"; echo "done $e-$f $(date +%H:%M) free=${free}G"
done; done
echo ALLDONE
