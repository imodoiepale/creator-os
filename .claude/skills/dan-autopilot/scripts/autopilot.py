#!/usr/bin/env python3
"""dan-autopilot helper: the only way the server brain touches the database and R2.

Run inside the orchestrator container (it sets DATABASE_URL, R2_*, DAN_JOB_ID, DAN_SOURCE_ID,
DAN_PIECE_ID, DAN_WORK_DIR, DAN_MODE). Every command prints JSON.

  autopilot.py context                 source row + transcript (downloaded) + taste feedback
  autopilot.py set-kind --kind talk    record the drive-intake class on the source
  autopilot.py slate --file slate.json write the planned pieces (list of objects) -> their ids
  autopilot.py slots                   the source brand's active brand_slots + today's date in their time zone
  autopilot.py submit-tts --piece ID --text-file F [--voice-id V]   queue a `tts` GPU job (DepthMe voice) -> job id;
                                       its voice.wav + words.json land in pieces/<id>/ for the render
  autopilot.py submit-bundle --piece ID --dir DIR [--after JOB]     pack DIR as a render bundle -> queued render job
                                       (not for 4x5); it waits for the piece's tts job(s)
  autopilot.py set-slides --piece ID --file F [--caption .. --hashtags a,b --title .. --hook ..]
                                                    refix a 4x5 carousel: new slides, back to planned (the app renders)
  autopilot.py piece --id ID           one piece: fix_note, qa, last bundle key
  autopilot.py get --key R2KEY --out PATH          download one object (e.g. the last bundle)
  autopilot.py feedback [--limit 200]  the taste table, newest first
  autopilot.py archived-bundle --piece ID --out DIR   the piece's last render bundle from its Drive backtrace
                                       (when R2's 3-day copy is gone), unpacked into DIR to edit and resubmit
  autopilot.py seo --piece ID --draft draft.json [--thumb thumb.json]   run dan-seo's seo.py build on the draft and
                                       store title, caption (= description), hashtags, meta.seo (tags, title ideas);
                                       --thumb stores the long-form thumbnail brief in meta.thumbnail
  autopilot.py remake --piece ID [--job JOB]          re-queue the piece's archived bundle unchanged (no edit)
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
TTS_FILES = ("voice.wav", "words.json")
DEFAULT_PLATFORMS = {"9x16": ["youtube", "instagram", "tiktok"], "16x9": ["youtube"], "4x5": ["instagram", "tiktok"]}
PLATFORMS = {"youtube", "instagram", "tiktok"}
def _load_brands() -> dict:
    """Brand registry shared with the app: deploy/brands.json (mounted at /config/brands.json)."""
    for f in (os.environ.get("BRANDS_FILE"), "/config/brands.json",
              (lambda ps: ps[4] / "deploy" / "brands.json" if len(ps) > 4 else None)(Path(__file__).resolve().parents)):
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
    screen = None
    if src.get("pair_id"):
        screen = db.execute("SELECT id, title, r2_key FROM sources WHERE id=%s", (src["pair_id"],)).fetchone()
    out({"ok": True, "source": src, "brand": src["brand"], "original_key": src["r2_key"],
         "track": src.get("track"), "pair": src.get("pair"), "screen": screen,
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
        slot, meta = p.get("slot"), p.get("meta")
        if slot is not None:
            bs = db.execute("SELECT format FROM brand_slots WHERE brand=%s AND slot=%s AND active", (brand, slot)).fetchone()
            if not bs:
                die(f"item {i}: slot {slot} is not an active {brand} slot (see `slots`)")
            if bs["format"] != p["format"]:
                die(f"item {i}: slot {slot} is format {bs['format']}, not {p['format']}")
            if db.execute("SELECT 1 FROM pieces WHERE source_id=%s AND slot=%s", (sid, slot)).fetchone():
                die(f"item {i}: slot {slot} already has a piece for this source")
            meta = {**(meta or {}), "slot": slot}
        elif meta is not None and not isinstance(meta, dict):
            die(f"item {i}: meta must be an object")
        slides = p.get("slides")
        if p["format"] == "4x5":
            if not slides:
                die(f"item {i}: a 4x5 carousel needs slides: {{storyline, slides: [{{text, layout}}...]}}")
        elif slides is not None:
            die(f"item {i}: slides are only for format 4x5")
        row = db.execute(
            "INSERT INTO pieces (source_id, format, recipe, title, hook, caption, hashtags, duration_s, platforms, brand, "
            "stage_times) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s, jsonb_build_object('queued', now())) RETURNING id",
            (sid, p["format"], p["recipe"], p.get("title"), p.get("hook"), p.get("caption"), tags,
             p.get("duration_s") if p["format"] != "4x5" else None, plats, brand)).fetchone()
        if slot is not None or meta is not None:
            db.execute("UPDATE pieces SET slot=%s, meta=%s WHERE id=%s", (slot, Jsonb(meta) if meta else None, row["id"]))
        if slides:
            # carousels get no bundle: the swipe app renders slide-<n>.png and sets ready
            slides = norm_slides(slides, str(row["id"]))
            db.execute("UPDATE pieces SET slides=%s WHERE id=%s", (Jsonb(slides), row["id"]))
        ids.append({"piece_id": str(row["id"]), "title": p.get("title"), "format": p["format"], "brand": brand,
                    "recipe": p["recipe"], **({"slot": slot} if slot is not None else {}),
                    **({"slides": len(slides["slides"])} if slides else {})})
    out({"ok": True, "pieces": ids})


def default_outputs(piece) -> list[dict]:
    pid = str(piece["id"])
    tail = [{"path": "out/thumb.jpg", "r2_key": f"pieces/{pid}/thumb.jpg"},
            {"path": "out/qa.json", "r2_key": f"pieces/{pid}/qa.json"}]
    return [{"path": "out/video.mp4", "r2_key": f"pieces/{pid}/video.mp4"}] + tail


MAC_PATH = re.compile(r"/Users/|/Volumes/|C:\\\\")


def hidden_code_lines(src: str) -> list[int]:
    """Lines whose real comment (tokenizer, not strings) contains '; return' / '; raise': code that never runs."""
    import io, tokenize
    out = []
    try:
        for tok in tokenize.generate_tokens(io.StringIO(src).readline):
            if tok.type == tokenize.COMMENT and re.search(r";\s*(return|raise)\b", tok.string) and tok.start[1] > 0:
                out.append(tok.start[0])
    except (tokenize.TokenError, IndentationError, SyntaxError):
        pass
    return out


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
    # Dan's Shorts must be built by the skill's own builders (the look Dan approved: fonts, giant word cut-out,
    # zooms, SFX, B-roll, outro), never a hand-written replacement script (2026-12-02: a new build.py lost all of it)
    BUILDERS = {"dan-shorts-chop": ("sb.py", "shorts_render.py", "shorts_build.py")}
    need = BUILDERS.get(piece["recipe"])
    if need and not any(f.name in need for f in d.rglob("*.py")) and os.environ.get("DAN_ALLOW_CUSTOM_BUILDER") != "1":
        die(f"{piece['recipe']} bundles must run the skill's builder ({' / '.join(need)} copied from "
            f".claude/skills/{piece['recipe']}/scripts, see references/server-mode.md and routes.md). Adapt only its "
            "inputs (base crop / scale for this source's geometry); do not write a new render script.")
    # James' shorts: his make_bundle.py render.sh runs render_short.py from his kit tarball (kit/james-kit-<v>.tar.gz)
    if piece["recipe"] == "james-shorts" and os.environ.get("DAN_ALLOW_CUSTOM_BUILDER") != "1":
        kin = json.loads((d / "job.json").read_text()).get("inputs", []) if (d / "job.json").is_file() else []
        if "python3 render_short.py plan.json" not in script or not any(
                i.get("path") == "in/kit.tar.gz" and str(i.get("r2_key", "")).startswith("kit/james-kit-") for i in kin):
            die("james-shorts bundles must come from .claude/skills/james-shorts/scripts/make_bundle.py: render.sh runs "
                "render_short.py from James' kit (job.json input in/kit.tar.gz <- kit/james-kit-<v>.tar.gz); "
                "do not write a new render script.")
    # code hidden in a comment (2026-12-02: "...axes([900, 125])   # Archivo axes; return f" made bm() return None)
    hidden = []
    for f in d.rglob("*.py"):
        hidden += [f"{f.relative_to(d)}:{n}" for n in hidden_code_lines(f.read_text(errors="ignore"))]
    if hidden:
        die("code after a # comment never runs (put it before the comment, on its own line): " + ", ".join(hidden[:8]) +
            ". Then import the module and call the function once (lesson smoke-test-builder-edits).")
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
    # the piece's tts job(s): the render waits for them and gets their voice.wav + words.json in in/
    tts = db.execute("SELECT id FROM jobs WHERE piece_id=%s AND kind='tts' AND status<>'failed' ORDER BY created_at",
                     (pid,)).fetchall()
    after = list(dict.fromkeys([str(t["id"]) for t in tts] + list(a.after or [])))
    default_inputs = ([] if not src["r2_key"] else [
        {"r2_key": src["r2_key"], "path": f"in/original{ext}"},
        {"r2_key": f"sources/{src['id']}/transcript.json", "path": "in/transcript.json"}])
    if after:
        default_inputs += [{"r2_key": f"pieces/{pid}/{f}", "path": f"in/{f}"} for f in TTS_FILES]
    if src.get("pair_id"):   # James: the screen recording of the session rides along
        scr = db.execute("SELECT r2_key FROM sources WHERE id=%s", (src["pair_id"],)).fetchone()
        if scr and scr["r2_key"]:
            default_inputs.append({"r2_key": scr["r2_key"], "path": f"in/screen{Path(scr['r2_key']).suffix}"})
    job = {
        "job_id": job_id, "kind": "render", "piece_id": pid, "source_id": str(src["id"]),
        "inputs": given.get("inputs") or default_inputs,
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

    payload = {**job, "bundle_key": bundle_key, "plan_job_id": os.environ.get("DAN_JOB_ID"), "after": after}
    with db.transaction():
        # one live render per piece: a new bundle replaces a queued one
        db.execute("DELETE FROM jobs WHERE piece_id=%s AND kind='render' AND status='queued'", (pid,))
        db.execute("INSERT INTO jobs (id, kind, source_id, piece_id, payload, status) "
                   "VALUES (%s,'render',%s,%s,%s,'queued')", (job_id, src["id"], pid, Jsonb(payload)))
    out({"ok": True, "job_id": job_id, "bundle_key": bundle_key, "after": after, "warnings": warnings})


def _broker(path: str, **q) -> dict:
    """Storyblocks through the orchestrator's localhost broker: the keys never reach this process."""
    import urllib.parse, urllib.request
    url = f"http://127.0.0.1:{os.environ.get('STORYBLOCKS_BROKER_PORT', '8765')}{path}?{urllib.parse.urlencode(q)}"
    try:
        with urllib.request.urlopen(url, timeout=600) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        return json.loads(e.read() or b"{}") or {"ok": False, "error": str(e)}
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "error": f"broker unreachable: {e}"}


