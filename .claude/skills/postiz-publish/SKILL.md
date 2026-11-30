---
name: postiz-publish
description: How Dan Autopilot publishes approved pieces through self-hosted Postiz - the publisher loop in the swipe app (deploy/app/lib/publisher.ts), the exact Postiz Public API calls (POST /upload, GET /find-slot, POST /posts, GET /posts), per-platform settings for YouTube (title, visibility, tags, thumbnail), Instagram Reels and TikTok (privacy, Direct Post vs inbox upload, the pre-audit SELF_ONLY rule), the hourly create-post rate limit and slot spreading, retries, and how to connect or reconnect channels in Postiz. Use whenever a post failed, something is stuck in approved/scheduled, a channel must be connected or reconnected, someone asks when something will post, wants to change visibility/timing/rate limit, sets up Postiz or its API key, or debugs YouTube/Instagram/TikTok publishing, even if Postiz is not named. Full click-by-click setup is deploy/app/POSTIZ_SETUP.md.
---

# postiz-publish

Nothing posts without Dan's swipe-right. Postiz is self-hosted on the VPS (`https://post.<DOMAIN>`);
the swipe app (`https://app.<DOMAIN>`, code in `deploy/app/`) is the only thing that calls its API.
Setup, developer apps and connecting channels: **`deploy/app/POSTIZ_SETUP.md`** (read it before
touching Postiz config). Tables and SQL: the `content-db` skill.

## The flow

1. Swipe right -> approve sheet (platforms, now / next free slot, title, caption, hashtags,
   YouTube visibility, TikTok visibility) -> `pieces.status='approved'` + `jobs(kind='publish')`.
2. Publisher loop (inside the app container, `instrumentation.ts` -> `lib/publisher.ts`, every
   `PUBLISHER_INTERVAL_S`=20 s) claims the oldest due job (atomic `UPDATE ... RETURNING`, so two
   replicas never double-post; "now" jobs first) once the 10 s undo grace has passed.
3. `POST /upload` (multipart field `file`) with the video streamed from R2 to a temp file, plus the
   thumbnail for 16:9 YouTube (`POSTIZ_YOUTUBE_THUMBNAIL=false` turns that off). Media ids are cached in
   `jobs.result.media`, so retries do not re-upload. Postiz documents no size cap for multipart uploads
   (the 50 MB cap is for JSON bodies on `/posts`); if Postiz answers 413, the publisher retries that file via
   `POST /upload-from-url` with a fresh presigned R2 URL. `POSTIZ_UPLOAD_MODE=url` makes that the default.
4. Date: "now" -> `type: "now"`. "Next free slot" -> `GET /find-slot/{integration}` for every chosen
   channel, latest one wins, `type: "schedule"`. Slots follow each channel's **time slots** in Postiz
   (Preferences per channel), so set Dan's posting times there. A piece with `pieces.slot` (DepthMe
   10-a-day) skips find-slot: it goes at its `brand_slots` time (see "Daily slots and caps" below).
   Every date then passes the per-account daily caps (`platform_caps`); a full day moves it to the next.
5. **One** `POST /posts` with every chosen channel in `posts[]` (one rate-limited request per piece).
   Response `[{postId, integration}]` -> `pieces.postiz_post_ids`, status `scheduled`.
6. Sync every `POSTIZ_SYNC_S`=120 s: `GET /posts?startDate&endDate` -> state per channel; all
   `PUBLISHED` -> `posted` with `releaseURL`; `ERROR` -> error shown on the Queue card.

## API (coded to https://docs.postiz.com/public-api/openapi.json)

Base `POSTIZ_API_URL` = `https://post.<DOMAIN>/api/public/v1`. Header `Authorization: <POSTIZ_API_KEY>`
(no `Bearer`). Key: Postiz -> Settings -> Developers / Public API. Both live in `deploy/.env`; never print them.

