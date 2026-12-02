#!/usr/bin/env python3
"""Index the SFX library into Assets/sfx/index.json.

Each entry: id, rel (path relative to library root), category, tags, brand_safe, dur, max_db, mean_db.
Category comes from the folder name first, then is refined by filename keywords.
Usage: python3 -I Pipeline/index_sfx.py
"""
import json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.realpath(os.path.join(os.path.dirname(__file__), "..", "Assets", "sfx", "library"))
OUT = os.path.join(os.path.dirname(__file__), "..", "Assets", "sfx", "index.json")
EXT = {".wav", ".mp3", ".m4a", ".aif", ".aiff", ".flac"}

# folder keyword -> category (first match wins, checked against the lowercased relative path)
FOLDER_RULES = [
    ("memes", "meme"), ("100 famous", "meme"), ("faaaaaah", "meme"), ("230 mixed", "meme"),
    ("gun sfx", "gun"),
    ("whoosh", "whoosh"), ("swoosh", "whoosh"), ("swishes", "whoosh"),
    ("glitch", "glitch"),
    ("riser", "riser"),
    ("subdrop", "subdrop"), ("sub drop", "subdrop"),
    ("impact", "hit"), ("/hits", "hit"), ("hits/", "hit"),
    ("horn", "horn"),
    ("transition", "transition"),
    ("camera", "camera"),
    ("click", "click"), ("button", "click"), ("hud", "ui"),
    ("bell", "bell"),
    ("horror", "tension"), ("slow motion", "slowmo"),
    ("element", "element"),
]
# filename keyword refinements (applied to everything except memes)
NAME_RULES = [
    (r"riser|rise|build", "riser"), (r"sub ?drop|boom|bass drop", "subdrop"),
    (r"impact|hit|punch|slam|thud|stomp", "hit"), (r"whoosh|swoosh|swish|swipe|woosh", "whoosh"),
    (r"glitch|distort|static|digital", "glitch"), (r"shutter|camera|photo", "camera"),
    (r"click|tick|pop|button|tap|notification", "click"), (r"rip|tear|paper", "paper"),
    (r"shatter|glass|break|crack", "shatter"), (r"reverse|rev ", "reverse"),
    (r"horn|brass", "horn"), (r"bell|ding|chime", "bell"),
]
TAG_WORDS = ["whoosh", "swoosh", "swish", "riser", "hit", "impact", "boom", "drop", "glitch", "transition",
             "reverse", "short", "long", "low", "high", "bass", "cinematic", "horn", "bell", "click", "pop",
             "camera", "shutter", "paper", "shatter", "glass", "digital", "hud", "ui", "tension", "horror"]


def categorize(rel):
    low = rel.lower()
    cat = "misc"
    for kw, c in FOLDER_RULES:
        if kw in low:
            cat = c
            break
    base = os.path.basename(low)
    if re.search(r"\bgun|pistol|glock|luger|9mm|rifle|shotgun|bullet|ak ?47|semi automatic|slide cock", base):
        cat = "gun"
    elif re.search(r"funny|meme|fart|cartoon|boing|bonk", base):
        cat = "meme"
    if cat not in ("meme", "gun"):
        for pat, c in NAME_RULES:
            if re.search(pat, base):
                # only refine generic buckets so a folder like "whoosh" is not re-labelled by a stray word
                if cat in ("misc", "element", "transition", "tension", "slowmo", "ui", "camera") or (cat == "whoosh" and c in ("reverse",)):
                    cat = c
                break
    tags = sorted({w for w in TAG_WORDS if w in low})
    if "reverse" in low and "reverse" not in tags:
        tags.append("reverse")
    return cat, tags


def probe(path):
    try:
        out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                             capture_output=True, text=True, timeout=30).stdout.strip()
        dur = round(float(out), 3)
    except Exception:
        return None
    max_db = mean_db = None
    try:
        err = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af", "volumedetect", "-vn", "-f", "null", "-"],
                             capture_output=True, text=True, timeout=60).stderr
        m = re.search(r"max_volume:\s*(-?[\d.]+) dB", err)
        a = re.search(r"mean_volume:\s*(-?[\d.]+) dB", err)
        max_db = float(m.group(1)) if m else None
        mean_db = float(a.group(1)) if a else None
    except Exception:
        pass
    return dur, max_db, mean_db


def build(rel):
    path = os.path.join(ROOT, rel)
    cat, tags = categorize(rel)
    p = probe(path)
    if p is None:
        return None
    dur, mx, mn = p
    return {"rel": rel, "category": cat, "tags": tags, "brand_safe": cat not in ("meme", "gun"),
            "dur": dur, "max_db": mx, "mean_db": mn}


def main():
    files = []
    for dp, _, fns in os.walk(ROOT):
        for fn in fns:
            if os.path.splitext(fn)[1].lower() in EXT:
                files.append(os.path.relpath(os.path.join(dp, fn), ROOT))
    files.sort()
    with ThreadPoolExecutor(max_workers=8) as ex:
        res = [r for r in ex.map(build, files) if r]
    for i, r in enumerate(res):
        r["id"] = "sfx_%04d" % i
    summary = {}
    for r in res:
        summary.setdefault(r["category"], 0)
        summary[r["category"]] += 1
    with open(OUT, "w") as f:
        json.dump({"root": "Assets/sfx/library", "count": len(res), "summary": summary, "items": res}, f, indent=1)
    print(len(res), "files indexed")
    for k, v in sorted(summary.items(), key=lambda kv: -kv[1]):
        print("  %-12s %d" % (k, v))


if __name__ == "__main__":
    sys.exit(main())
