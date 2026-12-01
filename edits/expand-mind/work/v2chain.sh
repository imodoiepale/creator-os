#!/bin/zsh
# v2chain.sh sN... : full V2 rebuild of each Short in turn (question scene, picture, giant, captions, mix, assemble, QA); log per Short
cd /Users/aktorking/Downloads/danmejia-engine/edits/expand-mind
for N in "$@"; do
  echo "== V2 START $N $(date +%T)" >> $N/work/build.log
  st=(qscene pic); grep -q "^GIANT = dict" $N/plan.py && st+=(giant); st+=(caps mix asm)
  zsh work/rebuild.sh $N $st
  tail -1 $N/work/build.log | grep -q BUILD-DONE && echo "V2-OK $N $(date +%T)" >> work/v2chain.log || echo "V2-FAIL $N $(date +%T)" >> work/v2chain.log
done
echo "V2-CHAIN-DONE $(date +%T)" >> work/v2chain.log
