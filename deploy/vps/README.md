# Dan Autopilot: the VPS (Hostinger)

One `docker compose` stack that turns a video dropped in Google Drive into rendered pieces waiting
in the swipe app. Nothing is ever posted until Dan swipes right.

```
Drive inbox (dan) ─────┐
Drive inbox (depthme) ─┼─watcher─▶ R2 sources/<id>/original + sources row (status uploaded, brand)
app record/upload ─────┘                          │
                          │ intake     ─▶ exactly one transcribe job per uploaded source
orchestrator ─────────────┤ transcribe ─▶ RunPod 5090 ─▶ transcript.json
  (job loop)              │ plan       ─▶ claude -p + dan-autopilot skill ─▶ pieces rows + bundles
                          │ render x N ─▶ RunPod 5090 (≤10 at once) ─▶ video/thumb/qa ─▶ ready
                          │ QA fail    ─▶ refix (Claude) ─▶ render again (max 2 retries)
                          │ swipe up   ─▶ refix with Dan's note ─▶ back in the feed
hermes (operator) ◀── alerts ── "batch ready", failures; daily health
   ├─ Telegram: Dan's DM and/or a Telegram group (answers when @mentioned)
   ├─ WhatsApp: Evolution API ◀▶ wa-bridge ◀▶ Hermes API (alerts into groups, "hermes status" answers)
   └─ Hermes API (internal) ◀── the swipe app talks to Hermes server-side
app (swipe) ── swipe right ─▶ Postiz ─▶ YouTube / Instagram / TikTok
```

| service | what it is |
|---|---|
| `caddy` | HTTPS for `app.$DOMAIN` (swipe app) and `post.$DOMAIN` (Postiz) |
| `postgres` | our database, `deploy/schema.sql` on first start, plus a read-only `hermes_ro` role |
| `watcher` | Drive changes API every 60 s, two inboxes (dan, depthme) → R2 → `sources` row `uploaded` (`deploy/watcher/`) |
| `orchestrator` | deterministic job loop + Claude Code CLI, runs `plan`/`refix` with the engine skills |
| `hermes` | Hermes Agent with Claude: Telegram alerts, daily health cron, "status" answers (read-only) |
| `evolution` | Evolution API v2.3.7: the WhatsApp link (paired once by QR, own `evolution` database) |
| `wa-bridge` | WhatsApp ⇄ Hermes: alerts into chosen groups, answers allowed people (`deploy/vps/wa-bridge/`) |
| `app` | the swipe app (lane D, `deploy/app/`); reaches Hermes at `http://hermes:8642` |
| `postiz` + `postiz-postgres`, `postiz-redis`, `temporal*` | self-hosted Postiz per its official compose |

Sizing: no rendering happens here. 4 vCPU / 16 GB RAM / 200 GB disk (Hostinger KVM 4) is
comfortable; KVM 2 (8 GB) works if Claude runs one job at a time (`MAX_CLAUDE=1`). The watcher
streams each raw file through the VPS disk once, so leave free space for the biggest file you drop.

---

## 0. The short way (new server): install.sh + creatoros

```bash
curl -fsSLo install.sh https://raw.githubusercontent.com/imodoiepale/creator-os/main/deploy/install.sh
less install.sh && sudo bash install.sh        # Docker, clone to /opt/creator-os, secrets, firewall, crons, start
creatoros connect runpod                        # one per provider: keys typed hidden, checked live, saved (600)
creatoros doctor                                # what is set / running / missing
```
Then open `https://app.<domain>/setup`: the same checklist with a step-by-step guide per platform (Postiz
channels, Drive, RunPod, R2, Claude token) and the WhatsApp QR in the app (no SSH tunnel). Later:
`creatoros update`, `creatoros backup` (nightly by cron), `creatoros restore <dir>`, `creatoros add-brand`.
Security layers and how to read them: `deploy/SECURITY-DASHBOARD.md`. Sections 1-6 below are the manual way.

## 1. Fresh Ubuntu VPS → Docker

In hPanel create the VPS with **Ubuntu 24.04** (plain OS, not a template), add your SSH key, then:

```bash
ssh root@<VPS_IP>
```

```bash
apt-get update && apt-get -y upgrade && apt-get install -y ca-certificates curl rsync ufw
```

