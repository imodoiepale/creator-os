#!/usr/bin/env bash
# DepthMe video bundle (dm-hook-captions): the template folder + base vars.json, the voice from the tts job.
#   in/voice.wav, in/words.json  <- the tts job's outputs (R2)
#   -> out/video.mp4 (H.264 high@4.2, 14 Mb/s cap), out/thumb.jpg, out/qa.json
# Runs in the job folder; env from the worker: DAN_VENC, DAN_TOOLS, DAN_ASSETS (see deploy/runpod/handler.py).
set -euo pipefail
T="${TEMPLATE:-dm-hook-captions}"
HF="${HYPERFRAMES_VERSION:-0.9.72}"           # the version the DepthMe templates pin (their package.json)
mkdir -p out "$T/assets/audio"

echo "::stage vars"
cp in/voice.wav "$T/assets/audio/voice.wav"
MUSIC="${MUSIC:-}"                             # a licensed bed from /assets/depthme/music, else the template's sample pad
if [[ -n "$MUSIC" && -f "$DAN_ASSETS/depthme/music/$MUSIC" ]]; then cp "$DAN_ASSETS/depthme/music/$MUSIC" "$T/assets/audio/bed.wav"; BED=assets/audio/bed.wav; else BED=; fi
python3 - "$T" "$BED" <<'PY'
import json, re, subprocess, sys
t, bed = sys.argv[1], sys.argv[2]
v = json.load(open("vars.json")); words = json.load(open("in/words.json"))
voice_len = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", "in/voice.wav"],
                                 capture_output=True, text=True).stdout)
last = max([w["e"] for w in words] + [voice_len - 0.15])
v.update(voice="assets/audio/voice.wav", words=json.dumps(words, separators=(",", ":")))
if bed: v["music"] = bed
v.setdefault("ctaAt", round(last + 0.45, 2))          # the CTA lands right after the last word (voice starts at 0.15 s)
total = round(max(v["ctaAt"] + 2.4, last + 1.5), 2)
json.dump(v, open(f"{t}/vars.json", "w"), ensure_ascii=False)
p = f"{t}/index.html"; s = open(p).read()
d0 = re.search(r'data-composition-id="main"[^>]*data-duration="([\d.]+)"', s).group(1)
s = s.replace(f'data-duration="{d0}"', f'data-duration="{total}"')   # root, every layer and the bed share the film length
open(p, "w").write(s)
print(f"voice {voice_len:.2f} s, {len(words)} words, CTA at {v['ctaAt']} s, film {total} s")
PY

echo "::stage hyperframes"
GPU=(); [[ "${DAN_VENC:-libx264}" == h264_nvenc ]] && GPU=(--gpu)
npx --yes "hyperframes@$HF" render "$T" --variables-file "$T/vars.json" --quality delivery ${GPU[@]+"${GPU[@]}"} --output out/raw.mp4

echo "::stage final encode"
ffmpeg -v error -y -i out/raw.mp4 $(python3 "$DAN_TOOLS/venc.py" args final --fps 30) -c:a aac -b:a 192k -ar 48000 -movflags +faststart out/video.mp4
rm -f out/raw.mp4

echo "::stage thumb+qa"
ffmpeg -v error -y -ss 0.5 -i out/video.mp4 -frames:v 1 -q:v 3 out/thumb.jpg
ffprobe -v error -show_entries stream=codec_type,codec_name,level,width,height,r_frame_rate,pix_fmt,bit_rate -show_entries format=duration,bit_rate -of json out/video.mp4 > out/probe.json
python3 - <<'PY'
import json
p = json.load(open("out/probe.json")); v = next(s for s in p["streams"] if s["codec_type"] == "video")
a = [s for s in p["streams"] if s["codec_type"] == "audio"]
mbps = int(v.get("bit_rate") or p["format"]["bit_rate"]) / 1e6
checks = {"h264": v["codec_name"] == "h264", "1080x1920": (v["width"], v["height"]) == (1080, 1920), "30fps": v["r_frame_rate"] == "30/1",
          "yuv420p": v["pix_fmt"] == "yuv420p", "level<=4.2": int(v.get("level", 99)) <= 42, "bitrate<=14M(+vbv)": mbps <= 15.4, "audio": bool(a)}
json.dump({"pass": all(checks.values()), "ok": all(checks.values()), "checks": checks, "duration_s": float(p["format"]["duration"]),
           "mbps": round(mbps, 2)}, open("out/qa.json", "w"), indent=1)
print("qa", "PASS" if all(checks.values()) else "FAIL", {k: x for k, x in checks.items() if not x})
PY
rm -f out/probe.json
