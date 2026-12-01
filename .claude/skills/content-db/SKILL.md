---
name: content-db
description: The Dan Autopilot Postgres database - tables sources, pieces, jobs and feedback, every piece status and who moves it, the hashtag/postiz_post_ids conventions, and the exact SQL the VPS orchestrator, GPU workers, the swipe app and Claude use (ready feed, Dan's taste from feedback, fix notes to re-edit, the publish queue, counters). Use whenever you read or write the autopilot database, write SQL against pieces/jobs/feedback/sources, ask "what did Dan reject", "what is waiting for review", "what is scheduled or posted", "why did a post fail", add a pieces row from a render, or debug a status that looks stuck, even if the skill is not named. Schema source of truth is deploy/schema.sql; contracts are deploy/CONTRACTS.md.
---

# content-db

Postgres 16, one database for the whole autopilot. Connection: `DATABASE_URL` (in `deploy/.env` on the
VPS, `postgres://dan:...@postgres:5432/dan` inside the compose network). Schema: `deploy/schema.sql`
(shared, read-only: change it only through the coordinator session). Never print `DATABASE_URL`.

Quick shell on the VPS: `docker compose exec postgres psql -U dan dan`.

## Tables

| table | one row per | written by |
|---|---|---|
| `sources` | raw video from the Drive inbox | VPS watcher (lane C) |
| `pieces` | one finished cut (Short 9x16 or long-form 16x9) | VPS plan (Claude), GPU worker results, swipe app, publisher |
| `jobs` | one unit of work: `transcribe`, `plan`, `render`, `qa`, `refix`, `publish` | VPS orchestrator, GPU workers, swipe app (`publish`) |
| `feedback` | one swipe decision: `approve`, `reject`, `fix` | swipe app only |
| `post_metrics` | one reading of one metric of one posted piece per platform (time series) | swipe app (Postiz analytics, every 6 h) |
| `account_metrics` | one metric per platform per day (followers, impressions, reach, profile_views) | swipe app |
| `conversions` | one click / install / trial / paid event, `utm.content` = piece id | `/go/<piece>` links + signed webhook |
| `brand_slots` | one daily posting slot of a brand (DepthMe has 10): `local_time`, `tz`, `format`, `recipe`, `platforms`, `active` | seeded from the `depthme-daily-10` skill; read by the planner and the app |
| `platform_caps` | max posts per brand account per day (`brand`, `platform`, `per_day`; DepthMe TikTok 4, Instagram 5, YouTube 6) | schema seed; read by the app's publisher |

## Piece status flow (who moves it)

```
planned -> rendering -> qa_failed -> rendering (retry, max 2)        VPS / GPU worker
                     -> ready                                         GPU worker after QA passes
ready -> approved      swipe right; app also inserts jobs(kind='publish', status='queued')
approved -> scheduled  publisher, after POST /posts succeeded (postiz_post_ids set)
scheduled -> posted    publisher sync, when every channel's Postiz post is PUBLISHED
ready -> rejected      swipe left; reject_reason + feedback(kind='reject')
ready -> fix_requested swipe up; fix_note + feedback(kind='fix')
fix_requested -> planned   VPS picks it up for MODE=refix (dan-autopilot skill)

4x5 carousels: planned (with slides) -> ready | qa_failed is done by the SWIPE APP, not a GPU worker
(it licenses Storyblocks images once per id, renders pieces/<id>/slide-<n>.png + thumb.jpg, fills qa).
A qa_failed carousel goes back to planned when it is fixed in the Studio (Send to review). Carousel Studio drafts
are planned pieces with qa.studio_draft=true; the renderer skips them until "Send to review".
```

Undo: for 5 s after a swipe the app can put the piece back to `ready`; it deletes the feedback row
and the still-queued publish job. **Leave rejected / fix_requested pieces alone for 15 s after
`updated_at`** (the VPS fix poller should use `updated_at < now() - interval '15 seconds'`), and the
publisher waits 10 s (`payload.not_before`) before touching a new approval.

## Brands and app uploads

- `sources.brand` / `pieces.brand`: `dan` or `depthme` (pieces inherit the source's brand; a book or app
  carousel may be `depthme`). Every app list takes a brand filter (`?brand=dan|depthme`, omit = all).
- App record/upload: the file goes to R2 `sources/<id>/original.<ext>` first, then ONE insert:
  `sources (id, drive_file_id='app-upload-<uuid>', title, duration_s, status='uploaded', r2_key, brand)`.
  The app writes no jobs; the orchestrator turns `uploaded` sources into transcribe jobs.
  ```sql
  SELECT s.title, s.brand, s.status, count(p.id) AS pieces FROM sources s LEFT JOIN pieces p ON p.source_id = s.id
  WHERE s.drive_file_id LIKE 'app-upload-%' GROUP BY s.id ORDER BY s.created_at DESC;
  ```
- `postiz_post_ids` keys are `"<brand>:<platform>"` (older rows: `"<platform>"`); read `value.platform`.

## DepthMe 10-a-day (slots, caps, daily sources)

- The orchestrator inserts one `sources` row a day per brand with active `brand_slots`: `kind='daily'`,
  `drive_file_id='<brand>-daily-YYYY-MM-DD'` (the day the slate is FOR), no R2 original, status `planning`.
  The planner (`depthme-daily-10`) writes one piece per active slot with `pieces.slot` and `pieces.meta`
  (`{"slot","device","hook_pattern","trigger","guide"}`) and `platforms` from the slot.
- Approve of a piece with a `slot` (when = slot): `scheduled_at` = that slot's `local_time` in its `tz` on the
  daily source's day (no daily source: today); if that time has passed, the slot is already taken that day
  (another approved / scheduled / posted piece of the brand with the same slot), or a chosen account is full,
  the next day. The app sets it at approve; the publisher re-checks and sends it to Postiz as that date.
- `platform_caps`: the publisher never books more than `per_day` posts on one account (`"<brand>:<platform>"`)
  per calendar day in the brand's slot time zone. A full day moves the post to the next day (the brand's first
  slot time); it is recorded in the publish job as `rolled: {from, to, reason}` (approve: `payload.rolled`,
  publisher: `result.rolled`) and shown on the Queue card. Counted: `scheduled`/`posted` pieces whose
  `postiz_post_ids` has the key, plus `approved` pieces whose queued publish job names the channel, by `scheduled_at`.
  ```sql
  -- slots of a brand and how tomorrow looks (the app shows "x/10 approved for tomorrow")
  SELECT bs.slot, bs.local_time, bs.tz, bs.format, bs.recipe, bs.platforms,
         (SELECT p.status FROM pieces p WHERE p.brand = bs.brand AND p.slot = bs.slot
            AND p.status IN ('approved','scheduled','posted')
            AND (p.scheduled_at AT TIME ZONE bs.tz)::date = (now() AT TIME ZONE bs.tz)::date + 1 LIMIT 1) AS tomorrow
  FROM brand_slots bs WHERE bs.brand = 'depthme' AND bs.active ORDER BY bs.slot;

  -- posts booked per account per day (compare with platform_caps)
  SELECT k.key AS account, (p.scheduled_at AT TIME ZONE 'America/New_York')::date AS day, count(*) AS posts
  FROM pieces p, jsonb_object_keys(p.postiz_post_ids) k(key)
  WHERE p.status IN ('scheduled','posted') AND p.scheduled_at > now() - interval '2 days'
  GROUP BY 1, 2 ORDER BY 2, 1;

  -- what the planner chose, per slot / device, for post_metrics
  SELECT p.slot, p.meta->>'device' AS device, p.meta->>'trigger' AS trigger, count(*) FROM pieces p
  WHERE p.brand = 'depthme' AND p.meta IS NOT NULL GROUP BY 1, 2, 3 ORDER BY 1;
  ```

