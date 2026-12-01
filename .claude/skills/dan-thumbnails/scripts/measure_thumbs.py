"""Measure Dan's processed thumbnails: face box, left/right luminance, contrast, palette, saturation.

Run with the editor venv (has cv2):
  ~/.ai-video-editor/venv/bin/python measure_thumbs.py "<PROCESSED THUMBNAILS dir>" out.json
Measures every PNG (or JPG when no PNG twin) in the folder and in NEW THUMBNAILS/. Numbers are on a
1920x1080 normalised canvas; positions are fractions of width/height.
"""
import json, sys
from pathlib import Path
import cv2, numpy as np

root = Path(sys.argv[1]); out = Path(sys.argv[2])
YUNET = Path.home() / ".ai-video-editor" / "models" / "yunet.onnx"   # OpenCV 5 has no Haar cascades
det = cv2.FaceDetectorYN.create(str(YUNET), "", (1920, 1080), 0.6)


def files():
    for d in (root, root / "NEW THUMBNAILS"):
        seen = set()
        for p in sorted(d.iterdir()):
            if p.suffix.lower() not in (".png", ".jpg", ".jpeg"):
                continue
            stem = p.stem.strip(". ")
            if stem in seen:
                continue
            twin = p.with_suffix(".png")
            if p.suffix.lower() != ".png" and twin.exists():
                continue
            seen.add(stem)
            yield p


def palette(img, k=5):
    z = img.reshape(-1, 3).astype(np.float32)[::7]
    _, lab, cen = cv2.kmeans(z, k, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 1), 3,
                             cv2.KMEANS_PP_CENTERS)
    share = np.bincount(lab.ravel(), minlength=k) / len(lab)
    o = np.argsort(-share)
    return [{"hex": "#%02X%02X%02X" % tuple(int(c) for c in cen[i][::-1]), "share": round(float(share[i]), 3)} for i in o]


rows = []
for p in files():
    img = cv2.imread(str(p))
    if img is None:
        continue
    img = cv2.resize(img, (1920, 1080), interpolation=cv2.INTER_AREA)
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    _, found = det.detect(img)
    fs = [tuple(int(v) for v in f[:4]) for f in (found if found is not None else [])]
    face = max(fs, key=lambda b: b[2] * b[3]) if fs else None
    thirds = [g[:, i * 640:(i + 1) * 640] for i in range(3)]
    # bright near-white or gold pixels = text candidates in the left 55 %
    left = img[:, :1056]
    lh = hsv[:, :1056]
    white = (lh[..., 2] > 225) & (lh[..., 1] < 40)
    gold = (lh[..., 0] >= 12) & (lh[..., 0] <= 30) & (lh[..., 1] > 120) & (lh[..., 2] > 150)
    ys, xs = np.where(white | gold)
    textbox = None
    if len(xs) > 500:
        x0, x1 = np.percentile(xs, [2, 98]); y0, y1 = np.percentile(ys, [2, 98])
        textbox = [round(x0 / 1920, 3), round(y0 / 1080, 3), round(x1 / 1920, 3), round(y1 / 1080, 3)]
    rows.append({
        "file": str(p.relative_to(root)),
        "face": None if face is None else {
            "cx": round((face[0] + face[2] / 2) / 1920, 3), "cy": round((face[1] + face[3] / 2) / 1080, 3),
            "h_frac": round(face[3] / 1080, 3), "area_pct": round(100 * face[2] * face[3] / (1920 * 1080), 1)},
        "lum_thirds": [round(float(t.mean()), 1) for t in thirds],
        "contrast_rms": round(float(g.std()), 1),
        "saturation_mean": round(float(hsv[..., 1].mean()), 1),
        "white_text_px_pct": round(100 * white.mean() * 1056 / 1920, 2),
        "gold_px_pct": round(100 * gold.mean() * 1056 / 1920, 2),
        "text_box_left55": textbox,
        "palette": palette(img),
    })
out.write_text(json.dumps(rows, indent=1))
print(len(rows), "measured ->", out)
