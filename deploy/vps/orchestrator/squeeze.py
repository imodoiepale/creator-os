#!/usr/bin/env python3
"""Squeeze, then clean (library/REPURPOSE_STRATEGY.md).

1. squeeze: once every main piece of a `done` source is approved/scheduled/posted/rejected, draft up to
   SQUEEZE_CAP cheap variants from the SAME source + transcript with tools/fastedit's sentence/hook scoring
   (no full Claude plan): trial reels (the best kept Short re-opened on 2-3 other strong lines), a 6-15 s
   teaser, a 4x5 quote carousel (no GPU: the app draws it), a 16x9 cut-down when the source is long enough.
   Video variants get a `refix` job (low-effort Claude, rebuilds the parent's last bundle with new spans) and
   render on RunPod like any piece; nothing waits for the GPU while the day's budget is spent.
   Variants are ordinary pieces with meta.variant_of: they land in the swipe feed, never post by themselves.
2. clean: once the squeeze is done (or skipped), every piece + variant is posted or rejected and the last one
   moved more than CLEANUP_GRACE_DAYS ago, delete the source's R2 temp files: render bundles, the transcript and
   sources/<id>/ intermediates, rejected pieces' files. The raw upload only with CLEANUP_RAW=on. Finals of
   posted pieces are never touched. Every delete goes to the log and $WORK_DIR/cleanup.log.
   CLEANUP=dry (default) only logs what it would delete; CLEANUP=on deletes; CLEANUP=off skips.

  docker compose exec orchestrator python3 /app/squeeze.py clean --dry-run [--grace 14]   list, delete nothing
  docker compose exec orchestrator python3 /app/squeeze.py squeeze                       variants it would add (preview)
  python3 squeeze.py check                                                                self-check, no DB
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import logging
import os
import sys
import time
from pathlib import Path

log = logging.getLogger("squeeze")
ENGINE = os.environ.get("ENGINE_DIR", "/engine")
WORK = os.environ.get("WORK_DIR", "/work")
CAP = int(os.environ.get("SQUEEZE_CAP", "6"))
GRACE_DAYS = float(os.environ.get("CLEANUP_GRACE_DAYS", "14"))
KEPT = ("approved", "scheduled", "posted")
FINAL = KEPT + ("rejected",)
LONG_RECIPE = {"dan": "dan-cinematic-edit"}   # brands with a long-form recipe get the 16x9 cut-down


def fastedit():
    for root in (Path(ENGINE), *Path(__file__).resolve().parents):   # /engine on the VPS, the repo locally
        f = root / "tools/fastedit/plan.py"
        if f.exists():
            spec = importlib.util.spec_from_file_location("fastedit", f)
            fe = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(fe)
            return fe
    raise FileNotFoundError("tools/fastedit/plan.py")


# ------------------------------------------------------------------ 1. variants (pure)
def plan_variants(pieces: list[dict], words: list, fe, brand: str = "dan", cap: int = CAP) -> list[dict]:
    """pieces: the source's main pieces (dicts with id/status/format/recipe/hook/meta). -> variant specs."""
    sents = fe.sentences(words)
    kept = []
    for p in pieces:
        if p["status"] not in KEPT or p["format"] != "9x16" or (p.get("meta") or {}).get("variant_of"):
            continue
        m = dict(p.get("meta") or {})
        if not m.get("spans") and p.get("hook") and p.get("duration_s"):
            # Claude-planned pieces carry no spans: the window starts at the sentence holding the hook's first words
            key = " ".join(p["hook"].lower().split()[:5]).strip(",.?!")
            at = next((x for x in sents if key and key in x[2].lower()), None)
            if at:
                m["spans"] = [[round(at[0], 2), round(at[0] + float(p["duration_s"]), 2)]]
        if m.get("spans"):
            kept.append({**p, "meta": m})
    if not kept or not words:
        return []   # nothing approved: nothing worth squeezing
    best = max(kept, key=lambda p: (p["status"] == "posted", float((p.get("meta") or {}).get("score") or 0)))
    spans = best["meta"]["spans"]
    a, b = min(s[0] for s in spans), max(s[1] for s in spans)
    used = (best.get("hook") or "").strip().lower()
    base = {"recipe": best["recipe"], "brand": brand}
    vmeta = {"variant_of": str(best["id"]), "parent_strategy": (best.get("meta") or {}).get("strategy"),
             "planner": "squeeze"}   # no meta.strategy: variants must not skew fastedit's learner

    def ok(s):
        return 1.5 <= s[1] - s[0] <= 8 and not fe.BANNED.search(s[2]) and s[2].strip().lower() != used \
            and not fe.BAD_START.search(s[2].strip())
    hooks = sorted((s for s in sents if ok(s) and fe.hook_score(s[2]) >= 1.2), key=lambda s: -fe.hook_score(s[2]))
    # prefer lines inside the kept window (they belong to the story), then the rest of the source
    hooks = sorted(hooks, key=lambda s: not (a - 30 <= s[0] <= b + 30))[:3]
    trial = [{**base, "format": "9x16", "platforms": ["instagram"], "hook": h[2].strip(),
              "title": " ".join(h[2].split()[:9]).rstrip(",.?!").capitalize(),
              "duration_s": round(h[1] - h[0] + sum(y - x for x, y in spans), 1),
              "meta": {**vmeta, "variant": "trial-hook", "trial_reel": True,
                       "spans": [[round(h[0], 2), round(h[1], 2)]] + [s for s in spans if s[1] <= h[0] or s[0] >= h[1]]},
              "fix_note": f"Variant (Instagram trial reel) of piece {best['id']}: same edit, but OPEN on the line "
                          f"\"{h[2].strip()}\" ({h[0]:.2f}-{h[1]:.2f} s of the source), then the parent's spans "
                          f"(meta.spans). Hook text = that line."} for h in hooks]
    # teaser: the kept piece's first sentences, 6-15 s
    t = [s for s in sents if a <= s[0] < b]
    tz, end = None, None
    for s in t:
        end = s[1]
        if end - t[0][0] >= 6:
            tz = [round(t[0][0], 2), round(end, 2)] if end - t[0][0] <= 15 else None
            break
    teaser = [] if not tz else [{**base, "format": "9x16", "platforms": ["instagram", "tiktok", "youtube"],
                                 "title": best.get("title") or "", "hook": best.get("hook") or "",
                                 "duration_s": round(tz[1] - tz[0], 1),
                                 "meta": {**vmeta, "variant": "teaser", "spans": [tz]},
                                 "fix_note": f"Variant (6-15 s teaser) of piece {best['id']}: only {tz[0]}-{tz[1]} s "
                                             "of the source, no outro card, ends on the cut."}]
    quotes = sorted((s for s in t if 4 <= s[3] <= 22 and not fe.BANNED.search(s[2])),
                    key=lambda s: -fe.hook_score(s[2]))[:5]
    carousel = [] if len(quotes) < 3 else [{
        **base, "format": "4x5", "recipe": "dan-carousel", "platforms": ["instagram", "tiktok"],
        "title": best.get("title") or "", "meta": {**vmeta, "variant": "quote-carousel"},
        "slides": {"storyline": f"quotes from: {best.get('title') or ''}",
                   "slides": [{"text": q[2].strip(), "layout": "quote"} for q in sorted(quotes, key=lambda s: s[0])]}}]
    long_ = []
    total = words[-1][1] - words[0][0]
    if brand in LONG_RECIPE and total >= 240:
        la, lb = max(words[0][0], a - 60), min(words[-1][1], b + 180)
        long_ = [{**base, "format": "16x9", "recipe": LONG_RECIPE[brand], "platforms": ["youtube"],
                  "title": best.get("title") or "", "hook": best.get("hook") or "", "duration_s": round(lb - la, 1),
                  "meta": {**vmeta, "variant": "cutdown-16x9", "spans": [[round(la, 2), round(lb, 2)]]},
                  "fix_note": f"Variant (16x9 cut-down) around piece {best['id']}: {la:.1f}-{lb:.1f} s of the source as "
                              f"a horizontal piece with {LONG_RECIPE[brand]}'s server-mode builder (not the 9x16 "
                              "bundle); tighten silences only."}]
    order = trial[:1] + carousel + teaser + trial[1:2] + long_ + trial[2:]
    return order[:cap]