## Column conventions

- `pieces.hashtags text[]`: words **without** `#` (`{meditation,monklife}`); the app strips any `#`.
- `pieces.title`: YouTube title, 2-100 chars (required when YouTube is ticked). `hook`: first line
  on screen / spoken hook, used as TikTok title (max 90). `caption`: post text.
- `pieces.video_key` / `thumb_key`: R2 keys `pieces/<piece_id>/video.mp4`, `pieces/<piece_id>/thumb.jpg`.
  The app streams them via 1 h presigned URLs. A piece without `video_key` cannot be published.
- `pieces.platforms text[]`: subset of `youtube`, `instagram`, `tiktok`, set on approve.
- `pieces.scheduled_at`: `now()` for "post now" (or the next day if a daily cap is full), the slot time for a
  DepthMe slot piece, NULL for "next free slot" until the publisher resolves it; then the real publish time.
- `pieces.slot int` / `pieces.meta jsonb`: the brand slot a piece fills and what the planner chose (above).
- `pieces.postiz_post_ids jsonb`: per platform
  `{"youtube": {"postId": "...", "integration": "...", "state": "QUEUE|PUBLISHED|ERROR|DRAFT", "releaseURL": "...", "error": null, "publishDate": "..."}}`.
- `jobs` with `kind='publish'`: `payload` = `{"when": "now|slot", "youtube": {"type": "public|unlisted|private"},
  "tiktok": {"privacy_level": "..."}, "instagram": {"post_type": "post"}, "not_before": ts, "next_try_at": ts}`;
  `result` = `{"media": {"video": {id, path}, "thumb": {...}}, "create_calls": [ts...], "posts": [...], "error": "..."}`.
  `create_calls` is how the app counts Postiz's hourly create-post limit, so never delete publish jobs
  younger than an hour.
- `feedback.note`: reject = reason chip and/or free text (`"Weak hook: the question is too vague"`),
  fix = Dan's note verbatim, approve = `platforms=youtube,tiktok; when=slot; edited text`.

