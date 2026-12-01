#!/usr/bin/env python3
"""End-to-end test of lane C with mock Drive, mock RunPod and mock Claude, against a real Postgres.

  ADMIN_DATABASE_URL=postgresql://user:pw@host/postgres python3 deploy/vps/tests/e2e_mock.py

It creates a throw-away database `dan_e2e`, applies deploy/schema.sql, drops a fake video in a mock
Drive inbox and checks the source goes new -> uploaded -> transcribing -> planning -> rendering -> done with
every piece `ready`. The first render of each piece fails QA once (MOCK_QA_FAIL_FIRST=1) so the
refix + retry path runs too. Then it simulates a swipe-up fix request and checks the piece comes back,
a carousel (left to the app), QA parking, and the DepthMe brand: a file in the DepthMe inbox and
an app upload (an `uploaded` sources row) each get exactly one transcribe job from the orchestrator.
Needs: psycopg, boto3, requests (pip install -r deploy/vps/orchestrator/requirements.txt).
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import psycopg

HERE = Path(__file__).resolve().parent
DEPLOY = HERE.parent.parent
ENGINE = DEPLOY.parent
ADMIN = os.environ["ADMIN_DATABASE_URL"]


def db_url(name: str) -> str:
    info = psycopg.conninfo.conninfo_to_dict(ADMIN)
    info["dbname"] = name
    return psycopg.conninfo.make_conninfo(**info)


def main() -> None:
    with psycopg.connect(ADMIN, autocommit=True) as c:
        c.execute("DROP DATABASE IF EXISTS dan_e2e")
        c.execute("CREATE DATABASE dan_e2e")
    url = db_url("dan_e2e")
    schema = (DEPLOY / "schema.sql").read_text()
    with psycopg.connect(url, autocommit=True) as c:
        if not c.execute("SELECT 1 FROM pg_available_extensions WHERE name='pgcrypto'").fetchone():
            # minimal embedded Postgres builds lack contrib; gen_random_uuid() is core since PG 13
            schema = schema.replace("CREATE EXTENSION IF NOT EXISTS pgcrypto;", "")
        c.execute(schema)

    tmp = Path(tempfile.mkdtemp(prefix="dan-e2e-"))
    inbox, inbox_dm, r2, work = tmp / "drive-inbox", tmp / "drive-inbox-depthme", tmp / "r2", tmp / "work"
    gdrive, rp_log = tmp / "drive-out", tmp / "runpod.log"
    jcam, jscr = tmp / "james-camera", tmp / "james-screen"
    jcam.mkdir(), jscr.mkdir()
    for d in (inbox, inbox_dm, r2, work):
        d.mkdir()
    (inbox / "Bangkok talk with Luang Pi River.mp4").write_bytes(b"\x00" * 2048)
    (inbox / "preview.lrv").write_bytes(b"\x00" * 10)        # must be ignored
    env = dict(os.environ, DATABASE_URL=url, STORAGE_DIR=str(r2), MOCK_DRIVE_DIR=str(inbox),
               MOCK_DRIVE_DIR_DEPTHME=str(inbox_dm), DRIVE_INBOX_FOLDER_ID_DEPTHME="inbox-depthme",
               DRIVE_INBOX_FOLDER_ID="inbox-folder", TMP_DIR=str(tmp / "dl"),
               MOCK_RUNPOD="1", MOCK_RUNPOD_DELAY_S="1", MOCK_QA_FAIL_FIRST="1", MOCK_CLAUDE="1",
               ENGINE_DIR=str(ENGINE), WORK_DIR=str(work), TICK_S="0.5", FIX_GRACE_S="1", DOMAIN="example.com",
               ALERT_LOG=str(tmp / "alerts.log"), HERMES_WEBHOOK_URL="", TELEGRAM_BOT_TOKEN="",
               MOCK_DRIVE_OUT_DIR=str(gdrive), DRIVE_OUTPUT_FOLDER_ID="drive-out", MOCK_RUNPOD_LOG=str(rp_log),
               HARD_STOP_S="1", GPU_PRICE_PER_S="0.00053", RUNPOD_DAILY_BUDGET_USD="10",
               MOCK_DRIVE_DIR_JAMES_CAMERA=str(jcam), MOCK_DRIVE_DIR_JAMES_SCREEN=str(jscr), MOCK_PAIR="1",
               DRIVE_INBOX_FOLDER_ID_JAMES_CAMERA="inbox-james-cam", DRIVE_INBOX_FOLDER_ID_JAMES_SCREEN="inbox-james-scr",
               PIECE_ALERT_MIN="3", PIECE_ALERT_EVERY_S="0", ETA_EVERY_S="0", DISK_ALERT_PCT="1")
    for k in ("WA_NOTIFY_URL", "MAX_IN_FLIGHT"):
        env.pop(k, None)

    def app_draws_carousel(pid) -> None:   # what the app's worker does for a planned 4x5 piece
        n = len(db.execute("SELECT slides FROM pieces WHERE id=%s", (pid,)).fetchone()[0]["slides"])
        (r2 / f"pieces/{pid}").mkdir(parents=True, exist_ok=True)
        for k in range(1, n + 1):
            (r2 / f"pieces/{pid}/slide-{k}.png").write_bytes(b"PNG")
        (r2 / f"pieces/{pid}/thumb.jpg").write_bytes(b"JPG")
        db.execute("UPDATE pieces SET status='ready', thumb_key=%s, updated_at=now() WHERE id=%s",
                   (f"pieces/{pid}/thumb.jpg", pid))
    py = sys.executable

    def run(*args: str) -> None:
        r = subprocess.run([py, *args], env=env)
        assert r.returncode == 0, f"{args[0]} exited {r.returncode}"

    print("== watcher pass 1 (first run backfills the inbox)")
    run(str(DEPLOY / "watcher/watcher.py"), "--once")
    print("== watcher pass 2 (idempotent: nothing new)")
    run(str(DEPLOY / "watcher/watcher.py"), "--once")
    db = psycopg.connect(url, autocommit=True)
    n = db.execute("SELECT count(*) FROM sources").fetchone()[0]
    assert n == 1, f"expected 1 source, got {n}"
    status, key = db.execute("SELECT status, r2_key FROM sources").fetchone()
    assert status == "uploaded" and (r2 / key).exists(), (status, key)
    assert db.execute("SELECT count(*) FROM jobs").fetchone()[0] == 0, "the watcher must not write jobs"

    print("== orchestrator until idle")
    run(str(DEPLOY / "vps/orchestrator/orchestrator.py"), "--until-idle", "--max-seconds", "120")
    status, kind = db.execute("SELECT status, kind FROM sources").fetchone()
    assert (status, kind) == ("done", "talk"), (status, kind)
    pieces = db.execute("SELECT id, status, attempts, video_key, format FROM pieces ORDER BY created_at").fetchall()
    assert len(pieces) == 4, pieces
    car = None
    for pid, st, att, vkey, fmt in pieces:
        if fmt == "4x5":
            car = pid
            slides = db.execute("SELECT slides FROM pieces WHERE id=%s", (pid,)).fetchone()[0]
            ns = [sl["n"] for sl in slides["slides"]]
            assert st == "planned" and vkey is None and ns == [1, 2, 3], (st, ns)
            assert not any("png_key" in sl for sl in slides["slides"]), slides
            assert not db.execute("SELECT 1 FROM jobs WHERE piece_id=%s", (pid,)).fetchone(), "carousel got a job"
        else:
            assert st == "ready" and att == 1 and vkey and (r2 / vkey).exists(), (pid, st, att, vkey)
    refix = db.execute("SELECT count(*) FROM jobs WHERE kind='refix' AND status='done'").fetchone()[0]
    assert refix == 3, f"expected 3 QA refix jobs, got {refix}"
    print(f"   3 videos ready after one QA retry each; carousel left planned with no job for the app "
          f"({[p[4] for p in pieces]})")
    # finals on Drive: Dan/<date> <title>/<n> - <title>.mp4 + .jpg + .txt, drive_file_id set
    batch = next((gdrive / "Dan").iterdir())
    assert batch.name.endswith(" Bangkok talk with Luang Pi River"), batch
    for pid, st, att, vkey, fmt in pieces:
        if fmt != "4x5":
            did = db.execute("SELECT drive_file_id FROM pieces WHERE id=%s", (pid,)).fetchone()[0]
            assert did and did.endswith(".mp4") and (gdrive / did.removeprefix("mockdrive:")).exists(), did
    assert [p.suffix for p in batch.iterdir()].count(".txt") == 3 and (batch / "_transcript.json").exists()
    assert "Hashtags: #mindfulness #meditation" in (batch / "1 - The guest house.txt").read_text()
    print(f"   Drive: {sorted(p.name for p in batch.iterdir())}")
    # RunPod cost guard: max workers restored before the first submit, hard stop at the end, queue purged
    lines = rp_log.read_text().splitlines()
    assert lines[0] == "max_workers 10" and "max_workers 0" in lines and "purge" in lines, lines
    costs = db.execute("SELECT (result->>'cost_usd')::float FROM jobs WHERE kind IN ('transcribe','render') "
                       "AND status='done'").fetchall()
    assert costs and all(c[0] > 0 for c in costs), costs
    print(f"   RunPod: {sum(x.startswith('run render') for x in lines)} renders sent, hard stop (max workers 0) + purge logged; "
          f"cost per job ~${costs[0][0]:.5f}")

    cap, tags_, meta_ = db.execute("SELECT caption, hashtags, meta FROM pieces WHERE id=%s", (pieces[0][0],)).fetchone()
    assert cap.startswith("Every thought is a visitor") and "Key insights:" in cap and len(tags_) == 8, (cap, tags_)
    assert meta_["seo"]["tags"].startswith("guest house poem"), meta_
    print("   dan-seo: piece 1 has the checked description, 8 hashtags and SEO tags in meta.seo")
    print("== progress: stage times, ETAs, piece-ready alerts, the progress view")
    sid0 = db.execute("SELECT id FROM sources").fetchone()[0]
    st0 = db.execute("SELECT stage_times, eta_at FROM sources WHERE id=%s", (sid0,)).fetchone()
    assert {"queued", "transcribing", "planning", "rendering", "done"} <= set(st0[0]) and st0[1] is None, st0
    for pid, st, att, vkey, fmt in pieces:
        if fmt != "4x5":
            pst, peta = db.execute("SELECT stage_times, eta_at FROM pieces WHERE id=%s", (pid,)).fetchone()
            assert {"queued", "rendering", "qa", "ready"} <= set(pst) and peta is None, pst
    assert db.execute("SELECT count(*) FROM jobs WHERE status='done' AND (started_at IS NULL OR finished_at IS NULL)"
                      ).fetchone()[0] == 0
    prog = db.execute("SELECT pieces_total, pieces_ready, pieces_in_progress FROM autopilot_progress "
                      "WHERE source_id=%s", (sid0,)).fetchone()
    assert prog == (4, 3, 1), prog   # the carousel waits for the app
    more = [l for l in (tmp / "alerts.log").read_text().splitlines() if " more ready for " in l]
    told = sum(int(l.split("Dan Autopilot: ")[1].split(" more")[0]) for l in more)
    assert more and told <= 3, more   # each piece announced once at most
    sys.path.insert(0, str(DEPLOY / "vps/orchestrator"))
    os.environ.update({k: v for k, v in env.items() if isinstance(v, str)})
    import orchestrator as orch
    o = orch.Orchestrator()
    assert o.est("render", "9x16") < 60, o.est("render", "9x16")          # median of the mock's ~1 s renders
    assert o.est("render", "16x9") == 1200.0                               # < 3 samples: blueprint default
    p2 = pieces[1][0]
    jid = db.execute("INSERT INTO jobs (kind, source_id, piece_id, payload) VALUES ('render',%s,%s,'{}') RETURNING id",
                     (sid0, p2)).fetchone()[0]
    db.execute("UPDATE pieces SET status='planned' WHERE id=%s", (p2,))
    o.last_eta = 0
    o.update_etas()
    secs = db.execute("SELECT extract(epoch FROM eta_at - now()) FROM pieces WHERE id=%s", (p2,)).fetchone()[0]
    assert 0 < secs < 120, secs
    db.execute("DELETE FROM jobs WHERE id=%s", (jid,))
    db.execute("UPDATE pieces SET status='ready', eta_at=NULL WHERE id=%s", (p2,))
    o.pool.shutdown(wait=False)
    o.drive_pool.shutdown(wait=False)
    print(f"   stages {sorted(st0[0])}; view {prog}; {len(more)} 'more ready' alert(s) for {told} piece(s); "
          f"a queued Short is due in {secs:.0f} s (median of past renders)")

    print("== Drive backtrace: every finished job under _jobs/<job_id>/, planner work folders cleaned")
    jobs_dir = batch / "_jobs"
    done = db.execute("SELECT id, kind, archive_drive_id FROM jobs WHERE source_id=%s AND status IN ('done','failed')",
                      (sid0,)).fetchall()
    assert done and all(a for _, _, a in done), [d for d in done if not d[2]]
    for jid_, kind, arch in done:
        names = {f.name for f in (gdrive / arch.removeprefix("mockdrive:")).iterdir()}
        need = {"result.json"} | {"transcribe": {"transcript.json"}, "plan": {"slate.json", "planner.tar.gz"},
                                  "refix": set(), "render": {"job.json", "render.sh", "bundle.tar.gz", "qa.json"}}[kind]
        assert need <= names, (kind, names)
        assert not (work / str(jid_)).exists() or kind not in ("plan", "refix"), f"work dir of {jid_} not cleaned"
    import tarfile as _tar
    rjob = next(a for _, k, a in done if k == "render")
    with _tar.open(gdrive / rjob.removeprefix("mockdrive:") / "bundle.tar.gz") as t:
        members = t.getnames()
    assert "captions.ass" in members and "render.sh" in members and not any(m.endswith(".mp4") for m in members), members
    print(f"   {len(done)} jobs archived in {jobs_dir.relative_to(gdrive)}; bundle copy {sorted(members)} (no video)")

    print("== remake: rebuild piece 2 from its archived bundle, no Claude")
    t_remake = db.execute("SELECT now()").fetchone()[0]
    r = subprocess.run([py, str(DEPLOY / "vps/orchestrator/remake.py"), "--piece", str(p2)], env=env,
                       capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + r.stderr
    rm = json.loads(r.stdout)
    env["MOCK_QA_FAIL_FIRST"] = "0"   # the mock's "fail once" restarts per process; the remade render should pass
    run(str(DEPLOY / "vps/orchestrator/orchestrator.py"), "--until-idle", "--max-seconds", "60")
    env["MOCK_QA_FAIL_FIRST"] = "1"
    st2, = db.execute("SELECT status FROM pieces WHERE id=%s", (p2,)).fetchone()
    new = db.execute("SELECT status, payload->>'remake_of', archive_drive_id FROM jobs WHERE id=%s", (rm["job_id"],)).fetchone()
    assert st2 == "ready" and new[0] == "done" and new[1] == rm["remake_of"] and new[2], (st2, new)
    assert not db.execute("SELECT 1 FROM jobs WHERE kind IN ('refix','plan') AND created_at > %s",
                          (t_remake,)).fetchone(), "remake must not involve Claude"
    print(f"   piece 2 re-rendered from job {rm['remake_of'][:8]}'s archive as job {rm['job_id'][:8]}, ready again")

    print("== the app renders the carousel; Dan swipes up on it -> Claude rewrites the slides, no bundle")
    app_draws_carousel(car)
    db.execute("UPDATE pieces SET status='fix_requested', fix_note='slide 2 too long', "
               "updated_at=now() - interval '1 minute' WHERE id=%s", (car,))
    run(str(DEPLOY / "vps/orchestrator/orchestrator.py"), "--until-idle", "--max-seconds", "60")
    st, slides = db.execute("SELECT status, slides FROM pieces WHERE id=%s", (car,)).fetchone()
    assert st == "planned" and slides["slides"][1]["text"].endswith("(fixed)"), (st, slides)
    assert db.execute("SELECT caption FROM pieces WHERE id=%s", (car,)).fetchone()[0] == "Save this. (fixed)"
    assert not db.execute("SELECT 1 FROM jobs WHERE piece_id=%s AND kind='render'", (car,)).fetchone()
    assert "New slides for" in (tmp / "alerts.log").read_text()
    app_draws_carousel(car)   # the app re-renders it
    print("   carousel back to planned with new slides, no render job")

    print("== swipe up on piece 1 (fix request) -> back in the feed")
    pid = pieces[0][0]
    db.execute("UPDATE pieces SET status='fix_requested', fix_note='hook too slow', updated_at=now() WHERE id=%s",
               (pid,))
    db.execute("INSERT INTO feedback (piece_id, kind, note) VALUES (%s,'fix','hook too slow')", (pid,))
    run(str(DEPLOY / "vps/orchestrator/orchestrator.py"), "--until-idle", "--max-seconds", "60")
    st, att = db.execute("SELECT status, attempts FROM pieces WHERE id=%s", (pid,)).fetchone()
    assert st == "ready", st
    fixes = db.execute("SELECT count(*) FROM jobs WHERE kind='refix' AND piece_id=%s AND payload->>'reason'='fix'",
                       (pid,)).fetchone()[0]
    assert fixes == 1, fixes
    assert "your fix is done" in (tmp / "alerts.log").read_text()
    assert db.execute("SELECT status FROM sources").fetchone()[0] == "done"
    cdid = db.execute("SELECT drive_file_id FROM pieces WHERE id=%s", (car,)).fetchone()[0]
    cdir = gdrive / cdid.removeprefix("mockdrive:")
    names = sorted(p.name for p in cdir.iterdir())
    assert "slide-1.png" in names and "slide-3.png" in names and any(n.endswith(".txt") for n in names), names
    assert db.execute("SELECT drive_file_id FROM pieces WHERE id=%s", (pid,)).fetchone()[0], "re-render not re-uploaded"
    print(f"   Drive: carousel subfolder '{cdir.name}/' {names}; fixed video re-uploaded")
    bundles = list((r2 / "bundles").iterdir())
    print(f"   piece back to ready; {len(bundles)} bundles in R2; alerts:")
    print("   " + (tmp / "alerts.log").read_text().replace("\n", "\n   "))
    print("== a second video whose renders always fail QA -> parked after 2 retries, batch still closes")
    (inbox / "Night talk.mp4").write_bytes(b"\x01" * 4096)
    os.utime(inbox / "Night talk.mp4", None)
    run(str(DEPLOY / "watcher/watcher.py"), "--once")
    env["MOCK_QA_FAIL_ALWAYS"] = "1"
    run(str(DEPLOY / "vps/orchestrator/orchestrator.py"), "--until-idle", "--max-seconds", "120")
    rows = db.execute("SELECT p.status, p.attempts FROM pieces p JOIN sources s ON s.id=p.source_id "
                      "WHERE s.title='Night talk.mp4'").fetchall()
    assert sorted(rows) == [("planned", 0)] + [("qa_failed", 3)] * 3, rows
    assert db.execute("SELECT status FROM sources WHERE title='Night talk.mp4'").fetchone()[0] == "done"
    log = (tmp / "alerts.log").read_text()
    assert log.count("failed QA 3 times") == 3 and "3 piece(s) failed QA" in log, log
    assert "1 carousels (the app draws them)" in log, log
    print("   3 videos parked as qa_failed (attempts 3), carousel untouched, batch summary sent")
    print("== DepthMe: a file in the DepthMe Drive inbox + an app upload ('uploaded' row written by the app)")
    env.pop("MOCK_QA_FAIL_ALWAYS")
    (inbox_dm / "DepthMe breathing tip.mp4").write_bytes(b"\x02" * 4096)
    run(str(DEPLOY / "watcher/watcher.py"), "--once")
    import uuid as _uuid
    app_sid = str(_uuid.uuid4())
    (r2 / f"sources/{app_sid}").mkdir(parents=True)
    (r2 / f"sources/{app_sid}/original.mov").write_bytes(b"\x03" * 4096)
    db.execute("INSERT INTO sources (id, drive_file_id, title, status, r2_key, brand) "
               "VALUES (%s,%s,'Recorded in the app','uploaded',%s,'depthme')",
               (app_sid, f"app-upload-{_uuid.uuid4()}", f"sources/{app_sid}/original.mov"))
    run(str(DEPLOY / "vps/orchestrator/orchestrator.py"), "--until-idle", "--max-seconds", "120")
    rows = db.execute("SELECT s.title, s.status, s.brand, (SELECT count(*) FROM jobs j WHERE j.source_id=s.id "
                      "AND j.kind='transcribe') FROM sources s WHERE s.brand='depthme' ORDER BY s.title").fetchall()
    assert rows == [("DepthMe breathing tip.mp4", "done", "depthme", 1), ("Recorded in the app", "done", "depthme", 1)], rows
    bad = db.execute("SELECT count(*) FROM pieces p JOIN sources s ON s.id=p.source_id "
                     "WHERE s.brand='depthme' AND p.brand<>'depthme'").fetchone()[0]
    assert bad == 0, "pieces must inherit the source's brand"
    assert db.execute("SELECT count(*) FROM jobs WHERE kind='transcribe'").fetchone()[0] == 4  # one per source
    assert "(DepthMe)" in (tmp / "alerts.log").read_text()
    print("   both DepthMe sources done with one transcribe job each; their pieces are brand depthme")
    arch = db.execute("SELECT archive_drive_id FROM sources WHERE id=%s", (app_sid,)).fetchone()[0]
    assert arch and arch.startswith("mockdrive:DepthMe/App uploads/") and arch.endswith("Recorded in the app.mov"), arch
    assert next((gdrive / "DepthMe").glob("* DepthMe breathing tip")), "DepthMe finals go under DepthMe/"
    print(f"   Drive: app upload archived as {arch.removeprefix('mockdrive:')}")

    print("== 8 days later: R2 deleted the app upload's raw file + transcript; a fix note restores them from Drive")
    for f in (r2 / f"sources/{app_sid}").iterdir():
        f.unlink()
    vid = db.execute("SELECT id FROM pieces WHERE source_id=%s AND format='9x16' LIMIT 1", (app_sid,)).fetchone()[0]
    # the app stamps the swipe time (now): an older updated_at would predate the piece's QA re-edit jobs
    db.execute("UPDATE pieces SET status='fix_requested', fix_note='shorter', updated_at=now() WHERE id=%s", (vid,))
    run(str(DEPLOY / "vps/orchestrator/orchestrator.py"), "--until-idle", "--max-seconds", "120")
    assert (r2 / f"sources/{app_sid}/original.mov").read_bytes() == b"\x03" * 4096
    assert (r2 / f"sources/{app_sid}/transcript.json").exists()
    assert db.execute("SELECT status FROM pieces WHERE id=%s", (vid,)).fetchone()[0] == "ready"
    print("   raw file + transcript back in R2 from Drive, piece re-rendered and ready")

    print("== R2 lifecycle script against a mock S3 (moto)")
    sys.path.insert(0, str(DEPLOY / "vps"))
    import r2_lifecycle
    from moto import mock_aws
    with mock_aws():
        import boto3
        s3 = boto3.client("s3", region_name="us-east-1", aws_access_key_id="x", aws_secret_access_key="x")
        s3.create_bucket(Bucket="dan-content")
        assert r2_lifecycle.show(s3, "dan-content") == []
        r2_lifecycle.apply(s3, "dan-content")
        got = {(r["Filter"].get("Prefix"), r.get("Expiration", {}).get("Days")) for r in r2_lifecycle.show(s3, "dan-content")}
    assert {("bundles/", 3), ("sources/", 7), ("pieces/", 30)} <= got and not any(p == "storyblocks/" for p, _ in got), got
    print(f"   rules on the bucket: {sorted(x for x in got if x[1])} (+ abort unfinished uploads after 1 day)")

    print("== James (brand james): a camera take + its screen recording -> paired, one transcribe, pieces get both")
    (jcam / "WIN_20261201_10_00_00 lesson3-cam.mp4").write_bytes(b"\x05" * 4096)
    (jscr / "Screen Recording lesson3-screen.mp4").write_bytes(b"\x06" * 4096)
    run(str(DEPLOY / "watcher/watcher.py"), "--once")
    js = {r[1]: r for r in db.execute("SELECT id, track, status, brand FROM sources WHERE brand='james'").fetchall()}
    assert set(js) == {"camera", "screen"} and all(r[2] == "uploaded" for r in js.values()), js
    run(str(DEPLOY / "vps/orchestrator/orchestrator.py"), "--until-idle", "--max-seconds", "120")
    cam_id, scr_id = js["camera"][0], js["screen"][0]
    cam = db.execute("SELECT status, pair_id, pair FROM sources WHERE id=%s", (cam_id,)).fetchone()
    scr = db.execute("SELECT status, pair_id FROM sources WHERE id=%s", (scr_id,)).fetchone()
    assert cam[0] == "done" and cam[1] == scr_id and cam[2]["ok"] and scr == ("paired", cam_id), (cam, scr)
    assert (r2 / f"sources/{cam_id}/pair.json").exists()
    tx = {r[0]: r[1] for r in db.execute("SELECT source_id, count(*) FROM jobs WHERE kind='transcribe' AND source_id = "
                                         "ANY(%s) GROUP BY 1", ([cam_id, scr_id],)).fetchall()}
    assert tx == {cam_id: 1}, tx   # the screen recording is never transcribed
    jp = db.execute("SELECT brand FROM pieces WHERE source_id=%s", (cam_id,)).fetchall()
    assert jp and all(b == "james" for (b,) in jp), jp
    ins = db.execute("SELECT payload->'inputs' FROM jobs WHERE source_id=%s AND kind='render' LIMIT 1", (cam_id,)).fetchone()[0]
    assert any(i["path"] == "in/screen.mp4" and i["r2_key"].startswith(f"sources/{scr_id}/") for i in ins), ins
    print(f"   paired (mock pair.py), screen 'paired' and never transcribed, {len(jp)} james pieces whose renders "
          "get in/screen.mp4")

    print("== DepthMe 10-a-day: active brand_slots -> one daily source + plan, tts before renders that speak")
    db.execute("INSERT INTO brand_slots (brand, slot, local_time, format, recipe, platforms, active) VALUES "
               "('depthme',1,'07:00','9x16','dm-affirmation-claim','{tiktok,youtube}',true),"
               "('depthme',2,'08:30','4x5','dan-carousel','{instagram}',true),"
               "('depthme',3,'11:00','9x16','dm-signs-list','{tiktok,youtube}',true),"
               "('depthme',4,'12:30','9x16','dm-hook-captions','{instagram,youtube}',false)")
    day = db.execute("SELECT (now() AT TIME ZONE 'Africa/Nairobi')::date").fetchone()[0]
    for _ in range(2):   # the second run must not add a second daily source or plan
        run(str(DEPLOY / "vps/orchestrator/orchestrator.py"), "--until-idle", "--max-seconds", "120")
    daily = db.execute("SELECT id, kind, brand, status FROM sources WHERE drive_file_id=%s",
                       (f"depthme-daily-{day:%Y-%m-%d}",)).fetchall()
    assert len(daily) == 1 and daily[0][1:] == ("daily", "depthme", "done"), daily
    dsid = daily[0][0]
    assert db.execute("SELECT count(*) FROM jobs WHERE source_id=%s AND kind='plan'", (dsid,)).fetchone()[0] == 1
    rows = db.execute("SELECT id, slot, (meta->>'slot')::int, format, status, brand FROM pieces WHERE source_id=%s "
                      "ORDER BY slot", (dsid,)).fetchall()
    assert [(r[1], r[2], r[3], r[5]) for r in rows] == [(1, 1, "9x16", "depthme"), (2, 2, "4x5", "depthme"),
                                                        (3, 3, "9x16", "depthme")], rows
    assert [r[4] for r in rows] == ["ready", "planned", "ready"], rows   # the carousel waits for the app
    tts = db.execute("SELECT id, piece_id, status FROM jobs WHERE source_id=%s AND kind='tts'", (dsid,)).fetchall()
    assert len(tts) == 1 and tts[0][1] == rows[0][0] and tts[0][2] == "done", tts   # signs-list has no voice
    after = db.execute("SELECT payload->'after' FROM jobs WHERE piece_id=%s AND kind='render'", (rows[0][0],)).fetchone()[0]
    assert after == [str(tts[0][0])], after
    log_lines = rp_log.read_text().splitlines()
    assert log_lines.index(f"run tts {rows[0][0]}") < log_lines.index(f"run render {rows[0][0]}"), "render before its voice"
    print(f"   daily source depthme-daily-{day:%Y-%m-%d}: slots 1-3 planned (slot 4 inactive), tts ran before the "
          "voiced render, carousel left to the app; second run added nothing")

    print("== daily budget reached -> no GPU job is sent, one alert")
    spent = db.execute("SELECT sum((result->>'cost_usd')::numeric) FROM jobs WHERE result ? 'cost_usd'").fetchone()[0]
    env["RUNPOD_DAILY_BUDGET_USD"] = str(spent)
    runs_before = rp_log.read_text().count("run ")
    (inbox / "Over budget.mp4").write_bytes(b"\x04" * 4096)
    os.utime(inbox / "Over budget.mp4", None)
    run(str(DEPLOY / "watcher/watcher.py"), "--once")
    for _ in range(2):
        run(str(DEPLOY / "vps/orchestrator/orchestrator.py"), "--until-idle", "--max-seconds", "30")
    st = db.execute("SELECT j.status FROM jobs j JOIN sources s ON s.id=j.source_id WHERE s.title='Over budget.mp4'"
                    ).fetchone()[0]
    assert st == "queued", st
    assert rp_log.read_text().count("run ") == runs_before, "a GPU job was sent over budget"
    assert (tmp / "alerts.log").read_text().count("daily budget reached") == 1
    print(f"   spent ${float(spent):.5f} = budget: transcribe job stays queued, alert sent once")
    disk = (tmp / "alerts.log").read_text().count("the VPS disk is")
    assert disk == 1, f"disk alert sent {disk} times (DISK_ALERT_PCT=1: once a day)"
    print("== disk check: alert at DISK_ALERT_PCT sent once for the day")
    print("E2E OK")


if __name__ == "__main__":
    main()
