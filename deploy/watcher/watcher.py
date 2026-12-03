"""Dan Autopilot - Drive watcher (lane C).

Every WATCH_INTERVAL_S (60 s) it asks the Google Drive changes API what changed since the saved
page token. A new video directly inside an inbox folder is downloaded, copied to R2 at
sources/<source_id>/original.<ext> and gets a `sources` row with status `uploaded` and its brand:
  DRIVE_INBOX_FOLDER_ID           -> brand dan
  DRIVE_INBOX_FOLDER_ID_DEPTHME   -> brand depthme (optional; skipped when empty)
That is all it does (CONTRACTS "Brands and intake"): the orchestrator is the only writer of
transcribe jobs. Idempotent on drive_file_id (UNIQUE in schema.sql): a file is never ingested twice.

Mock mode for local tests (no Google, no R2):
  MOCK_DRIVE_DIR=/some/folder   every video file dropped there counts as a new upload to the dan inbox
  MOCK_DRIVE_DIR_DEPTHME=/other the same for the depthme inbox
  MOCK_DRIVE_DIR_JAMES_CAMERA / MOCK_DRIVE_DIR_JAMES_SCREEN   James' camera and screen inboxes

James (brand james): DRIVE_INBOX_FOLDER_ID_JAMES_CAMERA / _SCREEN set sources.track camera|screen; the
orchestrator pairs them (james-intake) before transcribing the camera take.
  STORAGE_DIR=/some/folder      "R2" is a local folder
  python watcher.py --once      one pass, then exit
"""
from __future__ import annotations

import argparse
import hashlib
import json
import logging
import os
import re
import shutil
import signal
import sys
import tempfile
import time
from pathlib import Path

import psycopg

log = logging.getLogger("watcher")

VIDEO_EXT = {".mp4", ".mov", ".m4v", ".mkv", ".insv", ".insp", ".avi", ".mts", ".webm", ".lrv"}
# .lrv / .insp are Insta360 previews/photos: never ingest them
SKIP_EXT = {".lrv", ".insp"}
STATE_SQL = """CREATE TABLE IF NOT EXISTS autopilot_state (
  key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())"""


# ------------------------------------------------------------------ storage (R2 or a local folder)
class Storage:
    def __init__(self) -> None:
        self.local = os.environ.get("STORAGE_DIR")
        if self.local:
            Path(self.local).mkdir(parents=True, exist_ok=True)
            return
        import boto3
        from botocore.config import Config

        self.bucket = os.environ["R2_BUCKET"]
        self.s3 = boto3.client(
            "s3",
            endpoint_url=f"https://{os.environ['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com",
            aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
            aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
            region_name="auto",
            config=Config(retries={"max_attempts": 8, "mode": "adaptive"}),
        )

    def put_file(self, path: str, key: str) -> None:
        if self.local:
            dest = Path(self.local, key)
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, dest)
            return
        from boto3.s3.transfer import TransferConfig

        self.s3.upload_file(path, self.bucket, key,
                            Config=TransferConfig(multipart_chunksize=64 << 20, max_concurrency=8))


# ------------------------------------------------------------------ Drive (real or mock)
FIELDS = ("id,name,mimeType,parents,size,trashed,md5Checksum,"
          "videoMediaMetadata(durationMillis)")


def drive_credentials(path: str):
    """Your own Google account (an `authorized_user` token from drive_login.py or
    `gcloud auth application-default login`), or a service account JSON. Detected from the file."""
    kind = json.loads(Path(path).read_text()).get("type")
    scopes = ["https://www.googleapis.com/auth/drive.readonly"]
    if kind == "authorized_user":
        from google.oauth2.credentials import Credentials
        return Credentials.from_authorized_user_file(path)   # keeps the scopes it was granted
    if kind == "service_account":
        from google.oauth2 import service_account
        return service_account.Credentials.from_service_account_file(path, scopes=scopes)
    raise SystemExit(f"{path}: not a Google user token or service account JSON (type={kind!r})")


