#!/bin/zsh
# Build the style demo in both aspect ratios from ONE template.
# Each format is its own HyperFrames project (a project may hold only one root composition).
# Usage (from James Workspace): Pipeline/build_demo.sh
set -e
SRC=Projects/style-demo
for fmt in v:1080:1920 h:1920:1080; do
  IFS=: read k w h <<< "$fmt"
  D=Projects/style-demo-$k
  mkdir -p $D
  cp $SRC/hyperframes.json $SRC/meta.json $D/
  sed "s/style-demo/style-demo-$k/" $SRC/package.json > $D/package.json
  rsync -a --delete $SRC/assets/ $D/assets/
  sed -e "s/__W__/$w/g" -e "s/__H__/$h/g" $SRC/src/demo.template.html > $D/index.html
  echo "built $D (${w}x${h})"
done
