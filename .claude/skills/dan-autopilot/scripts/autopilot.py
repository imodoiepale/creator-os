#!/usr/bin/env python3
"""dan-autopilot helper: the only way the server brain touches the database and R2.

Run inside the orchestrator container (it sets DATABASE_URL, R2_*, DAN_JOB_ID, DAN_SOURCE_ID,
DAN_PIECE_ID, DAN_WORK_DIR, DAN_MODE). Every command prints JSON.

  autopilot.py context                 source row + transcript (downloaded) + taste feedback
  autopilot.py set-kind --kind talk    record the drive-intake class on the source
  autopilot.py slate --file slate.json write the planned pieces (list of objects) -> their ids
  autopilot.py submit-bundle --piece ID --dir DIR   pack DIR as a render bundle -> queued render job (not for 4x5)
  autopilot.py set-slides --piece ID --file F [--caption .. --hashtags a,b --title .. --hook ..]
                                                    refix a 4x5 carousel: new slides, back to planned (the app renders)
  autopilot.py piece --id ID           one piece: fix_note, qa, last bundle key
  autopilot.py get --key R2KEY --out PATH          download one object (e.g. the last bundle)
  autopilot.py feedback [--limit 200]  the taste table, newest first
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tarfile
import uuid
from pathlib import Path

sys.path.insert(0, os.environ.get("DAN_ORCH_DIR", "/app"))
from common import Storage, connect  # noqa: E402
from psycopg.types.json import Jsonb  # noqa: E402

FORMATS = {"9x16", "16x9", "4x5"}   # 4x5 = Instagram/TikTok carousel, 1080x1350 slides
DEFAULT_PLATFORMS = {"9x16": ["youtube", "instagram", "tiktok"], "16x9": ["youtube"], "4x5": ["instagram", "tiktok"]}
PLATFORMS = {"youtube", "instagram", "tiktok"}
def _load_brands() -> dict:
    """Brand registry shared with the app: deploy/brands.json (mounted at /config/brands.json)."""
    for f in (os.environ.get("BRANDS_FILE"), "/config/brands.json",
              Path(__file__).resolve().parents[4] / "deploy" / "brands.json"):
        if f and Path(f).is_file():
            return {b["id"]: b for b in json.loads(Path(f).read_text())}
    return {"dan": {"id": "dan", "name": "Dan"}, "depthme": {"id": "depthme", "name": "DepthMe"}}


BRANDS = set(_load_brands())
KINDS = {"vlog360", "interview", "meditation", "talk", "book_doc", "broll"}
MAX_BUNDLE = 2 << 30


def out(obj) -> None:
    print(json.dumps(obj, indent=1, default=str))


def die(msg: str) -> None:
    out({"ok": False, "error": msg})
    sys.exit(1)


def env(name: str, given: str | None = None) -> str:
    v = given or os.environ.get(name)
    if not v:
        die(f"{name} not given")
    return v


def work_dir() -> Path:
    p = Path(os.environ.get("DAN_WORK_DIR") or "/work/tmp")
    p.mkdir(parents=True, exist_ok=True)
    return p


# ---------------------------------------------------------------- commands
def cmd_context(a, db, st):
    sid = env("DAN_SOURCE_ID", a.source)
    src = db.execute("SELECT * FROM sources WHERE id=%s", (sid,)).fetchone()
    if not src:
        die(f"no source {sid}")
    tkey = f"sources/{sid}/transcript.json"
    tpath = work_dir() / "transcript.json"
    have = st.exists(tkey)
    if have:
        st.get_file(tkey, str(tpath))
    existing = db.execute("SELECT id, format, recipe, title, status FROM pieces WHERE source_id=%s "
                          "ORDER BY created_at", (sid,)).fetchall()
    fb = db.execute("SELECT f.kind, f.note, p.brand, p.recipe, p.format, p.title, f.created_at FROM feedback f "
                    "LEFT JOIN pieces p ON p.id=f.piece_id ORDER BY f.created_at DESC LIMIT 200").fetchall()
    stats = db.execute("SELECT brand, recipe, format, status, count(*) n FROM pieces "
                       "WHERE status IN ('approved','scheduled','posted','rejected') "
                       "GROUP BY 1,2,3,4 ORDER BY 1,2,3,4").fetchall()
    out({"ok": True, "source": src, "brand": src["brand"], "original_key": src["r2_key"],
         "transcript_path": str(tpath) if have else None, "transcript_key": tkey,
         "existing_pieces": existing, "feedback": fb, "taste_stats": stats,
         "work_dir": str(work_dir())})


def cmd_set_kind(a, db, st):
    sid = env("DAN_SOURCE_ID", a.source)
    if a.kind not in KINDS:
        die(f"kind must be one of {sorted(KINDS)}")
    db.execute("UPDATE sources SET kind=%s, updated_at=now() WHERE id=%s", (a.kind, sid))
    out({"ok": True, "source_id": sid, "kind": a.kind})


def norm_slides(slides, piece_id: str) -> dict:
    """{"storyline", "slides": [...]} with n filled. No png_key: the app writes pieces/<id>/slide-<n>.png
    itself (dan-carousel Server mode)."""
    if isinstance(slides, list):
        slides = {"slides": slides}
    if not isinstance(slides, dict) or not slides.get("slides"):
        die("a 4x5 carousel needs slides: {storyline, slides: [{text, layout, ...}]}")
    for n, sl in enumerate(slides["slides"], 1):
        sl["n"] = n
        sl.pop("png_key", None)
    return slides


def cmd_slate(a, db, st):
    sid = env("DAN_SOURCE_ID", a.source)
    src_brand = db.execute("SELECT brand FROM sources WHERE id=%s", (sid,)).fetchone()["brand"]
    items = json.loads(Path(a.file).read_text())
    if not isinstance(items, list) or not items:
        die("slate file must be a non-empty JSON list")
    ids = []
    for i, p in enumerate(items):
        if p.get("format") not in FORMATS:
            die(f"item {i}: format must be 9x16, 16x9 or 4x5")
        if not p.get("recipe"):
            die(f"item {i}: recipe (the skill that makes it) is required")
        brand = p.get("brand") or src_brand   # pieces inherit the source's brand
        if brand not in BRANDS:
            die(f"item {i}: brand must be one of {sorted(BRANDS)}")
        plats = [x for x in p.get("platforms") or DEFAULT_PLATFORMS[p["format"]] if x in PLATFORMS]
        tags = [t.lstrip("#") for t in p.get("hashtags") or []]
        slides = p.get("slides")
        if p["format"] == "4x5":
            if not slides:
                die(f"item {i}: a 4x5 carousel needs slides: {{storyline, slides: [{{text, layout}}...]}}")
        elif slides is not None:
            die(f"item {i}: slides are only for format 4x5")
        row = db.execute(
            "INSERT INTO pieces (source_id, format, recipe, title, hook, caption, hashtags, duration_s, platforms, brand) "
            "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id",
            (sid, p["format"], p["recipe"], p.get("title"), p.get("hook"), p.get("caption"), tags,
             p.get("duration_s") if p["format"] != "4x5" else None, plats, brand)).fetchone()
        if slides:
            # carousels get no bundle: the swipe app renders slide-<n>.png and sets ready
            slides = norm_slides(slides, str(row["id"]))
            db.execute("UPDATE pieces SET slides=%s WHERE id=%s", (Jsonb(slides), row["id"]))
        ids.append({"piece_id": str(row["id"]), "title": p.get("title"), "format": p["format"], "brand": brand,
                    **({"slides": len(slides["slides"])} if slides else {})})
    out({"ok": True, "pieces": ids})


def default_outputs(piece) -> list[dict]:
    pid = str(piece["id"])
    tail = [{"path": "out/thumb.jpg", "r2_key": f"pieces/{pid}/thumb.jpg"},
            {"path": "out/qa.json", "r2_key": f"pieces/{pid}/qa.json"}]
    return [{"path": "out/video.mp4", "r2_key": f"pieces/{pid}/video.mp4"}] + tail


MAC_PATH = re.compile(r"/Users/|/Volumes/|C:\\\\")


def cmd_submit_bundle(a, db, st):
    piece = db.execute("SELECT * FROM pieces WHERE id=%s", (a.piece,)).fetchone()
    if not piece:
        die(f"no piece {a.piece}")
    if piece["format"] == "4x5":
        die("4x5 carousels get no render bundle: the swipe app renders them. Use `slate` (plan) or `set-slides` (refix).")
    src = db.execute("SELECT * FROM sources WHERE id=%s", (piece["source_id"],)).fetchone()
    d = Path(a.dir)
    if not (d / "render.sh").is_file():
        die(f"{d}/render.sh missing: every bundle needs its entry script")
    warnings = []
    for f in d.rglob("*"):
        if f.is_file() and f.suffix in {".sh", ".py", ".json", ".ass", ".html", ".txt"} and f.stat().st_size < 5 << 20:
            if MAC_PATH.search(f.read_text(errors="ignore")):
                warnings.append(f"{f.relative_to(d)} mentions a Mac path; the worker only has /assets and the bundle")
    script = (d / "render.sh").read_text(errors="ignore")
    if "ffmpeg" in script and "DAN_VENC" not in script and "venc" not in script:
        warnings.append("render.sh calls ffmpeg without $DAN_VENC / tools/venc.py: GPU encode will be skipped")

    given = json.loads((d / "job.json").read_text()) if (d / "job.json").is_file() else {}
    # keep the job id a recipe's make_bundle.py chose, unless it is not a uuid or already used
    job_id = str(given.get("job_id") or "")
    try:
        uuid.UUID(job_id)
        if db.execute("SELECT 1 FROM jobs WHERE id=%s", (job_id,)).fetchone():
            job_id = str(uuid.uuid4())
    except ValueError:
        job_id = str(uuid.uuid4())
    ext = Path(src["r2_key"] or "x.mp4").suffix
    pid = str(piece["id"])
    job = {
        "job_id": job_id, "kind": "render", "piece_id": pid, "source_id": str(src["id"]),
        "inputs": given.get("inputs") or [
            {"r2_key": src["r2_key"], "path": f"in/original{ext}"},
            {"r2_key": f"sources/{src['id']}/transcript.json", "path": "in/transcript.json"}],
        "entry": given.get("entry") or "render.sh",
        "outputs": given.get("outputs") or default_outputs(piece),
        "env": {"DAN_VENC": "h264_nvenc", **(given.get("env") or {})},
        "timeout_s": int(given.get("timeout_s") or 3600),
    }
    for o in job["outputs"]:
        if not o["r2_key"].startswith(f"pieces/{pid}/"):
            die(f"output {o['r2_key']} must live under pieces/{pid}/")
    (d / "job.json").write_text(json.dumps(job, indent=1))
    tar_path = work_dir() / f"{job_id}.tar.gz"
    with tarfile.open(tar_path, "w:gz") as tar:   # files at the archive root: job.json, render.sh, ...
        for f in sorted(d.iterdir()):
            tar.add(f, arcname=f.name)
    if tar_path.stat().st_size > MAX_BUNDLE:
        die("bundle over 2 GB: reference shared assets under /assets instead of copying them")
    bundle_key = f"bundles/{job_id}.tar.gz"
    st.put_file(str(tar_path), bundle_key)
    tar_path.unlink(missing_ok=True)

    payload = {**job, "bundle_key": bundle_key, "plan_job_id": os.environ.get("DAN_JOB_ID")}
    with db.transaction():
        # one live render per piece: a new bundle replaces a queued one
        db.execute("DELETE FROM jobs WHERE piece_id=%s AND kind='render' AND status='queued'", (pid,))
        db.execute("INSERT INTO jobs (id, kind, source_id, piece_id, payload, status) "
                   "VALUES (%s,'render',%s,%s,%s,'queued')", (job_id, src["id"], pid, Jsonb(payload)))
    out({"ok": True, "job_id": job_id, "bundle_key": bundle_key, "warnings": warnings})


def cmd_set_slides(a, db, st):
    pid = env("DAN_PIECE_ID", a.piece)
    p = db.execute("SELECT format FROM pieces WHERE id=%s", (pid,)).fetchone()
    if not p or p["format"] != "4x5":
        die("set-slides is only for 4x5 carousel pieces")
    slides = norm_slides(json.loads(Path(a.file).read_text()), pid)
    # the note may also change the post text (dan-carousel Server mode step 4)
    extra = {k: v for k, v in (("title", a.title), ("hook", a.hook), ("caption", a.caption)) if v is not None}
    if a.hashtags is not None:
        extra["hashtags"] = [t.strip().lstrip("#") for t in a.hashtags.split(",") if t.strip()]
    sets = "".join(f", {k}=%s" for k in extra)
    db.execute(f"UPDATE pieces SET slides=%s{sets}, status='planned', qa=NULL, drive_file_id=NULL, updated_at=now() WHERE id=%s",
               (Jsonb(slides), *extra.values(), pid))
    out({"ok": True, "piece_id": pid, "slides": len(slides["slides"]), "changed": sorted(extra), "status": "planned"})


def cmd_piece(a, db, st):
    p = db.execute("SELECT * FROM pieces WHERE id=%s", (env("DAN_PIECE_ID", a.id),)).fetchone()
    if not p:
        die("no such piece")
    last = db.execute("SELECT id, status, payload->>'bundle_key' AS bundle_key, result FROM jobs "
                      "WHERE piece_id=%s AND kind='render' ORDER BY created_at DESC LIMIT 1", (p["id"],)).fetchone()
    if last and last.get("bundle_key"):
        # R2 deletes bundles/ after 3 days: then the edit must be rebuilt from the plan
        last = dict(last, bundle_exists=st.exists(last["bundle_key"]))
    out({"ok": True, "piece": p, "last_render": last})


def cmd_get(a, db, st):
    st.get_file(a.key, a.out)
    out({"ok": True, "path": a.out})


def cmd_feedback(a, db, st):
    rows = db.execute("SELECT f.kind, f.note, p.brand, p.recipe, p.format, p.title, f.created_at FROM feedback f "
                      "LEFT JOIN pieces p ON p.id=f.piece_id ORDER BY f.created_at DESC LIMIT %s",
                      (a.limit,)).fetchall()
    out({"ok": True, "feedback": rows})


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("context"); s.add_argument("--source")
    s = sub.add_parser("set-kind"); s.add_argument("--kind", required=True); s.add_argument("--source")
    s = sub.add_parser("slate"); s.add_argument("--file", required=True); s.add_argument("--source")
    s = sub.add_parser("submit-bundle"); s.add_argument("--piece", required=True); s.add_argument("--dir", required=True)
    s = sub.add_parser("set-slides"); s.add_argument("--piece"); s.add_argument("--file", required=True)
    for f in ("--title", "--hook", "--caption", "--hashtags"):
        s.add_argument(f, default=None)
    s = sub.add_parser("piece"); s.add_argument("--id")
    s = sub.add_parser("get"); s.add_argument("--key", required=True); s.add_argument("--out", required=True)
    s = sub.add_parser("feedback"); s.add_argument("--limit", type=int, default=200)
    a = ap.parse_args()
    db, st = connect(), Storage()
    {"context": cmd_context, "set-kind": cmd_set_kind, "slate": cmd_slate,
     "submit-bundle": cmd_submit_bundle, "set-slides": cmd_set_slides, "piece": cmd_piece, "get": cmd_get,
     "feedback": cmd_feedback}[a.cmd](a, db, st)


if __name__ == "__main__":
    main()
