"""UGC refresh: a creator's video -> a clean, slightly regraded copy ready for the swipe app.

- every container/stream tag, chapter and creation date is dropped (-map_metadata -1, bitexact)
- a small grade seeded by the source id, so each file differs but re-runs give the same output:
  brightness +0.02..+0.05, contrast 1.02..1.06, saturation 1.03..1.10, a 1-2 % zoom-crop
- re-encoded H.264 + AAC, faststart, same size as the input
Run `python ugc.py` for the self-check.
"""
from __future__ import annotations

import hashlib
import json
import random
import subprocess


def grade(seed: str) -> dict:
    r = random.Random(int(hashlib.sha256(seed.encode()).hexdigest()[:16], 16))
    return {"brightness": round(r.uniform(0.02, 0.05), 3), "contrast": round(r.uniform(1.02, 1.06), 3),
            "saturation": round(r.uniform(1.03, 1.10), 3), "zoom": round(r.uniform(1.01, 1.02), 3)}


def vf(g: dict) -> str:
    z = g["zoom"]
    return (f"crop=trunc(iw/{z}/2)*2:trunc(ih/{z}/2)*2,scale=trunc(iw*{z}/2)*2:trunc(ih*{z}/2)*2,"
            f"eq=brightness={g['brightness']}:contrast={g['contrast']}:saturation={g['saturation']},setsar=1")


def cmd(src: str, dst: str, g: dict) -> list[str]:
    return ["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-map", "0:v:0", "-map", "0:a:0?",
            "-map_metadata", "-1", "-map_chapters", "-1", "-vf", vf(g),
            "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "160k", "-fflags", "+bitexact", "-flags:v", "+bitexact", "-flags:a", "+bitexact",
            "-metadata", "creation_time=", "-movflags", "+faststart", dst]


def probe(path: str) -> dict:
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                        "stream=width,height:format=duration", "-of", "json", path],
                       capture_output=True, text=True, check=True)
    d = json.loads(r.stdout)
    s = d["streams"][0]
    return {"w": int(s["width"]), "h": int(s["height"]), "duration_s": float(d["format"].get("duration") or 0)}


def refresh(src: str, dst: str, thumb: str, seed: str) -> dict:
    g = grade(seed)
    subprocess.run(cmd(src, dst, g), check=True, capture_output=True, timeout=3600)
    info = probe(dst)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", str(min(1.0, info["duration_s"] / 2)), "-i", dst,
                    "-frames:v", "1", "-q:v", "3", thumb], check=True, capture_output=True, timeout=120)
    return {**info, "grade": g, "format": "16x9" if info["w"] > info["h"] else "9x16"}


if __name__ == "__main__":   # self-check: deterministic, bounded, and always differs between sources
    a, b = grade("source-a"), grade("source-b")
    assert a == grade("source-a") and a != b
    for g in (a, b):
        assert 0.02 <= g["brightness"] <= 0.05 and 1.03 <= g["saturation"] <= 1.10 and 1.01 <= g["zoom"] <= 1.02
    c = cmd("in.mp4", "out.mp4", a)
    assert "-map_metadata" in c and c[c.index("-map_metadata") + 1] == "-1" and "eq=brightness" in vf(a)
    print("ugc ok", a)
