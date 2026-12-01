# Dan Autopilot swipe app (lane D)

The phone app where every finished piece is reviewed like TikTok, and approved pieces go to Postiz.
Served at `https://app.<DOMAIN>` behind Caddy by the VPS compose (lane C builds this folder's `Dockerfile`).

One screen, Instagram-style: every tab stays mounted (instant switching, scroll kept); Studio, the
carousel editor, the recorder and Hermes slide in on top. The URL mirrors it (`/home?tab=reels`,
`/home?s=editor&id=...`) so back gestures and links work; the old paths (`/reels`, `/youtube`, ...) redirect.

- **Tab bar (icons only):** Home · Shorts · YouTube · Queue · Calendar · Profile (your account's avatar).
  Tap the current tab again = back to top. **Double-tap or long-press Profile = switch account.**
- **Two brands:** Dan Mejia (`@danmejia3d`: YouTube, Instagram, TikTok) and DepthMe (`@depthme.app`).
  The account switcher (top-left, Profile, or the Profile tab) filters everything: Dan, DepthMe or All.
  The approve sheet lists each brand's channels (logos, not names), so one carousel can go to both
  Instagram accounts. Postiz channels belong to DepthMe when they are in a Postiz client group whose
  name contains "DepthMe" (Settings → Customers), or via `POSTIZ_INTEGRATION_<BRAND>_<PLATFORM>`.
- **Home:** everything ready, as posts (stories = sources, chips All / Shorts / Long-form / Carousels).
  Double-tap = approve with defaults. Short previews and long-form autoplay muted in view.
- **Shorts:** full-screen Reels (cover), "Tap for sound" pill, tap = sound, double-tap = approve, right
  rail ♥ / fix / ✕ / now, swipe left/right = reject/approve sheet, pull-up strip = fix note.
- **YouTube:** scrollable 16:9 feed. The most visible video autoplays (muted until you turn sound on)
  and hands over to the next one as you scroll; one video plays at a time across the whole app (an
  autoplay coordinator picks the most visible player, ties go to the higher one). While playing,
  nothing covers the picture except a thin yellow progress line and a sound button. Tap = controls
  fade in like the YouTube app (speed, sound, ±10 s, play/pause, time, scrubber, fullscreen) and hide
  after 2.5 s; double-tap left/right = 10 s back/forward. Fullscreen: system (landscape lock), iOS
  native player, or in-app.
- **Queue:** needs attention (QA failed, render errors) first, then approved → scheduled → live with
  per-channel logos and states, Retry, rate meter.
- **Calendar:** month grid + day agenda + upcoming + waiting for a slot.
- **Profile:** account header and counters, Grid, Insights.
- **Create (+ in the header):** Carousel (Studio), **Record a video** (in-app camera; falls back to the
  phone camera) or **Upload from library**. Videos upload in 8 MB chunks (retried) to R2
  `sources/<id>/original.<ext>`, then the app inserts the `sources` row with status `uploaded` and the
  brand; lane C's orchestrator turns it into the transcribe job (CONTRACTS "Brands and intake"). Studio
  shows each upload's progress (Uploaded → Transcribing → Planning → Rendering → Ready).
- **Ask Hermes** (chat icon in the header), public `/privacy`, `/terms`, `/go/<piece>` tracked links.

Contracts: `deploy/CONTRACTS.md`, `deploy/schema.sql`, `deploy/.env.example`. Database SQL: skill
`content-db`. Publishing: skill `postiz-publish`. Postiz install and channel setup: [POSTIZ_SETUP.md](POSTIZ_SETUP.md).

## Environment

From `deploy/.env` (shared, see `.env.example`):

| var | use |
|---|---|
| `DATABASE_URL` | Postgres |
| `APP_PASSWORD_HASH` | bcrypt hash of the app password (below). It also signs the session cookie, so changing it logs everyone out. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | presigned 1 h GET URLs for `pieces/<id>/video.mp4` + `thumb.jpg`; publisher downloads the video to upload it to Postiz |
| `POSTIZ_API_URL`, `POSTIZ_API_KEY` | Postiz Public API (`https://post.<DOMAIN>/api/public/v1`, header `Authorization: <key>`) |

App-only knobs (optional, defaults are fine):

| var | default | meaning |
|---|---|---|
| `ANTHROPIC_API_KEY` | unset | Carousel Studio "Write with Claude" (Claude Opus 5.5, structured output) |
| `STORYBLOCKS_PUBLIC_KEY`, `_PRIVATE_KEY`, `_USER_ID`, `_PROJECT_ID` | unset | image search in the Studio; licensed download when a carousel renders |
| `CONVERSION_TARGET_URL` | unset | where `/go/<piece>` redirects (DepthMe landing / App Store), with UTM tags |
| `CONVERSION_WEBHOOK_SECRET` | unset | HMAC secret for `POST /api/conversions` (install / trial / paid / click) |
| `APP_PUBLIC_URL` | `https://app.$DOMAIN` | base for tracked links in YouTube descriptions (`TRACKED_LINKS=false` turns them off) |
| `CAROUSEL_HANDLE` | `@danmejia3d` | handle printed on slides |
| `ANALYTICS_SYNC_MIN` / `ANALYTICS_ENABLED` | 360 / true | Postiz analytics pull interval |
| `HERMES_API_URL`, `HERMES_API_KEY` | from compose | "Ask Hermes" chat screen (`/assistant`) and the Studio writer when no `ANTHROPIC_API_KEY` |
| `WA_BRIDGE_TOKEN`, `WA_NOTIFY_URL` | token from .env, URL `http://wa-bridge:8090/notify` | WhatsApp alerts: publish failed, platform rejected a post, carousel QA failed |
| `NOTIFY_POSTED` / `NOTIFY_ENABLED` | false / true | also alert "Live now" with links / switch alerts off |
| `POSTIZ_RATE_LIMIT` | 30 | create-post calls per rolling hour; keep <= Postiz `API_LIMIT` |
| `POSTIZ_TIKTOK_PRIVACY` | unset | e.g. `SELF_ONLY` before TikTok's Direct Post audit; forces and locks it |
| `POSTIZ_TIKTOK_METHOD` | `DIRECT_POST` | `UPLOAD` = draft to Dan's TikTok inbox instead |
| `POSTIZ_UPLOAD_MODE` | `multipart` | `url` = Postiz pulls a 1 h presigned R2 URL (`/upload-from-url`). Multipart falls back to it on a 413. |
| `POSTIZ_YOUTUBE_THUMBNAIL` | true | upload `thumb.jpg` as the custom thumbnail for 16:9 |
| `POSTIZ_INTEGRATION_YOUTUBE` / `_INSTAGRAM` / `_TIKTOK` | auto | pin a Postiz integration id |
| `PUBLISHER_ENABLED` | true | `false` stops the publish loop (approvals wait) |
| `PUBLISHER_INTERVAL_S` / `POSTIZ_SYNC_S` | 20 / 120 | loop tick / Postiz status sync |
| `PUBLISH_MAX_ATTEMPTS` | 6 | retries with backoff 1-32 min |
| `PG_POOL_MAX` | 8 | Postgres pool |
| `STORAGE_MODE`, `LOCAL_STORAGE_DIR` | `r2` | `local` serves keys from a folder (local testing only) |

**Don't put a `.env` / `.env.local` file next to the app on the server**: Next.js would re-read it and
expand the `$` signs inside the bcrypt `APP_PASSWORD_HASH` (60 → 15 characters), so login breaks. Pass every
variable through compose (`env_file: ../.env`); the Docker image contains no env files.

### Set the password (in your own terminal on the server, never in a chat)

```bash
cd deploy/app && npm ci && npm run hash-password
```
It asks for the password without echoing it and prints `APP_PASSWORD_HASH='$2b$12$...'`. Paste that
whole line into `deploy/.env`. **Keep the single quotes**: Docker Compose would otherwise treat the
`$` signs as variables and break the hash. (Without Node on the server:
`docker run --rm -it -v "$PWD":/w -w /w node:22-alpine sh -c "npm ci && npm run hash-password"`.)

## Compose service (for lane C)

```yaml
app:
  build: ./app            # deploy/app
  env_file: .env
  restart: unless-stopped
  depends_on: [postgres]
  expose: ["3000"]
  volumes: ["app-tmp:/tmp"]   # publisher temp downloads (a 4K long-form can be 2-3 GB)
```
Caddy: `app.{$DOMAIN} { reverse_proxy app:3000 }`. Health: `GET /api/health`.
Run exactly one replica; the publisher is safe with more, but one is enough.

## R2 CORS for direct uploads from the phone

Record/upload sends each 8 MB part straight to R2 with a presigned `UploadPart` URL (the app server only
signs). The bucket needs this CORS rule (Cloudflare dashboard → R2 → `dan-content` → Settings → CORS):

```json
[{ "AllowedOrigins": ["https://app.<DOMAIN>"], "AllowedMethods": ["PUT"], "AllowedHeaders": ["*"],
   "ExposeHeaders": ["ETag"], "MaxAgeSeconds": 3600 }]
```
Without it (or if a part fails three times) the app quietly falls back to sending parts through itself,
so uploads still work, just through the VPS. iPhone `.mov` / HEVC is kept as is; the pipeline converts it.

## Carousels and analytics (short)

- Carousels (format `4x5`) are rendered **by this app**, not the GPU: planned 4x5 pieces with
  `slides` are picked up 15 s after `updated_at`, Storyblocks images are licensed (download is
  recorded on the account, only at render time), PNGs go to `pieces/<id>/slide-<n>.png`, status
  `ready` or `qa_failed`. QA renders each slide with and without its text and measures the text box
  (safe area) and the contrast against the photo (4.5:1, auto-darkens first). Each Storyblocks image is
  licensed once and shared (`storyblocks/images/<id>.jpg`). Recipe and slide JSON: skill `dan-carousel`.
  Two themes (`slides.theme` `dan|depthme`, default from the brand; DepthMe = midnight/gold/violet, Outfit +
  JetBrains Mono, its own guide art when a slide has no photo), the `mood` layout and `slides.aspect: "3x4"`
  (1080x1440 for TikTok).
- DepthMe 10-a-day: `brand_slots` (10 daily slots) and `platform_caps` (TikTok 4, Instagram 5, YouTube 6 per
  account per day). A slot piece is scheduled at its slot time (next free day if passed or taken); a full
  account rolls the post to the next day and the Queue card says so. Home and Queue show
  "x/10 approved for tomorrow". Code: `lib/slots.ts`; details in skills `postiz-publish` and `content-db`.
- Hermes: the Home header's chat icon opens `/assistant` (server-side proxy to Hermes, key never in
  the browser). WhatsApp alerts go through lane C's `wa-bridge`.
- Publishing a carousel: each slide PNG -> `POST /upload`, one `POST /posts` with all slides for
  Instagram (carousel) and TikTok (photo mode). Instagram gets the first 5 hashtags only.
- Analytics: Postiz `/analytics/{integration}` -> `account_metrics`, `/analytics/post/{id}` ->
  `post_metrics`, every 6 h. Conversions: `/go/<piece>` clicks + signed webhook. Webhook body:
  `{"event":"install|trial|paid|click","value":59.99,"platform":"instagram","utm":{"content":"<piece id or first 8>"}}`,
  header `X-Signature: <hex HMAC-SHA256(secret, raw body)>`.

## How publishing works (short)

Approve -> `pieces.status='approved'` + `jobs(kind='publish')`. A loop in this container waits 10 s
(the undo window), uploads the video to Postiz (`POST /upload`), picks the date (now, or the latest
`GET /find-slot` across the chosen channels), then makes **one** `POST /posts` for all chosen channels.
The piece becomes `scheduled` with `postiz_post_ids`. A sync every 2 min reads `GET /posts` and marks
it `posted` once every channel is `PUBLISHED`. Create calls are capped at `POSTIZ_RATE_LIMIT`/h and
spaced `3600/limit` s apart. Failures retry with backoff and show on the Queue card with Retry.
Details: skill `postiz-publish`.

## Local test (no Docker, no real accounts)

```bash
cd deploy/app
npm ci
npm run local:db          # terminal 1: pglite Postgres on 127.0.0.1:5433
npm run local:postiz      # terminal 2: mock Postiz on :5055 (key "test-key", validates bodies, 30/h limit)
```
Create `.env.local` (git-ignored):
```
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5433/postgres
PG_POOL_MAX=4
APP_PASSWORD_HASH=<a bcrypt hash; escape each $ as \$ in .env.local>
STORAGE_MODE=local
LOCAL_STORAGE_DIR=.local/storage
POSTIZ_API_URL=http://127.0.0.1:5055/api/public/v1
POSTIZ_API_KEY=test-key
PUBLISHER_INTERVAL_S=5
POSTIZ_SYNC_S=10
```
```bash
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5433/postgres npm run local:seed   # real pieces from out/ + DepthMe slots
NEXT_DIST_DIR=.next-local npm run build   # own folder, so a `next dev` here can't wipe it
node --env-file=.env.local .next-local/standalone/server.js   # after copying public/ and .next-local/static into .next-local/standalone/ (see Dockerfile)
curl -X POST -H 'Authorization: test-key' http://127.0.0.1:5055/api/public/v1/__publish-all   # pretend posts went live
# the seed also adds carousels (Storyblocks previews + 3 DepthMe mood carousels), DepthMe's 10 brand_slots with a
# daily source for tomorrow (2 slots already scheduled, 3 TikTok posts today to try the cap), 25 past posts and
# 160 conversions for Insights;
# the mock serves /analytics so the Insights tab fills in after the first sync (ANALYTICS_SYNC_MIN=1 locally)
```
Every request the mock received is in `.local/mock-postiz.log`.
