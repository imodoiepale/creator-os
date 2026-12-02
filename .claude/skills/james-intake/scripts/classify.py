#!/usr/bin/env python3
"""Tell James' camera takes from his screen recordings.

    python3 classify.py FILE [FILE ...] [--out role.json] [--role-hint camera|screen]
                                                 -> one JSON object (a list for several files)

Each object: {"path", "role": "camera" | "screen" | "unknown", "confidence": 0-1, "reasons": [...],
"probe": {...}}. Order of evidence:
  1. Drive inbox it came from (pass --role-hint camera|screen to override everything).
  2. File name hints (WIN_, IMG_, PXL_, VID_, cam, face -> camera; Screen Recording, Screen_Recording,
     screenrec, ScreenRecorder, record, capture, scr -> screen).
  3. Picture: a face found by OpenCV in sampled frames -> camera; large flat UI areas, display-native
     sizes (2560x1600, 1170x2532, 1080x2340 ...) and no face -> screen.
Needs ffmpeg/ffprobe; OpenCV is optional (without it step 3 uses the flat-area test only).
"""
import json
import re
import subprocess
import sys
from pathlib import Path

CAM_NAME = re.compile(r"(^|[_\-\s])(WIN|IMG|PXL|VID|MVI|DSC|GOPR|GH\d|cam|camera|face|selfie|talk|webcam)([_\-\s\d]|$)", re.I)
SCR_NAME = re.compile(r"(screen[\s_\-]?(recording|rec|recorder|capture|cast)?|screenrec|scr[_\-\s]|record(ing)?|capture|obs[_\-\s]|loom|desktop)", re.I)
DISPLAY_SIZES = {(2560, 1600), (2880, 1800), (3024, 1964), (3456, 2234), (1440, 900), (1680, 1050), (2560, 1440), (3840, 2160),
                 (1366, 768), (1536, 864), (1170, 2532), (1179, 2556), (1290, 2796), (1284, 2778), (1080, 2340), (1080, 2400),
                 (1440, 3200), (1080, 2408), (720, 1600), (1440, 3088), (1260, 2800)}


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                          "format=duration:format_tags=creation_time,com.apple.quicktime.creationdate:stream=codec_type,width,height,r_frame_rate,avg_frame_rate",
                          "-of", "json", str(path)], capture_output=True, text=True, check=True)
    j = json.loads(out.stdout)
    v = next((s for s in j.get("streams", []) if s.get("codec_type") == "video"), {})
    a = [s for s in j.get("streams", []) if s.get("codec_type") == "audio"]
    tags = j.get("format", {}).get("tags", {}) or {}
    return {"duration": float(j.get("format", {}).get("duration") or 0), "width": v.get("width"), "height": v.get("height"),
            "fps": v.get("avg_frame_rate") or v.get("r_frame_rate"), "has_audio_stream": bool(a),
            "creation_time": tags.get("com.apple.quicktime.creationdate") or tags.get("creation_time")}


def frames(path, dur, n=6, width=480):
    """n grey frames spread over the clip, as numpy arrays (None if numpy is missing)."""
    try:
        import numpy as np
    except ImportError:
        return []
    out = []
    for i in range(n):
        t = dur * (i + 0.5) / n
        r = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.2f}", "-i", str(path), "-frames:v", "1",
                            "-vf", f"scale={width}:-2,format=gray", "-f", "rawvideo", "-"], capture_output=True)
        if not r.stdout:
            continue
        h = len(r.stdout) // width
        out.append(np.frombuffer(r.stdout[: h * width], dtype=np.uint8).reshape(h, width))
    return out


def faces(imgs):
    try:
        import cv2
    except ImportError:
        return None
    import os
    hits = 0
    if hasattr(cv2, "CascadeClassifier"):  # OpenCV 4
        casc = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
        for g in imgs:
            f = casc.detectMultiScale(g, scaleFactor=1.1, minNeighbors=6, minSize=(max(24, g.shape[1] // 14),) * 2)
            hits += len(f) > 0
        return hits
    # OpenCV 5 dropped Haar cascades: use YuNet when its model is on disk (the worker image has one)
    model = next((p for p in [os.environ.get("YUNET_ONNX", ""), os.path.expanduser("~/.ai-video-editor/models/yunet.onnx"),
                              "/assets/models/yunet.onnx"] if p and os.path.exists(p)), None)
    if not model or not hasattr(cv2, "FaceDetectorYN"):
        return None
    for g in imgs:
        bgr = cv2.cvtColor(g, cv2.COLOR_GRAY2BGR)
        det = cv2.FaceDetectorYN.create(model, "", (bgr.shape[1], bgr.shape[0]), 0.7)
        _, f = det.detect(bgr)
        hits += f is not None and len(f) > 0
    return hits


def flatness(imgs):
    """Share of 8x8 blocks with almost no texture: UI is flat, camera footage has sensor noise everywhere."""
    import numpy as np
    vals = []
    for g in imgs:
        h, w = (g.shape[0] // 8) * 8, (g.shape[1] // 8) * 8
        b = g[:h, :w].astype(np.float32).reshape(h // 8, 8, w // 8, 8).std(axis=(1, 3))
        vals.append(float((b < 0.6).mean()))
    return sum(vals) / len(vals) if vals else 0.0


def classify(path, role_hint=None):
    path = Path(path)
    p = probe(path)
    reasons, cam, scr = [], 0.0, 0.0
    if role_hint in ("camera", "screen"):
        return {"path": str(path), "role": role_hint, "confidence": 1.0, "reasons": ["inbox"], "probe": p}
    name = path.stem
    if SCR_NAME.search(name):
        scr += 0.5; reasons.append("name says screen")
    elif CAM_NAME.search(name):
        cam += 0.4; reasons.append("name says camera")
    if p["width"] and (p["width"], p["height"]) in DISPLAY_SIZES:
        scr += 0.25; reasons.append(f"display-native size {p['width']}x{p['height']}")
    imgs = frames(path, p["duration"]) if p["duration"] > 0 else []
    if imgs:
        fl = flatness(imgs)
        nf = faces(imgs)
        if nf is not None:
            if nf >= max(2, len(imgs) // 2):
                cam += 0.6; reasons.append(f"face in {nf}/{len(imgs)} frames")
            elif nf == 0:
                scr += 0.2; reasons.append("no face")
        if fl > 0.35:
            scr += 0.5; reasons.append(f"flat UI areas {fl:.0%}")
        elif fl < 0.08:
            cam += 0.2; reasons.append(f"textured everywhere ({fl:.0%} flat)")
    role = "camera" if cam > scr else "screen" if scr > cam else "unknown"
    conf = round(min(1.0, abs(cam - scr)), 2)
    if conf < 0.3:
        role = "unknown"
    return {"path": str(path), "role": role, "confidence": conf, "reasons": reasons, "probe": p}


if __name__ == "__main__":
    args = sys.argv[1:]
    hint = None
    out = None
    if "--role-hint" in args:
        i = args.index("--role-hint"); hint = args[i + 1]; del args[i:i + 2]
    if "--out" in args:
        i = args.index("--out"); out = args[i + 1]; del args[i:i + 2]
    if not args:
        sys.exit(__doc__)
    res = [classify(a, hint) for a in args]
    txt = json.dumps(res if len(res) > 1 else res[0], indent=2)
    if out:
        Path(out).write_text(txt)
    print(txt)