```json
{ "type": "schedule", "date": "2026-11-21T14:00:00.000Z", "shortLink": false, "tags": [],
  "posts": [
    { "integration": {"id": "<yt>"}, "value": [{"content": "caption\n\n#tags", "image": [{"id": "<media id>", "path": "<media path>"}]}],
      "settings": {"__type": "youtube", "title": "2-100 chars", "type": "public|unlisted|private",
                   "selfDeclaredMadeForKids": "no", "tags": [{"value": "monk", "label": "monk"}],
                   "thumbnail": {"id": "...", "path": "..."}}},
    { "integration": {"id": "<ig>"}, "value": [ ... ],
      "settings": {"__type": "instagram", "post_type": "post", "is_trial_reel": false, "collaborators": []}},
    { "integration": {"id": "<tt>"}, "value": [ ... ],
      "settings": {"__type": "tiktok", "title": "hook, max 90", "privacy_level": "PUBLIC_TO_EVERYONE",
                   "duet": true, "stitch": true, "comment": true, "autoAddMusic": "no",
                   "brand_content_toggle": false, "brand_organic_toggle": false,
                   "video_made_with_ai": false, "content_posting_method": "DIRECT_POST"}} ] }
```

Carousels (4x5): one `POST /upload` per slide PNG (max 10), then the same single `POST /posts`
with every slide in `value[0].image` for Instagram (`post_type: "post"` with 2-10 images =
carousel) and TikTok (photo mode, `autoAddMusic: "yes"`, title = hook). YouTube is skipped.

Analytics: every `ANALYTICS_SYNC_MIN` (360) the app reads `GET /analytics/{integration}?date=30`
into `account_metrics` and `GET /analytics/post/{postId}?date=30` into `post_metrics` (Insights tab).

Tracked links: with `CONVERSION_TARGET_URL` (e.g. the DepthMe landing) and `APP_PUBLIC_URL` set,
YouTube descriptions get `https://app.<domain>/go/<piece8>?p=youtube`; each click is logged in
`conversions` and redirected with `utm_content=<piece id>`. Put `/go/bio?p=instagram` in the IG/TikTok
bio. DepthMe's backend (or a RevenueCat relay) POSTs installs/trials/paid to `/api/conversions`
signed with `X-Signature: hex HMAC-SHA256(CONVERSION_WEBHOOK_SECRET, body)`.

Per platform:
- **YouTube**: vertical <= 3 min becomes a Short automatically. Title from `pieces.title` (fallback hook),
  description = caption + hashtags (<= 4,900 chars), tags = hashtags.
- **Instagram**: a single video with `post_type: "post"` is published as a **Reel**; 2-10 images = carousel. Max **5 hashtags** (the publisher keeps the first 5). `__type` follows the
  channel: `instagram` (Facebook-linked Business/Creator) or `instagram-standalone`. Caption <= 2,200.
- **TikTok**: caption <= 2,000. **Before TikTok's Direct Post audit, TikTok only accepts `SELF_ONLY` to
  private accounts.** Switches in `deploy/.env`: `POSTIZ_TIKTOK_PRIVACY=SELF_ONLY` (forces and locks
  privacy) or `POSTIZ_TIKTOK_METHOD=UPLOAD` (draft lands in Dan's TikTok inbox, he publishes within
  24 h; Postiz reports it published immediately). Remove both after the audit.
- Channel per platform: first enabled Postiz integration whose `identifier` is `youtube`,
  `instagram`/`instagram-standalone`, `tiktok`. Pin a specific one with `POSTIZ_INTEGRATION_YOUTUBE`
  (`_INSTAGRAM`, `_TIKTOK`) = integration id from `GET /integrations`.

## Two brands

