#!/bin/zsh
# Render all reference-matched edits (both formats) into Exported Media. Run from James Workspace.
OUT="Exported Media/epale-adblock-final"; mkdir -p "$OUT"
typeset -A NAMES; NAMES=(v1 print-poster v2 cobalt-noir v3 glitch-signal v4 editorial-collage v5 kinetic-slam)
for e in v1 v2 v3 v4 v5; do for f in v h; do
  lbl=vertical; [ $f = h ] && lbl=horizontal; dst="$OUT/$e-${NAMES[$e]}-$lbl.mp4"; [ -f "$dst" ] && continue
  free=$(df -g . | tail -1 | awk '{print $4}'); [ "$free" -lt 14 ] && rm -rf "${TMPDIR%/}"/hyperframes-extract-cache-*; free=$(df -g . | tail -1 | awk '{print $4}')
  if [ "$free" -lt 7 ]; then echo "STOP low disk ${free}G"; exit 3; fi
  d=Projects/epale-adblock/ref/$e-$f
  ( cd $d && npx --yes hyperframes render -o renders/final.mp4 > render.log 2>&1 ) || { echo "FAIL $e-$f"; tail -3 $d/render.log | cut -c1-200; continue; }
  cp $d/renders/final.mp4 "$dst"; echo "done $e-$f $(date +%H:%M) free=${free}G"
done; done
echo ALLDONE
