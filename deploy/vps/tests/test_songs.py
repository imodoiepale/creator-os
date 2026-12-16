#!/usr/bin/env python3
"""The song lane (orchestrator/songs.py) end to end: real Postgres, mock RunPod, the real engine files.

  ADMIN_DATABASE_URL=postgresql://user:pw@host/postgres python3 deploy/vps/tests/test_songs.py
  (without it: `pip install pgserver`, a throw-away Postgres is started)"""
import json
import os
import sys
import tempfile
import time
import uuid
from pathlib import Path

import psycopg

D = Path(__file__).resolve().parents[2]
ROOT = D.parent
tmp = Path(tempfile.mkdtemp(prefix="song-"))
if os.environ.get("ADMIN_DATABASE_URL"):
    with psycopg.connect(os.environ["ADMIN_DATABASE_URL"], autocommit=True) as c:
        c.execute("DROP DATABASE IF EXISTS song_e2e")
        c.execute("CREATE DATABASE song_e2e")
    url = psycopg.conninfo.make_conninfo(os.environ["ADMIN_DATABASE_URL"], dbname="song_e2e")
else:
    import pgserver
    url = pgserver.get_server(str(tmp / "pg")).get_uri()
with psycopg.connect(url, autocommit=True) as c:
    c.execute((D / "schema.sql").read_text(encoding="utf8").replace("CREATE EXTENSION IF NOT EXISTS pgcrypto;", ""))
r2 = tmp / "r2"; r2.mkdir()
os.environ.update(DATABASE_URL=url, STORAGE_DIR=str(r2), MOCK_RUNPOD="1", MOCK_RUNPOD_DELAY_S="0.1", MOCK_CLAUDE="1", ENGINE_DIR=str(ROOT),
                  WORK_DIR=str(tmp / "work"), TICK_S="0.1", FIX_GRACE_S="0", ALERT_LOG=str(tmp / "alerts.log"), HARD_STOP_S="1", DISK_ALERT_PCT="100")
(tmp / "work").mkdir()
sys.path.insert(0, str(D / "vps/orchestrator"))
import orchestrator as O
import storyblocks_broker as sb
from psycopg.types.json import Jsonb
db = psycopg.connect(url, autocommit=True)
WORDS = "the mind is a guest house every morning a new arrival"
o = O.Orchestrator()
def song(**kw):
    sid = str(uuid.uuid4()); key = f"sources/{sid}/original.mp3"
    (r2 / key).parent.mkdir(parents=True); (r2 / key).write_bytes(b"ID3" + b"x" * 2000)
    db.execute("INSERT INTO sources (id, drive_file_id, title, status, r2_key, brand, kind, song) VALUES (%s,%s,%s,'uploaded',%s,'james','song',%s)",
               (sid, f"app-upload-{uuid.uuid4()}", "Desire - EPALLE", key, Jsonb({"title": "Desire", "artist": "EPALLE", "rights": True, **kw})))
    return sid
def until(sid, *want, s=40):
    t = time.time()
    while time.time() - t < s:
        o.tick(); st = db.execute("SELECT status FROM sources WHERE id=%s", (sid,)).fetchone()[0]
        if st in want: return st
        time.sleep(0.1)
    raise SystemExit(f"stuck at {st}: " + str(db.execute("SELECT kind,status,result FROM jobs WHERE source_id=%s", (sid,)).fetchall()))
def claude(sid): return db.execute("SELECT count(*) FROM jobs WHERE source_id=%s AND kind IN ('plan','refix')", (sid,)).fetchone()[0]

a = song(lyrics="[Verse]\nThe mind is a guest house\nevery morning a new arrival")
assert until(a, "done", "failed") == "done"
P = db.execute("SELECT id, status, recipe, title, caption, meta, platforms, brand FROM pieces WHERE source_id=%s ORDER BY created_at", (a,)).fetchall()
assert len(P) == 5 and {p[1] for p in P} == {"ready"} and len({p[5]["lyric"]["template"] for p in P}) == 5 and claude(a) == 0, P
tj = db.execute("SELECT payload FROM jobs WHERE source_id=%s AND kind='transcribe'", (a,)).fetchone()[0]
assert tj["entry"] == "run.sh" and tj["bundle_key"], tj
for _ in range(5): o.tick()
assert not o.copy_tasks and db.execute("SELECT count(*) FROM pieces WHERE source_id=%s AND meta->'copy'->'opus' IS NOT NULL", (a,)).fetchone()[0] == 0
print("1. song -> 5 ready pieces, 0 Claude jobs, copy prefilled:", P[0][3], "|", P[0][4])

pid = P[0][0]; before = P[0][5]["lyric"]["spec_key"]
def note(n):
    db.execute("UPDATE pieces SET status='fix_requested', fix_note=%s, updated_at=now()-interval '1 second' WHERE id=%s", (n, pid))
    t = time.time()
    while time.time() - t < 30:
        o.tick(); r = db.execute("SELECT status, meta, title FROM pieces WHERE id=%s", (pid,)).fetchone()
        if r[0] in ("ready", "qa_failed"): return r
        time.sleep(0.1)
    raise SystemExit("fix stuck " + str(r))