class Drive:
    def __init__(self) -> None:
        from googleapiclient.discovery import build

        creds = drive_credentials(os.environ["GOOGLE_APPLICATION_CREDENTIALS"])
        self.api = build("drive", "v3", credentials=creds, cache_discovery=False)

    def start_page_token(self) -> str:
        return self.api.changes().getStartPageToken(supportsAllDrives=True).execute()["startPageToken"]

    def changes(self, token: str) -> tuple[list[dict], str]:
        """All changed files since token -> (files, new start token)."""
        out: list[dict] = []
        while True:
            resp = self.api.changes().list(
                pageToken=token, spaces="drive", pageSize=200,
                includeItemsFromAllDrives=True, supportsAllDrives=True, includeRemoved=False,
                fields=f"nextPageToken,newStartPageToken,changes(fileId,removed,file({FIELDS}))",
            ).execute()
            out += [c["file"] for c in resp.get("changes", []) if not c.get("removed") and c.get("file")]
            if "newStartPageToken" in resp:
                return out, resp["newStartPageToken"]
            token = resp["nextPageToken"]

    def list_folder(self, folder_id: str) -> list[dict]:
        out, page = [], None
        while True:
            resp = self.api.files().list(
                q=f"'{folder_id}' in parents and trashed = false", pageSize=200, pageToken=page,
                includeItemsFromAllDrives=True, supportsAllDrives=True,
                fields=f"nextPageToken,files({FIELDS})").execute()
            out += resp.get("files", [])
            page = resp.get("nextPageToken")
            if not page:
                return out

    def download(self, file_id: str, dest: str) -> None:
        from googleapiclient.http import MediaIoBaseDownload

        req = self.api.files().get_media(fileId=file_id, supportsAllDrives=True)
        with open(dest, "wb") as fh:
            dl = MediaIoBaseDownload(fh, req, chunksize=64 << 20)
            done = False
            while not done:
                status, done = dl.next_chunk(num_retries=5)
                if status:
                    log.info("  %s: %d%%", file_id, int(status.progress() * 100))


class MockDrive:
    """Local folders posing as the Drive inboxes ({folder_id: dir}). Page token = last seen mtime."""

    def __init__(self, dirs: dict[str, str]) -> None:
        self.dirs = {fid: Path(d) for fid, d in dirs.items()}

    def _files(self, folder_id: str | None = None):
        for fid, d in self.dirs.items():
            if folder_id in (None, fid):
                yield from ((fid, p) for p in d.iterdir() if p.is_file())

    def _meta(self, fid: str, p: Path) -> dict:
        return {"id": "mock-" + hashlib.sha1(f"{fid}/{p.name}".encode()).hexdigest()[:16], "name": p.name,
                "mimeType": "video/mp4", "parents": [fid], "size": str(p.stat().st_size), "trashed": False}

    def start_page_token(self) -> str:
        return "0"

    def changes(self, token: str) -> tuple[list[dict], str]:
        files = [(fid, p) for fid, p in self._files() if p.stat().st_mtime > float(token)]
        newest = max([float(token)] + [p.stat().st_mtime for _, p in files])
        return [self._meta(fid, p) for fid, p in files], repr(newest)

    def list_folder(self, folder_id: str) -> list[dict]:
        return [self._meta(fid, p) for fid, p in self._files(folder_id)]

    def download(self, file_id: str, dest: str) -> None:
        for fid, p in self._files():
            if self._meta(fid, p)["id"] == file_id:
                shutil.copyfile(p, dest)
                return
        raise FileNotFoundError(file_id)


# ------------------------------------------------------------------ the watcher
def is_video(f: dict) -> bool:
    if f.get("trashed"):
        return False
    ext = Path(f.get("name", "")).suffix.lower()
    if ext in SKIP_EXT:
        return False
    return ext in VIDEO_EXT or str(f.get("mimeType", "")).startswith("video/")



def _load_brands() -> dict:
    """Brand registry shared with the app: deploy/brands.json (mounted at /config/brands.json)."""
    for f in (os.environ.get("BRANDS_FILE"), "/config/brands.json",
              (lambda ps: ps[1] / "brands.json" if len(ps) > 1 else None)(Path(__file__).resolve().parents)):
        if f and Path(f).is_file():
            return {b["id"]: b for b in json.loads(Path(f).read_text())}
    return {"dan": {"id": "dan", "name": "Dan"}, "depthme": {"id": "depthme", "name": "DepthMe"}}