```bash
curl -fsSL https://get.docker.com | sh
```

```bash
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw allow 443/udp && ufw --force enable
```

Docker publishes only 80/443 (Caddy). Postgres, Postiz internals, Hermes and Temporal stay on the
internal networks.

## 2. DNS

At your DNS provider (Hostinger DNS zone or Cloudflare), two **A** records to the VPS IP:

| name | value |
|---|---|
| `app` | `<VPS_IP>` |
| `post` | `<VPS_IP>` |

With Cloudflare, set them to **DNS only** (grey cloud) so Caddy can get its certificates and
large uploads are not capped at 100 MB.

## 3. Code and engine on the server

From the Mac, in the engine folder:

```bash
ssh root@<VPS_IP> "mkdir -p /opt/dan"
```

```bash
rsync -az deploy/ root@<VPS_IP>:/opt/dan/deploy/ --exclude .env --exclude 'secrets/'
```

```bash
VPS=root@<VPS_IP> deploy/vps/sync_engine.sh
```

`sync_engine.sh` copies the slim engine to `/opt/dan/engine` (skills, tools, mind, library docs,
fonts, SFX, music, graphics, vendor plugins, CLAUDE.md, config) and the memory notes to
`/opt/dan/claude-memory`. No raw media, renders, `edits/` or keys go over. Run it again whenever
a skill or memory changes on the Mac; no restart needed. `--dry-run` shows what would go.

## 4. Secrets: `deploy/.env` (typed by you, on the server)

Never paste keys into a chat. On the server, in your own terminal:

```bash
cd /opt/dan/deploy && cp .env.example .env && chmod 600 .env && nano .env
```

Fill every name in `.env.example`, then **add these lane C names** at the end:

```
# --- VPS stack extras
HERMES_DB_PASSWORD=        # read-only db role for Hermes (any long random string)
HERMES_WEBHOOK_SECRET=     # signs orchestrator -> Hermes alerts (any long random string)
POSTIZ_JWT_SECRET=         # any long random string
POSTIZ_DB_PASSWORD=        # any long random string
POSTIZ_DISABLE_REGISTRATION=false   # set true after you made your Postiz account (step 7)
APP_PORT=3000              # the port the swipe app container listens on (lane D)
CLAUDE_CODE_OAUTH_TOKEN=   # your Claude account, from `claude setup-token` (see "Claude account" below)
HERMES_API_KEY=            # the swipe app and the WhatsApp bridge use it to talk to Hermes (random string)
# --- WhatsApp (step 6b)
EVOLUTION_API_KEY=         # Evolution API admin key (random string)
WA_BRIDGE_TOKEN=           # Evolution webhook + alerts -> bridge (random string)
WA_ALERT_JIDS=             # group JIDs (1203...@g.us) or numbers that get alerts, comma separated
WA_ALLOWED_SENDERS=        # phone numbers (country code, no +) allowed to ask Hermes, e.g. 4915112345678
# optional: WA_ALLOWED_CHATS= (groups Hermes may answer in; default = WA_ALERT_JIDS)  WA_TRIGGER=hermes
# --- Telegram groups (optional)
# TELEGRAM_ALERT_CHAT_ID=-100...   send alerts to a group instead of your DM
# TELEGRAM_GROUP_ALLOWED_CHATS=-100...   groups where Hermes answers when @mentioned
# optional: CLAUDE_MODEL=claude-opus-5-5  MAX_CLAUDE=1  RUNPOD_MAX_WORKERS=10  HARD_STOP_S=30
# cost guard (already in .env.example): RUNPOD_DAILY_BUDGET_USD=10  GPU_PRICE_PER_S=0.00053
# optional Postiz channel apps: YOUTUBE_CLIENT_ID/SECRET, FACEBOOK_APP_ID/SECRET, TIKTOK_CLIENT_ID/SECRET
```

Random strings: `openssl rand -hex 32` (run it once per name, in your terminal).

`TELEGRAM_CHAT_ID` is your own Telegram user id (ask @userinfobot); Hermes only answers that user
and sends alerts to that DM. `TELEGRAM_BOT_TOKEN` comes from @BotFather `/newbot`.
`POSTIZ_API_KEY` is filled after step 7.