r = note("+0.2; guest house => open road; title: Desires")
spec = json.loads((r2 / r[1]["lyric"]["spec_key"]).read_text(encoding="utf8"))
assert spec["shift"] == 0.2 and "open road" in spec["lines"][0]["line"] and r[2] == "EPALLE - Desires (Lyrics)" and r[1]["lyric"]["spec_key"] != before
n = db.execute("SELECT count(*) FROM jobs WHERE piece_id=%s", (pid,)).fetchone()[0]
r = note("make it pop"); assert r[0] == "ready" and "what works in a note" in (tmp / "alerts.log").read_text(encoding="utf8")
assert db.execute("SELECT count(*) FROM jobs WHERE piece_id=%s", (pid,)).fetchone()[0] == n and claude(a) == 0
print("2. note applied and re-rendered; a note it cannot do comes back with help; 0 Claude jobs")

b = song(lyrics="completely different words nobody sang in this recording at all tonight baby")
assert until(b, "done", "failed") == "failed"; print("3.", db.execute("SELECT error FROM sources WHERE id=%s", (b,)).fetchone()[0])
c_ = song(lyrics="", templates=["spotlight", "now-playing"], length="hook"); assert until(c_, "done") == "done"
q = db.execute("SELECT meta->'lyric' FROM pieces WHERE source_id=%s", (c_,)).fetchall(); assert len(q) == 2 and q[0][0]["heard"] is None
print("4. no lyrics pasted, 2 templates -> 2 drafts")
e = song(lyrics=WORDS, image_key="assets/ugc/../../x.jpg"); assert until(e, "done", "failed") == "failed"
os.environ["MOCK_QA_FAIL_ALWAYS"] = "1"
f = song(lyrics=WORDS, templates=["spotlight"]); assert until(f, "done") == "done"
assert db.execute("SELECT status FROM pieces WHERE source_id=%s", (f,)).fetchone()[0] == "qa_failed" and claude(f) == 0; del os.environ["MOCK_QA_FAIL_ALWAYS"]
print("5. bad image key refused; failed checks park the piece without Claude")
# storyblocks: chosen photo fetched once; auto pick uses the template's queries
calls = []
def put(i, store): store.put_bytes(b"jpg", f"storyblocks/image/{i}.jpg"); return {"r2_key": f"storyblocks/image/{i}.jpg"}
sb.configured = lambda: True; sb.search = lambda k, q, o_="", n=12: calls.append(q) or [{"id": 11}, {"id": 12}]; sb.fetch = lambda k, i, s: put(i, s)
g = song(lyrics=WORDS, image_id="777"); assert until(g, "done") == "done" and not calls
h = song(lyrics=WORDS); assert until(h, "done") == "done" and len(calls) == 5
print("6. chosen photo used for all five; none chosen -> searched", calls)
# what the review broke: one song or one outage must never stop the factory
o.db.close(); o.db = O.connect(); o.tick()
real = O.songs.bundle
def down(*x): raise FileNotFoundError("the lyric kit is not in /engine")
O.songs.bundle = down
i = song(lyrics=WORDS, templates=["spotlight"]); vid = str(uuid.uuid4())
db.execute("INSERT INTO sources (id, drive_file_id, title, status, r2_key, brand) VALUES (%s,%s,'clip','uploaded','sources/x/original.mp4','dan')", (vid, vid))
o.tick(); o.tick()
assert db.execute("SELECT status FROM sources WHERE id=%s", (vid,)).fetchone()[0] != "uploaded" and db.execute("SELECT status FROM sources WHERE id=%s", (i,)).fetchone()[0] == "uploaded"
assert (tmp / "alerts.log").read_text(encoding="utf8").count("lyric kit could not be sent") == 1
O.songs.bundle = real; assert until(i, "done") == "done"
def cap(*x): raise RuntimeError("daily Storyblocks download cap reached")
good, sb.fetch = sb.fetch, cap
j = song(lyrics=WORDS, templates=["spotlight"], image_id="888"); t = time.time()
while j not in o.songs.waits and time.time() - t < 30: o.tick(); time.sleep(0.05)
assert db.execute("SELECT status FROM sources WHERE id=%s", (j,)).fetchone()[0] == "planning"
sb.fetch = good; o.songs.waits[j] = (1, 0); assert until(j, "done") == "done" and not o.songs.waits
print("7. reconnect, missing kit, Storyblocks down: other videos go on, the song waits and then finishes")
db.execute("UPDATE pieces SET meta = meta || '{\"postfix_tried\": true}' WHERE id=%s", (pid,))
r = note("+0.2\n\n(Owner's reason: words\nare late)"); s2 = json.loads((r2 / r[1]["lyric"]["spec_key"]).read_text(encoding="utf8"))
assert s2["shift"] == 0.4 and "postfix_tried" not in r[1], (s2["shift"], r[1])
n = db.execute("SELECT count(*) FROM jobs WHERE piece_id=%s", (pid,)).fetchone()[0]
for bad in ("title: \u041f\u0440\u0438\u0432\u0435\u0442", "title: \U0001F525", "; ".join(["mind => mind mind"] * 15), ";".join(["+0.1"] * 30)): assert note(bad)[0] == "ready", bad
assert db.execute("SELECT count(*) FROM jobs WHERE piece_id=%s", (pid,)).fetchone()[0] == n
for _ in range(3): db.execute("INSERT INTO feedback (piece_id, kind, note) VALUES (%s,'fix','+0.2')", (pid,))
o.lesson_auto_at = 0; o.lessons(); assert db.execute("SELECT count(*) FROM lesson_proposals").fetchone()[0] == 0
print("8. notes from the editor inbox work; foreign letters, empty titles and runaway notes are refused; no lesson from a command")
db.execute("UPDATE pieces SET status='approved'"); o.squeeze.squeeze(); assert claude(a) == 0; print("9. squeeze drafts nothing from a song")
print("SONG LANE OK", flush=True)
os._exit(0)   # the orchestrator's pools and broker threads are still open
