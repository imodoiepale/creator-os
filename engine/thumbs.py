"""Stage 6: thumbnail anatomy - palette, brightness, contrast, saturation, face
size and position - plus winner/rest montages Claude reads to write the
thumbnail rules (text, expression, composition) that pixels alone can't name.
"""
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from .common import LIB, RAW, ROOT, faces, for_each, item_path, jload, jsave, listed, workdir
from .stats import mark_scaled, rows as stat_rows



THUMBS = RAW / "thumbs"


def fetch_thumbs(its):
    """Every YouTube thumbnail + full info JSON (upload date, likes, tags - the flat listing has
    no dates) in one yt-dlp call, no video download; cached on disk."""
    THUMBS.mkdir(parents=True, exist_ok=True)
    todo = [i["url"] for i in its if i["platform"] == "youtube" and i.get("url")
            and not (THUMBS / f'{i["id"]}.jpg').exists()]
    if not todo:
        return
    lst = THUMBS / "_urls.txt"
    lst.write_text("\n".join(todo), encoding="utf-8")
    subprocess.run([sys.executable, "-m", "yt_dlp", "-a", str(lst), "--skip-download", "--write-thumbnail", "--write-info-json",
                    "--convert-thumbnails", "jpg", "-o", str(THUMBS / "%(id)s.%(ext)s"),
                    "--ignore-errors", "--sleep-requests", "1"])


def thumb_source(i):
    """YouTube ships a real thumbnail; for Instagram the cover is the first frame."""
    t = THUMBS / f'{i["id"]}.jpg'
    if t.exists():
        return t
    if not i.get("path"):
        raise ValueError("no thumbnail and no downloaded video")
    out = workdir(i) / "cover.jpg"
    if not out.exists():
        cap = cv2.VideoCapture(str(item_path(i)))
        ok, f = cap.read()
        cap.release()
        if not ok:
            raise ValueError("cannot read first frame")
        cv2.imwrite(str(out), f)
    return out