Make compose read the same file without flags:

```bash
cd /opt/dan/deploy/vps && ln -sf ../.env .env
```

### Claude account (no API credits)

The orchestrator's Claude Code runs on **your Claude subscription** (Pro or Max), the same account
as your Claude CLI, not on API credits. `ANTHROPIC_API_KEY` from `.env` is blocked from reaching it:
if the login is missing, edit jobs wait in the queue and Telegram tells you, they never fall back to
API billing. Pick one way to log in:

- **Token (recommended).** On the Mac, in your own terminal:

```bash
claude setup-token
```

  It opens the browser, you sign in to your Claude account, and it prints a long-lived token. Put it in
  `deploy/.env` on the server as `CLAUDE_CODE_OAUTH_TOKEN=...` (typed in your terminal, never a chat).
- **Log in inside the container.** After step 5, run the command below, type `/login`, finish in the
  browser, then `/exit`. The login stays in the `claude-home` volume across restarts.

```bash
docker compose exec -it orchestrator claude
```

A batch of 20-30 pieces is a lot of Claude work for one account: plans count against your plan's
usage limits (Max is the realistic tier). `MAX_CLAUDE=1` runs one plan at a time so limits last; when
a limit is hit, the job fails, retries once, then Telegram tells you. Only if you ever want API
billing on purpose: `CLAUDE_AUTH=api` plus `ORCH_ANTHROPIC_API_KEY=` in `.env`.

### Google Drive (your own Google account)

The watcher reads the INBOX folder(s) as **you**, and the orchestrator writes into your Drive with the
same login: every final (video, thumb, a .txt with title/caption/hashtags; carousels as a folder of
slides) goes to `DRIVE_OUTPUT_FOLDER_ID/<Dan|DepthMe>/<YYYY-MM-DD> <source title>/`, app recordings to
`<Dan|DepthMe>/App uploads/`. Drive is the permanent home; R2 only keeps files for days. One-time
login on the Mac, **with `--write`** (full Drive scope, needed for those uploads):

1. Google Cloud console → a project → enable **Google Drive API** → APIs & Services → OAuth consent
   screen (External, add yourself as a test user; set it to "In production" so the login does not
   expire after 7 days) → Credentials → **Create OAuth client ID → Desktop app** → download the JSON.
2. In your terminal (a browser opens, you click Allow):

```bash
pip install google-auth-oauthlib
```

```bash
python3 deploy/watcher/drive_login.py --client ~/Downloads/client_secret_XXXX.json --out ~/drive.json --write
```

   (`gcloud auth application-default login --client-id-file=<that JSON> --scopes=https://www.googleapis.com/auth/drive`
   makes the same kind of file, if you prefer the gcloud CLI.)
3. Copy the token to the server, then delete the local copy:

```bash
ssh root@<VPS_IP> "mkdir -p /opt/dan/deploy/vps/secrets"
```

```bash
scp ~/drive.json root@<VPS_IP>:/opt/dan/deploy/vps/secrets/drive.json && rm ~/drive.json
```

```bash
ssh root@<VPS_IP> "chmod 644 /opt/dan/deploy/vps/secrets/drive.json"
```

4. Copy the INBOX and output folder ids from their Drive URLs into `.env`
   (`DRIVE_INBOX_FOLDER_ID`, `DRIVE_OUTPUT_FOLDER_ID`). Optional: a second inbox for DepthMe videos,
   `DRIVE_INBOX_FOLDER_ID_DEPTHME` (files there become brand `depthme`; leave empty to skip). `GOOGLE_APPLICATION_CREDENTIALS` is set by
   compose; leave the `.env` value as is.

If you logged in earlier without `--write`, run the login again with `--write` and replace
`secrets/drive.json`, then `docker compose restart watcher orchestrator`. A service account JSON
also works in the same place, but it can only write into a Shared Drive.

### Cloudflare R2

R2 → create bucket `dan-content` → Manage API tokens → Object Read & Write for that bucket →
put the account id, access key id and secret in `.env`.

