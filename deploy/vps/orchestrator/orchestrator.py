"""Dan Autopilot - orchestrator (lane C). A deterministic job loop; no LLM decides control flow.

Every TICK_S seconds:
  0. intake       every `uploaded` source (Drive watcher or the app's upload) -> exactly one transcribe job
  0a. pairing     James (brand james): a camera take + its screen recording are paired with james-intake's
                  pair.py on the CPU before the camera take is transcribed (screen rows end as `paired`)
  0b. daily       once a day per brand with active brand_slots: a `daily` source + a plan job
                  (DAN_SKILL=depthme-daily-10); postponed while the day's GPU budget is used up
  1. fix requests  pieces in fix_requested (swipe up) get a `refix` job
  2. GPU dispatch  every queued transcribe/render/qa job -> RunPod /run at once (RunPod's max workers
                   caps parallelism, so workers go straight from job to job); stops at the daily budget
  3. GPU poll      running jobs -> RunPod /status; results land in sources/pieces; cost per job saved
  3b. hard stop    queue empty but workers still up for HARD_STOP_S -> endpoint max workers 0
                   (restored to RUNPOD_MAX_WORKERS before the next submit)
  4. Claude        queued plan/refix jobs -> `claude -p` with the dan-autopilot skill (MAX_CLAUDE at once)
  5. batches       a source whose pieces are all settled -> done + "batch ready" alert
  5b. progress    stage timestamps (sources/pieces.stage_times), ETAs (median of past jobs), "N more ready"
                   alerts for big batches, an hourly disk check (alert at DISK_ALERT_PCT)
  7. lessons     approved lesson proposals -> Claude (MODE=lesson) writes library/lessons/<name>.md, git commit
                  + push in ENGINE_DIR (must be a git checkout); a fix note seen 3+ times -> an 'auto' proposal
  6. Drive         every finished job is archived to <brand>/<date> <source>/_jobs/<job_id>/ (backtrace,
                   `remake.py` rebuilds a piece from it); finals (+ thumb + .txt; carousel slides), app-upload originals and transcripts are
                   copied to DRIVE_OUTPUT_FOLDER_ID (the permanent home; R2 deletes them after 3-30 days).
                   A job whose raw file or transcript R2 already deleted gets them back from Drive first.

Status flows follow deploy/CONTRACTS.md. Failed QA goes back to Claude (refix) at most
QA_RETRIES (2) times; infrastructure failures (worker crash, timeout) are re-sent up to
GPU_RETRIES (2) times. Nothing here ever posts: posting is the app + Postiz after a swipe.

Cost rules: deploy/CONTRACTS.md "Storage and cost rules". On shutdown RunPod's queue is purged.

Local test mode: MOCK_RUNPOD=1, MOCK_CLAUDE=1, STORAGE_DIR=/tmp/r2. `--until-idle` exits when
there is nothing left to do (used by the test script).
"""
from __future__ import annotations

import argparse
import json
import logging
import os
import re
import signal
import sys
import time
import uuid
from pathlib import Path, PurePosixPath
from concurrent.futures import Future, ThreadPoolExecutor

from psycopg.types.json import Jsonb

import shutil
import subprocess
import tarfile
import tempfile
import threading

import characters
import songs
import squeeze
import claude_runner
from agent_env import validate_gpu_payload
import drive_out
from common import STATE_SQL, Storage, alert, connect, record_usage
from runpod_client import TERMINAL, MockRunPod, RunPod

log = logging.getLogger("orchestrator")

GPU_KINDS = ("transcribe", "render", "qa", "tts")
CLAUDE_KINDS = ("plan", "refix")
MAX_IN_FLIGHT = int(os.environ.get("MAX_IN_FLIGHT", "0"))       # 0 = no limit: RunPod max workers caps it
RUNPOD_MAX_WORKERS = int(os.environ.get("RUNPOD_MAX_WORKERS", "10"))
HARD_STOP_S = float(os.environ.get("HARD_STOP_S", "30"))
DAILY_BUDGET = float(os.environ.get("RUNPOD_DAILY_BUDGET_USD", "10"))
GPU_PRICE_PER_S = float(os.environ.get("GPU_PRICE_PER_S", "0.00053"))
# list prices per character for the usage meter (estimates; the bill is the provider's)
TTS_USD_PER_CHAR = {"fish": float(os.environ.get("FISH_USD_PER_CHAR", "0.000015")),
                    "elevenlabs": float(os.environ.get("ELEVENLABS_USD_PER_CHAR", "0.00018"))}
MAX_CLAUDE = int(os.environ.get("MAX_CLAUDE", "1"))
QA_RETRIES = int(os.environ.get("QA_RETRIES", "2"))
GPU_RETRIES = int(os.environ.get("GPU_RETRIES", "2"))
PLAN_RETRIES = int(os.environ.get("PLAN_RETRIES", "1"))
TICK_S = float(os.environ.get("TICK_S", "5"))
FIX_GRACE_S = float(os.environ.get("FIX_GRACE_S", "15"))
APP_URL = (f"https://{os.environ.get('APP_HOST') or 'app.' + os.environ['DOMAIN']}"
           if os.environ.get("APP_HOST") or os.environ.get("DOMAIN") else "the swipe app")
DRIVE_OUT = os.environ.get("DRIVE_OUTPUT_FOLDER_ID") or ""
DAILY_PLAN_HOUR = int(os.environ.get("DAILY_PLAN_HOUR", "0"))   # brand-local hour the daily plan may start
DAILY_SKILL = {"depthme": "depthme-daily-10"}
PAIR_WAIT_S = float(os.environ.get("PAIR_WAIT_S", "120"))      # a camera take waits this long for its screen (app uploads send both together)
PAIR_WINDOW_H = 6                                              # camera and screen recorded within 6 h
PAIR_PY = ".claude/skills/james-intake/scripts/pair.py"
WORK_DIR = os.environ.get("WORK_DIR", "/work")
PIECE_ALERT_MIN = int(os.environ.get("PIECE_ALERT_MIN", "10"))      # batches this big also get "N more ready"
PIECE_ALERT_EVERY_S = float(os.environ.get("PIECE_ALERT_EVERY_S", "300"))
DISK_ALERT_PCT = float(os.environ.get("DISK_ALERT_PCT", "80"))
ETA_EVERY_S = float(os.environ.get("ETA_EVERY_S", "30"))
# planning numbers from out/autopilot-blueprint.html, used until there are 3 finished jobs of a kind
DEFAULT_SECONDS = {"transcribe": 180, "plan": 480, "plan:daily": 360, "refix": 300, "tts": 30, "qa": 180,
                   "render:9x16": 360, "render:16x9": 1200, "render:4x5": 60, "app:4x5": 60}
NO_ARCHIVE_EXT = {".mp4", ".mov", ".m4v", ".mkv", ".webm", ".insv", ".mts", ".avi", ".lrv"}   # never duplicate raw video
ARCHIVE_MAX_FILE = 25 << 20
DRIVE_MAX_TRIES = int(os.environ.get("DRIVE_MAX_TRIES", "8"))
def _load_brands() -> dict:
    """Brand registry shared with the app: deploy/brands.json (mounted at /config/brands.json)."""
    for f in (os.environ.get("BRANDS_FILE"), "/config/brands.json",
              (lambda ps: ps[2] / "brands.json" if len(ps) > 2 else None)(Path(__file__).resolve().parents)):
        if f and Path(f).is_file():
            return {b["id"]: b for b in json.loads(Path(f).read_text())}
    return {"dan": {"id": "dan", "name": "Dan"}, "depthme": {"id": "depthme", "name": "DepthMe"}}


BRAND_DIR = {k: v.get("name", k) for k, v in _load_brands().items()}
DEFAULT_BRAND = next(iter(BRAND_DIR))
_tls = threading.local()


def _clients():
    """Per-thread R2 + Drive clients for the Drive worker thread."""
    if not hasattr(_tls, "store"):
        _tls.store, _tls.drive = Storage(), drive_out.make()
    return _tls.store, _tls.drive


def _brand_root(drive, brand: str) -> str:
    """DRIVE_OUTPUT_FOLDER_ID_<BRAND> if set (that brand's own output folder), else <OUTPUT>/<Brand name>."""
    own = os.environ.get(f"DRIVE_OUTPUT_FOLDER_ID_{brand.upper().replace('-', '_')}")
    return own or drive.folder(DRIVE_OUT, BRAND_DIR.get(brand, brand))


def _batch_folder(drive, brand: str, created, title: str) -> str:
    root = _brand_root(drive, brand)
    return drive.folder(root, f"{created:%Y-%m-%d} {PurePosixPath(title).stem}")


def task_piece_to_drive(p: dict) -> dict:
    """Upload one ready piece: `<n> - <title>.mp4`, the thumb and a .txt (carousels: a subfolder with the
    slide PNGs). Returns {"drive_file_id"}."""
    store, drive = _clients()
    folder = _batch_folder(drive, p["brand"], p["src_created"], p["src_title"])
    base = drive_out.clean(f"{p['n']} - {p['title'] or p['recipe']}")
    tags = " ".join("#" + t for t in (p["hashtags"] or []))
    txt = (f"Title: {p['title'] or ''}\nHook: {p['hook'] or ''}\n\nCaption:\n{p['caption'] or ''}\n\n"
           f"Hashtags: {tags}\nPlatforms: {', '.join(p['platforms'] or [])}\nFormat: {p['format']}\n"
           f"Brand: {p['brand']}\nPiece id: {p['id']}\n")
    with tempfile.TemporaryDirectory() as tmp:
        def put(key: str, parent: str, name: str) -> str:
            local = os.path.join(tmp, drive_out.clean(name))
            store.get_file(key, local)
            return drive.upload(parent, name, local)
        if p["format"] == "4x5":
            target = drive.folder(folder, base)
            for k in range(1, len((p["slides"] or {}).get("slides") or []) + 1):
                put(f"pieces/{p['id']}/slide-{k}.png", target, f"slide-{k}.png")
            result_id = target
        else:
            target = folder
            result_id = put(p["video_key"], folder, f"{base}.mp4")
        if p["thumb_key"]:
            put(p["thumb_key"], target, f"{base}.jpg")
        Path(tmp, "post.txt").write_text(txt)
        drive.upload(target, f"{base}.txt", str(Path(tmp, "post.txt")))
    return {"drive_file_id": result_id}


def task_archive_upload(s: dict) -> dict:
    """App recording/upload -> DRIVE_OUTPUT_FOLDER_ID/<Brand>/App uploads/."""
    store, drive = _clients()
    folder = drive.folder(_brand_root(drive, s["brand"]), "App uploads")
    ext = PurePosixPath(s["r2_key"]).suffix
    name = f"{s['created']:%Y-%m-%d} {PurePosixPath(s['title']).stem}{ext}"
    with tempfile.TemporaryDirectory() as tmp:
        local = os.path.join(tmp, "raw" + ext)
        store.get_file(s["r2_key"], local)
        return {"archive_drive_id": drive.upload(folder, name, local)}


def task_transcript_to_drive(s: dict) -> dict:
    store, drive = _clients()
    folder = _batch_folder(drive, s["brand"], s["created"], s["title"])
    with tempfile.TemporaryDirectory() as tmp:
        local = os.path.join(tmp, "transcript.json")
        store.get_file(f"sources/{s['id']}/transcript.json", local)
        return {"transcript_drive_id": drive.upload(folder, "_transcript.json", local)}


def _safe_extract(tar: tarfile.TarFile, dest: Path) -> None:
    """Plain files and folders only, never outside dest (bundles are written by Claude)."""
    root = dest.resolve()
    for m in tar.getmembers():
        target = (dest / m.name).resolve()
        if not (m.isfile() or m.isdir()) or (target != root and root not in target.parents):
            continue
        if m.isdir():
            target.mkdir(parents=True, exist_ok=True)
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        with tar.extractfile(m) as src, open(target, "wb") as dst:
            shutil.copyfileobj(src, dst)


def _lite_tar(src_dir: Path, dest: Path) -> int:
    """Re-pack a folder without video files or anything over 25 MB (the backtrace copy)."""
    n = 0
    with tarfile.open(dest, "w:gz") as tar:
        for f in sorted(src_dir.rglob("*")):
            if f.is_file() and f.suffix.lower() not in NO_ARCHIVE_EXT and f.stat().st_size <= ARCHIVE_MAX_FILE:
                tar.add(f, arcname=str(f.relative_to(src_dir)))
                n += 1
    return n


