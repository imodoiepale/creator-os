#!/bin/zsh
# Clean and level a quiet webcam voice track.
# Usage (from anywhere): Pipeline/prep_voice.sh <input-video-or-wav> <output.wav> [lufs]
# Chain: rumble/hiss filters -> pre-gain -> RNNoise -> gentle gate -> compression -> clarity EQ -> two-pass loudnorm.
set -e
IN="${1:A}"; OUT="${2:A}"; TARGET="${3:--15}"
cd "${0:A:h}"   # ffmpeg filter args break on spaces, so the model path stays relative to Pipeline/
# Pre-gain adapts to the recording: a fixed boost clips phone audio that is already loud, and the clipped noise cannot be removed.
MEAN=$(ffmpeg -hide_banner -nostats -i "$IN" -vn -af volumedetect -f null - 2>&1 | sed -n 's/.*mean_volume: \(-*[0-9.]*\) dB.*/\1/p')
PRE=$(python3 -I -c "print(round(min(30,max(-6,-24-($MEAN))),1))")
echo "input mean $MEAN dB, pre-gain $PRE dB"
BASE="highpass=f=100,lowpass=f=9500,volume=${PRE}dB,arnndn=m=models/rnnoise-bd.rnnn:mix=0.92,highpass=f=90,agate=threshold=0.012:ratio=2.5:attack=12:release=220:range=0.25,acompressor=threshold=-24dB:ratio=3.5:attack=6:release=140:makeup=6dB,equalizer=f=220:t=q:w=1.1:g=-2.5,equalizer=f=3200:t=q:w=1.2:g=3.5,equalizer=f=7000:t=q:w=1.5:g=1.5"
STATS=$(ffmpeg -hide_banner -nostats -y -i "$IN" -vn -ac 1 -ar 48000 -af "$BASE,loudnorm=I=$TARGET:TP=-2:LRA=8:print_format=json" -f null - 2>&1 | sed -n '/^{/,/^}/p')
get(){ print -r -- "$STATS" | sed -n "s/.*\"$1\" : \"\(.*\)\".*/\1/p"; }
ffmpeg -hide_banner -loglevel error -y -i "$IN" -vn -ac 1 -ar 48000 -af "$BASE,loudnorm=I=$TARGET:TP=-2:LRA=8:measured_I=$(get input_i):measured_TP=$(get input_tp):measured_LRA=$(get input_lra):measured_thresh=$(get input_thresh):offset=$(get target_offset):linear=true,alimiter=limit=0.8:level=false" -c:a pcm_s16le "$OUT"