Channels belong to a brand: Dan (`@danmejia3d`) or DepthMe (`@depthme.app`). In Postiz, put DepthMe's
channels in a client group named "DepthMe" (Settings → Customers); every other channel is Dan's. Pins
override: `POSTIZ_INTEGRATION_DAN_INSTAGRAM`, `POSTIZ_INTEGRATION_DEPTHME_INSTAGRAM`, ... The approve sheet
lists channels per brand (`"<brand>:<platform>"`, stored in the publish job's `payload.channels`), so a
piece can go to both brands in ONE create-post call. Channels that are not connected are skipped (the
job notes `skipped`); it fails only if none is connected. `postiz_post_ids` are keyed `"<brand>:<platform>"`.

## Daily slots and caps (DepthMe 10-a-day)

- `brand_slots` (brand, slot, `local_time`, `tz`, format, recipe, platforms): DepthMe's 10 daily slots from the
  `depthme-daily-10` skill (US Eastern). An approved slot piece is scheduled at that day's slot time (the daily
  source's day `<brand>-daily-YYYY-MM-DD`, else today); if it has passed, the slot is taken that day, or an
  account is full, the next free day. The app sets `scheduled_at` at approve (the toast and the Queue card say
  "Goes out tomorrow 07:00"), the publisher re-checks it and posts it as `type: "schedule"` at that date.
- `platform_caps` (brand, platform, per_day): DepthMe TikTok 4, Instagram 5, YouTube 6 per calendar day in the
  brand's time zone. The publisher counts each account's scheduled / posted pieces plus approved ones waiting,
  and a day that is full moves the post to the next day's first slot (also "Post now" approvals). The job keeps
  `rolled: {from, to, reason}`; the Queue card shows "daily cap: DepthMe tiktok 4/4: moved from Mon to Wed".
- The Home and Queue tabs show "x/10 approved for tomorrow" (one dot per slot: open, ready, approved,
  scheduled, posted) and the Queue tab each capped account's "today n/cap, tomorrow n/cap".
- Code: `deploy/app/lib/slots.ts` (`planDate`, `dailySlates`, `capUse`); Postiz's own per-channel time slots
  still decide the time of non-slot pieces. Change a cap: `UPDATE platform_caps SET per_day=... WHERE brand=... AND platform=...`
  (the app re-reads it within a minute).

## Rate limit and spreading

Postiz limits **create-post** calls per instance per hour (`API_LIMIT`; the shipped compose sets 30,
code default 90). The app's `POSTIZ_RATE_LIMIT` (default 30) must be <= `API_LIMIT`. The publisher
counts its calls in `jobs.result.create_calls`, never exceeds the limit in a rolling hour, and spaces
calls at least `3600 / limit` s apart (2 min at 30/h), so 30 approvals in one sitting go out over the
hour, never as a burst. Upload, find-slot and list calls are not limited. The Queue tab shows
"n/30 used this hour, next send in x min".

## Retries and errors

- Network/5xx before create: retry with backoff 1, 2, 4, 8, 16, 32 min (`PUBLISH_MAX_ATTEMPTS`=6),
  then the job is `failed` and the Queue card shows the error + **Retry**.
- `429`: wait `Retry-After` or 15 min.
- `400` (Postiz rejected the body) and `401/403` (wrong or revoked API key): failed at once, error on the card.
- Network error or timeout **during** `POST /posts`: failed at once with "outcome unknown: check the
  Postiz calendar before retrying", because Postiz may have created it; retrying blindly could
  double-post. Check the calendar, then Retry or leave it.
- "No tiktok channel connected in Postiz": connect it (below), then Retry.
- Platform-side errors (token expired, TikTok audit, IG permissions) show as `ERROR` with Postiz's
  message on the card; fix in Postiz, then re-approve or re-schedule there.

## Connecting / reconnecting channels (summary; details in POSTIZ_SETUP.md)

Postiz -> **Add Channel** -> platform -> sign in on the platform and approve every permission.
Requires the developer app keys in Postiz's env first: `YOUTUBE_CLIENT_ID/SECRET` (Google Cloud,
YouTube Data API v3, redirect `https://post.<DOMAIN>/integrations/social/youtube`),
`FACEBOOK_APP_ID/SECRET` for Instagram via a Facebook Page (redirect `.../integrations/social/instagram`),
`TIKTOK_CLIENT_ID/SECRET` (Login Kit + Content Posting API, redirect `.../integrations/social/tiktok`).
A Google app in Testing mode needs reconnecting every 7 days. After any env change: recreate the
Postiz container (a restart does not reload env). To stop all posting at once: **Disable** the
channels in Postiz.

## Checks

- `curl -s -o /dev/null -w '%{http_code}' -H "Authorization: $POSTIZ_API_KEY" "$POSTIZ_API_URL/is-connected"` -> 200.
- App: `GET /api/integrations` (signed in) shows which channel each platform maps to.
- Local test without real accounts: `deploy/app/scripts/mock-postiz.mjs` validates bodies like Postiz.