- `pieces.slides jsonb` (4x5 only): `{storyline, series, theme, aspect, slides: [{n, text, sub, layout, image_query,
  storyblocks_id, preview_url, image_key, png_key, art}], rendered_at}`; `theme` `dan|depthme` (default from
  `brand`), `aspect` `4x5|3x4` (1080x1440 TikTok); shape in the `dan-carousel` skill.
- `pieces.qa.render_error` / `render_retry_at`: carousel render failures (retried every 10 min).

## Queries

**What Dan has waiting (the swipe feed)**
```sql
SELECT p.id, p.format, p.title, p.hook, p.duration_s, s.title AS source
FROM pieces p JOIN sources s ON s.id = p.source_id
WHERE p.status = 'ready' ORDER BY p.created_at DESC;
```

**Dan's taste, read before planning a new slate** (latest first)
```sql
SELECT f.kind, f.note, f.created_at, p.recipe, p.format, p.hook, p.title, p.duration_s
FROM feedback f LEFT JOIN pieces p ON p.id = f.piece_id
ORDER BY f.created_at DESC LIMIT 100;
```
Reject reasons ranked per recipe:
```sql
SELECT p.recipe, split_part(f.note, ':', 1) AS reason, count(*)
FROM feedback f JOIN pieces p ON p.id = f.piece_id WHERE f.kind = 'reject'
GROUP BY 1, 2 ORDER BY 3 DESC;
```
Approval rate per recipe and format:
```sql
SELECT recipe, format,
  count(*) FILTER (WHERE status IN ('approved','scheduled','posted')) AS kept,
  count(*) FILTER (WHERE status = 'rejected') AS binned,
  count(*) FILTER (WHERE status = 'fix_requested') AS fixes
FROM pieces GROUP BY 1, 2 ORDER BY 1, 2;
```

**Fix notes to act on (VPS refix poller)**
```sql
SELECT id, source_id, fix_note FROM pieces
WHERE status = 'fix_requested' AND updated_at < now() - interval '15 seconds'
ORDER BY updated_at;
-- when the refix job is created:
UPDATE pieces SET status = 'planned', attempts = attempts + 1, updated_at = now() WHERE id = $1 AND status = 'fix_requested';
```

**A render finished and passed QA (GPU worker / orchestrator)**
```sql
UPDATE pieces SET status = 'ready', video_key = $2, thumb_key = $3, qa = $4, duration_s = $5, updated_at = now()
WHERE id = $1;
```

**Publish queue and failures**
```sql
SELECT p.id, p.title, p.status, p.platforms, p.scheduled_at, j.status AS job, j.attempts,
       j.payload->>'next_try_at' AS next_try, j.result->>'error' AS error
FROM pieces p JOIN LATERAL (
  SELECT * FROM jobs WHERE piece_id = p.id AND kind = 'publish' ORDER BY created_at DESC LIMIT 1) j ON true
WHERE p.status IN ('approved','scheduled') ORDER BY p.scheduled_at NULLS FIRST;
```
Retry a failed publish (same as the Retry button on the Queue tab):
```sql
UPDATE jobs SET status = 'queued', attempts = 0, payload = payload - 'next_try_at', updated_at = now()
WHERE id = $1 AND kind = 'publish' AND status = 'failed';
```
Postiz create-post calls in the last hour (the rate gate):
```sql
SELECT count(*) FROM jobs j, jsonb_array_elements_text(coalesce(j.result->'create_calls','[]')) t
WHERE j.kind = 'publish' AND t::timestamptz > now() - interval '1 hour';
```

**Growth and conversion (Insights tab)**
```sql
-- followers per platform, latest vs 30 days ago
SELECT platform, metric, day, value FROM account_metrics WHERE metric='followers' ORDER BY day DESC LIMIT 30;
-- latest numbers per posted piece
SELECT DISTINCT ON (piece_id, platform, metric) piece_id, platform, metric, value
FROM post_metrics ORDER BY piece_id, platform, metric, captured_at DESC;
-- conversions per piece (clicks from /go links, installs/trials/paid from the webhook)
SELECT p.title, c.event, count(*) FROM conversions c JOIN pieces p ON p.id = c.piece_id
WHERE c.created_at > now() - interval '30 days' GROUP BY 1, 2 ORDER BY 3 DESC;
```

**Counters (header of the app)**
```sql
SELECT status, format, count(*) FROM pieces GROUP BY 1, 2 ORDER BY 1, 2;
```

**What went live this week**
```sql
SELECT title, platforms, scheduled_at, postiz_post_ids FROM pieces
WHERE status = 'posted' AND updated_at > now() - interval '7 days' ORDER BY scheduled_at DESC;
```

## Rules

- Status changes only along the flow above, always with `updated_at = now()`.
- Never set a piece to `approved`, `scheduled` or `posted` from anywhere but the swipe app and its
  publisher: nothing posts without Dan's swipe.
- Never delete `feedback` rows (they are Dan's taste); the app's undo is the one exception.
- Never edit `deploy/schema.sql` yourself; ask the coordinator.
- Local test DB without Docker: `deploy/app/README.md` (pglite on port 5433).
