# Dan Autopilot - shared contracts

Map: `out/autopilot-blueprint.html` (https://claude.ai/artifact/GAzbPuKssY8FQsRiCmjbik).
Every build session codes against this file. Change it only by telling the coordinator session.

## Who owns which files (never edit another lane's files)

| lane | owns | never touches |
|---|---|---|
| A formats | `.claude/skills/dan-shorts-chop/`, `dan-guided-meditation/`, `dan-book-doc/` | everything else (read-only) |
| B gpu | `deploy/runpod/`, `tools/venc.py`, encoder lines in `tools/*.py|*.sh` and `tools/cinematic/`, `.claude/skills/runpod-render/` | `edits/` (another session is rendering there), `vendor/` |
| C vps | `deploy/vps/`, `deploy/watcher/`, `.claude/skills/dan-autopilot/`, `drive-intake/` | `deploy/app/`, `deploy/runpod/` |
| D app | `deploy/app/`, `.claude/skills/content-db/`, `postiz-publish/`, `dan-carousel/` | `deploy/vps/`, `deploy/runpod/` |

Shared and read-only for lanes: `deploy/CONTRACTS.md`, `deploy/schema.sql`, `deploy/.env.example`.
Nobody edits `vendor/`, `edits/`, `STATUS.md` or memory. Nothing ever posts without a swipe-approve.

## Database (Postgres 16) - `deploy/schema.sql`

`sources` one row per Drive video. `pieces` one row per finished cut. `jobs` the work queue
(VPS writes, GPU workers and the app read/update). Status flow of a piece:

```
planned -> rendering -> qa_failed -> rendering (retry, max 2)
                     -> ready (in the swipe feed)
ready -> approved -> scheduled -> posted        (swipe right, Postiz)
ready -> rejected                               (swipe left, reason saved)
ready -> fix_requested -> planned               (swipe up, note goes back to Claude)
```
Formats: `9x16` Shorts/Reels/TikTok, `16x9` YouTube long-form, `4x5` carousel (`pieces.slides`).
Carousels skip the GPU: the planner writes the `4x5` piece with `slides` (status `planned`, recipe `dan-carousel`) and submits no bundle; the app's worker licenses the Storyblocks images, renders `slide-<n>.png` + `thumb.jpg` to R2 with the same renderer as its preview, fills `qa`, sets `ready`. The orchestrator never treats a planned `4x5` piece without a job as stuck.
Analytics tables: `post_metrics`, `account_metrics`, `conversions` (lane D fills and reads them).

## Storage (Cloudflare R2, S3 API, bucket `$R2_BUCKET`)

```
sources/<source_id>/original.<ext>            raw from Drive
sources/<source_id>/transcript.json           word-timed (faster-whisper large-v3)
bundles/<job_id>.tar.gz                       render bundle (below)
pieces/<piece_id>/video.mp4                   final, H.264 high, level 4.2, max 14 Mb/s (Shorts)
pieces/<piece_id>/thumb.jpg                   1280x720 (16:9) or 1080x1920 (9:16)
pieces/<piece_id>/qa.json                     QA results
pieces/<piece_id>/slide-<n>.png               carousel slide, 1080x1350 (format 4x5)
storyblocks/images/<id>.jpg                   licensed Storyblocks image cache (one licence per id, app-owned)
```
The phone app streams via presigned GET URLs (1 h). Finals are also copied to Drive
`$DRIVE_OUTPUT_FOLDER_ID/<source title>/`.

## Render bundle (VPS -> GPU worker)

The VPS (Claude + the Dan skills) does all thinking and writes a bundle; the GPU worker only runs it.

```
bundle/
  job.json        see below
  render.sh       entry point; bash; uses $DAN_VENC for every encode (h264_nvenc on GPU)
  ...             the edit's scripts, plans, .ass captions, HyperFrames projects, music, sfx
```
`job.json`:
```json
{
  "job_id": "uuid",
  "kind": "transcribe | render | qa",
  "piece_id": "uuid or null",
  "source_id": "uuid",
  "inputs":  [{"r2_key": "sources/<id>/original.mp4", "path": "in/original.mp4"}],
  "entry": "render.sh",
  "outputs": [{"path": "out/video.mp4", "r2_key": "pieces/<id>/video.mp4"},
              {"path": "out/thumb.jpg", "r2_key": "pieces/<id>/thumb.jpg"},
              {"path": "out/qa.json",   "r2_key": "pieces/<id>/qa.json"}],
  "env": {"DAN_VENC": "h264_nvenc"},
  "timeout_s": 3600
}
```
Shared assets (fonts, sfx, music beds, LUTs) live in the GPU image or a RunPod network volume at
`/assets`, mirroring `library/` paths, so bundles reference `/assets/fonts/...`, never Mac paths.
Worker returns `{"job_id", "ok": bool, "outputs": [...], "seconds": n, "log_tail": "..."}`.

## Encoder switch (lane B)

`DAN_VENC` env: `libx264` (default, Mac, unchanged behaviour) or `h264_nvenc` (5090).
`tools/venc.py` exposes `venc_args(quality="final"|"draft", fps=None)` returning the ffmpeg arg list;
shell scripts use `$(python3 tools/venc.py args final)`. Final Shorts: level 4.2, maxrate 14M.

## Postiz (lane D)

Self-hosted in the VPS compose. `POSTIZ_API_URL` (e.g. `https://post.<domain>/api/public/v1`),
`POSTIZ_API_KEY` header `Authorization: <key>` (no Bearer). Flow: `POST /upload` (multipart) ->
`POST /posts` with integration ids. Create-post is rate-limited (30/h default; self-host `API_LIMIT`),
so the app queues approvals into time slots and never bursts.

## Env names - `deploy/.env.example`

All secrets go in `deploy/.env` on the server, typed by the user in their own terminal.
Never print, log or commit a key. Never ask for one in a chat.

## Brands and intake (added)

- `brand` on `sources` and `pieces`: `dan` (Dan's YouTube/Instagram/TikTok) or `depthme` (DepthMe's own
  channels). Pieces inherit their source's brand; the planner may set `depthme` on a book or app carousel.
  DepthMe pieces speak as DepthMe: structure is copied from Dan, his voice is not.
- One intake path. Whoever gets a file into R2 at `sources/<id>/original.<ext>` (the Drive watcher, or the
  app's record/upload) inserts the `sources` row with `status='uploaded'`, `r2_key` and `brand`, and
  nothing else. Lane C's orchestrator is the only writer of `transcribe` jobs: it turns every `uploaded`
  source into one transcribe job (job.json built in one place). App uploads use
  `drive_file_id='app-upload-<uuid>'`.
- Second Drive inbox `DRIVE_INBOX_FOLDER_ID_DEPTHME` -> brand `depthme`.
- Postiz channel brand: env pins `POSTIZ_INTEGRATION_<BRAND>_<PLATFORM>` win; otherwise the Postiz customer
  name (contains "depth" -> depthme, else dan). `postiz_post_ids` keys are `<brand>:<platform>`, each value
  carries `{platform, brand, ...}`; readers use the value's `platform`.
- R2 bucket CORS (user sets it once in Cloudflare): allow PUT from `https://app.<DOMAIN>`, ExposeHeaders `["ETag"]`,
  exact JSON in `deploy/app/README.md` "R2 CORS". Without it the app proxies upload parts through itself.

## Storage and cost rules (added)

Goal: pay only for work that produces a piece. Nothing runs or is stored "just in case".

**Drive is the permanent home. R2 is a short-lived working buffer.**
- Every final is uploaded to Drive when the piece becomes `ready`:
  `DRIVE_OUTPUT_FOLDER_ID/<Dan|DepthMe>/<YYYY-MM-DD> <source title>/` with `<n> - <title>.mp4`, the thumb, and a
  `.txt` holding title, caption and hashtags (carousels: a subfolder with the slide PNGs). `pieces.drive_file_id` is set.
  The watcher needs the write scope for this (`drive_login.py --write`).
- App recordings/uploads are copied into `DRIVE_OUTPUT_FOLDER_ID/<brand>/App uploads/` at intake
  (`sources.archive_drive_id`), so every raw file also lives on Drive.
- R2 lifecycle rules delete: `bundles/` after 3 days, `sources/` after 7 days, `pieces/` after 30 days.
  `storyblocks/` is kept (licensed images). A refix after 7 days re-downloads the raw file from Drive.
  This keeps R2 inside its free tier in normal use.

**RunPod: serverless only, scale to zero the moment the queue is empty.**
- Endpoint: active (min) workers 0, max workers 10, idle timeout 5 s, FlashBoot on, execution timeout per job.
- The job loop puts every render job of a batch into RunPod's queue at once; RunPod runs at most 10 and each
  worker goes straight to the next job, so there is no idle gap between jobs.
- Hard stop: when RunPod health shows 0 jobs queued and 0 in progress but workers still up for 30 s, the job
  loop sets the endpoint's max workers to 0 (kills them) and restores 10 when the next job is queued.
- Stuck jobs are cancelled at their timeout; the queue is purged when the job loop shuts down.
- Daily budget `RUNPOD_DAILY_BUDGET_USD` (default 10): estimated from each job's executionTime + delayTime at
  `GPU_PRICE_PER_S`; at the cap the job loop stops sending GPU jobs and alerts. Each job's cost is saved in
  `jobs.result.cost_usd`.
- No network volume: fonts, SFX, music beds and models are baked into the image (no monthly storage bill).

**Claude: only when it adds something.**
- The job loop's Claude runs on the Claude subscription token (no per-token bill), one plan at a time
  (`MAX_CLAUDE=1`). Infrastructure failures are re-sent to the GPU without Claude; Claude only re-edits after a
  real QA failure or your fix note.
- Hermes: alerts and the daily health check are plain scripts that never call a model. The model runs only when
  you ask Hermes a question, on Haiku. If Hermes uses an API key, set a monthly spend limit in the Anthropic console.

## DepthMe 10-a-day (added; from research/depthme/2026-11-20/REPORT.md)

- Daily source: the orchestrator inserts one `sources` row per day for each brand with active `brand_slots`
  (`kind='daily'`, `drive_file_id='<brand>-daily-<YYYY-MM-DD>'`, no R2 original, status `planning`) and starts a
  `plan` job with `MODE=plan DAN_SKILL=depthme-daily-10`. The planner writes one piece per active slot, with
  `pieces.slot` and `pieces.meta` (`slot, device, hook_pattern, trigger, guide`).
- `brand_slots` holds the 10 DepthMe slots (seeded from the `depthme-daily-10` skill). An approved piece with a
  `slot` is scheduled at that day's slot time (the next free day if it has passed). The app shows "x/10 approved".
- `platform_caps`: the publisher never posts more than `per_day` to one brand account (DepthMe: TikTok 4,
  Instagram 5, YouTube 6). Extra approvals roll to the next day.
- Carousel themes: `pieces.slides.theme = "dan" | "depthme"` (default from `brand`), new layout `mood`, optional
  `pieces.slides.aspect = "4x5" | "3x4"` (TikTok 1080x1440). DepthMe theme: midnight #050814, gold #F2CC66,
  violet #8B6BFF, Outfit + JetBrains Mono.
- Video recipes `dm-hook-captions`, `dm-affirmation-claim`, `dm-signs-list`, `dm-journal-prompt` are HyperFrames
  templates (`.claude/skills/depthme-daily-10/templates/`). Their bundles carry the template folder + `vars.json`
  and run `npx hyperframes render --variables-file vars.json`; the GPU image has Node 22, the HyperFrames CLI,
  Chrome headless shell and `/assets/depthme/`.
- Voice: a `tts` job kind renders DepthMe's chosen ElevenLabs voice (never a user's cloned voice) with word timings
  into the bundle. `ELEVENLABS_API_KEY` in `deploy/.env`.

## Progress, ETA and job archive (added)

- `stage_times jsonb` on `sources` and `pieces` (the orchestrator stamps each stage when it is entered:
  sources `queued, transcribing, planning, rendering, done | failed`; pieces `queued, rendering, qa, ready | qa_failed`),
  `eta_at` on `sources`, `pieces` and `jobs`, and `jobs.started_at / finished_at`. ETAs are the median of the last
  finished jobs of the same kind (and format for renders); with no history the blueprint's planning numbers are used
  (transcribe 3 min + 2 s per minute of footage, plan 8 min, daily plan 6 min, tts 30 s, render 9x16 6 min,
  16x9 20 min, 4x5 1 min in the app). The view `autopilot_progress` gives one row per source for the app.
- Alerts: "batch ready" per source; for a batch of `PIECE_ALERT_MIN` (10) pieces or more, also "N more ready (x/total)",
  each piece once, at most every 5 min per source.
- Every finished job (done or failed) is archived to Drive at `<Dan|DepthMe>/<YYYY-MM-DD> <source>/_jobs/<job_id>/`
  (`jobs.archive_drive_id`): `result.json` (status, result, cost, times) plus, by kind: transcribe `transcript.json`;
  plan/refix the planner's work files (slate, plans, claude.json; no media); render `job.json`, `render.sh`,
  `bundle.tar.gz` (the bundle without video files, so no raw media is duplicated) and `qa.json`; tts `words.json`.
  `remake`: `python3 /app/remake.py --piece <id>` (or `autopilot.py remake`) re-queues a piece's render from its
  archived bundle; the raw file comes back from Drive if R2 deleted it.
- VPS disk: temp files are deleted right after each upload, the planner's `/work/<job_id>` after its archive;
  the orchestrator alerts once a day when the disk is 80 % full (`DISK_ALERT_PCT`).

## Security rules (all lanes; deploy/SECURITY.md has the why)

- **Untrusted text** = transcripts, Drive names/titles, fix notes, reject reasons, feedback, chat messages, comments,
  anything Claude or Hermes wrote. It may steer an *edit*, never a permission. New code never builds a shell
  command, SQL string, URL to fetch, or storage key from it without an allowlist check.
- **Claude (claude -p) runs as the `agent` user** with an env built by `orchestrator/agent_env.py` (allowlist) and the
  `dan_planner` DB role. Never pass `dict(os.environ)` to it; a new secret is invisible to Claude unless it is added
  to the allowlist on purpose (and then it is in SECURITY.md).
- **GPU jobs are gated twice**: `validate_gpu_payload()` in the orchestrator before RunPod, `allowed_output()` in the
  handler. A job writes only `pieces/<its piece_id>/...` (transcribe: `sources/<source_id>/transcript.json`), reads
  only `sources/ pieces/ storyblocks/ assets/`, carries its own `bundles/<job_id>.tar.gz` (tts: none; transcribe: only a song's), no secret-like or loader
  env names (`LD_*`, `*KEY*`, `*TOKEN*`...), timeout <= 7200 s. The bundle runs as uid 1001 with an allowlisted env.
- **The app publishes only a piece's own files**: `video_key`/`thumb_key` under `pieces/<id>/`, slides
  `pieces/<id>/slide-<n>.png`. Slide JSON never carries URLs or keys from Claude: `image_query` / `storyblocks_id`
  only; the server fetches images only from the Storyblocks preview CDN (`IMAGE_FETCH_HOSTS`).
- **Database roles**: `dan` owner (orchestrator loop, migrations), `dan_app`, `dan_watcher`, `dan_planner`,
  `hermes_ro`, `evolution` (own DB). A new table: the app gets it by default privileges; planner/watcher/hermes only
  by an explicit GRANT in `deploy/vps/initdb/04-least-privilege.sh`.
- **Edge**: only Caddy publishes ports (80/443); admin UIs (Evolution manager, Temporal, Postgres) stay internal or on
  127.0.0.1 behind SSH. Postiz sign-up stays closed. Every state-changing app request must carry this app's Origin.
- **Webhooks**: HMAC over the raw body, constant-time compare, body <= 16 KB, a signed body is accepted once per 24 h.
- **Supply chain**: exact versions everywhere (`==`, npm exact, image tags, and digests on the server); downloads
  in Dockerfiles carry a sha256.
- **Before every deploy**: `python3 .claude/skills/security-audit/scripts/audit.py` ends with PASS.

## James: brand `james` (added)

- James Epale (EPALE) is a third brand in the same stack, database, R2 bucket, Drive output folder and app:
  `brand IN ('dan','depthme','james')` on sources, pieces, brand_slots, platform_caps (and any app table with a brand).
  His code stays in his repo (`AlexKalama/james-engine`); `sync_engine.sh` copies `james-intake`, `james-shorts` and
  `Pipeline/` (no models, no venv) into the server engine. This replaces the separate stack in his repo's deploy/.
- Intake: Drive inboxes `DRIVE_INBOX_FOLDER_ID_JAMES_CAMERA` and `..._JAMES_SCREEN` (or the app's upload with `track`)
  write `sources` rows with brand `james`, `track` camera|screen, status `uploaded`. The orchestrator pairs a camera with
  a screen of the same brand (recorded within 6 h, or names that match) by running `james-intake/scripts/pair.py` on
  the VPS CPU: both rows get `pair_id` (each other) and `pair` (pair.json; also `sources/<camera_id>/pair.json` in R2).
  The screen row becomes `paired` (never transcribed); the camera row goes on to its one transcribe job. `ok: false`
  -> both `unmatched` + alert ("Needs pairing" in the app); a camera with no screen after `PAIR_WAIT_S` (30 min) goes on
  camera-only (`pair` = {"camera_only": true}).
- Planning: brand `james` routes to `james-shorts` (format 9x16, platforms `{instagram,tiktok}`); render bundles take
  camera, screen and the kit (`kit/james-kit-<v>.tar.gz` in R2) as inputs. James' pieces speak as James, never as Dan.

## Songs: lyric videos with no model in the loop

One song in, one 9x16 lyric video per template out, then the normal swipe -> approve -> Postiz path. No Claude job is ever
made for a song: no plan, no refix, no copy, no squeeze variants. Code: `orchestrator/songs.py` (the lane) and the
`kinetic-lyric-video` skill (`engine/lvs/shorts.py`, `templates/*.toml`), which the worker gets inside each bundle, so a new
template or a fix needs an engine sync, not a new GPU image.

- **Intake:** Studio -> Song. `POST /api/uploads` with `kind:'song'` + the fields of `app/lib/songs.ts` `songFrom()` (rights
  box required); the finished upload inserts `sources` with `kind='song'`, `track` NULL, status `uploaded` and
  `song = {title, artist, lyrics, templates[], image_id | image_key, length 'full'|'hook', lang, rights}`.
- **Listening:** the transcribe job carries its own bundle (`run.sh` -> `python3 -m lvs.wordtime`), because the worker's built-in
  transcriber filters for speech and loses sung choruses. Same output key, nothing else allowed (`validate_gpu_payload`).
- **Lyrics:** pasted lyrics are aligned to the heard words (under `SONG_MIN_HEARD`, 45 %, the song fails with a reason); an empty
  box means the heard words are used and the card says "check the words". Pasted lines
  that are not sung in this recording are left out and the card says how many. Latin letters only (accents included: a template
  without a letter switches to a bundled face that has it).
- **Picture:** the chosen one (Storyblocks id or an upload under `assets/ugc/`) in every template, else each template searches
  Storyblocks with its own `queries` (one download per template, `STORYBLOCKS_DAILY_CAP` applies), else a drawn sky.
- **Pieces:** recipe `lyric-video`; `meta.lyric = {template, spec_key, image_key, heard}`; the whole plan is `pieces/<id>/spec-<job>.json`;
  `meta.copy` is prefilled (3 titles, 3 captions) so no writer runs.
- **Something is down** (storage, Storyblocks cap): the song stays `planning` and is tried again for about a day.
- **Fix notes are commands:** `+0.2` / `-0.2` (words later / earlier), `old words => new words`, `title: ...`, `artist: ...`,
  `hook`, `full`, or a template name; several at once with `;`. Anything else puts the piece back with an alert that lists these.
- **Failed checks** (size, 30 fps, level 4.2, loudness -14, peak, text inside the safe zone, contrast >= 3, length) park the piece.
- Test: `python3 deploy/vps/tests/test_songs.py` (real Postgres, mock GPU).

## Live events and the usage meter (Factory -> Live command center)
- **Events:** `schema.sql` triggers NOTIFY channel `creator_events` on every `status` change of `sources`, `pieces`, `jobs`
  and on every `usage_events` insert (payload: `{"t":"source|piece|job|usage", ...}`, see `app/lib/events.ts`). No code at
  the UPDATE sites; anything that changes a status (orchestrator, app, hand-run SQL) shows up live. The app LISTENs on one
  connection per process and streams `GET /api/events` (SSE). Its role needs nothing beyond CONNECT.
- **Usage:** one `usage_events` row per paid call. Orchestrator: `common.record_usage()` after Claude jobs (`claude -p` JSON
  `usage` + `total_cost_usd`), each copy writer (Opus / OpenRouter `usage`), every finished GPU attempt (RunPod
  `executionTime + delayTime` x `GPU_PRICE_PER_S`, est) and the TTS characters a render job voiced (`FISH_USD_PER_CHAR`,
  `ELEVENLABS_USD_PER_CHAR`, est). App: `lib/usage.ts recordUsage()` in the Anthropic drafter and Hermes chat/regen.
  Budgets are daily USD per provider in `usage_budgets`; the meter and alerts colour at 80 % and 100 %.

## CPU offload: what runs on the VPS vs the GPU worker (added)

Rule: a CPU step moves to the RunPod worker only when (a) it is heavy on 2 vCPUs (> ~60 s) AND gains from the GPU
(NVENC encode, whisper on CUDA, decode), and (b) the round trip is cheaper than the VPS run. A cold start measured
~9 min of queue wait (renders, Nov 30 - Dec 2), so a step that takes ~1-2 min on the VPS only goes to a worker that
is already warm (`/health` workers.idle >= 1, billed until its idle timeout anyway). Every offloaded step keeps its
VPS path as the fallback. Nothing here needs a new image: offloads ride the existing `render` kind with an entry.

| Step | VPS time (measured Dec 2, 82 s 1080x1920 Short) | Where |
|---|---|---|
| transcribe | n/a | GPU (built-in kind, already; avg 148 s incl. download) |
| postfix, audio-only (loudness) | ~46 s (32 s fix + 14 s re-measure), video stream copied | VPS (no encode to speed up) |
| postfix, video re-encode (bitrate) | ~100 s (70 s libx264 + loudnorm pass + re-measure) | warm GPU (NVENC), else VPS |
| james-intake `pair.py` | audio decode + numpy cross-correlation, CPU-only maths | VPS |
| fastedit frame sampling | keyframes only, tiny frames, one ffmpeg pass | VPS |
| refix | a Claude job (thinking, not encoding) | VPS (its render is already GPU) |

Postfix on the GPU: `postfix_encode.gpu_job()` writes a bundle (`postfix.sh` + `postfix_encode.py`), inputs
`pieces/<id>/video.mp4`, outputs `pieces/<id>/postfix/{video.mp4,qa.json}`; the orchestrator copies the video over
`video.mp4` only when it passes, meters the seconds as usage kind `postfix`, and stores `where`/`wall_s` in
`pieces.qa.postfix`. `POSTFIX_GPU=0` turns the offload off. Self-check: `python3 postfix_encode.py`.
