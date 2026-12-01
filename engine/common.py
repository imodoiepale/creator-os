"""Shared paths, config and per-item bookkeeping for every stage.

Every stage is resumable: it marks each item done with a `.<stage>.done` file in
the item's work folder, so a crash, a reboot or a Ctrl-C costs only the item in
flight. A failure on one item is logged to data/errors.log and the stage moves
on, because one private or corrupt video must not stop a 1,000-item catalogue.
"""
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW, DATA, WORK, LIB, MIND, OUT, ASSETS = (
    ROOT / d for d in ("raw", "data", "work", "library", "mind", "out", "assets"))

for _d in (RAW, DATA, WORK, LIB, MIND, OUT):
    _d.mkdir(parents=True, exist_ok=True)


def cfg():
    return json.loads((ROOT / "config.json").read_text(encoding="utf-8"))


def env(name, default=None):
    """Read ROOT/.env once (KEY=VALUE lines) without a dependency, then os.environ wins."""
    if not hasattr(env, "_cache"):
        env._cache = {}
        p = ROOT / ".env"
        if p.exists():
            for line in p.read_text(encoding="utf-8").splitlines():
                if "=" in line and not line.lstrip().startswith("#"):
                    k, v = line.split("=", 1)
                    env._cache[k.strip()] = v.strip().strip('"').strip("'")
    return os.environ.get(name) or env._cache.get(name) or default


def jload(p, default=None):
    p = Path(p)
    if not p.exists():
        return default
    return json.loads(p.read_text(encoding="utf-8"))


def jsave(p, obj):
    # write-then-rename so a crash mid-write never leaves half a JSON file behind
    p = Path(p)
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(p.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, indent=2, ensure_ascii=False, default=float), encoding="utf-8")
    tmp.replace(p)


def rel(p):
    """Store paths relative to ROOT when inside it, so the folder can move between PCs."""
    p = Path(p).resolve()
    try:
        return p.relative_to(ROOT).as_posix()
    except ValueError:
        return p.as_posix()


def run(cmd, **kw):
    cmd = [str(c) for c in cmd]
    print("  $", " ".join(cmd)[:240], flush=True)
    return subprocess.run(cmd, check=True, **kw)


def ffprobe(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries",
         "format=duration:stream=codec_type,width,height,r_frame_rate",
         "-of", "json", str(path)], capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def duration(path):
    return float(ffprobe(path)["format"].get("duration") or 0)


def has_audio(path):
    return any(s.get("codec_type") == "audio" for s in ffprobe(path).get("streams", []))


def listed():
    """Every post the catalogue knows about, downloaded or not: the teardown's videos.json
    per source, plus the Instagram export and the user's own clips."""
    out = []
    for src in cfg()["sources"]:
        name = src["name"]
        vj = jload(ROOT / "creator-teardowns" / name / "videos.json") or {}
        for v in vj.get("videos", []):
            mp4 = ROOT / "creator-teardowns" / name / "video" / f'{v["id"]}.mp4'
            plat = src["platform"]
            kind = "long" if name.endswith("-long") else ("reel" if plat == "instagram" else "short")
            out.append(dict(
                platform=plat, source=name, id=v["id"], kind=kind, media="video",
                path=rel(mp4) if mp4.exists() else None, thumb=None,
                title=v.get("title"), caption=v.get("description"), timestamp=v.get("timestamp"),
                upload_date=None, duration=v.get("duration"), url=v.get("webpage_url"), tags=[],
                stats=dict(views=v.get("view_count"), likes=v.get("like_count"),
                           comments=v.get("comment_count"), saves=v.get("save_count"),
                           reposts=v.get("repost_count"))))
    for i in out:
        info = jload(RAW / "thumbs" / f'{i["id"]}.info.json')
        if info:  # the flat listing has no dates; the thumbs stage saves the full info
            i["timestamp"] = i["timestamp"] or info.get("timestamp")
            i["upload_date"] = info.get("upload_date")
            i["tags"] = info.get("tags") or []
            i["caption"] = i["caption"] or info.get("description")
            for k, src_k in (("views", "view_count"), ("likes", "like_count"), ("comments", "comment_count")):
                i["stats"][k] = i["stats"].get(k) or info.get(src_k)
    for f in sorted(DATA.glob("items_*.json")):
        out += jload(f, [])
    return out


def items():
    """Listed posts that exist on disk."""
    return [i for i in listed() if i.get("path") and item_path(i).exists()]


def videos(include_own=True):
    return [i for i in items() if i["media"] == "video" and (include_own or i["platform"] != "own")]


def creator_videos():
    """The catalogue being learned from; the user's own clips feed the B-roll library only."""
    return videos(include_own=False)


def item_path(i):
    return ROOT / i["path"]  # an absolute path stays absolute under `/`


def key(i):
    return f'{i["platform"]}_{i["id"]}'


def workdir(i):
    d = WORK / key(i)
    d.mkdir(parents=True, exist_ok=True)
    return d


def audio_wav(i, sr=16000):
    p = workdir(i) / f"audio_{sr}.wav"
    if not p.exists():
        run(["ffmpeg", "-y", "-v", "error", "-i", item_path(i), "-vn", "-ac", "1", "-ar", str(sr), p])
    return p


def done(i, stage):
    return (workdir(i) / f".{stage}.done").exists()


def mark(i, stage):
    (workdir(i) / f".{stage}.done").write_text("ok")


def for_each(stage, its, fn, setup=None):
    """Run fn on every item not yet done. `setup` runs once, only if there is work."""
    todo = [i for i in its if not done(i, stage)]
    print(f"[{stage}] {len(todo)} to do, {len(its) - len(todo)} already done", flush=True)
    ctx = setup() if (setup and todo) else None
    for n, i in enumerate(todo, 1):
        print(f"[{stage}] {n}/{len(todo)} {key(i)}", flush=True)
        try:
            fn(i, ctx) if setup else fn(i)
            mark(i, stage)
        except KeyboardInterrupt:
            raise
        except Exception as e:
            msg = f"{stage}\t{key(i)}\t{type(e).__name__}: {e}"
            print("  FAILED:", msg, flush=True)
            with open(DATA / "errors.log", "a", encoding="utf-8") as f:
                f.write(msg + "\n")


def need(binary):
    if not shutil.which(binary):
        sys.exit(f"{binary} not found on PATH - run setup.ps1 first")


def median(xs):
    xs = sorted(x for x in xs if x is not None)
    if not xs:
        return None
    m = len(xs) // 2
    return xs[m] if len(xs) % 2 else (xs[m - 1] + xs[m]) / 2


def pct(xs, q):
    xs = sorted(x for x in xs if x is not None)
    if not xs:
        return None
    return xs[min(len(xs) - 1, int(q * len(xs)))]


_YUNET = {}


def faces(frame):
    """Face boxes (x, y, w, h) with the YuNet model the editor's setup installs.

    OpenCV 5 (the editor's pinned build) dropped the Haar cascades, and YuNet is what the
    teardown's look.py measures faces with, so both agree on what counts as a face."""
    import cv2
    model = Path(os.environ.get("AI_EDITOR_HOME", "").strip() or Path.home() / ".ai-video-editor") / "models" / "yunet.onnx"
    if not model.exists():
        raise SystemExit(f"face model missing at {model} - run setup.ps1")
    h, w = frame.shape[:2]
    det = _YUNET.get((w, h)) or _YUNET.setdefault((w, h), cv2.FaceDetectorYN.create(str(model), "", (w, h), 0.6))
    _, found = det.detect(frame)
    return [tuple(int(v) for v in f[:4]) for f in (found if found is not None else [])]