# ------------------------------------------------------------------ 2. what cleanup may delete (pure)
def cleanup_keys(source: dict, pieces: list[dict], job_ids: list[str], listing: list[str], raw: bool) -> list[str]:
    """R2 keys to delete for one finished source. listing: every key under sources/<id>/ and pieces/<pid>/."""
    keep_prefix = tuple(f"pieces/{p['id']}/" for p in pieces if p["status"] != "rejected")
    raw_keys = {k for k in (source.get("r2_key"), source.get("pair_r2_key")) if k}
    out = [f"bundles/{j}.tar.gz" for j in job_ids]
    for k in listing:
        if k.startswith(keep_prefix) or (k in raw_keys and not raw):
            continue
        out.append(k)
    return out


# ------------------------------------------------------------------ DB side
class Squeeze:
    def __init__(self, orch) -> None:
        self.o, self.store = orch, orch.store
        self.last = 0.0

    @property
    def db(self):                                       # main() reconnects after an error: never keep the old connection
        return self.o.db

    def tick(self) -> None:
        if time.time() - self.last < 600:
            return
        self.last = time.time()
        try:
            self.squeeze()
            if os.environ.get("CLEANUP", "dry") != "off":
                self.clean(dry=os.environ.get("CLEANUP", "dry") != "on")
        except Exception as e:  # noqa: BLE001 - never stops the factory loop
            log.warning("squeeze/clean skipped: %s", e)

    def due_sources(self) -> list[dict]:
        return self.db.execute(
            "SELECT s.* FROM sources s WHERE s.status='done' AND NOT (s.stage_times ? 'squeezed') "
            "AND EXISTS (SELECT 1 FROM pieces p WHERE p.source_id=s.id) "
            "AND NOT EXISTS (SELECT 1 FROM pieces p WHERE p.source_id=s.id AND p.status <> ALL(%s))",
            (list(FINAL),)).fetchall()

    def squeeze(self, dry: bool = False) -> list[dict]:
        from psycopg.types.json import Jsonb
        fe, report = fastedit(), []
        for s in self.due_sources():
            if not dry and self.o.spent_today() >= float(os.environ.get("RUNPOD_DAILY_BUDGET_USD", "10")):
                log.info("squeeze waits: GPU budget used up today")
                break
            pcs = self.db.execute("SELECT * FROM pieces WHERE source_id=%s", (s["id"],)).fetchall()
            raw = self.store.get_bytes(f"sources/{s['id']}/transcript.json")
            words = []
            if raw:
                t = Path(WORK, f"squeeze-{s['id']}.json")
                t.write_bytes(raw)
                words = fe.load_words(t)
                t.unlink()
            vs = [] if s["kind"] == "song" else plan_variants([dict(p) for p in pcs], words, fe, s["brand"] or "dan")   # lyric videos: no Claude variants
            report.append({"source_id": str(s["id"]), "title": s["title"], "variants": vs})
            if dry:
                continue
            with self.db.transaction():
                for v in vs:
                    pid = self.db.execute(
                        "INSERT INTO pieces (source_id, format, recipe, title, hook, duration_s, platforms, brand, meta, "
                        "slides, fix_note, stage_times) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,"
                        "jsonb_build_object('queued', now())) RETURNING id",
                        (s["id"], v["format"], v["recipe"], v.get("title"), v.get("hook"), v.get("duration_s"),
                         v["platforms"], v["brand"], Jsonb(v["meta"]), Jsonb(v["slides"]) if v.get("slides") else None,
                         v.get("fix_note"))).fetchone()["id"]
                    if v["format"] != "4x5":   # carousels: the app draws the slides
                        self.db.execute("INSERT INTO jobs (kind, source_id, piece_id, payload) VALUES ('refix',%s,%s,%s)",
                                        (s["id"], pid, Jsonb({"reason": "variant", "fix_note": v["fix_note"],
                                                              "variant_of": v["meta"]["variant_of"],
                                                              "format": v["format"]})))
                self.db.execute("UPDATE sources SET status=%s, stage_times = stage_times || jsonb_build_object("
                                "'squeezed', now()) WHERE id=%s", ("rendering" if vs else "done", s["id"]))
            log.info("squeeze %s: %d variant(s) drafted", s["id"], len(vs))
        return report

    def clean(self, dry: bool = True, grace_days: float = GRACE_DAYS) -> list[dict]:
        raw = os.environ.get("CLEANUP_RAW", "off") == "on"
        rows = self.db.execute(
            "SELECT s.*, ps.r2_key AS pair_r2_key FROM sources s LEFT JOIN sources ps ON ps.id = s.pair_id "
            "WHERE s.status='done' AND s.stage_times ? 'squeezed' AND NOT (s.stage_times ? 'cleaned') "
            "AND NOT EXISTS (SELECT 1 FROM pieces p WHERE p.source_id=s.id AND p.status NOT IN ('posted','rejected')) "
            "AND NOT EXISTS (SELECT 1 FROM jobs j WHERE j.source_id=s.id AND j.status IN ('queued','running')) "
            "AND coalesce((SELECT max(updated_at) FROM pieces p WHERE p.source_id=s.id), s.updated_at) "
            "    < now() - make_interval(days => %s)", (int(grace_days),)).fetchall()
        report = []
        for s in rows:
            pcs = self.db.execute("SELECT id, status FROM pieces WHERE source_id=%s", (s["id"],)).fetchall()
            jobs = [str(r["id"]) for r in self.db.execute(
                "SELECT id FROM jobs WHERE source_id=%s AND kind='render'", (s["id"],)).fetchall()]
            listing = self.list(f"sources/{s['id']}/") + [k for p in pcs if p["status"] == "rejected"
                                                         for k in self.list(f"pieces/{p['id']}/")]
            keys = [k for k in cleanup_keys(dict(s), [dict(p) for p in pcs], jobs, listing, raw)
                    if k in listing or self.store.exists(k)]
            report.append({"source_id": str(s["id"]), "title": s["title"], "keys": keys})
            with open(Path(WORK, "cleanup.log"), "a") as f:
                for k in keys:
                    log.info("cleanup %s %s (source %s)", "would delete" if dry else "delete", k, s["id"])
                    if not dry:
                        self.delete(k)
                    f.write(json.dumps({"ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "dry": dry,
                                        "source_id": str(s["id"]), "key": k}) + "\n")
            if not dry:
                self.db.execute("UPDATE sources SET stage_times = stage_times || jsonb_build_object('cleaned', now()) "
                                "WHERE id=%s", (s["id"],))
        return report

    def list(self, prefix: str) -> list[str]:
        st = self.store
        if st.local:
            root = Path(st.local)
            return [str(p.relative_to(root)).replace("\\", "/") for p in (root / prefix).rglob("*") if p.is_file()]
        keys, tok = [], None
        while True:
            r = st.s3.list_objects_v2(Bucket=st.bucket, Prefix=prefix, **({"ContinuationToken": tok} if tok else {}))
            keys += [o["Key"] for o in r.get("Contents", [])]
            if not r.get("IsTruncated"):
                return keys
            tok = r["NextContinuationToken"]

    def delete(self, key: str) -> None:
        if self.store.local:
            Path(self.store.local, key).unlink(missing_ok=True)
        else:
            self.store.s3.delete_object(Bucket=self.store.bucket, Key=key)


