# Dan Autopilot GPU worker (RunPod serverless, RTX 5090)

The VPS writes a render bundle (`deploy/CONTRACTS.md` "Render bundle"); a RunPod worker downloads it from R2,
runs it with `DAN_VENC=h264_nvenc`, uploads the outputs and returns the result. Up to 10 workers run at once.

| file | what it is |
|---|---|
| `Dockerfile` (+ `Dockerfile.dockerignore`) | the worker image: CUDA 12.8 + cuDNN 9, ffmpeg n8.1.3 with NVENC, Python 3.11.18, faster-whisper large-v3, onnxruntime-gpu, torch 2.11.0+cu128, Node 22 + HyperFrames 0.9.70 + headless Chrome, `tools/`, `vendor/ai-video-editor`, `/assets` |
| `handler.py` | the RunPod handler; `--local job.json --root <dir>` runs a job on this Mac with libx264 |
| `bench.sh` | the speed table: one Short + one 4K encode, seconds per stage (and VMAF on the GPU) |
| `rp.py` | hand-test client: push a bundle, submit, wait, run the bench on the endpoint |
| `stage_assets.sh` | copies the BiRefNet matte model into `build-assets/` before a build |
| `sample/` | a tiny bundle (10 s clip + one `.ass` caption) and a transcribe job |
| `tests/test_venc.py` | proves the encoder switch leaves every Mac command byte-identical |
| `../../tools/venc.py` | the `DAN_VENC` encoder switch used by every encode in `tools/` |

---

## First step: the 5090 benchmark

Nothing here has run on a 5090 yet (no RunPod key on this Mac). Do these in order, then paste the table
`rp.py bench` prints into the blueprint's speed table.

### 1. Put the keys in `deploy/.env` (in your own terminal, never in a chat)

```
RUNPOD_API_KEY=...          # runpod.io > Settings > API Keys (read/write)
RUNPOD_ENDPOINT_ID=...      # filled in after step 3
R2_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...        # R2 > Manage API tokens: Object Read & Write on the bucket
R2_SECRET_ACCESS_KEY=...
R2_BUCKET=...
```
Same names the VPS orchestrator uses.

### 2. Build and push the image

Docker is not installed on this Mac. Build where Docker runs on x86_64 (the Hostinger VPS is the fastest; an
Apple-silicon Mac with Docker Desktop or OrbStack also works through emulation, about 3x slower). From the repo root:

```bash
bash deploy/runpod/stage_assets.sh
```
```bash
docker login            # Docker Hub (or ghcr.io) account that RunPod will pull from
```
```bash
docker buildx build --platform linux/amd64 -f deploy/runpod/Dockerfile -t <dockerhub-user>/dan-worker:0.1.0 --push .
```

The build context is filtered by `Dockerfile.dockerignore` (about 2.9 GB: code, the `library/` folders bundles use,
the matte model, the HUB subset). The image is about 20 GB (CUDA + torch + five whisper models + Chrome + assets). If the ffmpeg URL 404s,
BtbN pruned that autobuild: put a newer `autobuild-...` URL and its sha256 (from the GitHub release page) into the
two `FFMPEG_*` args. Leave torch out with `--build-arg WITH_TORCH=0` (nothing in `tools/` imports it today; saves 3 GB).
If the VPS builds it: copy the repo there first (`deploy/vps/sync_engine.sh`) and run the same commands.

### 3. Create the endpoint (runpod.io > Serverless > New Endpoint > Import from Docker registry)

