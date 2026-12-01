#!/bin/zsh
cd /Users/aktorking/Downloads/danmejia-engine/edits/expand-mind; export MIRROR=1
for job in "m1 pic giant caps mix asm" "m2 qscene pic caps mix asm" "m3 qscene pic giant caps mix asm" "m4 qscene pic caps mix asm" "m5 qscene pic caps mix asm" "m6 qscene pic giant caps mix asm"; do
  set -- ${=job}; N=$1; shift; echo "=== MIRROR build $(date)" >> $N/work/build.log
  zsh work/rebuild.sh $N "$@"
  if tail -3 $N/work/build.log | grep -q FAILED; then echo "M-FAIL $N $(date +%H:%M:%S) $(grep FAILED $N/work/build.log | tail -1)" >> work/mchain.log; else echo "M-OK $N $(date +%H:%M:%S) $(grep 'LUFS' $N/work/build.log | tail -1)" >> work/mchain.log; fi
done
echo "M-CHAIN-DONE $(date +%H:%M:%S)" >> work/mchain.log