Then, on the bucket → Settings → **CORS policy**, add the rule from
[deploy/app/README.md → "R2 CORS for direct uploads from the phone"](../app/README.md#r2-cors-for-direct-uploads-from-the-phone)
(PUT allowed from `https://app.<DOMAIN>`, `ExposeHeaders: ["ETag"]`). Without it, phone uploads
still work, but they are routed through the VPS instead of going straight to R2.

**Lifecycle rules (R2 is a short buffer).** After step 5, run once:

```bash
docker compose run --rm -v ./r2_lifecycle.py:/tmp/r2_lifecycle.py orchestrator python3 /tmp/r2_lifecycle.py
```

It sets: `bundles/` deleted after 3 days, `sources/` after 7, `pieces/` after 30, unfinished uploads
after 1 day; `storyblocks/` is kept. Everything that matters is on Drive by then; a re-edit after
7 days gets the raw file and transcript back from Drive automatically. Add `--show` to see the rules.

### RunPod

Endpoint id and API key from the RunPod console (lane B builds the worker image). The key needs
**read and write** on Serverless: the orchestrator sets the endpoint's max workers to 0 when its queue
is empty (the hard stop) and back to `RUNPOD_MAX_WORKERS` before the next job. Set
`RUNPOD_DAILY_BUDGET_USD` (default 10) and `GPU_PRICE_PER_S` (5090 at $1.89/h is about 0.000525).

## 5. Start

```bash
cd /opt/dan/deploy/vps && docker compose config -q && docker compose up -d --build
```

```bash
docker compose ps
```

First start takes a few minutes (Postiz waits for Temporal; Caddy fetches certificates).
Logs: `docker compose logs -f orchestrator watcher`.

## 6. Hermes (operator) one-time setup

```bash
docker compose exec hermes bash /opt/dan-hermes/setup.sh
```

```bash
docker compose restart hermes
```

```bash
docker compose exec hermes hermes send --to telegram "Dan Autopilot: Hermes is connected"
```

Then in Telegram write `status` to your bot: it answers from the database with the read-only role.
Check the cron script sees its environment: `docker compose exec hermes hermes cron run dan-daily-health`.

**Telegram group.** Add the bot to the group (BotFather → `/setjoingroups` on), get the group id
(e.g. forward a group message to @userinfobot, ids start with `-100`), then in `.env` set
`TELEGRAM_GROUP_ALLOWED_CHATS=<id>` (Hermes answers there when @mentioned, only to you) and, if the
alerts should go to the group, `TELEGRAM_ALERT_CHAT_ID=<id>`. `docker compose up -d hermes orchestrator`.
The daily health report arrives at 8:00 (server time).

**What Hermes costs.** Alerts arrive through a webhook route that delivers without a model, and the
daily health report is a plain script (`--no-agent`): neither ever calls Claude. The model only runs
when someone asks Hermes something (Telegram, WhatsApp, the app's Ask screen), on Haiku
(`claude-haiku-5-5`, `deploy/vps/hermes/config.yaml`). Hermes authenticates to Anthropic with
`ANTHROPIC_API_KEY`, which is API billing (it cannot use your Claude subscription like the
orchestrator does). **Set a monthly spend limit** for that key in the Anthropic console
(Settings → Limits). Leave the key empty and alerts + the daily report still work; only questions stop.

## 6b. WhatsApp groups (Evolution API)

Use a separate WhatsApp number for the bot if you can (a spare SIM or WhatsApp Business): Evolution
links like WhatsApp Web, which is unofficial and carries a ban risk for the number.

1. Create the instance and point its webhook at the bridge:

```bash
docker compose exec wa-bridge python bridge.py setup
```

2. Pair the phone. From the Mac, open a tunnel to the server (the manager is never public):

```bash
ssh -L 8085:127.0.0.1:8085 root@<VPS_IP>
```

   Open http://localhost:8085/manager, log in with `EVOLUTION_API_KEY`, open instance
   `dan-autopilot` → QR code. On the bot phone: WhatsApp → Settings → Linked devices → Link a device.
3. Add the bot number to the WhatsApp group(s), then list their ids:

```bash
docker compose exec wa-bridge python bridge.py groups
```

4. Put the group id(s) in `.env` as `WA_ALERT_JIDS`, your own number(s) in `WA_ALLOWED_SENDERS`,
   then `docker compose up -d wa-bridge orchestrator hermes` and test:

```bash
docker compose exec wa-bridge python bridge.py send "Dan Autopilot is connected"
```

In the group, `hermes status` (or `/status`) gets an answer from Hermes; messages without the trigger
word and people not in `WA_ALLOWED_SENDERS` are ignored, so the group can chat normally. Every alert
and the daily report go to Telegram and to the WhatsApp chats in `WA_ALERT_JIDS`.

**Hermes in the swipe app.** The app calls Hermes server-side at `http://hermes:8642` with
`Authorization: Bearer $HERMES_API_KEY` (OpenAI-compatible `POST /v1/chat/completions`, or
`/api/sessions/...` for a running conversation; `X-Hermes-Session-Id` keeps a thread). The API is
only on the internal network; the key never goes to the browser.

Hermes answers (Telegram, WhatsApp, app) use its Haiku model (`ANTHROPIC_API_KEY`); alerts and the
daily report don't.

## 7. Postiz: account, channels, API key

1. Open `https://post.<DOMAIN>`, sign up (your account is the only one).
2. Set `POSTIZ_DISABLE_REGISTRATION=true` in `.env`, then `docker compose up -d postiz`.
3. **Add Channel** → YouTube, Instagram (via Facebook), TikTok. Each needs its app keys in `.env`
   first (Postiz docs → Providers); after adding keys run `docker compose up -d postiz`.
4. Settings → **Public API** → generate the key → put it in `.env` as `POSTIZ_API_KEY`, and
   `POSTIZ_API_URL=https://post.<DOMAIN>/api/public/v1` → `docker compose up -d app`.

Postiz never posts by itself here: only the swipe app calls it, after a swipe-right.

## 8. Test drop

1. Drop a short talking video (1-3 min) into the Drive INBOX folder.
2. Within a minute: `docker compose logs watcher` shows `ingest ...`, Telegram says
   "got <file> from Drive. Transcribing".
3. `docker compose logs -f orchestrator`: transcribe → plan (Claude) → render jobs → `READY`.
4. Telegram: "batch ready ... waiting for your swipe". Open `https://app.<DOMAIN>`.
5. In Telegram: `status`.

Watch a plan job think: `docker compose exec orchestrator ls /work` then
`cat /work/<job_id>/claude.json`.

## Operating

| task | command |
|---|---|
| status | Telegram `status`, or `docker compose exec postgres psql -U dan -c "select status,count(*) from pieces group by 1"` |
| restart one service | `docker compose restart orchestrator` |
| update code | rsync `deploy/` again (step 3), `docker compose up -d --build` |
| update skills / memories | `VPS=... deploy/vps/sync_engine.sh` |
| re-run a failed plan | `update jobs set status='queued', attempts=0 where id='<job>'` (psql as dan) |
| backup the db | `docker compose exec postgres pg_dump -U dan dan > dan-$(date +%F).sql` |
| progress + ETA | `docker compose exec postgres psql -U dan -c "select title, status, pieces_ready, pieces_total, eta_at from autopilot_progress order by created_at desc limit 5"` |
| re-render a piece from its Drive backtrace (no Claude) | `docker compose exec orchestrator python3 /app/remake.py --piece <piece_id>` |
| free disk space now | `bash /opt/dan/deploy/vps/maintenance.sh` (`DRY=1` to preview) |

### Disk space

The VPS keeps no media longer than a job needs it:

- Every temporary file (the watcher's download, the orchestrator's Drive and R2 copies) is deleted right
  after its upload; a planner's `/work/<job_id>` folder is deleted once its files are archived on Drive.
- Container logs rotate at 20 MB x 5 files per service (`logging` in `docker-compose.yml`).
- Weekly clean-up of old images, build cache and host logs (volumes are never touched). Install once:

```bash
ln -sf /opt/dan/deploy/vps/maintenance.sh /etc/cron.weekly/dan-maintenance
```

- The orchestrator checks the disk every hour and alerts once a day at 80 % (`DISK_ALERT_PCT`); the
  daily health report shows the same number.

## How the loop behaves (orchestrator)

- One intake path: the watcher and the app's record/upload only put the file in R2 and write the
  `sources` row (`uploaded`, `brand`). The orchestrator is the only writer of transcribe jobs: one per
  `uploaded` source, never two. Pieces inherit the source's brand (`dan` or `depthme`).
- Every queued GPU job goes to RunPod at once (transcribes first); RunPod's max workers (10) caps
  parallelism, so workers go straight from job to job. `MAX_IN_FLIGHT` (default 0 = no limit) is
  only a manual throttle.
- Hard stop: when RunPod's queue is empty and nothing runs but workers are still up for 30 s
  (`HARD_STOP_S`), the endpoint's max workers is set to 0; it goes back to 10 before the next submit.
  On shutdown the RunPod queue is purged (jobs that had not started return to `queued` here).
- Cost: each GPU job's `(executionTime + delayTime) x GPU_PRICE_PER_S` is saved in
  `jobs.result.cost_usd` (summed over retries; a cancelled stuck job is charged its whole wait). At
  `RUNPOD_DAILY_BUDGET_USD` per UTC day no GPU job is sent and you get one alert; they wait for the
  next day or a higher budget.
- RunPod request: `{"input": <job.json> + {"bundle_key": "bundles/<job_id>.tar.gz" | null}}`
  (`null` for transcribe). The worker's `output` is CONTRACTS' result object, optionally with `qa`.
- Worker crash / timeout / FAILED: the same job is sent again to the GPU, without Claude, up to 2
  more times, then the piece or source is parked and you get a Telegram alert. Claude only re-edits
  after a real QA failure or your fix note.
- QA `"pass": false`: piece → `qa_failed`, Claude gets a `refix` job with the failures, a new
  bundle renders; after 2 retries the piece stays `qa_failed` and you get an alert.
- Swipe up (`fix_requested`): 15 s later (the app's undo window) a `refix` job with your note; the piece goes `planned` → `rendering` →
  `ready`, and Telegram says "your fix is done".
- A source is `done` when none of its pieces is still planned/rendering; then "batch ready".
- Claude runs on your Claude account (never API credits) as `claude -p --output-format json` in `/engine` with an explicit `--allowedTools`
  list (file tools, skills, subagents, python/ffmpeg/node shell commands; no web, git, docker, pip).
- Drive: when a piece is `ready` its video, thumb and `.txt` go to
  `DRIVE_OUTPUT_FOLDER_ID/<Dan|DepthMe>/<YYYY-MM-DD> <source title>/<n> - <title>.*` (carousels: a
  `<n> - <title>/` folder with the slides, once the app has drawn them) and `pieces.drive_file_id` is
  set. Same-name files are updated in place (a fixed piece replaces its old version). App uploads go
  to `<Brand>/App uploads/` (`sources.archive_drive_id`), transcripts to the batch folder as
  `_transcript.json`. Uploads are resumable and retried with backoff (alert after 8 failures).
- DepthMe 10-a-day: for each brand with active `brand_slots` rows (seeded from the `depthme-daily-10`
  skill), once per brand-local day (from `DAILY_PLAN_HOUR`, default 0) the orchestrator adds a `daily`
  source (`drive_file_id = depthme-daily-<YYYY-MM-DD>`, no footage) and a plan job with
  `DAN_SKILL=depthme-daily-10`: one piece per active slot (`pieces.slot`, `pieces.meta`). Voiced videos
  get a `tts` GPU job first (DepthMe's ElevenLabs voice; `ELEVENLABS_API_KEY` / `DEPTHME_VOICE_ID`
  live on the RunPod worker), and their render waits for it. Not started while the day's GPU budget is
  used up; it shares the Claude limit (`MAX_CLAUDE`) with every other plan.
- Progress: each source and piece gets `stage_times` (sources `queued, transcribing, planning,
  rendering, done`; pieces `queued, rendering, qa, ready`) and an `eta_at`, every job `started_at`,
  `finished_at` and `eta_at`. ETAs are the median of the last 30 finished jobs of the same kind
  (renders per format); until there are 3, the blueprint's planning numbers. The app reads the
  `autopilot_progress` view. Batches of `PIECE_ALERT_MIN` (10) pieces or more also send "N more ready
  (x/total)" as pieces land, each piece once, at most every 5 minutes.
- Backtrace: every finished job is archived on Drive at `<Dan|DepthMe>/<date> <source>/_jobs/<job_id>/`
  (`jobs.archive_drive_id`): `result.json` (status, timings, cost) plus the transcript, the planner's
  files (slate, claude.json), the render bundle without video files (`job.json`, `render.sh`,
  `bundle.tar.gz`), the QA report or the voice's word timings. `remake.py --piece <id>` re-renders a
  piece from that archive without Claude; the planner uses `autopilot.py archived-bundle` to edit an
  old piece whose R2 bundle has expired.
- James Epale (brand `james`): his camera takes and screen recordings arrive in their own Drive inboxes
  (`DRIVE_INBOX_FOLDER_ID_JAMES_CAMERA`, `..._JAMES_SCREEN`) or from the app with `track`. The orchestrator
  pairs a camera with the screen recorded within 6 h (or with a matching name) by running his
  `james-intake/scripts/pair.py` on the VPS CPU (`sources.pair_id`, `sources.pair`, R2
  `sources/<camera>/pair.json`); the screen row becomes `paired`, the camera is transcribed and planned with
  `james-shorts`. No match -> both `unmatched` + an alert ("Needs pairing" in the app); a camera alone for 30 min
  (`PAIR_WAIT_S`) goes on camera-only. `sync_engine.sh` copies his skills, `Pipeline/` (code only) and style
  references from `JAMES_DIR` (default `~/Documents/James Workspace`). His kit tarball must be in R2 at
  `kit/james-kit-<v>.tar.gz` (built with his `make_kit.sh`).
- If R2's lifecycle already deleted a source's raw file or transcript, the next job for it waits while
  the orchestrator copies them back from Drive (the inbox file or the App uploads copy).
- State that is not in `schema.sql` (Drive page token, heartbeats) lives in table `autopilot_state`,
  created by the watcher/orchestrator.

### Lessons loop (library/lessons/README.md)

- Propose: WhatsApp `hermes lesson: <rule>` (or `hermes lesson james: <rule>`, any brand id from
  `deploy/brands.json`), the app's Rules screen (Profile -> Rules, or `/rules`), or automatically when the same
  swipe-up fix note shows up 3+ times for a brand (`LESSON_AUTO_MIN`). Decide: `approve <n>` / `reject <n>` on
  WhatsApp (allowed senders + chats only) or in the app.
- The wa-bridge reaches Postgres as `dan_app` (`DATABASE_URL` in docker-compose.yml, uses `APP_DB_PASSWORD`).
  `dan_app`: SELECT/INSERT/UPDATE on `lesson_proposals`, no DELETE; `dan_planner`: SELECT/UPDATE. On an existing
  database: apply `schema.sql`, then re-run `initdb/04-least-privilege.sh` (see its header).
- The orchestrator runs Claude with MODE=lesson, then `git add` + `git commit` + `git push` inside ENGINE_DIR
  (`/engine` = host `${ENGINE_DIR_HOST}`). That folder must be a git checkout of the engine repo whose remote
  accepts a push with the credentials git finds there (a deploy key with write access); otherwise the proposal
  is marked `failed` with the reason. Commit author: `GIT_AUTHOR_NAME` / `GIT_AUTHOR_EMAIL` (optional).
  `sync_engine.sh` must not overwrite `library/lessons/` once the server commits there.
- James' lessons go to `library/lessons/james/` in this repo for now (TODO `LESSONS_REPO_JAMES`: his own repo).

## Local test (no Google, no RunPod, no Claude)

```bash
pip install -r deploy/vps/orchestrator/requirements.txt
```

```bash
ADMIN_DATABASE_URL=postgresql://postgres:pw@localhost/postgres python3 deploy/vps/tests/e2e_mock.py
```

It makes a throw-away database, drops a fake video in a mock Drive folder and runs the watcher
and orchestrator with `MOCK_DRIVE_DIR`, `MOCK_RUNPOD=1`, `MOCK_CLAUDE=1`, `STORAGE_DIR` until the
source is `done` and every piece `ready` (including one QA retry each and a swipe-up fix). It also
checks the Drive copies (`MOCK_DRIVE_OUT_DIR`), the RunPod hard stop, purge and per-job cost, the
restore from Drive after R2's delete, the progress stamps and ETAs, the job archive on Drive and a
`remake`, the lifecycle rules (against moto's mock S3:
`pip install "moto[s3]"`) and the daily budget stop.
