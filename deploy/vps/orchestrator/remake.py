#!/usr/bin/env python3
"""Remake a piece from its Drive backtrace (CONTRACTS "Progress, ETA and job archive").

  docker compose exec orchestrator python3 /app/remake.py --piece <piece_id> [--job <render_job_id>]

Takes the piece's last archived render job (or --job), copies `_jobs/<job_id>/bundle.tar.gz` from Drive
back to R2 as a new bundle, restores the piece's own inputs that R2 already deleted (the voice from its
tts job archive), and queues a new render job with the same job.json. The orchestrator runs it like any
render: the raw source comes back from Drive if needed, QA, ready, back in the swipe feed. Nothing is
re-planned and no Claude is used. The archived bundle has no video files (raw media is never duplicated),
so a recipe that shipped video inside its bundle may need a re-edit instead.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile
import uuid
from pathlib import Path, PurePosixPath

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from psycopg.types.json import Jsonb  # noqa: E402

import drive_out  # noqa: E402
from common import Storage, connect  # noqa: E402


class RemakeError(RuntimeError):
    pass


def remake(db, store, drive, piece_id: str, job_id: str | None = None) -> dict:
    piece = db.execute("SELECT * FROM pieces WHERE id=%s", (piece_id,)).fetchone()
    if not piece:
        raise RemakeError(f"no piece {piece_id}")
    if piece["format"] == "4x5":
        raise RemakeError("carousels are drawn by the app from pieces.slides; send it back to `planned` instead")
    q = ("SELECT * FROM jobs WHERE piece_id=%s AND kind='render' AND archive_drive_id IS NOT NULL "
         + ("AND id=%s " if job_id else "") + "ORDER BY (status='done') DESC, finished_at DESC NULLS LAST LIMIT 1")
    old = db.execute(q, (piece_id, job_id) if job_id else (piece_id,)).fetchone()
    if not old:
        raise RemakeError("no archived render job for this piece (archives land on Drive a minute after a job ends)")
    bundle_id = drive.find(old["archive_drive_id"], "bundle.tar.gz")
    if not bundle_id:
        raise RemakeError(f"job {old['id']} has no bundle.tar.gz in its archive")
    new_id = str(uuid.uuid4())
    payload = dict(old["payload"] or {})
    restored = []
    with tempfile.TemporaryDirectory() as tmp:   # deleted right after the uploads
        local = os.path.join(tmp, "bundle.tar.gz")
        drive.download(bundle_id, local)
        bundle_key = f"bundles/{new_id}.tar.gz"
        store.put_file(local, bundle_key)
        # the piece's own inputs (e.g. its DepthMe voice) may be past R2's 30 days: take them from the tts archive
        for inp in payload.get("inputs") or []:
            key = inp.get("r2_key") or ""
            if not key.startswith(f"pieces/{piece_id}/") or store.exists(key):
                continue
            name = PurePosixPath(key).name
            for t in db.execute("SELECT archive_drive_id FROM jobs WHERE piece_id=%s AND kind='tts' "
                                "AND archive_drive_id IS NOT NULL ORDER BY finished_at DESC", (piece_id,)).fetchall():
                fid = drive.find(t["archive_drive_id"], name)
                if fid:
                    drive.download(fid, os.path.join(tmp, name))
                    store.put_file(os.path.join(tmp, name), key)
                    restored.append(key)
                    break
    payload.update({"job_id": new_id, "bundle_key": bundle_key, "plan_job_id": None, "after": [],
                    "remake_of": str(old["id"])})
    with db.transaction():
        db.execute("DELETE FROM jobs WHERE piece_id=%s AND kind='render' AND status='queued'", (piece_id,))
        db.execute("INSERT INTO jobs (id, kind, source_id, piece_id, payload, status) VALUES (%s,'render',%s,%s,%s,'queued')",
                   (new_id, piece["source_id"], piece_id, Jsonb(payload)))
        db.execute("UPDATE pieces SET status='planned', attempts=0, drive_file_id=NULL, updated_at=now(), "
                   "stage_times = stage_times || jsonb_build_object('queued', now()) WHERE id=%s", (piece_id,))
        # a remake of a piece whose batch is closed re-opens nothing: the "fix done" alert tells Dan when it is back
    return {"ok": True, "piece_id": piece_id, "job_id": new_id, "remake_of": str(old["id"]),
            "bundle_key": bundle_key, "restored": restored}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--piece", required=True)
    ap.add_argument("--job", help="a specific archived render job of the piece (default: its last one)")
    a = ap.parse_args()
    try:
        res = remake(connect(), Storage(), drive_out.make(), a.piece, a.job)
    except RemakeError as e:
        print(json.dumps({"ok": False, "error": str(e)}))
        sys.exit(1)
    print(json.dumps(res, indent=1))


if __name__ == "__main__":
    main()
