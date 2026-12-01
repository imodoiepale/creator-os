#!/bin/zsh
# v2qa.sh sN : V2 delivery checks (timing audit, join audit, encode, loudness per 5 s, frame strip + opener head crop)
N=$1; P=/Users/aktorking/.ai-video-editor/venv/bin/python; F=$(ls $N/N*\ -\ *.mp4 | head -1); S=${QA_DIR:-/tmp}/$N; mkdir -p $S
echo "######## $N  $F"
$P work/timing_audit.py $N "$F" </dev/null 2>&1 | grep -v WARN | grep -v "^  .*shots" | sed -n 1,30p
echo "-- joins (flagged / removed)"; $P work/joins.py $N </dev/null 2>&1 | grep -E "edge in voice|REMOVED" | cut -c1-230
ffprobe -v error -select_streams v:0 -show_entries stream=profile,level,width,height -of csv=p=0 "$F"
ffprobe -v error -select_streams v:0 -show_entries packet=pts_time,size -of csv=p=0 "$F" | awk -F, '{s=int($1); b[s]+=$2} END{m=0; for(k in b) if(b[k]>m){m=b[k];mk=k}; printf "peak 1s bitrate %.1f Mb/s at %ds\n", m*8/1e6, mk}'
echo -n "loudness/5s: "; ffmpeg -v verbose -nostats -i "$F" -af ebur128 -f null - 2>&1 | grep "S:" | awk 'NR%50==1{for(i=1;i<=NF;i++){if($i=="t:")t=$(i+1); if($i=="S:")s=$(i+1)}; printf "%.0f:%s ", t, s}'; echo
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$F"); i=0; rm -f $S/f_*.jpg(N)
for t in 0 0.5 2.7 2.9 $(python3 -c "d=$D; print(' '.join(f'{d*k/13:.2f}' for k in range(2,13)))") $(python3 -c "print(f'{$D-1:.2f}')"); do i=$((i+1)); ffmpeg -v error -y -ss $t -i "$F" -frames:v 1 -vf scale=270:-1 $S/f_$(printf %02d $i).jpg; done
ffmpeg -v error -y -i "$S/f_%02d.jpg" -vf tile=8x2 $S/strip.jpg
ffmpeg -v error -y -ss 1.0 -i "$F" -frames:v 1 -vf "crop=600:760:240:380" $S/head.jpg
echo "strip $S/strip.jpg  head $S/head.jpg"
