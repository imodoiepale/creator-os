"""Dan thumbnail generator flow (wraps the approved builder in PROCESSED THUMBNAILS/_studio).

  frames <video> [--n 6] [--tag name]          best frames (sharp, big frontal face) -> _studio/_frames/<tag>_<t>s.png
                                                + a contact sheet; prints the paths with face size/position
  spec <frame> "<WHITE LINE>|<GOLD LINE.>" [--sub "SUBLINE."] [--bg plate.png] [--tag name] [--close]
                                                writes _studio/specs/<tag>.json in the bible's layout
  build <spec.json>...                          runs the builder (studio venv) -> PNG + JPG in _drafts/
  sheet <png>... --out cmp.png                  side-by-side + 320 px phone test of variations

Run with the editor venv: ~/.ai-video-editor/venv/bin/python thumb.py ...
Higgsfield only makes the background plate / concept element (--bg); Dan is always the real cut-out.
"""
import json, subprocess, sys
from pathlib import Path

STUDIO = Path.home() / "Documents/DAN FREE MIND HUB/PROCESSED THUMBNAILS/_studio"
YUNET = Path.home() / ".ai-video-editor/models/yunet.onnx"


def opt(args, name, default=None):
    return args[args.index(name) + 1] if name in args else default


def frames(video, n=6, tag=None):
    import cv2
    from PIL import Image
    tag = tag or Path(video).stem.split()[0].lower()
    cap = cv2.VideoCapture(str(video))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    det, cands = None, []
    step = max(1, int(fps * 2))            # one look every 2 s
    for k in range(0, total, step):
        cap.set(cv2.CAP_PROP_POS_FRAMES, k)
        ok, f = cap.read()
        if not ok:
            continue
        sm = cv2.resize(f, (1280, round(1280 * f.shape[0] / f.shape[1])))   # detect small, save full size
        h, w = sm.shape[:2]
        if det is None:
            det = cv2.FaceDetectorYN.create(str(YUNET), "", (w, h), 0.7)
        _, found = det.detect(sm)
        if found is None:
            continue
        x, y, fw, fh = max(found, key=lambda b: b[2] * b[3])[:4]
        if x < 0.03 * w or x + fw > 0.97 * w:       # half face at an edge: never
            continue
        crop = sm[max(0, int(y)):int(y + fh), max(0, int(x)):int(x + fw)]
        if crop.size == 0:
            continue
        sharp = cv2.Laplacian(cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY), cv2.CV_64F).var()
        cands.append((sharp * (fh / h) ** 1.5, k / fps, f, fh / h, (x + fw / 2) / w))
    cap.release()
    cands.sort(key=lambda c: -c[0])
    picked = []
    for c in cands:                                  # spread picks at least 20 s apart
        if all(abs(c[1] - p[1]) > 20 for p in picked):
            picked.append(c)
        if len(picked) == n:
            break
    out = STUDIO / "_frames"
    thumbs = []
    for _, t, f, fh, cx in picked:
        p = out / f"{tag}_{t:.0f}s.png"
        cv2.imwrite(str(p), f)
        print(f"{p}  face_h={fh:.2f}H  face_cx={cx:.2f}W")
        thumbs.append(Image.open(p).convert("RGB").resize((480, 270)))
    if thumbs:
        sheet = Image.new("RGB", (480 * 3, 270 * ((len(thumbs) + 2) // 3)))
        for i, im in enumerate(thumbs):
            sheet.paste(im, ((i % 3) * 480, (i // 3) * 270))
        sp = STUDIO / "_drafts" / f"{tag}_frames.jpg"
        sheet.save(sp, quality=85)
        print("sheet", sp)


def spec(frame, headline, sub=None, bg=None, tag=None, close=False):
    lines = [s.strip() for s in headline.split("|") if s.strip()]
    if not 1 <= len(lines) <= 4 or len(" ".join(lines).split()) > 6:
        raise SystemExit("headline: 1-4 lines, at most 6 words (bible: 2-5 words + optional subline)")
    words = len(" ".join(lines).split()) + (len(sub.split()) if sub else 0)
    if words > 9:
        raise SystemExit(f"{words} words on the thumbnail; the bible caps it at 9")
    tag = tag or Path(frame).stem
    hl = [{"text": t.upper(), "color": "white", "scale": 0.78} for t in lines]
    hl[-1].update(color="gold", scale=1.0)            # key line = last, gold, biggest
    s = {
        "base": str(Path(frame).resolve()),
        "out": f"_drafts/{tag}.png",
        "headline": hl,
        "rule": False,
        "keep_main": True,
        "exclude": [],
        "background": {"mode": "image", "path": str(Path(bg).resolve()), "blur": 0,
                       "cinematic": {"exposure": -0.15, "contrast": 0.25, "teal": 0.04, "gold": 0.05, "bloom": 0.06}}
        if bg else {"mode": "keep", "blur": 28},
        # close-up: face 0.30-0.37 H at x ~0.67; scene: full body, face ~0.15 H
        "subject": {"height": 1.08 if close else 0.92, "right_margin": 0.03, "dx": 0, "dy": 0,
                    "rim_glow": [{"radius": 3, "strength": .5}, {"radius": 10, "strength": .32}, {"radius": 28, "strength": .2}],
                    "edge_smooth": 1.5},
        "gradient_strength": 0.85,
        "grade": {"warmth": 0.08, "contrast": 1.06, "saturation": 1.1, "vignette": 0.3},
    }
    if sub:
        s["subline"] = {"text": sub.upper(), "color": "white", "scale": 0.42}
    p = STUDIO / "specs" / f"{tag}.json"
    p.write_text(json.dumps(s, indent=1))
    print(p)


def build(specs):
    for sp in specs:
        subprocess.run([str(STUDIO / ".venv/bin/python"), "thumbnail_builder.py", str(Path(sp).resolve())],
                       cwd=STUDIO, check=True)


def sheet(pngs, out):
    from PIL import Image
    ims = [Image.open(p).convert("RGB") for p in pngs]
    big = Image.new("RGB", (960 * len(ims), 540 + 200), (20, 20, 20))
    for i, im in enumerate(ims):
        big.paste(im.resize((960, 540)), (960 * i, 0))
        big.paste(im.resize((320, 180)), (960 * i + 320, 550))   # phone-feed size
    big.save(out, quality=88)
    print(out)


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a:
        print(__doc__); sys.exit(0)
    cmd = a[0]
    if cmd == "frames":
        frames(a[1], int(opt(a, "--n", 6)), opt(a, "--tag"))
    elif cmd == "spec":
        spec(a[1], a[2], opt(a, "--sub"), opt(a, "--bg"), opt(a, "--tag"), "--close" in a)
    elif cmd == "build":
        build([x for x in a[1:] if x.endswith(".json")])
    elif cmd == "sheet":
        o = opt(a, "--out", "compare.jpg")
        sheet([x for x in a[1:] if x.lower().endswith((".png", ".jpg")) and x != o], o)
    else:
        print(__doc__); sys.exit(2)