def task_archive_job(a: dict) -> dict:
    """Backtrace: one finished job -> <brand>/<date> <source>/_jobs/<job_id>/ on Drive."""
    store, drive = _clients()
    folder = drive.folder(drive.folder(_batch_folder(drive, a["brand"], a["src_created"], a["src_title"]), "_jobs"),
                          str(a["id"]))
    payload = a["payload"] or {}
    out = {"folder": folder}
    with tempfile.TemporaryDirectory() as tmp:   # deleted as soon as this job's files are on Drive
        t = Path(tmp)

        def up(name: str, path: Path) -> str:
            return drive.upload(folder, name, str(path))

        def from_r2(key: str | None, name: str) -> str | None:
            if not key or not store.exists(key):
                return None
            store.get_file(key, str(t / name))
            return up(name, t / name)

        (t / "result.json").write_text(json.dumps({k: a.get(k) for k in (
            "id", "kind", "status", "source_id", "piece_id", "attempts", "runpod_id", "created_at", "started_at",
            "finished_at", "result")} | {"cost_usd": (a.get("result") or {}).get("cost_usd")}, indent=1, default=str))
        up("result.json", t / "result.json")
        kind, pid = a["kind"], a.get("piece_id")
        if kind == "transcribe":
            out["transcript"] = from_r2(f"sources/{a['source_id']}/transcript.json", "transcript.json")
        elif kind in ("render", "qa"):
            (t / "job.json").write_text(json.dumps(payload, indent=1, default=str))
            up("job.json", t / "job.json")
            bkey = payload.get("bundle_key")
            if bkey and store.exists(bkey):
                store.get_file(bkey, str(t / "full.tar.gz"))
                ex = t / "bundle"
                ex.mkdir()
                with tarfile.open(t / "full.tar.gz") as tar:
                    _safe_extract(tar, ex)
                (t / "full.tar.gz").unlink()
                if (ex / "render.sh").is_file():
                    up("render.sh", ex / "render.sh")
                _lite_tar(ex, t / "bundle.tar.gz")
                out["bundle"] = up("bundle.tar.gz", t / "bundle.tar.gz")
            if pid:
                from_r2(f"pieces/{pid}/qa.json", "qa.json")
        elif kind == "tts" and pid:
            from_r2(f"pieces/{pid}/words.json", "words.json")
            from_r2(f"pieces/{pid}/voice.wav", "voice.wav")
        elif kind in ("plan", "refix"):
            wd = Path(WORK_DIR, str(a["id"]))
            for name in ("slate.json", "claude.json", "slides.json"):
                if (wd / name).is_file():
                    up(name, wd / name)
            if wd.is_dir() and _lite_tar(wd, t / "planner.tar.gz"):
                up("planner.tar.gz", t / "planner.tar.gz")
    return out


# ------------------------------------------------------------------ lessons loop (library/lessons/README.md)
# TODO(LESSONS_REPO_JAMES): James' lessons belong in his own repo (README). Until that repo is wired in, they go
# under library/lessons/james/ in this engine repo; set LESSONS_REPO_JAMES later and commit there instead.
LESSON_DIRS = {"james": "library/lessons/james"}
LESSON_AUTO_MIN = int(os.environ.get("LESSON_AUTO_MIN", "3"))      # same fix note this often -> 'auto' proposal
LESSON_AUTO_EVERY_S = float(os.environ.get("LESSON_AUTO_EVERY_S", "600"))


def _git(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(["git", "-C", claude_runner.ENGINE, *args], capture_output=True, text=True, timeout=180,
                          env=dict(os.environ, GIT_TERMINAL_PROMPT="0",
                                   GIT_AUTHOR_NAME=os.environ.get("GIT_AUTHOR_NAME", "Dan Autopilot"),
                                   GIT_AUTHOR_EMAIL=os.environ.get("GIT_AUTHOR_EMAIL", "autopilot@localhost"),
                                   GIT_COMMITTER_NAME=os.environ.get("GIT_AUTHOR_NAME", "Dan Autopilot"),
                                   GIT_COMMITTER_EMAIL=os.environ.get("GIT_AUTHOR_EMAIL", "autopilot@localhost")))


def _git_err(r: subprocess.CompletedProcess) -> str:
    return re.sub(r"://[^/@\s]+@", "://***@", (r.stderr or r.stdout or "").strip())[-300:]   # never echo a token


def task_lesson(p: dict) -> dict:
    """Claude (MODE=lesson) writes the lesson file + skill links; we commit and push with git's own credentials.
    Returns {"ok", "commit_sha", "lesson_file", "error"}."""
    if _git("rev-parse", "--is-inside-work-tree").returncode:
        return {"ok": False, "error": f"{claude_runner.ENGINE} is not a git checkout: clone the engine repo there "
                                      "(deploy key with push access) so approved lessons can be committed"}
    # start from the latest engine (other lessons / merges may have landed since the last one)
    r = _git("pull", "--rebase", "--autostash")
    if r.returncode:
        return {"ok": False, "error": f"git pull failed: {_git_err(r)}"}
    day = time.strftime("%Y-%m-%d")
    ldir = LESSON_DIRS.get(p["brand"], "library/lessons")
    res = claude_runner.run({"id": f"lesson-{p['id']}", "kind": "lesson", "source_id": None, "piece_id": None,
                             "payload": {"id": p["id"], "brand": p["brand"], "text": p["text"], "source": p["source"],
                                         "date": day, "dir": ldir}})
    out = res.get("result") or {}
    f, name = str(out.get("lesson_file") or ""), str(out.get("name") or "")
    if not res.get("ok") or not f:
        return {"ok": False, "error": f"claude: {res.get('error') or 'no lesson_file in its answer'}"[:500]}
    if not (f.startswith(ldir + "/") and f.endswith(".md") and ".." not in f and Path(claude_runner.ENGINE, f).is_file()):
        return {"ok": False, "error": f"claude wrote an unexpected lesson path: {f[:200]}"}
    name = re.sub(r"[^a-z0-9-]", "", name.lower()) or Path(f).stem
    if _git("add", "-A", "--", "library/lessons", ".claude/skills").returncode:
        return {"ok": False, "lesson_file": f, "error": "git add failed"}
    if not _git("diff", "--cached", "--quiet").returncode:
        return {"ok": False, "lesson_file": f, "error": "nothing changed in the engine repo"}
    r = _git("commit", "-m", f"lesson: {name} (#{p['id']}, {p['brand']}, {day})")
    if r.returncode:
        return {"ok": False, "lesson_file": f, "error": f"git commit failed: {_git_err(r)}"}
    r = _git("pull", "--rebase")          # anything pushed while Claude was writing
    if r.returncode:
        _git("rebase", "--abort")
        return {"ok": False, "lesson_file": f, "error": f"git rebase failed: {_git_err(r)}"}
    sha = _git("rev-parse", "HEAD").stdout.strip()
    r = _git("push")
    if r.returncode:
        return {"ok": False, "commit_sha": sha, "lesson_file": f, "error": f"committed, push failed: {_git_err(r)}"}
    return {"ok": True, "commit_sha": sha, "lesson_file": f, "name": name}


def _stem(title: str) -> str:
    t = PurePosixPath(title or "").stem.lower()
    for w in ("camera", "cam", "face", "screen", "screenrec", "screen recording", "screen_recording", "capture"):
        t = t.replace(w, "")
    return "".join(ch for ch in t if ch.isalnum())


def task_pair(a: dict) -> dict:
    """james-intake: download both recordings, run pair.py (CPU), keep pair.json in R2."""
    store, _ = _clients()
    with tempfile.TemporaryDirectory() as tmp:   # both raw files are deleted as soon as pairing ends
        cam = os.path.join(tmp, "camera" + PurePosixPath(a["cam_key"]).suffix)
        scr = os.path.join(tmp, "screen" + PurePosixPath(a["scr_key"]).suffix)
        out = os.path.join(tmp, "pair.json")
        if os.environ.get("MOCK_PAIR") == "1":
            res = {"ok": a["cam_title"] != "nomatch", "method": "name", "lag_s": 0.0, "confidence": 0.5,
                   "flags": {"lag_unknown": True}, "span_in_s": 0.0, "span_out_s": 60.0, "mock": True}
            if not res["ok"]:
                res["reason"] = "mock: no match"
        else:
            store.get_file(a["cam_key"], cam)
            store.get_file(a["scr_key"], scr)
            r = subprocess.run([sys.executable, str(Path(claude_runner.ENGINE, PAIR_PY)), cam, scr, "--out", out],
                               capture_output=True, text=True, timeout=1800)
            if not os.path.exists(out):
                raise RuntimeError(f"pair.py exit {r.returncode}: {(r.stderr or r.stdout)[-500:]}")
            res = json.loads(Path(out).read_text())
            res.pop("camera", None), res.pop("screen", None)   # local temp paths
        Path(out).write_text(json.dumps(res, indent=1))
        store.put_file(out, f"sources/{a['cam_id']}/pair.json")
    return res


def probe_source(store: Storage, key: str) -> dict:
    """Size, rotation, display size, codec and HDR transfer of a raw file in R2 (ffprobe reads only the header)."""
    try:
        src = store.presign(key)
        r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                            "stream=width,height,codec_name,color_transfer,r_frame_rate:stream_side_data=rotation:format=duration",
                            "-of", "json", src], capture_output=True, text=True, timeout=120)
        d = json.loads(r.stdout or "{}"); s = (d.get("streams") or [{}])[0]
        rot = next((int(x.get("rotation")) for x in s.get("side_data_list") or [] if x.get("rotation") is not None), 0)
        w, h = int(s.get("width") or 0), int(s.get("height") or 0)
        dw, dh = (h, w) if rot % 180 else (w, h)
        return {"width": w, "height": h, "rotation": rot, "display_w": dw, "display_h": dh,
                "orientation": "portrait" if dh > dw else "landscape", "codec": s.get("codec_name"),
                "hdr": s.get("color_transfer") in ("arib-std-b67", "smpte2084"), "transfer": s.get("color_transfer"),
                "fps": s.get("r_frame_rate"), "duration_s": float((d.get("format") or {}).get("duration") or 0)}
    except Exception as e:  # noqa: BLE001 - planning still works without it
        return {"error": str(e)[:200]}


def task_ugc(s: dict) -> dict:
    """UGC (track 'ugc'): strip metadata + a light per-file grade (ugc.py), upload as the piece's video."""
    import ugc
    store, _ = _clients()
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, "in" + (PurePosixPath(s["r2_key"]).suffix or ".mp4"))
        out, thumb = os.path.join(tmp, "video.mp4"), os.path.join(tmp, "thumb.jpg")
        store.get_file(s["r2_key"], src)
        res = ugc.refresh(src, out, thumb, seed=s["id"])
        store.put_file(out, f"pieces/{s['piece_id']}/video.mp4")
        store.put_file(thumb, f"pieces/{s['piece_id']}/thumb.jpg")
    return res


def task_restore(s: dict) -> dict:
    """Bring a source's raw file and transcript back into R2 from Drive (after R2's 7-day delete)."""
    store, drive = _clients()
    restored = []
    with tempfile.TemporaryDirectory() as tmp:
        for key, fid in ((s["r2_key"], s["raw_drive_id"]),
                         (f"sources/{s['id']}/transcript.json", s["transcript_drive_id"])):
            if not key or store.exists(key):
                continue
            if not fid:
                raise RuntimeError(f"{key} is gone from R2 and has no copy on Drive")
            local = os.path.join(tmp, PurePosixPath(key).name)
            drive.download(fid, local)
            store.put_file(local, key)
            restored.append(key)
    return {"restored": restored}


def transcribe_job(job_id: str, source_id: str, src_key: str) -> dict:
    """job.json for a transcribe job (CONTRACTS "Render bundle"); the GPU worker runs faster-whisper
    large-v3 itself, so there is no bundle and no entry script."""
    ext = PurePosixPath(src_key).suffix or ".mp4"
    return {
        "job_id": job_id, "kind": "transcribe", "piece_id": None, "source_id": source_id,
        "inputs": [{"r2_key": src_key, "path": f"in/original{ext}"}],
        "entry": None,
        "outputs": [{"path": "out/transcript.json", "r2_key": f"sources/{source_id}/transcript.json"}],
        # language pinned: with none, batched whisper guessed per chunk and wrote "kwa kwa kwa..." (Swahili) over
        # James' English for 22-79 s (2026-12-02). Every brand speaks English; TRANSCRIBE_LANGUAGE overrides.
        "env": {"WHISPER_MODEL": "large-v3", "WORD_TIMESTAMPS": "1", "LANGUAGE": os.environ.get("TRANSCRIBE_LANGUAGE", "en")},
        "timeout_s": 3600,
    }