| setting | value |
|---|---|
| Container image | `<dockerhub-user>/dan-worker:0.1.0` (private registry: add credentials under Settings > Container Registry Auth) |
| GPU | **32 GB, RTX 5090 only** (untick every other GPU type) |
| CUDA versions | 12.8 and newer only (Blackwell needs it; older hosts fail NVENC init) |
| Max workers | 10 |
| Active (min) workers | **0**: an active worker bills around the clock, jobs or not |
| Idle timeout | **5 s**: the job loop queues a whole batch at once, so a worker goes straight from job to job and only the last 5 s after the queue empties are billed. Trade-off: a job that arrives after those 5 s pays a cold start (FlashBoot keeps that to seconds) instead of every batch paying 60 s x 10 workers of idle |
| FlashBoot | on |
| Execution timeout | 3900 s backstop; each request also sends its own (`policy.executionTimeout` = job `timeout_s` + 300 s, so the handler reports its own timeout first) |
| Container disk | 80 GB (4K sources + intermediates live in `/tmp/dan-jobs`) |
| GPUs per worker | 1 |
| Environment variables | `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID = {{ RUNPOD_SECRET_r2_access_key_id }}`, `R2_SECRET_ACCESS_KEY = {{ RUNPOD_SECRET_r2_secret_access_key }}`, `ELEVENLABS_API_KEY = {{ RUNPOD_SECRET_elevenlabs_api_key }}`, `DEPTHME_VOICE_ID`, `GPU_PRICE_PER_S` (create the secrets under Settings > Secrets) |
| Network volume | `08x2ind38y` (EUR-IS-1, 20 GB) mounted at `/runpod-volume`: it pins the endpoint to EUR-IS-1 (pick 5090s there) and bills about $0.07/GB-month (~$1.40/month) whether or not workers run; see "Assets" |

Copy the endpoint id into `RUNPOD_ENDPOINT_ID` in `deploy/.env`, then let the script set (and later re-check) the
zero-idle settings through RunPod's REST v2 API:
```bash
python3 deploy/runpod/rp.py configure
```
It prints the settings and warns if an active worker or a network volume is attached.

### 4. Run the benchmark on a real Dan source

```bash
python3 -m pip install --user boto3==1.44.7
```
```bash
python3 deploy/runpod/rp.py bench "<a real 4K Dan source, at least 60 s>.mp4" --seconds 60
```
It uploads the source to `bench/<id>/` in R2, runs `bench.sh` on one 5090 and prints:

```
| stage (h264_nvenc, NVIDIA GeForce RTX 5090) | seconds | x realtime |
| short_prep | ... | short_final | ... | short_thumb | ... | long_4k_encode | ... | transcribe | ... | short_final_x264 | ... |
VMAF short.mp4=..   VMAF short_x264.mp4=..
```
The first run includes the cold start (image pull, a few minutes once). Run it twice and keep the second.
If NVENC's VMAF is more than about 1 point under x264's, lower `DAN_NVENC_CQ_OFFSET` (default -1) by one in the
job env and rerun; if it is higher, raise it to save bits.

This Mac (Apple M1 Pro, libx264, 8 s of video): short_prep 3.1 s, short_final 8.7 s, long_4k_encode 27.4 s
(0.3x realtime), transcribe (whisper small, CPU) 6.5 s. Reproduce: `BENCH_SECONDS=8 bash deploy/runpod/bench.sh <clip>`.

Then a full bundle smoke test: `SAMPLE_SOURCE=<any 9:16 clip> python3 deploy/runpod/rp.py sample`.

---

## Assets: the network volume (+ what the image bakes)

The shared assets live on the RunPod network volume `08x2ind38y` (EUR-IS-1, 20 GB), mounted on every worker at
`/runpod-volume`; `upload_library.sh` syncs it from the Mac (only changed files go up). At start `handler.py` links
`/runpod-volume/assets/*` into `/assets` (merging into folders the image already has). On the volume, mirroring
`library/`: fonts, sfx_dan, sound, graphics, dan-text, styles, vfx, thumbnails, models; `edits/lumpi-river/{mg/tex,
mg/chaos/tex, sfx_paths.json}`, `hub/` (DAN SOUNDTRAX, DAN SFX, VIRAL SFX PACK, ALL BROLLS, the small DAN ESSENTIALS
files), `home-models/` (yunet). The image can still bake the same folders (`stage_assets.sh` + Dockerfile).

