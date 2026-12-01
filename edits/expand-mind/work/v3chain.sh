#!/bin/zsh
cd /Users/aktorking/Downloads/danmejia-engine/edits/expand-mind
for job in "s3 pic giant caps mix asm" "s4 pic caps mix asm" "s5 pic caps mix asm"; do
  set -- ${=job}; N=$1; shift
  zsh work/rebuild.sh $N "$@"
  if tail -3 $N/work/build.log | grep -q FAILED; then echo "V3-FAIL $N $(date +%H:%M:%S)" >> work/v3chain.log; else echo "V3-OK $N $(date +%H:%M:%S)" >> work/v3chain.log; fi
done
echo "V3-CHAIN-DONE $(date +%H:%M:%S)" >> work/v3chain.log