class Watcher:
    def __init__(self) -> None:
        # inbox folder id -> brand
        # DRIVE_INBOX_FOLDER_ID -> the first brand in brands.json; DRIVE_INBOX_FOLDER_ID_<BRAND> -> that brand;
        # a brand with "tracks" (camera+screen pairing) also reads DRIVE_INBOX_FOLDER_ID_<BRAND>_<TRACK> -> "<brand>:<track>"
        self.brands = _load_brands()
        brands = list(self.brands)
        self.inboxes = {os.environ["DRIVE_INBOX_FOLDER_ID"]: brands[0]}
        for b in brands:
            env = f"DRIVE_INBOX_FOLDER_ID_{b.upper().replace('-', '_')}"
            if b != brands[0] and os.environ.get(env):
                self.inboxes[os.environ[env]] = b
            if os.environ.get(f"{env}_UGC"):   # creators' videos: refreshed as-is, never cut (orchestrator ugc_sources)
                self.inboxes[os.environ[f"{env}_UGC"]] = f"{b}:ugc"
            for track in self.brands[b].get("tracks") or []:
                if os.environ.get(f"{env}_{track.upper()}"):
                    self.inboxes[os.environ[f"{env}_{track.upper()}"]] = f"{b}:{track}"
        if os.environ.get("MOCK_DRIVE_DIR"):
            dirs = {os.environ["DRIVE_INBOX_FOLDER_ID"]: os.environ["MOCK_DRIVE_DIR"]}
            if os.environ.get("MOCK_DRIVE_DIR_DEPTHME") and os.environ.get("DRIVE_INBOX_FOLDER_ID_DEPTHME"):
                dirs[os.environ["DRIVE_INBOX_FOLDER_ID_DEPTHME"]] = os.environ["MOCK_DRIVE_DIR_DEPTHME"]
            for b in self.brands:   # MOCK_DRIVE_DIR_<BRAND>_<TRACK> for brands with camera+screen tracks
                for track in (t.upper() for t in self.brands[b].get("tracks") or []):
                    sfx = f"{b.upper().replace('-', '_')}_{track}"
                    if os.environ.get(f"MOCK_DRIVE_DIR_{sfx}") and os.environ.get(f"DRIVE_INBOX_FOLDER_ID_{sfx}"):
                        dirs[os.environ[f"DRIVE_INBOX_FOLDER_ID_{sfx}"]] = os.environ[f"MOCK_DRIVE_DIR_{sfx}"]
            self.drive = MockDrive(dirs)
        else:
            self.drive = Drive()
        self.store = Storage()
        self.tmp = os.environ.get("TMP_DIR") or tempfile.gettempdir()
        Path(self.tmp).mkdir(parents=True, exist_ok=True)
        self.db = psycopg.connect(os.environ["DATABASE_URL"], autocommit=True)
        if self.db.execute("SELECT 1 FROM pg_class WHERE relname = 'autopilot_state'").fetchone() is None:
            self.db.execute(STATE_SQL)  # least-privilege roles may not CREATE; initdb/04 makes the table

    def brand_of(self, f: dict) -> str | None:
        for parent in f.get("parents") or []:
            if parent in self.inboxes:
                return self.inboxes[parent]
        return None

    # state ---------------------------------------------------------------
    def state(self, key: str) -> str | None:
        row = self.db.execute("SELECT value FROM autopilot_state WHERE key=%s", (key,)).fetchone()
        return row[0] if row else None

    def set_state(self, key: str, value: str) -> None:
        self.db.execute(
            "INSERT INTO autopilot_state(key,value) VALUES (%s,%s) "
            "ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()", (key, value))

    # one pass --------------------------------------------------------------
    def ugc_subfolders(self) -> None:
        """A UGC inbox holds one folder per creator: each becomes an inbox too, labelled with the creator."""
        self.creator = getattr(self, "creator", {})
        for folder, label in list(self.inboxes.items()):
            if not label.endswith(":ugc") or folder in self.creator:
                continue
            for f in self.drive.list_folder(folder):
                if f.get("mimeType") == "application/vnd.google-apps.folder" and f["id"] not in self.inboxes:
                    self.inboxes[f["id"]] = label
                    self.creator[f["id"]] = f.get("name") or ""

    def poll(self) -> int:
        n = 0
        self.ugc_subfolders()
        if self.state("drive_page_token") is None:
            # first run ever: remember where "now" is; the backfill below catches what is already there
            self.set_state("drive_page_token", self.drive.start_page_token())
        else:
            files, new_token = self.drive.changes(self.state("drive_page_token"))
            n += sum(self.ingest(f, brand) for f in files if is_video(f) and (brand := self.brand_of(f)))
            self.set_state("drive_page_token", new_token)  # only after every ingest returned
        # each inbox is backfilled once, also an inbox added later (e.g. the DepthMe one)
        for folder, brand in self.inboxes.items():
            if self.state(f"drive_backfilled:{folder}") is None:
                files = self.drive.list_folder(folder)
                log.info("backfill %s inbox: %d file(s) already there", brand, len(files))
                n += sum(self.ingest(f, brand) for f in files if is_video(f))
                self.set_state(f"drive_backfilled:{folder}", "1")
        n += self.resume_stuck()
        self.set_state("watcher_heartbeat", time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()))
        return n

    def resume_stuck(self) -> int:
        """Sources left half-ingested by a crash or a failed download get another try."""
        rows = self.db.execute(
            "SELECT drive_file_id, title, brand || coalesce(':' || track, '') FROM sources WHERE status IN ('new','downloading') "
            "AND r2_key IS NULL AND drive_file_id NOT LIKE 'app-upload-%%' "
            "AND updated_at < now() - interval '15 minutes'").fetchall()
        return sum(self.ingest({"id": fid, "name": title}, brand, resume=True) for fid, title, brand in rows)

    def ingest(self, f: dict, label: str, resume: bool = False) -> int:
        brand, _, track = label.partition(":")   # "dan" | "depthme" | "james:camera" | "james:screen"
        fid, name = f["id"], f.get("name") or f["id"]
        who = next((getattr(self, "creator", {}).get(p) for p in f.get("parents") or [] if getattr(self, "creator", {}).get(p)), None)
        if who and track == "ugc" and not name.startswith(who + " / "):
            name = f"{who} / {name}"
        ext = Path(name).suffix.lower() or ".mp4"
        dur = None
        if f.get("videoMediaMetadata", {}).get("durationMillis"):
            dur = int(f["videoMediaMetadata"]["durationMillis"]) / 1000
        if not resume:
            # the same video arriving twice (app upload + a Drive copy of the same IMG_xxxx, 2026-12-03 rendered a whole
            # slate twice): same brand, same name stem, last 3 days, same length when both are known -> recorded, skipped
            stem = re.sub(r"\s+-\s+(camera|screen)$", "", Path(name).stem, flags=re.I).strip().lower()
            dup = self.db.execute(
                "SELECT id FROM sources WHERE brand=%s AND drive_file_id<>%s AND created_at > now() - interval '3 days' "
                "AND lower(regexp_replace(regexp_replace(title, '\\.[A-Za-z0-9]+$', ''), '\\s+-\\s+(camera|screen)$', '', 'i'))=%s "
                "AND (%s::float8 IS NULL OR duration_s IS NULL OR abs(duration_s - %s::float8) < 1) LIMIT 1",
                (brand, fid, stem, dur, dur)).fetchone()
            if dup:
                self.db.execute(
                    "INSERT INTO sources (drive_file_id, title, duration_s, status, brand, track, error) "
                    "VALUES (%s,%s,%s,'done',%s,%s,%s) ON CONFLICT (drive_file_id) DO NOTHING",
                    (fid, name, dur, brand, track or None, f"duplicate of {dup[0]}"))
                log.info("skip %s (%s): same video as source %s", name, fid, dup[0])
                return 0
        row = self.db.execute(
            "INSERT INTO sources (drive_file_id, title, duration_s, status, brand, track) VALUES (%s,%s,%s,'new',%s,%s) "
            "ON CONFLICT (drive_file_id) DO NOTHING RETURNING id", (fid, name, dur, brand, track or None)).fetchone()
        if row is None:
            if not resume:
                return 0  # already known: idempotent
            row = self.db.execute("SELECT id FROM sources WHERE drive_file_id=%s", (fid,)).fetchone()
        source_id = str(row[0])
        log.info("ingest %s (%s, brand %s) -> source %s", name, fid, brand, source_id)
        self.db.execute("UPDATE sources SET status='downloading', error=NULL, updated_at=now() WHERE id=%s",
                        (source_id,))
        key = f"sources/{source_id}/original{ext}"
        tmp = Path(self.tmp, f"{source_id}{ext}")
        try:
            self.drive.download(fid, str(tmp))
            self.store.put_file(str(tmp), key)
        except Exception as e:  # noqa: BLE001 - recorded on the row, retried by resume_stuck
            log.exception("download/upload failed for %s", name)
            self.db.execute("UPDATE sources SET error=%s, updated_at=now() WHERE id=%s",
                            (f"ingest: {e}"[:2000], source_id))
            return 0
        finally:
            tmp.unlink(missing_ok=True)
        # hand-off point: the orchestrator turns every 'uploaded' source into one transcribe job
        self.db.execute("UPDATE sources SET r2_key=%s, status='uploaded', updated_at=now() WHERE id=%s",
                        (key, source_id))
        log.info("  -> %s, status uploaded", key)
        return 1


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--once", action="store_true", help="one pass, then exit")
    args = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s",
                        stream=sys.stdout)
    interval = int(os.environ.get("WATCH_INTERVAL_S", "60"))
    stop = False

    def _stop(*_):
        nonlocal stop
        stop = True
    signal.signal(signal.SIGTERM, _stop)
    signal.signal(signal.SIGINT, _stop)

    w = Watcher()
    log.info("watching Drive inboxes %s every %ss%s", w.inboxes, interval,
             " (MOCK)" if os.environ.get("MOCK_DRIVE_DIR") else "")
    while not stop:
        try:
            n = w.poll()
            if n:
                log.info("ingested %d new video(s)", n)
        except Exception:  # noqa: BLE001 - keep the loop alive, Drive/DB hiccups happen
            log.exception("poll failed")
            try:
                w.db.close()
            finally:
                time.sleep(5)
                w.db = psycopg.connect(os.environ["DATABASE_URL"], autocommit=True)
        if args.once:
            break
        for _ in range(interval):
            if stop:
                break
            time.sleep(1)


if __name__ == "__main__":
    main()