def measure(path):
    img = cv2.imread(str(path))
    if img is None:
        raise ValueError(f"unreadable image {path}")
    h, w = img.shape[:2]
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    found = faces(img)
    big = max(found, key=lambda f: f[2] * f[3]) if found else None
    pal = Image.open(path).convert("RGB").resize((160, 160)).quantize(5).convert("RGB")
    colors = sorted(pal.getcolors(), reverse=True)
    edges = cv2.Canny(g, 100, 200)
    return dict(
        w=w, h=h, brightness=round(float(g.mean()), 1), contrast=round(float(g.std()), 1),
        saturation=round(float(hsv[..., 1].mean()), 1),
        palette=["#%02x%02x%02x" % c for _, c in colors],
        faces=len(found),
        face_area=round(float(big[2] * big[3]) / (w * h), 4) if big is not None else 0.0,
        face_cx=round(float(big[0] + big[2] / 2) / w, 3) if big is not None else None,
        face_cy=round(float(big[1] + big[3] / 2) / h, 3) if big is not None else None,
        # edge density in the top and bottom thirds: a cheap proxy for where big text sits
        busy_top=round(float(edges[: h // 3].mean()) / 255, 4),
        busy_bottom=round(float(edges[2 * h // 3:].mean()) / 255, 4))


def _one(i):
    src = thumb_source(i)
    m = measure(src)
    m["source"] = src.relative_to(ROOT).as_posix() if ROOT in src.parents else src.as_posix()
    jsave(workdir(i) / "thumb.json", m)


def montage(paths, out, cols=6, w=220):
    tiles = []
    for p in paths:
        im = cv2.imread(str(p))
        if im is not None:
            tiles.append(cv2.resize(im, (w, int(w * 16 / 9)) if im.shape[0] > im.shape[1] else (w, int(w * 9 / 16))))
    if not tiles:
        return
    h = max(t.shape[0] for t in tiles)
    tiles = [cv2.copyMakeBorder(t, 0, h - t.shape[0], 0, 0, cv2.BORDER_CONSTANT) for t in tiles]
    while len(tiles) % cols:
        tiles.append(np.zeros_like(tiles[0]))
    cv2.imwrite(str(out), np.vstack([np.hstack(tiles[k:k + cols]) for k in range(0, len(tiles), cols)]))


def montages(its, scaled_keys):
    """Winners vs the rest, per format, plus each group's median measurements."""
    d = LIB / "thumbnails"
    d.mkdir(parents=True, exist_ok=True)
    summary = {}
    for kind in sorted({i["kind"] for i in its}):
        group = [i for i in its if i["kind"] == kind and (workdir(i) / "thumb.json").exists()]
        for label, members in (("winners", [i for i in group if (i["platform"], i["id"]) in scaled_keys]),
                               ("rest", [i for i in group if (i["platform"], i["id"]) not in scaled_keys])):
            ms = [jload(workdir(i) / "thumb.json") for i in members]
            if not ms:
                continue
            montage([ROOT / m["source"] for m in ms][:36], d / f"{kind}_{label}.jpg")
            summary[f"{kind}_{label}"] = {k: round(float(np.median([m[k] for m in ms if m.get(k) is not None])), 3)
                                          for k in ("brightness", "contrast", "saturation", "faces", "face_area",
                                                    "busy_top", "busy_bottom")
                                          if any(m.get(k) is not None for m in ms)} | {"n": len(ms)}
    jsave(d / "summary.json", summary)


def make(video, text, out=None):
    """A thumbnail from a finished render: the sharpest frame with the biggest face, cropped to
    the video's aspect, graded up, 2-4 bold words placed away from the face.

    ponytail: defaults (Impact, white with black stroke, +15% contrast, +25% saturation) stand
    in until STYLE_BIBLE.md's thumbnail spec exists; edit THUMB below to match it."""
    from PIL import ImageDraw, ImageEnhance, ImageFont
    cap = cv2.VideoCapture(str(video))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    best, best_score, k = None, -1, 0
    while cap.grab():
        if k % max(1, int(fps / 2)) == 0:
            ok, f = cap.retrieve()
            if ok:
                g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)
                fs = faces(f)
                area = max((w * h for _, _, w, h in fs), default=0) / (f.shape[0] * f.shape[1])
                score = cv2.Laplacian(g, cv2.CV_64F).var() * (1 + 8 * area)
                if score > best_score:
                    best, best_score, face = f, score, max(fs, key=lambda b: b[2] * b[3]) if fs else None
        k += 1
    cap.release()
    if best is None:
        raise SystemExit(f"cannot read {video}")
    h, w = best.shape[:2]
    tw, th = (1080, 1920) if h > w else (1280, 720)
    scale = max(tw / w, th / h)
    img = cv2.resize(best, (round(w * scale), round(h * scale)))
    cx = (face[0] + face[2] / 2) * scale if face is not None else img.shape[1] / 2
    x0 = int(min(max(cx - tw / 2, 0), img.shape[1] - tw))
    y0 = (img.shape[0] - th) // 2
    im = Image.fromarray(cv2.cvtColor(img[y0:y0 + th, x0:x0 + tw], cv2.COLOR_BGR2RGB))
    im = ImageEnhance.Saturation(ImageEnhance.Contrast(im).enhance(THUMB["contrast"])).enhance(THUMB["saturation"])
    words = text.upper() if THUMB["uppercase"] else text
    d = ImageDraw.Draw(im)
    size = int(th * 0.16)
    while size > 20:
        font = ImageFont.truetype(THUMB["font"], size)
        if d.textlength(words, font=font) <= tw * 0.9:
            break
        size -= 4
    face_top = face is not None and (face[1] + face[3] / 2) * scale - y0 < th * 0.45
    y = th - size * 1.6 if face_top else th * 0.06
    d.text(((tw - d.textlength(words, font=font)) / 2, y), words, font=font, fill=THUMB["fill"],
           stroke_width=max(4, size // 12), stroke_fill=THUMB["stroke"])
    out = Path(out) if out else Path(video).with_name("thumbnail.jpg")
    im.save(out, quality=92)
    print(f"[thumbnail] {out}")
    return out


THUMB = dict(font="C:/Windows/Fonts/impact.ttf", uppercase=True, fill="#FFFFFF", stroke="#000000",
             contrast=1.15, saturation=1.25)


def main():
    its = list({(i["platform"], i["id"]): i for i in listed() if i["platform"] != "own"}.values())
    fetch_thumbs(its)
    for_each("thumbs", its, _one)
    rs = stat_rows()
    mark_scaled(rs)
    montages(its, {(r["platform"], r["id"]) for r in rs if r.get("scaled")})
    print(f"[thumbs] {len(its)} posts -> library/thumbnails/ (montages + summary.json)")