**The BiRefNet matte model fetches itself.** `models/birefnet-portrait.onnx` (928 MB) cannot be pushed through
RunPod's S3 API (multipart: SignatureDoesNotMatch; single PUT: 524), so `upload_library.sh` skips it and the worker
fetches it: before any job that needs matting (`job["needs"]` contains `"birefnet"`, or the bundle's .py/.sh files
mention `birefnet` / `matte_tools` / `biref_alphas`), `handler.ensure_model("birefnet")`
- checks `/runpod-volume/assets/models/birefnet-portrait.onnx`: size always; the full sha256 only when the file
  changed since its last verification (a `.birefnet-portrait.onnx.verified` marker holds size + mtime + hash, so a
  warm volume costs one stat per job);
- if missing, the wrong size or the wrong hash: takes a lock (an exclusive-create lock file with a heartbeat: `flock`
  does not reach other machines on a network volume; a lock untouched for 10 min is broken), downloads to a temp file
  on the volume, verifies size 972,666,916 bytes and sha256 `1ba1c8ff…6668f99`, fsyncs and renames it into place
  (atomic: other workers see the old file or the new one, never half). Parallel workers wait for the one downloading.
- Source: the BiRefNet author's release asset
  `https://github.com/ZhengPeng7/BiRefNet/releases/download/v1/BiRefNet-portrait-epoch_150.onnx`, byte-identical to
  the engine's copy; rembg's release (`danielgatis/rembg` v0.0.0) is the fallback mirror. `DAN_MODEL_URLS` overrides.
- then links it as `models/birefnet-portrait.onnx` in the job folder (and its `work/`), where `matte_tools.py` opens
  it. A bad source never replaces a good file; a failed fetch fails the job with the reason (infra failure, re-sent).
Without a volume (or on the Mac) an existing copy is used instead: `/assets/models` or `deploy/runpod/build-assets/models`.

**Storyblocks clips and B-roll stay off the volume.** `library/storyblocks`, `library/broll`, `DAN BROLL (Drive)` and
`reference_*` are not uploaded: a bundle carries the clips it uses as job `inputs` (R2, e.g. the kept `storyblocks/`
prefix), so the volume holds only what every job may need and the worker downloads a piece's clips with that piece.

---

## Local runs (this Mac, libx264)

```bash
python3 deploy/runpod/tests/test_venc.py
```
```bash
bash deploy/runpod/sample/make_sample.sh /tmp/r2 "<a 9:16 clip>.mp4"
```
```bash
python3 deploy/runpod/handler.py --local deploy/runpod/sample/job.json --root /tmp/r2
```
`--root` stands in for the R2 bucket (`sources/...`, `bundles/<job_id>.tar.gz` or an unpacked `bundles/<job_id>/`,
outputs land at `pieces/...`). The progress log goes to stderr, the result JSON to stdout. `DAN_VENC` is forced to
libx264 unless `--keep-venc`. The transcribe job needs faster-whisper, so run it with the editor's venv:
`DAN_WHISPER_MODEL=medium ~/.ai-video-editor/venv/bin/python deploy/runpod/handler.py --local deploy/runpod/sample/job_transcribe.json --root /tmp/r2`.

## What a job sees

`entry` runs with bash in the job folder (bundle unpacked there, inputs at their `path`). Env:
`DAN_VENC` (h264_nvenc on the worker), `DAN_ENGINE=/opt/dan-engine`, `DAN_TOOLS=/opt/dan-engine/tools`,
`DAN_ASSETS=/assets`, `DAN_JOB_ID`, `DAN_PIECE_ID`, `DAN_SOURCE_ID`, `DAN_JOB_DIR`, plus the job's `env`. R2 and
RunPod secrets are removed. Encodes: `$(python3 "$DAN_TOOLS/venc.py" args final --fps 30)` (Shorts),
`args master` (long-form), `args inter`, `args draft`; or call engine tools, which already follow `DAN_VENC`.
A line `::stage <name>` starts a timed stage. Mac paths the engine hard-codes (`/Users/aktorking/.local/bin/ffmpeg`,
the repo, the HUB, the editor venv) exist in the image as links.