def cmd_sb_search(a, db, st):
    """Free search. Pick by title/duration/preview, then sb-fetch the ids you use (each fetch licenses one item)."""
    out(_broker("/search", kind=a.kind, q=a.query, orientation=a.orientation or "", n=a.n))


def cmd_sb_fetch(a, db, st):
    """License + store one item in R2; add the returned r2_key to the bundle's inputs, e.g.
    --input storyblocks/video/123.mp4=in/sb/123.mp4 (make_bundle.py) or job.json "inputs"."""
    r = _broker("/fetch-url", kind=a.kind, id=a.id, url=a.url) if a.url else _broker("/fetch", kind=a.kind, id=a.id)
    if r.get("ok"):
        r["input"] = {"r2_key": r["r2_key"], "path": f"in/sb/{Path(r['r2_key']).name}"}
    out(r)


def cmd_slots(a, db, st):
    sid = env("DAN_SOURCE_ID", a.source)
    src = db.execute("SELECT brand, kind, title FROM sources WHERE id=%s", (sid,)).fetchone()
    rows = db.execute("SELECT slot, local_time::text AS local_time, tz, format, recipe, platforms FROM brand_slots "
                      "WHERE brand=%s AND active ORDER BY slot", (src["brand"],)).fetchall()
    tz = rows[0]["tz"] if rows else "UTC"
    today = db.execute("SELECT (now() AT TIME ZONE %s)::date d, to_char(now() AT TIME ZONE %s, 'FMDay') dow",
                       (tz, tz)).fetchone()
    taken = [r["slot"] for r in db.execute("SELECT slot FROM pieces WHERE source_id=%s AND slot IS NOT NULL", (sid,))]
    out({"ok": True, "brand": src["brand"], "date": str(today["d"]), "weekday": today["dow"], "tz": tz,
         "slots": rows, "already_planned": taken})