# ------------------------------------------------------------------ self-check
def check() -> None:
    fe = fastedit()
    words, t = [], 0.0
    lines = ["the mind is quiet when we sit and watch it."] * 40
    lines[5] = "why do you never stop worrying about your problem?"
    lines[30] = "what is the real secret most people never see?"
    lines[12] = "we spoke about MIT today and why it matters?"
    for ln in lines:
        for wd in ln.split():
            words.append((round(t, 2), round(t + 0.35, 2), wd)); t += 0.4
        t += 1.0
    parent = {"id": "p1", "status": "approved", "format": "9x16", "recipe": "dan-shorts-chop", "title": "x",
              "hook": "the mind is quiet when we sit and watch it.",
              "meta": {"strategy": "hook-first", "score": 3, "spans": [[0.0, 60.0]]}}
    vs = plan_variants([parent], words, fe, "dan", cap=6)
    kinds = [v["meta"]["variant"] for v in vs]
    assert kinds[0] == "trial-hook" and "quote-carousel" in kinds and "teaser" in kinds, kinds
    assert all("strategy" not in v["meta"] and v["meta"]["variant_of"] == "p1" for v in vs)
    assert not any("MIT" in (v.get("hook") or "") for v in vs), "banned line used as a hook"
    assert vs[0]["meta"]["trial_reel"] and vs[0]["platforms"] == ["instagram"]
    tz = next(v for v in vs if v["meta"]["variant"] == "teaser")
    assert 6 <= tz["duration_s"] <= 15, tz
    assert len(plan_variants([parent], words, fe, "dan", cap=2)) == 2
    nospan = {**parent, "hook": "What is the real secret most people never see?", "duration_s": 40,
              "meta": {"strategy": "x"}}
    assert plan_variants([nospan], words, fe, "dan"), "hook fallback found no window"
    assert plan_variants([{**parent, "status": "rejected"}], words, fe) == [], "rejected-only source squeezed"
    # cleanup: never the posted final, raw only with raw=True
    src = {"id": "s1", "r2_key": "sources/s1/raw.mov"}
    pcs = [{"id": "p1", "status": "posted"}, {"id": "p2", "status": "rejected"}]
    ls = ["sources/s1/raw.mov", "sources/s1/transcript.json", "pieces/p1/video.mp4", "pieces/p2/video.mp4"]
    k = cleanup_keys(src, pcs, ["j1"], ls, raw=False)
    assert k == ["bundles/j1.tar.gz", "sources/s1/transcript.json", "pieces/p2/video.mp4"], k
    assert "sources/s1/raw.mov" in cleanup_keys(src, pcs, [], ls, raw=True)
    print("squeeze check ok:", kinds)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["squeeze", "clean", "check"])
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--grace", type=float, default=GRACE_DAYS)
    a = ap.parse_args()
    if a.cmd == "check":
        return check()
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from common import Storage, connect

    class _O:   # just what Squeeze needs from the orchestrator
        db, store = connect(), Storage()

        def spent_today(self):
            return 0.0
    sq = Squeeze(_O())
    rep = sq.squeeze(dry=True) if a.cmd == "squeeze" else sq.clean(dry=a.dry_run, grace_days=a.grace)
    print(json.dumps(rep, indent=1, default=str))


if __name__ == "__main__":
    main()
