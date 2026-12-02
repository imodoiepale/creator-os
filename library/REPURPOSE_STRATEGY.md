# Squeeze, then clean

Every source is squeezed for extra content before its storage is cleared. Code: `deploy/vps/orchestrator/squeeze.py`
(runs every 10 min inside the orchestrator loop).

## 1. Squeeze (repurpose pass)

**When:** the source is `done` and every main piece is approved, scheduled, posted or rejected. It runs once per
source (`sources.stage_times.squeezed`).

**From what:** the best kept Short (posted first, then the one with the highest fastedit score), the same source and
its transcript. Hooks and quotes are ranked by `tools/fastedit`'s `sentences` / `hook_score` (no full Claude plan).
Lines with banned terms (MIT, AIT...) and lines that start on a continuation word are never used.

| Variant | What | Platforms |
|---|---|---|
| Trial reel (up to 3) | the kept Short, but opening on another strong line (1.5-8 s, a question/"you"/number), then the parent's spans. `meta.trial_reel=true` | Instagram (post as a Trial reel) |
| Quote carousel | 3-5 strongest lines of the kept window as quote slides (4x5, the app's dan-carousel renderer, no GPU) | Instagram, TikTok |
| Teaser | the kept Short's first 6-15 s, ends on the cut, no outro | Instagram, TikTok, YouTube |
| 16x9 cut-down | 60 s before to 180 s after the kept window, when the source is at least 4 min (brands with a long-form recipe: Dan) | YouTube |

Order (the cap cuts from the end): trial reel 1, carousel, teaser, trial reel 2, 16x9, trial reel 3.
Cap: `SQUEEZE_CAP` (default 6) per source. A source with nothing approved is not squeezed.

**How they render:** each video variant is a piece with `meta.variant_of` and a low-effort `refix` job
(Claude takes the parent's last bundle, changes only the spans / hook, `submit-bundle`), then RunPod like any render.
Nothing new is drafted while the day's GPU budget (`RUNPOD_DAILY_BUDGET_USD`, $10) is spent.
Variants never carry `meta.strategy`, so they do not skew fastedit's learned weights.
They land in the swipe feed as drafts like every piece; nothing posts by itself.

## 2. Clean

**When:** squeezed (or skipped), every piece and variant is posted or rejected, no job is queued or running, and
the last piece moved more than `CLEANUP_GRACE_DAYS` (default 14) ago.

**Deletes from R2:** the source's render bundles (`bundles/<job>.tar.gz`), everything under `sources/<id>/`
(transcript, intermediates), the files of rejected pieces.
**Never:** the files of posted pieces. The raw upload (and James' paired screen recording) only with `CLEANUP_RAW=on`
(default off; Drive keeps the original either way).

**Modes:** `CLEANUP=dry` (default: logs "would delete"), `CLEANUP=on` (deletes), `CLEANUP=off`.
Every key goes to the orchestrator log and `$WORK_DIR/cleanup.log` (JSON lines, `dry` flag).

```
docker compose exec orchestrator python3 /app/squeeze.py clean --dry-run [--grace 14]
docker compose exec orchestrator python3 /app/squeeze.py squeeze     # preview the variants, writes nothing
```
