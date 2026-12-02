#!/bin/zsh
# Replace only the final 2.6 s picture of each finished video with the new end screen. Audio is untouched.
# Usage (from James Workspace): Pipeline/replace_end.sh "Exported Media/epale-adblock-final"
DIR="${1:-Exported Media/epale-adblock-final}"
for f in "$DIR"/*.mp4; do
  case "$f" in *-horizontal.mp4) e=Projects/epale-adblock/card/end-h/renders/end.mp4;; *) e=Projects/epale-adblock/card/end-v/renders/end.mp4;; esac
  d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f"); t=$(python3 -I -c "print(round($d-2.6,3))")
  tmp="${f%.mp4}.tmp.mp4"
  ffmpeg -hide_banner -loglevel error -y -i "$f" -i "$e" -filter_complex "[1:v]setpts=PTS+$t/TB[o];[0:v][o]overlay=enable='gte(t,$t)':eof_action=pass,format=yuv420p" -map 0:a -c:a copy -c:v libx264 -preset medium -crf 17 -movflags +faststart "$tmp" && mv "$tmp" "$f" && echo "end swapped: $(basename "$f") at ${t}s"
done