class Orchestrator:
    def __init__(self) -> None:
        self.db = connect()
        if self.db.execute("SELECT 1 FROM pg_class WHERE relname = 'autopilot_state'").fetchone() is None:
            self.db.execute(STATE_SQL)  # least-privilege roles may not CREATE; initdb/04 makes the table
        self.store = Storage()
        self.gpu = MockRunPod(self.store) if os.environ.get("MOCK_RUNPOD") == "1" else RunPod()
        self.pool = ThreadPoolExecutor(max_workers=MAX_CLAUDE, thread_name_prefix="claude")
        self.claude: dict[str, Future] = {}
        self.auth_alerted = 0.0
        self.idle_since: float | None = None      # hard stop: when RunPod first looked idle-but-up
        self.workers_checked = False              # restore max workers once after every start
        self.budget_blocked = False
        self.drive_pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="drive")
        self.drive_tasks: dict[str, tuple[dict, Future]] = {}
        self.pair_pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="pair")
        self.pair_tasks: dict[str, tuple[dict, Future]] = {}
        self.ugc_pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="ugc")
        self.ugc_tasks: dict[str, tuple[dict, Future]] = {}
        self.copy_pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="copy")
        self.postfix_pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="postfix")
        self.postfix_tasks: dict[str, Future] = {}
        self.copy_tasks: dict[str, tuple[dict, Future]] = {}
        self.inputs_ok: dict[str, float] = {}
        self.est_cache: dict[str, float] = {}
        self.last_eta = 0.0
        self.last_disk = 0.0   # source id -> when its R2 files were last seen
        self.p5 = characters.Lane(self)   # lora_train + ugc_gen (characters.py)
        self.songs = songs.Lane(self)     # lyric videos, no Claude (songs.py)
        self.song_alerts: set[str] = set()
        self.squeeze = squeeze.Squeeze(self)   # variants, then R2 cleanup (library/REPURPOSE_STRATEGY.md)
        self.recover()
        try:   # Storyblocks for the planner without its keys (localhost only; storyblocks_broker.py)
            import storyblocks_broker
            storyblocks_broker.serve(self.store)
        except Exception as e:  # noqa: BLE001 - planning still works, just without Storyblocks
            log.warning("storyblocks broker not started: %s", e)

    def state(self, key: str) -> str | None:
        r = self.db.execute("SELECT value FROM autopilot_state WHERE key=%s", (key,)).fetchone()
        return r["value"] if r else None

    def set_state(self, key: str, value: str) -> None:
        self.db.execute("INSERT INTO autopilot_state(key,value) VALUES (%s,%s) "
                        "ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()", (key, value))

    # ------------------------------------------------------------ startup
    def recover(self) -> None:
        """Claude jobs that were running when we died have no process any more: queue them again.
        GPU jobs keep running on RunPod and are simply polled again."""
        n = self.db.execute("UPDATE jobs SET status='queued', updated_at=now() "
                            "WHERE status='running' AND kind IN ('plan','refix')").rowcount
        if n:
            log.info("re-queued %d interrupted Claude job(s)", n)
        # UGC refreshes run in this process: one cut short by a restart goes back to the queue
        self.db.execute("DELETE FROM pieces WHERE recipe='ugc-refresh' AND status='rendering'")
        n = self.db.execute("UPDATE sources SET status='uploaded', updated_at=now() "
                            "WHERE track='ugc' AND status='rendering'").rowcount
        if n:
            log.info("re-queued %d interrupted UGC refresh(es)", n)

    # ------------------------------------------------------------ progress helpers
    def stamp(self, table: str, oid, stage: str) -> None:
        assert table in ("sources", "pieces")
        if oid:
            self.db.execute(f"UPDATE {table} SET stage_times = stage_times || jsonb_build_object(%s::text, now()) "
                            "WHERE id=%s", (stage, oid))

    def est(self, kind: str, fmt: str | None = None) -> float:
        """Median seconds of the last 30 finished jobs of this kind (and piece format / daily plan);
        the blueprint's planning numbers until there are 3 of them."""
        key = f"{kind}:{fmt}" if fmt else kind
        if key in self.est_cache:
            return self.est_cache[key]
        cond, args = "", [kind]
        if kind in ("render", "qa", "tts") and fmt:
            cond, args = " AND p.format=%s", [kind, fmt]
        elif kind == "plan":
            cond = " AND s.kind IS NOT DISTINCT FROM 'daily'" if fmt == "daily" else " AND s.kind IS DISTINCT FROM 'daily'"
        r = self.db.execute(
            "SELECT count(*) n, percentile_cont(0.5) WITHIN GROUP (ORDER BY secs) med FROM ("
            " SELECT extract(epoch FROM j.finished_at - j.started_at) secs FROM jobs j"
            " LEFT JOIN pieces p ON p.id=j.piece_id LEFT JOIN sources s ON s.id=j.source_id"
            f" WHERE j.kind=%s AND j.status='done' AND j.started_at IS NOT NULL AND j.finished_at IS NOT NULL{cond}"
            " ORDER BY j.finished_at DESC LIMIT 30) x", args).fetchone()
        val = float(r["med"]) if r["n"] >= 3 else float(DEFAULT_SECONDS.get(key, DEFAULT_SECONDS.get(kind, 300)))
        self.est_cache[key] = val
        return val

    # ------------------------------------------------------------ 0. intake
    def intake_uploaded(self) -> None:
        """The only writer of transcribe jobs (CONTRACTS "Brands and intake"). Idempotent: the source
        moves uploaded -> transcribing in the same transaction, and never gets a second job."""
        rows = self.db.execute("SELECT id, r2_key, kind, to_jsonb(sources)->'song' AS song FROM sources WHERE status='uploaded' AND r2_key IS NOT NULL "
                               "AND (track IS NULL OR (track='camera' AND (pair ? 'ok' OR pair ? 'camera_only'))) "   # James: paired first
                               "ORDER BY created_at").fetchall()
        for r in rows:
            sid, jid = str(r["id"]), str(uuid.uuid4())
            if r["kind"] == "song":   # listens with its own script (bundle): the built-in one filters for speech
                try:
                    self.store.put_bytes(songs.bundle(songs.LISTEN), f"bundles/{jid}.tar.gz")
                except Exception as e:  # noqa: BLE001 - stays 'uploaded' and is tried again; the other brands' videos go on
                    log.warning("song %s cannot be sent yet: %s", sid, e)
                    if sid not in self.song_alerts:
                        self.song_alerts.add(sid)
                        alert(f"Creator OS: a song is waiting, its lyric kit could not be sent: {e}. Run sync_engine.sh if the kit is missing."[:500])
                    continue
                payload = songs.transcribe_job(jid, sid, r["r2_key"], r["song"] or {})
            else:
                payload = transcribe_job(jid, sid, r["r2_key"])
            with self.db.transaction():
                moved = self.db.execute(
                    "UPDATE sources SET status='transcribing', error=NULL, updated_at=now(), stage_times = stage_times "
                    "|| jsonb_build_object('queued', coalesce(stage_times->>'queued', created_at::text), 'transcribing', now()) "
                    "WHERE id=%s AND status='uploaded'", (sid,)).rowcount
                if not moved or self.db.execute("SELECT 1 FROM jobs WHERE source_id=%s AND kind='transcribe'",
                                                (sid,)).fetchone():
                    continue
                self.db.execute("INSERT INTO jobs (id, kind, source_id, payload) VALUES (%s,'transcribe',%s,%s)",
                                (jid, sid, Jsonb(payload)))
            log.info("source %s uploaded -> transcribe job %s", sid, jid)

    # ------------------------------------------------------------ 0a. James pairing
    def pair_sources(self) -> None:
        """Camera + screen of one session -> pair.py. A camera alone for PAIR_WAIT_S goes on camera-only."""
        for key, (a, fut) in list(self.pair_tasks.items()):
            if not fut.done():
                continue
            del self.pair_tasks[key]
            try:
                res = fut.result()
            except Exception as e:  # noqa: BLE001 - back to waiting, tried again next tick
                log.warning("pairing %s failed: %s", key, e)
                self.db.execute("UPDATE sources SET status='uploaded' WHERE id = ANY(%s::uuid[]) AND status='pairing'",
                                ([a["cam_id"], a["scr_id"]],))
                continue
            nudge = a.get("cam_nudge") or {}
            if nudge.get("lag_set_by") == "app" and nudge.get("lag_s") is not None:
                # James set the lag by hand in the app: it wins over the tool's estimate
                res = {**res, "ok": True, "lag_s": float(nudge["lag_s"]), "lag_set_by": "app",
                       "tool_lag_s": res.get("lag_s"), "tool_ok": res.get("ok")}
            with self.db.transaction():
                if res.get("ok"):
                    self.db.execute("UPDATE sources SET status='uploaded', pair_id=%s, pair=%s, updated_at=now() "
                                    "WHERE id=%s", (a["scr_id"], Jsonb(res), a["cam_id"]))
                    self.db.execute("UPDATE sources SET status='paired', pair_id=%s, pair=%s, updated_at=now(), "
                                    "stage_times = stage_times || jsonb_build_object('paired', now()) WHERE id=%s",
                                    (a["cam_id"], Jsonb(res), a["scr_id"]))
                else:
                    self.db.execute("UPDATE sources SET status='unmatched', pair=%s, error=%s, updated_at=now() "
                                    "WHERE id = ANY(%s::uuid[])", (Jsonb(res), f"pairing: {res.get('reason')}"[:500],
                                                                   [a["cam_id"], a["scr_id"]]))
            if res.get("ok"):
                log.info("paired %s + %s (%s, lag %.2f s)", a["cam_title"], a["scr_title"], res.get("method"),
                         float(res.get("lag_s") or 0))
            else:
                alert(f"Creator OS: James' \"{a['cam_title']}\" and \"{a['scr_title']}\" could not be paired "
                      f"({res.get('reason')}). Pair them by hand in the app (Needs pairing).")
        rows = self.db.execute("SELECT id, title, track, r2_key, brand, created_at, pair, "
                               "extract(epoch FROM now() - created_at) age FROM sources WHERE status='uploaded' "
                               "AND track IS NOT NULL AND NOT coalesce(pair ? 'ok' OR pair ? 'camera_only', false) AND r2_key IS NOT NULL "
                               "ORDER BY created_at").fetchall()
        screens = [r for r in rows if r["track"] == "screen"]
        for cam in (r for r in rows if r["track"] == "camera"):
            cands = [x for x in screens if x["brand"] == cam["brand"] and (
                abs((x["created_at"] - cam["created_at"]).total_seconds()) <= PAIR_WINDOW_H * 3600
                or (_stem(x["title"]) and _stem(x["title"]) == _stem(cam["title"])))]
            if cands:
                scr = min(cands, key=lambda x: (_stem(x["title"]) != _stem(cam["title"]),
                                               abs((x["created_at"] - cam["created_at"]).total_seconds())))
                screens.remove(scr)
                self.db.execute("UPDATE sources SET status='pairing', updated_at=now() WHERE id = ANY(%s::uuid[])",
                                ([str(cam["id"]), str(scr["id"])],))
                a = {"cam_nudge": cam["pair"], "cam_id": str(cam["id"]), "scr_id": str(scr["id"]), "cam_key": cam["r2_key"],
                     "scr_key": scr["r2_key"], "cam_title": cam["title"], "scr_title": scr["title"]}
                self.pair_tasks[a["cam_id"]] = (a, self.pair_pool.submit(task_pair, a))
                log.info("pairing %s with %s", cam["title"], scr["title"])
            elif cam["age"] >= PAIR_WAIT_S:
                self.db.execute("UPDATE sources SET pair = coalesce(pair, '{}') || %s WHERE id=%s",
                                (Jsonb({"camera_only": True}), cam["id"]))
                log.info("%s: no screen recording after %d s, camera-only", cam["title"], int(cam["age"]))

    # ------------------------------------------------------------ 0b. daily sources
    def daily_sources(self) -> None:
        """CONTRACTS "DepthMe 10-a-day": one `daily` source per brand-local day for each brand with active
        brand_slots, and its plan job. Idempotent on drive_file_id '<brand>-daily-<YYYY-MM-DD>'."""
        brands = self.db.execute(
            "SELECT brand, min(tz) tz, count(*) n FROM brand_slots WHERE active GROUP BY brand").fetchall()
        for b in brands:
            day, hour = (lambda r: (r["d"], r["h"]))(self.db.execute(
                "SELECT (now() AT TIME ZONE %s)::date d, extract(hour FROM now() AT TIME ZONE %s)::int h",
                (b["tz"], b["tz"])).fetchone())
            fid = f"{b['brand']}-daily-{day:%Y-%m-%d}"
            if hour < DAILY_PLAN_HOUR or self.db.execute("SELECT 1 FROM sources WHERE drive_file_id=%s",
                                                         (fid,)).fetchone():
                continue
            if self.spent_today() >= DAILY_BUDGET:
                continue   # no plan (Claude) for pieces the GPU could not render today; retried next tick
            skill = DAILY_SKILL.get(b["brand"], f"{b['brand']}-daily")
            with self.db.transaction():
                row = self.db.execute(
                    "INSERT INTO sources (drive_file_id, title, kind, status, brand, stage_times) VALUES (%s,%s,'daily','planning',%s,"
                    " jsonb_build_object('queued', now(), 'planning', now())) "
                    "ON CONFLICT (drive_file_id) DO NOTHING RETURNING id",
                    (fid, f"{BRAND_DIR.get(b['brand'], b['brand']).split()[0]} daily {day:%Y-%m-%d}", b["brand"])).fetchone()
                if not row:
                    continue
                self.db.execute("INSERT INTO jobs (kind, source_id, payload) VALUES ('plan',%s,%s)",
                                (row["id"], Jsonb({"skill": skill, "date": f"{day:%Y-%m-%d}", "slots": b["n"]})))
            log.info("daily source %s (%d active slots) -> plan job with %s", fid, b["n"], skill)

    # ------------------------------------------------------------ 1. fix requests
    def sweep_fix_requests(self) -> None:
        """Swipe-up notes -> refix jobs. Waits 15 s after the swipe: the app allows a 5 s undo
        (content-db skill). Videos move to `planned` (fresh QA retries) as the job is made.
        Carousels (4x5) stay `fix_requested` until Claude rewrites the slides (`set-slides` moves them
        to `planned`), so the app never re-renders the old slides in between."""
        rows = self.db.execute(
            "SELECT p.id, p.source_id, p.fix_note, p.format FROM pieces p WHERE p.status='fix_requested' "
            "AND p.recipe IS DISTINCT FROM 'lyric-video' "   # songs.py does those itself
            "AND p.updated_at < now() - make_interval(secs => %s) "
            "AND NOT EXISTS (SELECT 1 FROM jobs j WHERE j.piece_id=p.id AND j.kind='refix' "
            "                AND (j.status IN ('queued','running') OR j.created_at >= p.updated_at)) "
            "ORDER BY p.updated_at", (FIX_GRACE_S,)).fetchall()
        for r in rows:
            with self.db.transaction():
                if r["format"] != "4x5":
                    moved = self.db.execute(
                        "UPDATE pieces SET status='planned', attempts=0, updated_at=now(), "
                        "stage_times = stage_times || jsonb_build_object('queued', now()) "
                        "WHERE id=%s AND status='fix_requested'", (r["id"],)).rowcount
                    if not moved:
                        continue
                self.db.execute("INSERT INTO jobs (kind, source_id, piece_id, payload) VALUES ('refix',%s,%s,%s)",
                                (r["source_id"], r["id"], Jsonb({"reason": "fix", "fix_note": r["fix_note"],
                                                                 "format": r["format"]})))
            log.info("fix request on piece %s -> refix job", r["id"])

    # ------------------------------------------------------------ 2. GPU dispatch
    def spent_today(self) -> float:
        return float(self.db.execute(
            "SELECT coalesce(sum((result->>'cost_usd')::numeric), 0) c FROM jobs WHERE kind = ANY(%s) "
            "AND result ? 'cost_usd' AND updated_at >= date_trunc('day', now())",
            (list(GPU_KINDS) + ["lora_train", "ugc_gen"],)).fetchone()["c"])

    def deps_done(self, j: dict) -> bool:
        """A render that needs a voice waits for its `tts` job(s) (payload.after). If one failed for good,
        the render is parked with it."""
        after = (j["payload"] or {}).get("after") or []
        if not after:
            return True
        st = [r["status"] for r in self.db.execute("SELECT status FROM jobs WHERE id = ANY(%s::uuid[])",
                                                    (after,)).fetchall()]
        if "failed" in st:
            self.db.execute("UPDATE jobs SET status='failed', finished_at=now(), eta_at=NULL, result=%s, updated_at=now() WHERE id=%s",
                            (Jsonb({"error": "its tts job failed"}), j["id"]))
            return False
        return len(st) == len(after) and all(x == "done" for x in st)

    def ensure_workers(self) -> bool:
        """Before a submit: undo our hard stop (or RunPod's own 7-day scale-down) once."""
        if self.workers_checked and self.state("runpod_max_workers") != "0":
            return True
        try:
            self.gpu.set_max_workers(RUNPOD_MAX_WORKERS)
        except Exception as e:  # noqa: BLE001
            log.warning("could not restore RunPod max workers: %s", e)
            return False
        self.set_state("runpod_max_workers", str(RUNPOD_MAX_WORKERS))
        self.workers_checked = True
        log.info("RunPod max workers -> %d", RUNPOD_MAX_WORKERS)
        return True

    def dispatch_gpu(self) -> None:
        paused = self.state("gpu_paused")
        if paused:   # circuit breaker (gpu_error): nothing goes to RunPod until it is cleared
            # a "N failed in a row" pause lifts itself once a NEW bundle arrives after it (Opus repaired the edit);
            # the per-plan canary below still sends only one render first. Missing assets stay paused (manual).
            fresh = "in a row" in paused and self.db.execute(
                "SELECT 1 FROM jobs j, autopilot_state s WHERE s.key='gpu_paused' AND j.kind='render' "
                "AND j.status='queued' AND j.created_at > s.updated_at LIMIT 1").fetchone()
            if not fresh:
                return
            self.db.execute("DELETE FROM autopilot_state WHERE key='gpu_paused'")
            log.info("GPU pause lifted: a repaired bundle arrived after it (%s)", paused[:120])
        limit = None
        if MAX_IN_FLIGHT > 0:
            running = self.db.execute("SELECT count(*) n FROM jobs WHERE status='running' AND kind = ANY(%s)",
                                      (list(GPU_KINDS),)).fetchone()["n"]
            limit = MAX_IN_FLIGHT - running
            if limit <= 0:
                return
        rows = self.db.execute(
            "SELECT j.*, s.title FROM jobs j LEFT JOIN sources s ON s.id=j.source_id "
            "WHERE j.status='queued' AND j.kind = ANY(%s) "
            "ORDER BY (j.kind='transcribe') DESC, j.created_at LIMIT %s", (list(GPU_KINDS), limit)).fetchall()
        if not rows:
            self.budget_blocked = False
            return
        # canary, PER PLAN: until one render of a source's newest plan has succeeded, that source sends one render at
        # a time, so a broken worker, image or new recipe fails once instead of burning the whole batch in parallel
        proven = {str(r["source_id"]) for r in self.db.execute(
            "SELECT DISTINCT r.source_id FROM jobs r WHERE r.kind='render' AND r.status='done' AND r.finished_at > "
            "coalesce((SELECT max(p.finished_at) FROM jobs p WHERE p.kind='plan' AND p.source_id=r.source_id), '-infinity')").fetchall()}
        busy = {str(r["source_id"]): r["n"] for r in self.db.execute(
            "SELECT source_id, count(*) n FROM jobs WHERE kind='render' AND status='running' GROUP BY 1").fetchall()}
        keep = []
        for r in rows:
            sid = str(r["source_id"])
            if r["kind"] == "render" and sid not in proven:
                if busy.get(sid, 0) >= 1:
                    continue
                busy[sid] = busy.get(sid, 0) + 1
            keep.append(r)
        rows = keep
        if not rows:
            return
        spent = self.spent_today()
        if spent >= DAILY_BUDGET:
            self.budget_blocked = True
            day = time.strftime("%Y-%m-%d", time.gmtime())
            if self.state("budget_alerted") != day:
                self.set_state("budget_alerted", day)
                alert(f"Creator OS: RunPod daily budget reached (${spent:.2f} of ${DAILY_BUDGET:.2f}). "
                      f"{len(rows)} GPU job(s) wait until tomorrow (UTC), or raise RUNPOD_DAILY_BUDGET_USD.")
            return
        self.budget_blocked = False
        if not self.ensure_workers():
            return
        for j in rows:
            if not self.deps_done(j) or not self.source_ready(j["source_id"]):
                continue
            payload = dict(j["payload"] or {})
            payload.setdefault("job_id", str(j["id"]))
            payload.setdefault("bundle_key", None)
            # the gate for model-written jobs: ids, bundle key, input/output prefixes, timeout, env (SECURITY.md F4)
            why = validate_gpu_payload(j, payload)
            if why:
                log.warning("refused GPU job %s: %s", j["id"], why)
                self.db.execute("UPDATE jobs SET status='failed', result=%s, updated_at=now() WHERE id=%s",
                                (Jsonb({"error": f"refused by the security gate: {why}"}), j["id"]))
                alert(f"Creator OS: refused a GPU job ({j['kind']}) that broke the job rules: {why}")
                continue
            try:
                rid = self.gpu.run(payload)
            except Exception as e:  # noqa: BLE001 - RunPod down: leave queued, try next tick
                log.warning("RunPod /run failed for job %s: %s", j["id"], e)
                return
            est = self.est(j["kind"], self._fmt(j))
            self.db.execute("UPDATE jobs SET status='running', runpod_id=%s, attempts=attempts+1, started_at=now(), "
                            f"eta_at=now() + interval '{int(est)} seconds', "
                            "updated_at=now() WHERE id=%s", (rid, j["id"]))
            if j["piece_id"]:
                self.db.execute("UPDATE pieces SET status='rendering', updated_at=now(), stage_times = stage_times "
                                "|| jsonb_build_object('rendering', now()) WHERE id=%s", (j["piece_id"],))
            if j["kind"] == "transcribe" and j["attempts"] == 0:
                alert(f"Creator OS: got \"{j['title']}\". Transcribing on the GPU now.")
            log.info("sent %s job %s -> RunPod %s", j["kind"], j["id"], rid)

    # ------------------------------------------------------------ 3. GPU poll
    def poll_gpu(self) -> None:
        rows = self.db.execute("SELECT * FROM jobs WHERE status='running' AND kind = ANY(%s)",
                               (list(GPU_KINDS),)).fetchall()
        for j in rows:
            try:
                st = self.gpu.status(j["runpod_id"])
            except Exception as e:  # noqa: BLE001
                log.warning("RunPod /status failed for %s: %s", j["runpod_id"], e)
                continue
            status = st.get("status")
            if status not in TERMINAL:
                limit = int((j["payload"] or {}).get("timeout_s") or 3600) + 1800
                age = self.db.execute("SELECT extract(epoch FROM now()-updated_at) a FROM jobs WHERE id=%s",
                                      (j["id"],)).fetchone()["a"]
                if age > limit:
                    self.gpu.cancel(j["runpod_id"])
                    # charge the whole wait: the worker may have been billed for all of it
                    cost = round(float((j["result"] or {}).get("cost_usd") or 0) + age * GPU_PRICE_PER_S, 6)
                    self.gpu_error(j, f"no result after {int(age)} s (status {status}), cancelled", None, cost)
                continue
            out = st.get("output") or {}
            # billed time estimate: (executionTime + delayTime) ms x GPU_PRICE_PER_S, summed over attempts
            secs = ((st.get("executionTime") or 0) + (st.get("delayTime") or 0)) / 1000
            cost = round(float((j["result"] or {}).get("cost_usd") or 0) + secs * GPU_PRICE_PER_S, 6)
            self.gpu_usage(j, secs)
            if status == "COMPLETED" and out.get("ok"):
                self.gpu_done(j, out, cost)
            else:
                err = st.get("error") or out.get("error") or out.get("log_tail") or status
                self.gpu_error(j, f"{status}: {str(err)[-1500:]}", out, cost)

    def gpu_usage(self, j: dict, secs: float) -> None:
        """Meter one finished GPU attempt: RunPod seconds, plus the TTS characters a render job voiced."""
        ids = {"job_id": j["id"], "piece_id": j["piece_id"], "source_id": j["source_id"]}
        record_usage(self.db, "runpod", j["kind"], gpu_s=secs, usd=secs * GPU_PRICE_PER_S, est=True, **ids)
        tts = (j["payload"] or {}).get("tts") or {}
        if tts.get("text"):
            prov = tts.get("provider") or os.environ.get("TTS_PROVIDER") or "fish"
            per_char = TTS_USD_PER_CHAR.get(prov, 0)
            record_usage(self.db, prov if prov in TTS_USD_PER_CHAR else "fish", "tts", model=tts.get("model"),
                         chars=len(tts["text"]), usd=len(tts["text"]) * per_char, est=True, **ids)

    def gpu_done(self, j: dict, out: dict, cost: float = 0.0) -> None:
        res = {k: out.get(k) for k in ("outputs", "seconds", "log_tail", "qa")}
        res["cost_usd"] = cost
        if j["kind"] == "transcribe":
            with self.db.transaction():
                self.db.execute("UPDATE jobs SET status='done', finished_at=now(), eta_at=NULL, result=%s, updated_at=now() WHERE id=%s",
                                (Jsonb(res), j["id"]))
                self.db.execute("UPDATE sources SET status='planning', updated_at=now(), stage_times = stage_times "
                                "|| jsonb_build_object('planning', now()) WHERE id=%s", (j["source_id"],))
                raw = self.db.execute("SELECT r2_key, brand, kind FROM sources WHERE id=%s", (j["source_id"],)).fetchone()
                if raw and raw["kind"] == "song":   # songs.py lays the lyrics on it; nothing to plan
                    log.info("song %s heard -> lyric videos", j["source_id"])
                    return
                geo = probe_source(self.store, raw["r2_key"]) if raw and raw["r2_key"] else {}
                self.db.execute("INSERT INTO jobs (kind, source_id, payload) VALUES ('plan',%s,%s)",
                                (j["source_id"], Jsonb({"transcribe_job_id": str(j["id"]), "source_probe": geo,
                                                           "brand": (raw or {}).get("brand"),
                                                           # an operator's re-transcribe can carry a note for the plan
                                                           "note": ((j.get("payload") or {}).get("plan_note"))})))
            log.info("transcript ready for source %s -> plan job", j["source_id"])
            return
        if j["kind"] != "render" or not j["piece_id"]:
            self.db.execute("UPDATE jobs SET status='done', finished_at=now(), eta_at=NULL, result=%s, updated_at=now() WHERE id=%s",
                            (Jsonb(res), j["id"]))
            return
        keys = {o["path"].rsplit("/", 1)[-1]: o["r2_key"] for o in (j["payload"].get("outputs") or [])}
        qa = out.get("qa")
        if qa is None and keys.get("qa.json"):
            raw = self.store.get_bytes(keys["qa.json"])
            qa = json.loads(raw) if raw else None
        qa = qa or {"pass": False, "failures": ["worker returned no qa.json"]}
        passed = bool(qa.get("pass", qa.get("ok", False)))
        with self.db.transaction():
            self.db.execute("UPDATE jobs SET status='done', finished_at=now(), eta_at=NULL, result=%s, updated_at=now() WHERE id=%s",
                            (Jsonb(res), j["id"]))
            if passed:
                self.db.execute(
                    "UPDATE pieces SET status='ready', video_key=%s, thumb_key=%s, qa=%s, drive_file_id=NULL, eta_at=NULL, "
                    "stage_times = stage_times || jsonb_build_object('qa', now(), 'ready', now()), "
                    "duration_s=COALESCE(%s, duration_s), updated_at=now() WHERE id=%s",
                    (keys.get("video.mp4"), keys.get("thumb.jpg"), Jsonb(qa), qa.get("duration_s"), j["piece_id"]))
            else:
                self.qa_failed(j, qa)
        log.info("piece %s %s", j["piece_id"], "READY" if passed else "failed QA")
        if passed:
            # a re-edit after a swipe-up lands after its batch was announced: tell Dan on its own
            r = self.db.execute("SELECT p.title FROM pieces p JOIN sources s ON s.id=p.source_id "
                                "WHERE p.id=%s AND s.status='done'", (j["piece_id"],)).fetchone()
            if r:
                alert(f"Creator OS: your fix is done. \"{r['title']}\" is back in the feed at {APP_URL}.")

    def qa_failed(self, j: dict, qa: dict) -> None:
        p = self.db.execute("UPDATE pieces SET status='qa_failed', qa=%s, attempts=attempts+1, updated_at=now(), "
                            "stage_times = stage_times || jsonb_build_object('qa', now(), 'qa_failed', now()) "
                            "WHERE id=%s RETURNING attempts, title, recipe", (Jsonb(qa), j["piece_id"])).fetchone()
        import postfix_encode
        fails = set(qa.get("fail") or [])
        if fails and fails <= postfix_encode.ENCODE_ONLY:
            log.info("piece %s failed only encoder checks %s -> postfix on the VPS (no re-edit)", j["piece_id"], sorted(fails))
            return
        if p["recipe"] == songs.RECIPE:   # fixed rules: the same spec renders the same video, and there is no edit for Claude to repair
            self.db.execute("UPDATE pieces SET attempts=%s WHERE id=%s", (QA_RETRIES + 1, j["piece_id"]))
            alert(f"Creator OS: the lyric video \"{p['title']}\" failed its checks and is parked: "
                  f"{', '.join(map(str, qa.get('failures') or qa.get('fail') or []))[:300]}")
        elif p["attempts"] <= QA_RETRIES:
            self.db.execute("INSERT INTO jobs (kind, source_id, piece_id, payload) VALUES ('refix',%s,%s,%s)",
                            (j["source_id"], j["piece_id"], Jsonb({"reason": "qa", "qa": qa})))
            log.info("piece %s QA retry %d/%d -> refix job", j["piece_id"], p["attempts"], QA_RETRIES)
        else:
            alert(f"Creator OS: \"{p['title']}\" failed QA {p['attempts']} times and is parked. "
                  f"Last failures: {', '.join(map(str, qa.get('failures') or qa.get('fail') or []))[:300]}")

    def gpu_error(self, j: dict, err: str, out: dict | None = None, cost: float = 0.0) -> None:
        """Infrastructure failure: re-sent to the GPU as is. Claude is never involved here; it only
        re-edits after a real QA failure or Dan's fix note."""
        res = {"error": err, "log_tail": (out or {}).get("log_tail"), "cost_usd": cost}
        tail = f"{err} {(out or {}).get('log_tail') or ''}"
        recent = [r["status"] for r in self.db.execute(
            "SELECT status FROM jobs WHERE kind='render' AND status IN ('done','failed') AND id<>%s "
            "ORDER BY finished_at DESC NULLS LAST LIMIT 2", (j["id"],)).fetchall()]
        why = ("the worker is missing assets" if "ASSETS MISSING" in tail
               else "3 renders in a row failed" if j["kind"] == "render" and len(recent) == 2 and set(recent) == {"failed"}
               else None)
        if why and not self.state("gpu_paused"):
            self.set_state("gpu_paused", f"{why}: {err[:300]}")
            alert(f"Creator OS: GPU work PAUSED ({why}). Last error: {err[:300]} - fix it, then resume with: "
                  "docker compose exec postgres psql -U dan dan -c \"DELETE FROM autopilot_state WHERE key='gpu_paused'\"")
        if "ASSETS MISSING" in tail:
            j = {**j, "attempts": GPU_RETRIES + 1}   # deterministic: retrying the same worker cannot help
        if j["kind"] == "render" and j["piece_id"] and "entry exited" in err and "ASSETS MISSING" not in tail:
            # the EDIT broke (a recipe command failed), not the GPU: the same bundle would fail again, so Opus
            # repairs it from the log tail (qa_failed -> refix job), up to QA_RETRIES times
            self.db.execute("UPDATE jobs SET status='failed', finished_at=now(), eta_at=NULL, result=%s, updated_at=now() "
                            "WHERE id=%s", (Jsonb(res), j["id"]))
            log_tail = ((out or {}).get("log_tail") or "")[-2500:]
            self.qa_failed(j, {"pass": False, "failures": [f"render: {err}", f"render log tail: {log_tail}"]})
            return
        if j["attempts"] <= GPU_RETRIES:
            self.db.execute("UPDATE jobs SET status='queued', runpod_id=NULL, started_at=NULL, eta_at=NULL, result=%s, updated_at=now() "
                            "WHERE id=%s", (Jsonb(res), j["id"]))
            log.warning("%s job %s failed (%s), re-sending (attempt %d)", j["kind"], j["id"], err[:200],
                        j["attempts"] + 1)
            return
        self.db.execute("UPDATE jobs SET status='failed', finished_at=now(), eta_at=NULL, result=%s, updated_at=now() WHERE id=%s",
                        (Jsonb(res), j["id"]))
        if j["kind"] == "transcribe":
            s = self.db.execute("UPDATE sources SET status='failed', error=%s, updated_at=now(), eta_at=NULL, stage_times = stage_times || jsonb_build_object('failed', now()) WHERE id=%s "
                                "RETURNING title", (f"transcribe: {err}"[:2000], j["source_id"])).fetchone()
            alert(f"Creator OS: transcribing \"{s['title']}\" failed 3 times. {err[:300]}")
        elif j["piece_id"]:
            p = self.db.execute(
                "UPDATE pieces SET status='qa_failed', attempts=GREATEST(attempts, %s), qa=%s, updated_at=now() "
                "WHERE id=%s RETURNING title", (QA_RETRIES + 1, Jsonb({"pass": False, "failures": [f"render: {err[:500]}"]}),
                                                j["piece_id"])).fetchone()
            alert(f"Creator OS: rendering \"{p['title']}\" crashed 3 times on the GPU. {err[:300]}")

    # ------------------------------------------------------------ 3b. hard stop
    def hard_stop(self) -> None:
        """RunPod bills idle workers until their idle timeout. When its queue is empty and nothing runs
        but workers are still up for HARD_STOP_S, set the endpoint's max workers to 0."""
        if self.state("runpod_max_workers") == "0":
            self.idle_since = None
            return
        ours = self.db.execute("SELECT count(*) n FROM jobs WHERE status='running' AND kind = ANY(%s)",
                               (list(GPU_KINDS),)).fetchone()["n"]
        if ours:
            self.idle_since = None
            return
        try:
            h = self.gpu.health()
        except Exception as e:  # noqa: BLE001
            log.warning("RunPod /health failed: %s", e)
            return
        jobs, workers = h.get("jobs") or {}, h.get("workers") or {}
        up = sum(v for v in workers.values() if isinstance(v, (int, float)))
        if (jobs.get("inQueue") or 0) or (jobs.get("inProgress") or 0) or not up:
            self.idle_since = None
            return
        self.idle_since = self.idle_since or time.time()
        if time.time() - self.idle_since < HARD_STOP_S:
            return
        try:
            self.gpu.set_max_workers(0)
        except Exception as e:  # noqa: BLE001
            log.warning("hard stop failed: %s", e)
            return
        self.set_state("runpod_max_workers", "0")
        self.idle_since = None
        log.info("hard stop: queue empty, %d worker(s) still up -> RunPod max workers 0", up)

    def shutdown(self) -> None:
        """Purge RunPod's queue; jobs that had not started go back to `queued` here (no attempt used)."""
        try:
            removed = self.gpu.purge_queue()
            log.info("RunPod queue purged (%s job(s))", removed)
        except Exception as e:  # noqa: BLE001
            log.warning("purge-queue failed: %s", e)
            return
        for j in self.db.execute("SELECT id, runpod_id FROM jobs WHERE status='running' AND kind = ANY(%s)",
                                 (list(GPU_KINDS),)).fetchall():
            try:
                if self.gpu.status(j["runpod_id"]).get("status") in ("IN_QUEUE", "CANCELLED", "FAILED"):
                    self.db.execute("UPDATE jobs SET status='queued', runpod_id=NULL, "
                                    "attempts=greatest(attempts-1, 0), updated_at=now() WHERE id=%s", (j["id"],))
            except Exception:  # noqa: BLE001
                pass

    # ------------------------------------------------------------ 4. Claude jobs
    def start_claude(self) -> None:
        free = MAX_CLAUDE - len(self.claude)
        if free <= 0:
            return
        rows = self.db.execute("SELECT * FROM jobs WHERE status='queued' AND kind = ANY(%s) "
                               "AND coalesce((payload->>'not_before')::timestamptz, now()) <= now() "
                               "ORDER BY (kind='refix') DESC, created_at LIMIT %s",
                               (list(CLAUDE_KINDS), free)).fetchall()
        if rows and os.environ.get("MOCK_CLAUDE") != "1":
            problem = claude_runner.auth_problem()
            if problem:
                # keep the jobs queued (no retries burnt) and tell Dan once per hour
                if time.time() - self.auth_alerted > 3600:
                    alert(f"Creator OS: {len(rows)} edit job(s) waiting. {problem}")
                    self.auth_alerted = time.time()
                return
        for j in rows:
            if not self.source_ready(j["source_id"]):
                continue
            est = self.est(j["kind"], "daily" if (j["payload"] or {}).get("skill") else None)
            self.db.execute("UPDATE jobs SET status='running', attempts=attempts+1, updated_at=now(), started_at=now(), "
                            f"eta_at=now() + interval '{int(est)} seconds' WHERE id=%s", (j["id"],))
            j = dict(j, attempts=j["attempts"] + 1)
            self.claude[str(j["id"])] = (j, self.pool.submit(claude_runner.run, j))
            log.info("claude %s job %s started", j["kind"], j["id"])

    def collect_claude(self) -> None:
        for jid, (j, fut) in list(self.claude.items()):
            if not fut.done():
                continue
            del self.claude[jid]
            if not DRIVE_OUT:
                # nothing to archive to: free the disk once the job is final (kept for a retry)
                self._clean_later = getattr(self, "_clean_later", set()) | {jid}
            res = fut.result()
            record_usage(self.db, "claude", j["kind"], job_id=jid, piece_id=j["piece_id"], source_id=j["source_id"],
                         model=os.environ.get("CLAUDE_MODEL", "claude-opus-5-5"), **(res.get("usage") or {}))
            made = self.db.execute("SELECT count(*) n FROM jobs WHERE kind='render' AND payload->>'plan_job_id'=%s",
                                   (jid,)).fetchone()["n"]
            res["render_jobs_found"] = made
            carousel = j["kind"] == "refix" and (j["payload"] or {}).get("format") == "4x5"
            if j["kind"] == "plan":
                # carousels (4x5) get no render job: the app renders them from pieces.slides
                cars = self.db.execute(
                    "SELECT count(*) n FROM pieces WHERE source_id=%s AND format='4x5' AND slides IS NOT NULL "
                    "AND created_at >= (SELECT updated_at FROM jobs WHERE id=%s)", (j["source_id"], jid)).fetchone()["n"]
                res["carousels_found"] = cars
                made += cars
            elif carousel:
                # done = Claude's set-slides moved the piece to planned during this job
                made = self.db.execute(
                    "SELECT count(*) n FROM pieces WHERE id=%s AND status='planned' "
                    "AND updated_at >= (SELECT updated_at FROM jobs WHERE id=%s)", (j["piece_id"], jid)).fetchone()["n"]
            ok = res.get("ok") and made > 0
            if ok:
                with self.db.transaction():
                    self.db.execute("UPDATE jobs SET status='done', finished_at=now(), eta_at=NULL, result=%s, updated_at=now() WHERE id=%s",
                                    (Jsonb(res), jid))
                    if j["kind"] == "plan":
                        self.db.execute("UPDATE sources SET status='rendering', updated_at=now(), stage_times = "
                                        "stage_times || jsonb_build_object('rendering', now()) WHERE id=%s",
                                        (j["source_id"],))
                    elif not carousel:
                        self.db.execute("UPDATE pieces SET status='planned', updated_at=now() WHERE id=%s",
                                        (j["piece_id"],))
                if carousel:
                    t = self.db.execute("SELECT title FROM pieces WHERE id=%s", (j["piece_id"],)).fetchone()
                    alert(f"Creator OS: your fix is done. New slides for \"{t['title']}\"; the app redraws "
                          f"them and they come back in the feed at {APP_URL}.")
                log.info("claude %s job %s done: %d render job(s), $%s", j["kind"], jid, made, res.get("cost_usd"))
                continue
            err = res.get("error") or f"finished but made {made} render job(s)"
            limited = re.search(r"hit your .{0,40}limit|usage limit", str(res.get("text") or "") + err, re.I)
            if limited and os.environ.get("FREE_PLANNER_FALLBACK", "1") == "1" and os.environ.get("OPENROUTER_API_KEY")                     and not (j["payload"] or {}).get("fallback"):
                # Opus is out: the same job runs NOW on the free model (claude_runner fallback), no 30-min wait
                self.db.execute("UPDATE jobs SET status='queued', attempts=greatest(attempts-1,0), result=%s, "
                                "payload = payload || jsonb_build_object('fallback', true), updated_at=now() WHERE id=%s",
                                (Jsonb(res), jid))
                log.warning("claude %s job %s: Opus usage limit -> re-queued on the free planner model", j["kind"], jid)
                continue
            if limited:
                # Claude account usage limit: not the plan's fault. Wait 30 min and try again, no attempt used.
                self.db.execute("UPDATE jobs SET status='queued', attempts=greatest(attempts-1,0), result=%s, "
                                "payload = payload || jsonb_build_object('not_before', now() + interval '30 minutes'), "
                                "updated_at=now() WHERE id=%s", (Jsonb(res), jid))
                log.warning("claude %s job %s hit the usage limit, waiting 30 min", j["kind"], jid)
                continue
            retries = PLAN_RETRIES if j["kind"] == "plan" else 1
            if j["attempts"] <= retries:
                self.db.execute("UPDATE jobs SET status='queued', result=%s, updated_at=now() WHERE id=%s",
                                (Jsonb(res), jid))
                log.warning("claude %s job %s failed (%s), retrying", j["kind"], jid, err[:200])
                continue
            self.db.execute("UPDATE jobs SET status='failed', finished_at=now(), eta_at=NULL, result=%s, updated_at=now() WHERE id=%s",
                            (Jsonb(res), jid))
            if j["kind"] == "plan":
                s = self.db.execute("UPDATE sources SET status='failed', error=%s, updated_at=now(), eta_at=NULL, stage_times = stage_times || jsonb_build_object('failed', now()) WHERE id=%s "
                                    "RETURNING title", (f"plan: {err}"[:2000], j["source_id"])).fetchone()
                alert(f"Creator OS: planning \"{s['title']}\" failed. {err[:300]}")
            else:
                p = self.db.execute("SELECT title, status, format, video_key, thumb_key FROM pieces WHERE id=%s",
                                    (j["piece_id"],)).fetchone()
                if p and j["payload"].get("reason") == "fix" and p["status"] in ("planned", "fix_requested"):
                    # the old render is still in R2: put it back in the feed rather than strand it
                    back = "ready" if (p["video_key"] or (p["format"] == "4x5" and p["thumb_key"])) else "qa_failed"
                    self.db.execute("UPDATE pieces SET status=%s, updated_at=now() WHERE id=%s", (back, j["piece_id"]))
                if p and p["status"] == "ready" and "made 0" in err:
                    # a later render already passed QA, so Claude rightly changed nothing: not a failure
                    log.info("refix %s: piece already ready, nothing to re-edit", jid)
                else:
                    alert(f"Creator OS: re-editing \"{p['title'] if p else j['piece_id']}\" failed; "
                          f"the previous version is back in the feed. {err[:300]}")

    # ------------------------------------------------------------ 5. batches
    def finish_sources(self) -> None:
        rows = self.db.execute(
            "SELECT s.id, s.title, s.brand FROM sources s WHERE s.status='rendering' "
            "AND NOT EXISTS (SELECT 1 FROM jobs j WHERE j.source_id=s.id AND j.status IN ('queued','running')) "
            "AND NOT EXISTS (SELECT 1 FROM pieces p WHERE p.source_id=s.id AND p.status IN ('planned','rendering') "
            "                AND p.format <> '4x5')"
        ).fetchall()
        for s in rows:
            c = self.db.execute(
                "SELECT count(*) FILTER (WHERE status='ready' AND format='9x16') shorts, "
                "count(*) FILTER (WHERE status='ready' AND format='16x9') longs, "
                "count(*) FILTER (WHERE status IN ('ready','planned') AND format='4x5') carousels, "
                "count(*) FILTER (WHERE status='qa_failed') failed FROM pieces WHERE source_id=%s",
                (s["id"],)).fetchone()
            self.db.execute("UPDATE sources SET status='done', updated_at=now(), eta_at=NULL, stage_times = stage_times "
                            "|| jsonb_build_object('done', now()) WHERE id=%s", (s["id"],))
            parts = [f"{c['shorts']} Shorts", f"{c['longs']} long-form"]
            if c["carousels"]:
                parts.append(f"{c['carousels']} carousels (the app draws them)")
            who = "" if s["brand"] == DEFAULT_BRAND else f" ({BRAND_DIR.get(s['brand'], s['brand'])})"
            msg = (f"Creator OS: batch ready for \"{s['title']}\"{who}: {' + '.join(parts)} "
                   f"waiting for your swipe at {APP_URL}.")
            if c["failed"]:
                msg += f" {c['failed']} piece(s) failed QA and are parked."
            alert(msg)

    # ------------------------------------------------------------ 5b. progress
    def _fmt(self, j: dict) -> str | None:
        if not j.get("piece_id"):
            return None
        r = self.db.execute("SELECT format FROM pieces WHERE id=%s", (j["piece_id"],)).fetchone()
        return r["format"] if r else None

    def update_etas(self) -> None:
        """Rough but honest: running jobs finish at start + median; queued GPU jobs run in waves of
        RUNPOD_MAX_WORKERS; a source is ready when its last piece is."""
        if time.time() - self.last_eta < ETA_EVERY_S:
            return
        self.last_eta, self.est_cache = time.time(), {}
        waves = max(1, RUNPOD_MAX_WORKERS)
        queued = self.db.execute("SELECT j.id, j.kind, j.piece_id, p.format FROM jobs j LEFT JOIN pieces p ON p.id=j.piece_id "
                                 "WHERE j.status='queued' AND j.kind = ANY(%s) ORDER BY (j.kind='transcribe') DESC, "
                                 "j.created_at", (list(GPU_KINDS),)).fetchall()
        for i, j in enumerate(queued):
            secs = (i // waves + 1) * self.est(j["kind"], j["format"])
            self.db.execute(f"UPDATE jobs SET eta_at=now() + interval '{int(secs)} seconds' WHERE id=%s", (j["id"],))
        # pieces: the latest eta of their open jobs; carousels: the app's minute; being planned: after the plan
        self.db.execute(
            "UPDATE pieces p SET eta_at = x.eta FROM (SELECT piece_id, max(greatest(eta_at, now() + interval '10 seconds')) eta "
            " FROM jobs WHERE status IN ('queued','running') AND piece_id IS NOT NULL AND eta_at IS NOT NULL "
            " GROUP BY piece_id) x WHERE p.id = x.piece_id AND p.status IN ('planned','rendering','fix_requested','qa_failed')")
        self.db.execute(f"UPDATE pieces SET eta_at = now() + interval '{int(self.est('app', '4x5'))} seconds' "
                        "WHERE format='4x5' AND status='planned' AND eta_at IS NULL")
        render_phase = max(self.est("render", "9x16") * 3, self.est("render", "16x9"))   # blueprint: 3 waves
        for s in self.db.execute("SELECT s.id, s.status, s.kind, s.duration_s, "
                                 " (SELECT max(p.eta_at) FROM pieces p WHERE p.source_id=s.id "
                                 "   AND p.status IN ('planned','rendering')) piece_eta, "
                                 " (SELECT max(j.eta_at) FROM jobs j WHERE j.source_id=s.id AND j.kind IN ('transcribe','plan') "
                                 "   AND j.status IN ('queued','running')) job_eta "
                                 "FROM sources s WHERE s.status IN ('uploaded','transcribing','planning','rendering')").fetchall():
            if s["status"] == "rendering":
                self.db.execute("UPDATE sources SET eta_at = coalesce(%s, now()) WHERE id=%s", (s["piece_eta"], s["id"]))
                continue
            plan = self.est("plan", "daily" if s["kind"] == "daily" else None)
            if s["status"] == "planning":            # until the plan job ends, then the render waves
                first, after = plan, render_phase
            else:                                    # transcribe (+ 2 s per footage minute), plan, render waves
                first, after = self.est("transcribe") + float(s["duration_s"] or 0) / 30, plan + render_phase
            self.db.execute(f"UPDATE sources SET eta_at = greatest(coalesce(%s, now() + interval '{int(first)} seconds'), "
                            f"now()) + interval '{int(after)} seconds' WHERE id=%s", (s["job_eta"], s["id"]))

    def budget_alerts(self) -> None:
        """WhatsApp/Telegram once per provider per UTC day when today's metered spend passes 80 % and 100 % of
        usage_budgets.daily_usd (the app's meter shows the same numbers live)."""
        if time.time() - getattr(self, "_last_budget", 0) < 300:
            return
        self._last_budget = time.time()
        rows = self.db.execute(
            "SELECT b.provider, b.daily_usd::float8 AS budget, coalesce(sum(u.usd), 0)::float8 AS usd "
            "FROM usage_budgets b LEFT JOIN usage_events u ON u.provider = b.provider AND u.ts >= date_trunc('day', now()) "
            "WHERE b.daily_usd > 0 GROUP BY 1, 2").fetchall()
        day = time.strftime("%Y-%m-%d", time.gmtime())
        for r in rows:
            level = 100 if r["usd"] >= r["budget"] else 80 if r["usd"] >= r["budget"] * 0.8 else 0
            key = f"budget_alert:{r['provider']}"
            if not level or (self.state(key) or "") >= f"{day}:{level:03d}":
                continue
            self.set_state(key, f"{day}:{level:03d}")
            alert(f"Creator OS: {r['provider']} spend today ${r['usd']:.2f} is {level}% of its ${r['budget']:.0f} daily "
                  f"budget. Factory -> Live -> usage meter has the detail.")

    def piece_alerts(self) -> None:
        """Big batches: "N more ready (x/total)" as pieces land, each piece once, at most every 5 min."""
        for s in self.db.execute(
                "SELECT s.id, s.title, s.brand, count(p.id) total, "
                " count(p.id) FILTER (WHERE p.status IN ('ready','approved','scheduled','posted','rejected')) ready "
                "FROM sources s JOIN pieces p ON p.source_id=s.id WHERE s.status='rendering' "
                "GROUP BY s.id HAVING count(p.id) >= %s", (PIECE_ALERT_MIN,)).fetchall():
            sent = set(json.loads(self.state(f"piece_alerted:{s['id']}") or "[]"))
            fresh = [r for r in self.db.execute("SELECT id, title FROM pieces WHERE source_id=%s AND status='ready' "
                                                "ORDER BY updated_at", (s["id"],)).fetchall() if str(r["id"]) not in sent]
            last = float(self.state(f"piece_alert_at:{s['id']}") or 0)
            if not fresh or time.time() - last < PIECE_ALERT_EVERY_S:
                continue
            names = ", ".join(f"\"{r['title']}\"" for r in fresh[:4]) + (" ..." if len(fresh) > 4 else "")
            who = f" ({BRAND_DIR.get(s['brand'], s['brand']).split()[0]})" if s["brand"] != DEFAULT_BRAND else ""
            alert(f"Creator OS: {len(fresh)} more ready for \"{s['title']}\"{who} ({s['ready']}/{s['total']}): "
                  f"{names}. Swipe at {APP_URL}.")
            self.set_state(f"piece_alerted:{s['id']}", json.dumps(sorted(sent | {str(r['id']) for r in fresh})))
            self.set_state(f"piece_alert_at:{s['id']}", str(time.time()))

    def disk_check(self) -> None:
        """Hourly: alert once a day when the VPS disk is DISK_ALERT_PCT full."""
        if time.time() - self.last_disk < 3600:
            return
        self.last_disk = time.time()
        for path in dict.fromkeys([WORK_DIR, "/"]):
            try:
                u = shutil.disk_usage(path)
            except OSError:
                continue
            pct = 100 * u.used / u.total
            day = time.strftime("%Y-%m-%d", time.gmtime())
            if pct >= DISK_ALERT_PCT and self.state("disk_alerted") != day:
                self.set_state("disk_alerted", day)
                alert(f"Creator OS: the VPS disk is {pct:.0f}% full ({u.free / 2**30:.1f} GB free at {path}). "
                      "Run deploy/vps/maintenance.sh or check `docker system df`.")
                return

    # ------------------------------------------------------------ 6. Drive
    def _drive_due(self, key: str) -> bool:
        if key in self.drive_tasks:
            return False
        raw = self.state(f"drive_retry:{key}")
        if not raw:
            return True
        tries, next_at = raw.split("|")
        return int(tries) < DRIVE_MAX_TRIES and time.time() >= float(next_at)

    def _drive_submit(self, key: str, fn, arg: dict) -> None:
        self.drive_tasks[key] = (arg, self.drive_pool.submit(fn, arg))

    def drive_sync(self) -> None:
        if not DRIVE_OUT:
            return
        # finals: every ready (or later) piece without a Drive copy
        for p in self.db.execute(
                "SELECT p.*, s.title src_title, s.created_at src_created, "
                "  (SELECT count(*) FROM pieces q WHERE q.source_id=p.source_id AND q.created_at<=p.created_at) n "
                "FROM pieces p JOIN sources s ON s.id=p.source_id "
                "WHERE p.drive_file_id IS NULL AND p.status IN ('ready','approved','scheduled','posted') "
                "AND ((p.format<>'4x5' AND p.video_key IS NOT NULL) OR (p.format='4x5' AND p.thumb_key IS NOT NULL))"
        ).fetchall():
            if self._drive_due(f"piece:{p['id']}"):
                self._drive_submit(f"piece:{p['id']}", task_piece_to_drive, dict(p))
        # app recordings/uploads: the raw file also lives on Drive
        for s in self.db.execute("SELECT id, title, brand, r2_key, created_at created FROM sources "
                                 "WHERE drive_file_id LIKE 'app-upload-%%' AND archive_drive_id IS NULL "
                                 "AND r2_key IS NOT NULL").fetchall():
            if self._drive_due(f"archive:{s['id']}"):
                self._drive_submit(f"archive:{s['id']}", task_archive_upload, dict(s))
        # backtrace: every finished job -> <brand>/<date> <source>/_jobs/<job_id>/
        for j in self.db.execute(
                "SELECT j.*, s.title src_title, s.created_at src_created, s.brand FROM jobs j JOIN sources s ON s.id=j.source_id "
                "WHERE j.status IN ('done','failed') AND j.archive_drive_id IS NULL AND j.kind <> 'publish' "
                "AND coalesce(j.finished_at, j.updated_at) > now() - interval '25 days' ORDER BY j.updated_at").fetchall():
            if self._drive_due(f"job:{j['id']}"):
                self._drive_submit(f"job:{j['id']}", task_archive_job, dict(j))
        # transcripts (R2 deletes sources/ after 7 days; a late refix needs them)
        for s in self.db.execute(
                "SELECT s.id, s.title, s.brand, s.created_at created FROM sources s "
                "WHERE s.status IN ('planning','rendering','done') AND coalesce(s.kind, '') NOT IN ('daily','ugc_gen') AND NOT EXISTS "
                "(SELECT 1 FROM autopilot_state a WHERE a.key='transcript_drive:' || s.id::text)").fetchall():
            if self._drive_due(f"transcript:{s['id']}"):
                self._drive_submit(f"transcript:{s['id']}", task_transcript_to_drive, dict(s))

    def collect_drive(self) -> None:
        for key, (arg, fut) in list(self.drive_tasks.items()):
            if not fut.done():
                continue
            del self.drive_tasks[key]
            kind, oid = key.split(":", 1)
            try:
                res = fut.result()
            except Exception as e:  # noqa: BLE001 - retried with backoff, alert after the last try
                raw = self.state(f"drive_retry:{key}") or "0|0"
                tries = int(raw.split("|")[0]) + 1
                self.set_state(f"drive_retry:{key}", f"{tries}|{time.time() + min(3600, 60 * 2 ** tries)}")
                log.warning("Drive %s failed (try %d): %s", key, tries, e)
                if kind == "restore" and ("no copy on Drive" in str(e) or tries >= 3):
                    self.restore_failed(oid, str(e))
                elif tries >= DRIVE_MAX_TRIES:
                    alert(f"Creator OS: copying {kind} {oid} to Drive failed {tries} times: {str(e)[:200]}")
                continue
            self.db.execute("DELETE FROM autopilot_state WHERE key=%s", (f"drive_retry:{key}",))
            if kind == "piece":
                self.db.execute("UPDATE pieces SET drive_file_id=%s WHERE id=%s", (res["drive_file_id"], oid))
            elif kind == "archive":
                self.db.execute("UPDATE sources SET archive_drive_id=%s WHERE id=%s", (res["archive_drive_id"], oid))
            elif kind == "transcript":
                self.set_state(f"transcript_drive:{oid}", res["transcript_drive_id"])
            elif kind == "job":
                self.db.execute("UPDATE jobs SET archive_drive_id=%s WHERE id=%s", (res["folder"], oid))
                shutil.rmtree(Path(WORK_DIR, oid), ignore_errors=True)   # the planner's files are on Drive now
            elif kind == "restore":
                log.info("restored %s from Drive", res["restored"])
            log.info("Drive: %s done", key)

    def source_ready(self, source_id) -> bool:
        """True when the source's raw file and transcript are in R2. If R2's lifecycle already deleted
        them, start a restore from Drive and return False (the job waits a tick or two)."""
        if not source_id:
            return True
        sid = str(source_id)
        if time.time() - self.inputs_ok.get(sid, 0) < 3600:
            return True
        s = self.db.execute("SELECT id, r2_key, drive_file_id, archive_drive_id, status, kind FROM sources "
                            "WHERE id=%s", (sid,)).fetchone()
        if s["kind"] == "daily":
            return True   # a daily source has no raw file or transcript
        need = [s["r2_key"]] if s["r2_key"] else []
        partner = self.db.execute("SELECT id FROM sources WHERE id=(SELECT pair_id FROM sources WHERE id=%s) "
                                  "AND track='screen'", (sid,)).fetchone()
        if partner and not self.source_ready(partner["id"]):
            return False   # the screen recording is being restored first
        if s["status"] not in ("uploaded", "transcribing", "paired"):
            need.append(f"sources/{sid}/transcript.json")
        if all(self.store.exists(k) for k in need):
            self.inputs_ok[sid] = time.time()
            return True
        key = f"restore:{sid}"
        if key in self.drive_tasks:
            return False
        raw_id = s["archive_drive_id"] or (None if (s["drive_file_id"] or "").startswith("app-upload-")
                                           else s["drive_file_id"])
        if os.environ.get("MOCK_DRIVE_DIR") and raw_id and raw_id.startswith("mock-"):
            raw_id = None   # the watcher's mock inbox ids are not readable here
        self._drive_submit(key, task_restore, {"id": sid, "r2_key": s["r2_key"], "raw_drive_id": raw_id,
                                               "transcript_drive_id": self.state(f"transcript_drive:{sid}")})
        log.info("source %s: files gone from R2, restoring from Drive", sid)
        return False

    def restore_failed(self, sid: str, err: str) -> None:
        """Nothing to restore from: park the source's waiting jobs instead of retrying forever."""
        for j in self.db.execute("SELECT * FROM jobs WHERE source_id=%s AND status='queued'", (sid,)).fetchall():
            if j["kind"] in GPU_KINDS:
                self.gpu_error(dict(j, attempts=GPU_RETRIES + 1), f"input missing: {err}")
            else:
                self.db.execute("UPDATE jobs SET status='failed', finished_at=now(), eta_at=NULL, result=%s, updated_at=now() WHERE id=%s",
                                (Jsonb({"error": f"input missing: {err}"}), j["id"]))
        alert(f"Creator OS: a source's raw file is gone from R2 and Drive ({err[:200]}). Its waiting jobs are parked.")

    # ------------------------------------------------------------ 7. lessons loop
    def lessons(self) -> None:
        """Approved lesson proposals -> Claude writes library/lessons/<name>.md -> commit + push (task_lesson).
        One at a time, in the Claude pool. Also: the same swipe-up fix note 3+ times for a brand -> one 'auto'
        proposal (never twice for the same normalised text)."""
        if time.time() - getattr(self, "lesson_auto_at", 0) > LESSON_AUTO_EVERY_S:
            self.lesson_auto_at = time.time()
            norm = "lower(regexp_replace(btrim({}), '\\s+', ' ', 'g'))"
            for r in self.db.execute(
                    f"SELECT p.brand, {norm.format('f.note')} n, count(*) c FROM feedback f JOIN pieces p ON p.id=f.piece_id "
                    "WHERE f.kind='fix' AND p.recipe IS DISTINCT FROM 'lyric-video' AND coalesce(btrim(f.note), '') <> '' GROUP BY 1, 2 HAVING count(*) >= %s",
                    (LESSON_AUTO_MIN,)).fetchall():
                row = self.db.execute(
                    "INSERT INTO lesson_proposals (brand, text, source) SELECT %s, %s, 'auto' WHERE NOT EXISTS "
                    f"(SELECT 1 FROM lesson_proposals WHERE brand=%s AND {norm.format('text')} = %s) RETURNING id",
                    (r["brand"], r["n"][:1000], r["brand"], r["n"])).fetchone()
                if row:
                    alert(f"Lesson #{row['id']} proposed for {BRAND_DIR.get(r['brand'], r['brand'])} (fix note seen "
                          f"{r['c']}x): {r['n'][:300]}. Reply approve {row['id']} or reject {row['id']}.")
        task = getattr(self, "lesson_task", None)
        if task and task[1].done():
            p, fut = task
            self.lesson_task = None
            try:
                res = fut.result()
            except Exception as e:  # noqa: BLE001
                res = {"ok": False, "error": f"{type(e).__name__}: {e}"}
            self.db.execute("UPDATE lesson_proposals SET status=%s, commit_sha=%s, lesson_file=%s, error=%s WHERE id=%s",
                            ("committed" if res.get("ok") else "failed", res.get("commit_sha"), res.get("lesson_file"),
                             None if res.get("ok") else str(res.get("error"))[:500], p["id"]))
            who = BRAND_DIR.get(p["brand"], p["brand"])
            alert(f"Lesson #{p['id']} ({who}) committed: {res.get('lesson_file')} @ {str(res.get('commit_sha'))[:8]}"
                  if res.get("ok") else f"Lesson #{p['id']} ({who}) failed: {str(res.get('error'))[:300]}")
        elif not task:
            p = self.db.execute("SELECT id, brand, text, source FROM lesson_proposals WHERE status='approved' "
                                "ORDER BY decided_at NULLS FIRST, id LIMIT 1").fetchone()
            if p and (os.environ.get("MOCK_CLAUDE") == "1" or not claude_runner.auth_problem()):
                self.lesson_task = (dict(p), self.pool.submit(task_lesson, dict(p)))
                log.info("lesson #%s (%s) -> claude MODE=lesson", p["id"], p["brand"])

    # ------------------------------------------------------------ 0b. UGC refresh
    def ugc_sources(self) -> None:
        """track 'ugc' skips transcribe/plan/render: one CPU refresh makes a 'ready' piece for the swipe app."""
        for sid, (s, fut) in list(self.ugc_tasks.items()):
            if not fut.done():
                continue
            del self.ugc_tasks[sid]
            try:
                res = fut.result()
            except Exception as e:  # noqa: BLE001 - the source shows the error; the app can retry it
                log.warning("ugc %s failed: %s", s["title"], e)
                self.db.execute("UPDATE pieces SET status='qa_failed', updated_at=now() WHERE id=%s", (s["piece_id"],))
                self.db.execute("UPDATE sources SET status='failed', error=%s, updated_at=now() WHERE id=%s",
                                (f"ugc: {e}"[:500], sid))
                continue
            with self.db.transaction():
                self.db.execute(
                    "UPDATE pieces SET status='ready', format=%s, duration_s=%s, video_key=%s, thumb_key=%s, "
                    "meta = coalesce(meta,'{}') || %s, updated_at=now() WHERE id=%s",
                    (res["format"], res["duration_s"], f"pieces/{s['piece_id']}/video.mp4",
                     f"pieces/{s['piece_id']}/thumb.jpg",
                     Jsonb({"ugc": True, "grade": res["grade"], "creator_file": s["title"], "repurposed": [],
                           "creator": s["title"].split(" / ")[0] if " / " in s["title"] else None}),
                     s["piece_id"]))
                self.db.execute("UPDATE sources SET status='done', kind='ugc', updated_at=now() WHERE id=%s", (sid,))
            log.info("ugc %s -> piece %s ready", s["title"], s["piece_id"])
        brands = _load_brands()
        for r in self.db.execute("SELECT id, title, r2_key, brand FROM sources WHERE status='uploaded' "
                                 "AND track='ugc' AND r2_key IS NOT NULL ORDER BY created_at").fetchall():
            sid = str(r["id"])
            if sid in self.ugc_tasks:
                continue
            plats = (brands.get(r["brand"]) or {}).get("platforms") or ["instagram", "tiktok", "youtube"]
            with self.db.transaction():
                if not self.db.execute("UPDATE sources SET status='rendering', updated_at=now() WHERE id=%s "
                                       "AND status='uploaded'", (sid,)).rowcount:
                    continue
                pid = self.db.execute(
                    "INSERT INTO pieces (source_id, format, recipe, title, platforms, brand, status, stage_times) "
                    "VALUES (%s,'9x16','ugc-refresh',%s,%s,%s,'rendering', jsonb_build_object('queued', now())) "
                    "RETURNING id", (sid, PurePosixPath(r["title"]).stem[:120], plats, r["brand"])).fetchone()["id"]
            s = {"id": sid, "title": r["title"], "r2_key": r["r2_key"], "piece_id": str(pid)}
            self.ugc_tasks[sid] = (s, self.ugc_pool.submit(task_ugc, s))
            log.info("ugc %s (%s) -> refresh", r["title"], r["brand"])

    # ------------------------------------------------------------ 5a. encode-only QA fixes (no Claude; warm GPU or the VPS)
    def postfix_pieces(self) -> None:
        """A render whose only QA failures are loudness / bitrate is re-encoded here (postfix_encode.py) and goes
        to the feed; the edit and the plan are kept as they are."""
        import postfix_encode
        for pid, fut in list(self.postfix_tasks.items()):
            if not fut.done():
                continue
            del self.postfix_tasks[pid]
            try:
                m = fut.result(); ok = postfix_encode.passes(m)
            except Exception as e:  # noqa: BLE001
                m, ok = {"error": str(e)[:300]}, False
            if m.get("gpu_s"):
                record_usage(self.db, "runpod", "postfix", piece_id=pid, gpu_s=m["gpu_s"], usd=m["gpu_s"] * GPU_PRICE_PER_S, est=True)
            row = self.db.execute("SELECT qa FROM pieces WHERE id=%s", (pid,)).fetchone()
            qa = dict(row["qa"] or {}) if row else {}
            checks = dict(qa.get("checks") or {})
            for k in ("loudness_lufs", "true_peak_dbtp", "bitrate_peak_mbps"):
                if m.get(k) is not None:
                    checks[k] = {"ok": True if ok else checks.get(k, {}).get("ok", False), "value": m[k], "postfix": True}
            qa.update(checks=checks, postfix=m, **({"pass": True, "fail": []} if ok else {}))
            self.db.execute("UPDATE pieces SET qa=%s, meta = coalesce(meta,'{}') || %s, status = CASE WHEN %s THEN 'ready' ELSE status END, "
                            "video_key = CASE WHEN %s THEN coalesce(video_key, 'pieces/' || id || '/video.mp4') ELSE video_key END, "
                            "thumb_key = CASE WHEN %s THEN coalesce(thumb_key, 'pieces/' || id || '/thumb.jpg') ELSE thumb_key END, "
                            "stage_times = stage_times || jsonb_build_object('ready', now()), updated_at=now() WHERE id=%s",
                            (Jsonb(qa), Jsonb({"postfix_tried": True}), ok, ok, ok, pid))
            log.info("postfix %s: %s %s", pid, "READY" if ok else "still failing", m)
        if len(self.postfix_tasks) >= 2:
            return
        for r in self.db.execute("SELECT id, coalesce(video_key, 'pieces/' || id || '/video.mp4') video_key, qa FROM pieces "
                                 "WHERE status='qa_failed' "
                                 "AND NOT coalesce((meta->>'postfix_tried')::boolean, false) ORDER BY updated_at LIMIT 3").fetchall():
            fails = set((r["qa"] or {}).get("fail") or [])
            if not fails or not fails <= postfix_encode.ENCODE_ONLY:
                continue
            pid, key = str(r["id"]), r["video_key"]
            if pid in self.postfix_tasks:
                continue
            if not self.store.exists(key):
                self.db.execute("UPDATE pieces SET meta = coalesce(meta,'{}') || %s WHERE id=%s", (Jsonb({"postfix_tried": True}), pid))
                continue

            def job(pid=pid, key=key, fails=frozenset(fails)):
                import tempfile
                with tempfile.TemporaryDirectory() as tmp:
                    a, b_ = os.path.join(tmp, "in.mp4"), os.path.join(tmp, "out.mp4")
                    m = None
                    if postfix_encode.gpu_worth_it(None if os.environ.get("MOCK_RUNPOD") == "1" else self.gpu, fails):
                        t = time.time()
                        try:   # warm worker: NVENC there, measured into qa; any failure -> the VPS path below
                            m, secs = postfix_encode.fix_on_gpu(self.gpu, self.store, pid, key, fails, b_)
                            m = {**m, "where": "gpu", "gpu_s": secs, "wall_s": round(time.time() - t, 1)}
                        except Exception as e:  # noqa: BLE001
                            log.warning("postfix %s on the GPU failed, VPS instead: %s", pid, e)
                            m = None
                    if m is None:
                        t = time.time()
                        self.store.get_file(key, a)
                        m = {**postfix_encode.fix(a, b_, fails=fails), "where": "vps", "wall_s": round(time.time() - t, 1)}
                    if postfix_encode.passes(m):
                        self.store.put_file(b_, key)
                    return m
            if pid in self.postfix_tasks:
                continue
            self.postfix_tasks[pid] = self.postfix_pool.submit(job)
            log.info("postfix %s queued (%s)", pid, sorted(fails))
            if len(self.postfix_tasks) >= 2:
                break

    # ------------------------------------------------------------ 5b. copy: two writers, 3 options each
    def copy_pieces(self) -> None:
        """Every ready piece gets meta.copy = {opus, free} (3 titles + 3 captions each). Opus waits out a
        Claude usage limit (meta.copy.opus.retry_at) while the free set is already usable."""
        import copywriter
        for pid, (p, fut) in list(self.copy_tasks.items()):
            if not fut.done():
                continue
            del self.copy_tasks[pid]
            try:
                got = fut.result()
            except Exception as e:  # noqa: BLE001
                got = {k: {"ok": False, "error": str(e)[:200]} for k in p["want"]}
            for w, g in got.items():
                if g.get("usage"):
                    record_usage(self.db, "claude" if w == "opus" else "openrouter", "copy", piece_id=pid,
                                 model=g.get("model"), **g.pop("usage"))
            cur = self.db.execute("SELECT title, caption, coalesce(meta,'{}') meta FROM pieces WHERE id=%s", (pid,)).fetchone()
            if not cur:
                continue
            copy = {**(cur["meta"].get("copy") or {}), **got}
            for w in ("opus", "free"):   # a writer that failed (usage limit, model down) tries again in 30 min
                if w in copy and not copy[w].get("ok"):
                    copy[w]["retry_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 1800))
            best = next((copy[w] for w in ("opus", "free") if copy.get(w, {}).get("ok")), None)
            fill = best and not cur["meta"].get("copy_applied") and not (cur["caption"] or "").strip()
            self.db.execute(
                "UPDATE pieces SET meta = coalesce(meta,'{}') || %s, "
                "title = CASE WHEN %s THEN %s ELSE title END, caption = CASE WHEN %s THEN %s ELSE caption END, "
                "hashtags = CASE WHEN %s THEN %s ELSE hashtags END, updated_at=now() WHERE id=%s",
                (Jsonb({"copy": copy, **({"copy_applied": True} if fill else {})}),
                 bool(fill), best["titles"][0] if fill else None, bool(fill), best["captions"][0] if fill else None,
                 bool(fill), [t.lstrip("#") for t in best["hashtags"]] if fill else None, pid))
            log.info("copy %s: opus %s, free %s", pid, copy.get("opus", {}).get("ok"), copy.get("free", {}).get("ok"))
        if len(self.copy_tasks) >= 2:
            return
        brands = _load_brands()
        rows = self.db.execute(
            "SELECT p.id, p.brand, p.format, p.duration_s::float8 duration_s, p.source_id, coalesce(p.meta,'{}') meta "
            "FROM pieces p WHERE p.status='ready' AND ("
            " p.meta->'copy' IS NULL"
            " OR (p.meta->'copy'->'opus'->>'ok' = 'false' AND (p.meta->'copy'->'opus'->>'retry_at')::timestamptz < now())"
            " OR (p.meta->'copy'->'free'->>'ok' = 'false' AND (p.meta->'copy'->'free'->>'retry_at')::timestamptz < now()))"
            " ORDER BY p.created_at LIMIT 4").fetchall()
        for r in rows:
            pid = str(r["id"])
            if pid in self.copy_tasks or len(self.copy_tasks) >= 2:
                continue
            old = r["meta"].get("copy") or {}
            want = [w for w in ("opus", "free") if not old.get(w, {}).get("ok")]
            transcript = ""
            try:
                t = Path(tempfile.gettempdir(), f"tr-{r['source_id']}.json")
                if self.store.exists(f"sources/{r['source_id']}/transcript.json"):
                    self.store.get_file(f"sources/{r['source_id']}/transcript.json", str(t))
                    transcript = json.loads(t.read_text()).get("text", "")
            except Exception:  # noqa: BLE001 - copy still works from the brief alone
                pass
            text = copywriter.prompt(dict(r), brands.get(r["brand"]) or {}, transcript)
            fn = lambda w=tuple(want), text=text: {k: (copywriter.opus if k == "opus" else copywriter.free)(text) for k in w}
            self.copy_tasks[pid] = ({"want": want}, self.copy_pool.submit(fn))

    # ------------------------------------------------------------ 3c. warm workers during a batch
    def warm_workers(self) -> None:
        """While renders of a batch are queued or running, workers idle 60 s (the next render reuses the warm worker
        instead of a new cold start + image pull); back to 5 s when the GPU queue is empty."""
        if not hasattr(self.gpu, "set_idle_timeout"):
            return
        busy = self.db.execute("SELECT count(*) n FROM jobs WHERE kind = ANY(%s) AND status IN ('queued','running')",
                               (list(GPU_KINDS),)).fetchone()["n"]
        want = str(int(os.environ.get("RUNPOD_BATCH_IDLE_S", "60")) if busy else int(os.environ.get("RUNPOD_IDLE_S", "5")))
        if self.state("runpod_idle_s") == want:
            return
        try:
            self.gpu.set_idle_timeout(int(want)); self.set_state("runpod_idle_s", want)
            log.info("RunPod idle timeout -> %s s (%d GPU job(s) waiting/running)", want, busy)
        except Exception as e:  # noqa: BLE001 - only a speed-up
            log.warning("could not set RunPod idle timeout: %s", e)

    # ------------------------------------------------------------ loop
    def tick(self) -> None:
        for jid in list(getattr(self, "_clean_later", set())):
            st = self.db.execute("SELECT status FROM jobs WHERE id=%s", (jid,)).fetchone()
            if not st or st["status"] in ("done", "failed"):
                shutil.rmtree(Path(WORK_DIR, jid), ignore_errors=True)
                self._clean_later.discard(jid)
        self.pair_sources()
        self.ugc_sources()
        self.intake_uploaded()
        self.daily_sources()
        self.sweep_fix_requests()
        self.p5.tick()
        self.songs.tick()
        self.warm_workers()
        self.dispatch_gpu()
        self.poll_gpu()
        self.hard_stop()
        self.collect_claude()
        self.start_claude()
        self.finish_sources()
        self.squeeze.tick()
        self.postfix_pieces()
        self.copy_pieces()
        self.update_etas()
        self.piece_alerts()
        self.budget_alerts()
        self.disk_check()
        self.collect_drive()
        self.drive_sync()
        self.lessons()
        self.db.execute("INSERT INTO autopilot_state(key,value) VALUES ('orchestrator_heartbeat', now()::text) "
                        "ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()")

    def idle(self) -> bool:
        busy = self.db.execute("SELECT count(*) n FROM jobs WHERE status IN ('queued','running')").fetchone()["n"]
        fix = self.db.execute("SELECT count(*) n FROM pieces WHERE status='fix_requested'").fetchone()["n"]
        open_src = self.db.execute("SELECT count(*) n FROM sources WHERE (status IN ('uploaded','planning','rendering') "
                                   "AND track IS DISTINCT FROM 'screen') OR status='pairing'"
                                   ).fetchone()["n"]
        gpu_waiting = self.db.execute("SELECT count(*) n FROM jobs WHERE status='queued' AND kind = ANY(%s)",
                                      (list(GPU_KINDS),)).fetchone()["n"]
        if self.budget_blocked and busy == gpu_waiting and not self.claude:
            return True   # only budget-blocked GPU jobs left: nothing to do until tomorrow
        quiet = self.state("runpod_max_workers") == "0" or self.idle_since is None and self._workers_down()
        if DRIVE_OUT:
            self.drive_sync()
        return (busy == 0 and not self.claude and open_src == 0 and fix == 0 and quiet and not self.drive_tasks
                and not self.pair_tasks and not self.p5.scripts and not getattr(self, "lesson_task", None))

    def _workers_down(self) -> bool:
        try:
            return not sum(v for v in (self.gpu.health().get("workers") or {}).values() if isinstance(v, (int, float)))
        except Exception:  # noqa: BLE001
            return True


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--until-idle", action="store_true", help="exit when no work is left (tests)")
    ap.add_argument("--max-seconds", type=float, default=0, help="give up after this long (tests)")
    a = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s",
                        stream=sys.stdout)
    stop = False

    def _stop(*_):
        nonlocal stop
        stop = True
    signal.signal(signal.SIGTERM, _stop)
    signal.signal(signal.SIGINT, _stop)

    o = Orchestrator()
    log.info("orchestrator up: GPU in flight %s, %d Claude at once, budget $%.2f/day%s",
             MAX_IN_FLIGHT or "unlimited", MAX_CLAUDE, DAILY_BUDGET,
             " (MOCK RunPod)" if os.environ.get("MOCK_RUNPOD") == "1" else "")
    t0 = time.time()
    while not stop:
        try:
            o.tick()
        except Exception:  # noqa: BLE001 - keep running; reconnect on db trouble
            log.exception("tick failed")
            try:
                o.db.close()
            finally:
                time.sleep(5)
                o.db = connect()
        if a.until_idle and o.idle():
            log.info("idle: nothing left to do")
            break
        if a.max_seconds and time.time() - t0 > a.max_seconds:
            log.error("gave up after %ss", a.max_seconds)
            o.shutdown()
            sys.exit(2)
        time.sleep(TICK_S)
    o.shutdown()
    o.pool.shutdown(wait=False, cancel_futures=True)
    o.drive_pool.shutdown(wait=False, cancel_futures=True)
    o.pair_pool.shutdown(wait=False, cancel_futures=True)


if __name__ == "__main__":
    main()