def cmd_submit_tts(a, db, st):
    """CONTRACTS "DepthMe 10-a-day": a `tts` GPU job narrates with the brand's Fish Audio voice (brands.json fishVoiceId,
    model drama-3; never a DepthMe app user's cloned voice) with word timings. Keys live in the worker's own secrets."""
    piece = db.execute("SELECT * FROM pieces WHERE id=%s", (a.piece,)).fetchone()
    if not piece:
        die(f"no piece {a.piece}")
    brand = _load_brands().get(piece["brand"], {})
    voice = a.voice_id or brand.get("fishVoiceId")  # Fish Audio voice (drama-3); DepthMe falls back to the worker default
    if piece["brand"] != "depthme" and not voice:
        die(f"no narration voice for brand {piece['brand']}: set fishVoiceId in deploy/brands.json")
    text = " ".join(Path(a.text_file).read_text().split())
    if not text:
        die("empty voice text")
    pid, job_id = str(piece["id"]), str(uuid.uuid4())
    job = {"job_id": job_id, "kind": "tts", "piece_id": pid, "source_id": str(piece["source_id"]),
           "inputs": [], "entry": None, "tts": {"text": text, **({"voice_id": voice} if voice else {})},
           "outputs": [{"path": f"out/{f}", "r2_key": f"pieces/{pid}/{f}"} for f in TTS_FILES],
           "env": {}, "timeout_s": 600}
    payload = {**job, "bundle_key": None, "plan_job_id": os.environ.get("DAN_JOB_ID")}
    with db.transaction():
        db.execute("DELETE FROM jobs WHERE piece_id=%s AND kind='tts' AND status='queued'", (pid,))
        db.execute("INSERT INTO jobs (id, kind, source_id, piece_id, payload, status) VALUES (%s,'tts',%s,%s,%s,'queued')",
                   (job_id, piece["source_id"], pid, Jsonb(payload)))
    out({"ok": True, "job_id": job_id, "words": len(text.split())})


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
    db.execute(f"UPDATE pieces SET slides=%s{sets}, status='planned', qa=NULL, drive_file_id=NULL, updated_at=now(), "
               f"stage_times = stage_times || jsonb_build_object('queued', now()) WHERE id=%s",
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


def cmd_last_bundle(a, db, st):
    """The piece's most recent render bundle from R2, unpacked into --out: a refix edits THIS (same plan, same
    builder, same inputs) and changes only what the failure names, then submit-bundle --dir <out>."""
    row = db.execute("SELECT id, payload->>'bundle_key' bk FROM jobs WHERE piece_id=%s AND kind='render' "
                     "ORDER BY created_at DESC LIMIT 1", (a.piece,)).fetchone()
    if not row:
        die("no render bundle for this piece yet: plan it")
    key = row["bk"] or f"bundles/{row['id']}.tar.gz"
    out_dir = Path(a.out); out_dir.mkdir(parents=True, exist_ok=True)
    tgz = out_dir.parent / f"{row['id']}.tar.gz"
    st.get_file(key, str(tgz))
    import tarfile
    with tarfile.open(tgz) as t:
        for m in t.getmembers():   # no absolute paths or .. in a bundle
            if m.name.startswith("/") or ".." in Path(m.name).parts:
                die(f"unsafe path in bundle: {m.name}")
        t.extractall(out_dir)
    tgz.unlink(missing_ok=True)
    job = json.loads((out_dir / "job.json").read_text()) if (out_dir / "job.json").is_file() else {}
    log_tail = db.execute("SELECT right(coalesce(result->>'log_tail', result->>'error', ''), 3000) t FROM jobs WHERE id=%s",
                          (row["id"],)).fetchone()["t"]
    out({"ok": True, "dir": str(out_dir), "job_id": str(row["id"]), "entry": job.get("entry"), "last_log_tail": log_tail})


def cmd_archived_bundle(a, db, st):
    import tarfile
    import drive_out   # from DAN_ORCH_DIR
    row = db.execute("SELECT id, archive_drive_id FROM jobs WHERE piece_id=%s AND kind='render' AND archive_drive_id "
                     "IS NOT NULL ORDER BY (status='done') DESC, finished_at DESC NULLS LAST LIMIT 1", (a.piece,)).fetchone()
    if not row:
        die("no archived render job for this piece")
    drive = drive_out.make()
    fid = drive.find(row["archive_drive_id"], "bundle.tar.gz")
    if not fid:
        die(f"job {row['id']} has no bundle.tar.gz in its archive")
    dest = Path(a.out)
    dest.mkdir(parents=True, exist_ok=True)
    tgz = work_dir() / f"archived-{row['id']}.tar.gz"
    drive.download(fid, str(tgz))
    root = dest.resolve()
    with tarfile.open(tgz) as tar:
        for m in tar.getmembers():
            target = (dest / m.name).resolve()
            if m.isfile() and (root in target.parents):
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(tar.extractfile(m).read())
    tgz.unlink(missing_ok=True)
    out({"ok": True, "from_job": str(row["id"]), "dir": str(dest),
         "note": "video files are not in archives; render.sh must rebuild them from in/ inputs"})


def cmd_seo(a, db, st):
    import subprocess
    piece = db.execute("SELECT id, format, meta FROM pieces WHERE id=%s", (a.piece,)).fetchone()
    if not piece:
        die(f"no piece {a.piece}")
    seo_py = Path(os.environ.get("ENGINE_DIR", Path(__file__).resolve().parents[3]), ".claude/skills/dan-seo/scripts/seo.py")
    outp = work_dir() / f"seo-{a.piece}.json"
    r = subprocess.run([sys.executable, str(seo_py), "build", a.draft, "--out", str(outp)], capture_output=True, text=True)
    if r.returncode != 0:
        die(f"dan-seo check failed (fix the draft and run again): {(r.stdout + r.stderr)[-1500:]}")
    seo = json.loads(outp.read_text())
    tags = [t.lstrip("#") for t in str(seo.get("hashtags") or "").split() if t.strip()]
    meta = dict(piece["meta"] or {})
    meta["seo"] = {k: seo[k] for k in ("tags", "title_ideas", "top3", "monk_titles") if k in seo}
    if a.thumb:
        if piece["format"] != "16x9":
            die("thumbnail briefs are for long-form (16x9) pieces")
        meta["thumbnail"] = {**json.loads(Path(a.thumb).read_text()), "status": "needs_builder"}
    db.execute("UPDATE pieces SET title=%s, caption=%s, hashtags=%s, meta=%s, updated_at=now() WHERE id=%s",
               (seo.get("title"), seo.get("description"), tags, Jsonb(meta), a.piece))
    outp.unlink(missing_ok=True)
    out({"ok": True, "piece_id": a.piece, "title": seo.get("title"), "hashtags": len(tags),
         "tags_chars": len(str(seo.get("tags") or "")), "thumbnail": bool(a.thumb)})


def cmd_remake(a, db, st):
    import drive_out
    import remake as rm   # from DAN_ORCH_DIR
    try:
        out(rm.remake(db, st, drive_out.make(), a.piece, a.job))
    except rm.RemakeError as e:
        die(str(e))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("context"); s.add_argument("--source")
    s = sub.add_parser("set-kind"); s.add_argument("--kind", required=True); s.add_argument("--source")
    s = sub.add_parser("slate"); s.add_argument("--file", required=True); s.add_argument("--source")
    s = sub.add_parser("submit-bundle"); s.add_argument("--piece", required=True); s.add_argument("--dir", required=True)
    s.add_argument("--after", action="append", help="job id this render waits for (tts jobs are added on their own)")
    s = sub.add_parser("slots"); s.add_argument("--source")
    s = sub.add_parser("sb-search"); s.add_argument("--kind", choices=["video", "image"], default="video"); s.add_argument("--query", required=True); s.add_argument("--orientation", choices=["portrait", "landscape", ""], default=""); s.add_argument("--n", type=int, default=12)
    s = sub.add_parser("sb-fetch"); s.add_argument("--kind", choices=["video", "image"], default="video"); s.add_argument("--id", required=True); s.add_argument("--url", help="download link from the storyblocks MCP get_download_url")
    s = sub.add_parser("last-bundle"); s.add_argument("--piece", required=True); s.add_argument("--out", required=True)
    s = sub.add_parser("archived-bundle"); s.add_argument("--piece", required=True); s.add_argument("--out", required=True)
    s = sub.add_parser("remake"); s.add_argument("--piece", required=True); s.add_argument("--job")
    s = sub.add_parser("seo"); s.add_argument("--piece", required=True); s.add_argument("--draft", required=True)
    s.add_argument("--thumb")
    s = sub.add_parser("submit-tts"); s.add_argument("--piece", required=True); s.add_argument("--text-file", required=True)
    s.add_argument("--voice-id")
    s = sub.add_parser("set-slides"); s.add_argument("--piece"); s.add_argument("--file", required=True)
    for f in ("--title", "--hook", "--caption", "--hashtags"):
        s.add_argument(f, default=None)
    s = sub.add_parser("piece"); s.add_argument("--id")
    s = sub.add_parser("get"); s.add_argument("--key", required=True); s.add_argument("--out", required=True)
    s = sub.add_parser("feedback"); s.add_argument("--limit", type=int, default=200)
    a = ap.parse_args()
    db, st = connect(), Storage()
    {"context": cmd_context, "set-kind": cmd_set_kind, "slate": cmd_slate,
     "submit-bundle": cmd_submit_bundle, "last-bundle": cmd_last_bundle, "slots": cmd_slots, "submit-tts": cmd_submit_tts, "sb-search": cmd_sb_search, "sb-fetch": cmd_sb_fetch,
     "archived-bundle": cmd_archived_bundle, "remake": cmd_remake, "seo": cmd_seo, "set-slides": cmd_set_slides, "piece": cmd_piece, "get": cmd_get,
     "feedback": cmd_feedback}[a.cmd](a, db, st)


if __name__ == "__main__":
    main()
