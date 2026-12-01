"""Stage: the B-roll library - every shot cut out, described, and searchable.

Shot boundaries come from the teardown's measured cuts (visual.json) for the
creator's videos, and from ffmpeg's scene detector for the user's own clips
(inbox_broll/) and the Instagram export. From the creator's catalogue only shots
without a big face are kept (talking-head shots are A-roll); from the user's own
clips every shot is kept. Each clip gets a keyframe and automatic descriptors
(dark/bright, warm/cool, vertical/horizontal). Semantic tags ("water", "phone",
"sunrise") come from Claude reading library/broll/tag_sheets/*.jpg and writing
library/broll/tags.json, or from Storyblocks titles - search treats them the same.
"""
import re
import subprocess

import cv2
import numpy as np

from .common import LIB, duration, faces, for_each, item_path, jload, jsave, run, videos

B = LIB / "broll"
CLIPS = B / "clips"
INDEX = B / "index.json"
MIN_SHOT, MAX_SHOT = 0.8, 12.0


def scene_cuts(path, thr=0.3):
    """Cut times from ffmpeg's scene score - for footage the teardown never measured."""
    err = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(path), "-vf", f"select='gt(scene,{thr})',showinfo",
                          "-an", "-f", "null", "-"], capture_output=True, text=True).stderr
    return [float(m) for m in re.findall(r"pts_time:([\d.]+)", err)]


def cuts_for(i):
    vj = jload(item_path(i).with_suffix(".visual.json"))
    return vj["cuts"] if vj and "cuts" in vj else scene_cuts(item_path(i))


def frame_at(path, t):
    cap = cv2.VideoCapture(str(path))
    cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
    ok, f = cap.read()
    cap.release()
    return f if ok else None


def face_share(f):
    return max((w * h for _, _, w, h in faces(f)), default=0) / (f.shape[0] * f.shape[1])


def descriptors(f):
    g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)
    luma = g.mean()
    b, _, r = (f[..., k].mean() for k in range(3))
    return ["dark" if luma < 70 else "bright" if luma > 160 else "mid",
            "warm" if r - b > 12 else "cool" if b - r > 12 else "neutral",
            "vertical" if f.shape[0] > f.shape[1] else "horizontal"]


def _one(i):
    src = item_path(i)
    CLIPS.mkdir(parents=True, exist_ok=True)
    (B / "keyframes").mkdir(parents=True, exist_ok=True)
    index = jload(INDEX, [])
    have = {c["id"] for c in index}
    edges = [0.0] + cuts_for(i) + [duration(src)]
    own = i["platform"] == "own"
    for n, (a, b) in enumerate(zip(edges, edges[1:])):
        if b - a < MIN_SHOT:
            continue
        cid = f'{i["platform"]}_{i["id"]}_{n:03d}'
        if cid in have:
            continue
        f = frame_at(src, (a + b) / 2)
        if f is None:
            continue
        face = face_share(f)
        if not own and face > 0.04:
            continue  # talking head = A-roll
        dur = min(b - a - 0.1, MAX_SHOT)
        run(["ffmpeg", "-y", "-v", "error", "-ss", f"{a + 0.05:.3f}", "-i", src, "-t", f"{dur:.3f}",
             "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
             CLIPS / f"{cid}.mp4"])
        cv2.imwrite(str(B / "keyframes" / f"{cid}.jpg"), cv2.resize(f, (320, int(320 * f.shape[0] / f.shape[1]))))
        index.append(dict(id=cid, file=f"clips/{cid}.mp4", source=f'{i["platform"]}_{i["id"]}',
                          owner="own" if own else "creator", start=round(a, 3), dur=round(dur, 3),
                          face=round(face, 4), auto=descriptors(f), tags=[]))
    jsave(INDEX, index)


def tag_sheets(per=20):
    """Numbered keyframe grids for Claude to tag in bulk; the number->clip map sits beside each."""
    index = jload(INDEX, [])
    tags = jload(B / "tags.json", {})
    todo = [c for c in index if c["id"] not in tags and (B / "keyframes" / f'{c["id"]}.jpg').exists()]
    d = B / "tag_sheets"
    d.mkdir(parents=True, exist_ok=True)
    for k in range(0, len(todo), per):
        chunk, tiles = todo[k:k + per], []
        for n, c in enumerate(chunk):
            im = cv2.resize(cv2.imread(str(B / "keyframes" / f'{c["id"]}.jpg')), (200, 300))
            for col, w in (((0, 0, 0), 6), ((255, 255, 255), 2)):
                cv2.putText(im, str(n), (8, 36), cv2.FONT_HERSHEY_SIMPLEX, 1.2, col, w)
            tiles.append(im)
        while len(tiles) % 5:
            tiles.append(np.zeros_like(tiles[0]))
        name = f"sheet_{k // per:04d}"
        cv2.imwrite(str(d / f"{name}.jpg"), np.vstack([np.hstack(tiles[r:r + 5]) for r in range(0, len(tiles), 5)]))
        jsave(d / f"{name}.json", {str(n): c["id"] for n, c in enumerate(chunk)})
    print(f"[broll] {len(index)} clips, {len(todo)} untagged -> {d}", flush=True)


def search(query, n=10, owner=None):
    """Rank clips by overlap between the query words and tags + auto descriptors; own footage wins ties."""
    words = {w.strip(",.").lower() for w in query.split() if len(w) > 2}
    tags = jload(B / "tags.json", {})
    scored = []
    for c in jload(INDEX, []):
        if owner and c["owner"] != owner:
            continue
        t = {x.lower() for x in tags.get(c["id"], []) + c.get("tags", [])}
        score = 3 * len(words & t) + len(words & {x.lower() for x in c.get("auto", [])})
        if score:
            scored.append((score, c["owner"] == "own", c))
    return [c for _, _, c in sorted(scored, key=lambda x: (-x[0], not x[1]))[:n]]


def main():
    for_each("broll", videos(), _one)
    tag_sheets()