Request: `{"input": <job.json> + {"bundle_key": "bundles/<job_id>.tar.gz" | null}}` (lane C's orchestrator).
`bundle_key: null` means no bundle (transcribe); without the key the contract path `bundles/<job_id>.tar.gz` is used.
Bundle tars have their files at the archive root (lane A's `make_bundle.py`, `rp.py push`).

Result (contract keys + extras): `{"job_id", "ok", "outputs": [{"path","r2_key","bytes"}], "seconds", "cost_usd_est"?, "log_tail",
"kind", "timing": {"download","run","upload"}, "stages": [{"name","seconds"}], "qa"?, "error"?}`. `ok` is false
only for infra failures: the entry exits non-zero, times out (exit 124) or an output is missing (the orchestrator
re-sends those). `qa` is the parsed `qa.json` output; a QA failure is `ok: true` + `qa.pass: false` (back to Claude).
`seconds` is the job's own wall time on the worker (download + run + upload); with `GPU_PRICE_PER_S` in the
endpoint env the result also carries `cost_usd_est`. After the entry exits (or times out) the handler kills its whole
process group and returns, so nothing it started in the background keeps the worker busy (tested: a bundle that
left two `sleep 120` children behind returned in under a second, nothing left running).
`kind: "transcribe"` with no `entry` is built in: faster-whisper `WHISPER_MODEL` (default large-v3, float16 on the
GPU), word timestamps, written as the list the recipes read: `[{"s", "e", "t", "w": [[start, end, word, prob], ...]}]`.
The image bakes large-v3, medium, small.en, base.en and tiny (the names the engine loads) into `HF_HOME=/models/hf`.

## DepthMe: templates and voice (CONTRACTS "DepthMe 10-a-day")

The image has Node 22, HyperFrames 0.9.72 (the version the templates pin; global install + warmed npx cache) with
its headless Chrome, and `/assets/depthme/` = `.claude/skills/depthme-daily-10/templates/_assets/` (Outfit,
JetBrains Mono, the serif italic stand-in until Instrument Serif's file is added, the guide art, and `music/` once
licensed beds are put there; its fonts are also installed for fontconfig). A video piece is two jobs:

1. **`tts`** (built in, no bundle): `job["tts"] = {"text": "..." | "text_path": "in/script.txt", "voice_id"?, "model"?
   (default eleven_multilingual_v2), "settings"?}` -> `POST https://api.elevenlabs.io/v1/text-to-speech/{voice}/with-timestamps`
   -> the first `.wav` output (48 kHz mono) + the first `.json` output: `[{"w","s","e"}]` word timings from the
   character alignment (the templates' `words` variable). Voice and key: `DEPTHME_VOICE_ID` / `ELEVENLABS_API_KEY`
   from the job env, else the endpoint env (prefer the endpoint secret: a job env travels inside the RunPod request).
   The key is never logged and is stripped from render entries. DepthMe's chosen voice only, never a user's clone.
   `TTS_MOCK=1` (env) = a deterministic stand-in voice for local tests (one soft tone per word, real timings).
2. **render**: the bundle carries the template folder + base `vars.json` + `render.sh` and takes the tts outputs as
   `inputs` (`in/voice.wav`, `in/words.json`). `render.sh` fills `voice`, `words`, `ctaAt` (after the last word),
   sets every `data-duration` to the film length, runs `npx --yes hyperframes@0.9.72 render <tpl> --variables-file
   vars.json --quality delivery` (`--gpu` when `DAN_VENC=h264_nvenc`), then the Shorts final encode from `venc.py`
   (high@4.2, 14M cap), `out/thumb.jpg` at 0.5 s and `out/qa.json` (`pass`/`ok`). `MUSIC=<file>` picks a bed from
   `/assets/depthme/music/`. Worked example: `sample/depthme/` (dm-hook-captions).

The templates load GSAP from jsDelivr at render time (workers have internet; bake it into the template if that
ever has to change).

Local test (this Mac, libx264, mock voice):
```bash
bash deploy/runpod/sample/depthme/make_dm_sample.sh /tmp/r2dm
```
```bash
TTS_MOCK=1 python3 deploy/runpod/handler.py --local deploy/runpod/sample/depthme/job_tts.json --root /tmp/r2dm
```
```bash
python3 deploy/runpod/handler.py --local deploy/runpod/sample/depthme/job_render.json --root /tmp/r2dm
```

## Encoder switch

`DAN_VENC` unset or `libx264`: every encode in `tools/` is byte-for-byte what it was (31 Python encodes and
`recut_short.sh`; `tests/test_venc.py` checks the source ASTs against `tests/venc_baseline/` and the shell argv).
`DAN_VENC=h264_nvenc`: `-c:v h264_nvenc -preset p5 -tune hq -rc vbr -cq <crf-1> -b:v 0 -spatial-aq 1
-temporal-aq 1 -rc-lookahead 20 -profile:v high`, pix_fmt kept; Shorts finals add `-level:v 4.2 -maxrate 14M
-bufsize 28M`. `python3 tools/venc.py args final` prints the Shorts final args for shell scripts.

## Costs and the kill switch

**Billed:** worker time only, per second, from the moment a worker starts until it stops: the cold start (image
already cached by FlashBoot: seconds; first pull after a new tag: minutes), every job's run, and the 5 s idle
timeout after the last job. Listed price for the serverless 32 GB 5090: $1.89/h = about $0.000525/s (runpod.io,
Nov 2026; set `GPU_PRICE_PER_S` in `deploy/.env` if it changes).
**Not billed:** an endpoint with 0 active workers and nothing queued (it costs nothing to exist), the image in the
registry, time a job waits in the queue before a worker starts. The one fixed cost is the 20 GB network volume
(about $1.40/month).

Example batch with these settings (30 Shorts from one source, 10 workers, about 90 s each, the benchmark replaces
this guess): 30 x 90 s = 2,700 s of work + 10 cold starts x ~30 s + 10 x 5 s idle = about 3,050 s = **about $1.60**
(about $0.05 a piece). With the old 60 s idle timeout the same batch paid 10 x 60 s more (+$0.30), and an active
worker would add $45 a day. A 20 min source's transcribe job (large-v3, float16) is about 1-2 min: about $0.05.

**Readout and controls** (`deploy/runpod/rp.py`, keys from `deploy/.env` only, never printed; RunPod REST v2):
```bash
python3 deploy/runpod/rp.py cost --day
```
Today's jobs (UTC): executionTime + delayTime x `GPU_PRICE_PER_S` from the endpoint's request metrics (an upper
bound: delayTime includes queue waiting), next to the amount RunPod actually billed (needs the API key's
`billing:read` scope; lags an hour or so). `--date 2026-11-20` for another day. RunPod has no API to list past jobs,
so per-job cost comes from each job's `/status` (`executionTime`, `delayTime`, ms) or the handler's `seconds`.
```bash
python3 deploy/runpod/rp.py stop
```
Kill switch: max workers 0 (RunPod stops every worker, nothing new starts) and purge the queue.
```bash
python3 deploy/runpod/rp.py start
```
Restores the max workers `stop` saved (else `RUNPOD_MAX_WORKERS` or 10). The job loop's automatic hard stop and
daily budget (`RUNPOD_DAILY_BUDGET_USD`) live in the VPS orchestrator (lane C).

R2: egress free, storage $0.015/GB-month, kept inside the free tier by the lifecycle rules in CONTRACTS.

## Known limits (follow-ups outside this lane)

- `tools/cinematic/matte_tools.py` runs BiRefNet with `CPUExecutionProvider` (about 30 s per key frame). The image
  ships onnxruntime-gpu, so switching that line to `["CUDAExecutionProvider", "CPUExecutionProvider"]` would move
  matting to the 5090. It is not an encoder line, so it was left alone. onnxruntime-gpu 1.30 on sm_120 is untested.
- Lane A's bundle `ffmpeg_shim.sh` maps `-crf N` to `-cq N+1`; `tools/venc.py` uses `N-1` (`DAN_NVENC_CQ_OFFSET`).
  Settle on one after the VMAF numbers.
- The image was linted, not built (no Docker here). The first build is the real test.
- `rp.py` was tested against a local mock of the RunPod v2 API (request shapes from the docs), not a live account.
