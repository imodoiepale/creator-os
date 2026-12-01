---
name: runpod-render
description: The Dan Autopilot GPU render farm on RunPod serverless RTX 5090 workers - the worker image (deploy/runpod/Dockerfile), the handler that runs one render bundle from R2, the DAN_VENC encoder switch (tools/venc.py, libx264 on the Mac, h264_nvenc on the 5090), the built-in transcribe job, the benchmark, endpoint settings (5090 only, active 0, max 10 workers, idle timeout 5 s, FlashBoot, no network volume), the zero-idle cost rules, the kill switch (rp.py stop/start) and the daily cost readout (rp.py cost --day), the DepthMe pieces (HyperFrames templates rendered on the worker, the built-in tts job with DepthMe's ElevenLabs voice and word timings), submitting a bundle by hand, reading results and costs. Use whenever someone asks to build or push the worker image, create or tune the RunPod endpoint, run or debug a render bundle on the GPU, run the 5090 benchmark, read a job's result or log, make an encode GPU-aware, test a bundle locally with handler.py --local, render a DepthMe template or voice on the GPU, asks what rendering costs, wants to stop all GPU spend now, or asks why RunPod billed idle time, even if RunPod is not named. Writing the bundles themselves is the recipes' job (dan-shorts-chop etc.); queueing them is dan-autopilot's.
---

# RunPod render (lane B)

The VPS plans and writes bundles; this lane runs them. Contract: `deploy/CONTRACTS.md` ("Render bundle",
"Encoder switch"). Commands and settings in full: `deploy/runpod/README.md`. Never write in `edits/` or `vendor/`.

## Pieces

- `tools/venc.py` - `DAN_VENC` switch. `x264(<today's libx264 args>)` returns them unchanged on libx264 and maps
  them to NVENC on `h264_nvenc`; `venc_args("final"|"master"|"inter"|"draft", fps)` for new code;
  shell: `$(python3 "$DAN_TOOLS/venc.py" args final --fps 30)`. Shorts finals keep high@4.2, maxrate 14M, bufsize 28M.
- `deploy/runpod/handler.py` - one job: R2 inputs + `bundle_key` (default `bundles/<job_id>.tar.gz`, null = none) ->
  `bash <entry>` with the job env and `timeout_s` -> outputs to R2 ->
  `{"job_id","ok","outputs","seconds","log_tail","timing","stages","qa"}`. `ok:false` = infra failure only;
  QA failure = `ok:true` + `qa.pass:false`.
  `kind: tts` without `entry` = DepthMe's ElevenLabs voice (`with-timestamps`) -> voice.wav + words.json
  `[{"w","s","e"}]`; `ELEVENLABS_API_KEY`/`DEPTHME_VOICE_ID` from the job env or (better) the endpoint secret;
  `TTS_MOCK=1` locally. A DepthMe video = the tts job, then a render bundle carrying the template folder + vars.json +
  render.sh (`npx --yes hyperframes@0.9.72 render ... --variables-file`, `--gpu` on NVENC, then the venc final):
  `deploy/runpod/sample/depthme/`, README "DepthMe". `/assets/depthme` = the templates' `_assets` (fonts, art, music/).
  Matting (BiRefNet, `matte_tools`): `handler.ensure_model("birefnet")` fetches `birefnet-portrait.onnx` (928 MB,
  sha256 `1ba1c8ff…`) once onto the network volume from the BiRefNet v1 release (rembg mirror as fallback), verified,
  atomic rename, lock file with heartbeat for parallel workers; triggered by `job["needs"]: ["birefnet"]` or by the
  bundle's scripts naming matte_tools/birefnet, then linked as `models/birefnet-portrait.onnx` in the job folder.
  Assets: network volume `08x2ind38y` (`upload_library.sh`); **Storyblocks clips and B-roll are not on it**: bundles
  carry the clips they use as job inputs.
  `kind: transcribe` without `entry` = faster-whisper (`WHISPER_MODEL`,
  default large-v3) -> transcript.json as `[{"s","e","t","w":[[s,e,word,p]]}]`, the shape the recipes read.
- `deploy/runpod/Dockerfile` - CUDA 12.8 + cuDNN 9, ffmpeg n8.1.3 (NVENC), Python 3.11.18, Node 22 + HyperFrames
  0.9.70, engine at `/opt/dan-engine`, assets at `/assets`; Mac paths the tools hard-code exist as links.
- `deploy/runpod/bench.sh` + `rp.py bench` - the speed table; `rp.py` also pushes/submits/polls by hand.

## Order of work

1. **Any change to an encode in `tools/`**: wrap the libx264 args in `x264(...)` (Python: `*x264("-c:v", "libx264", ...)`,
   tuples `(*x264(...),)`, the Short's delivered file `short_final=True`; shell: the `VENC=(...)` array pattern in
   `tools/recut_short.sh`). Copy the untouched file to `deploy/runpod/tests/venc_baseline/` first, then
   `python3 deploy/runpod/tests/test_venc.py` must print PASS (Mac commands byte-identical).
2. **Test a bundle locally before the GPU**: `python3 deploy/runpod/handler.py --local <job.json> --root <dir>`
   (`<dir>` mirrors the bucket; libx264 forced). The result JSON is on stdout, the log on stderr.
3. **Build/push the image** (Docker on x86_64, e.g. the VPS): `bash deploy/runpod/stage_assets.sh`, then
   `docker buildx build --platform linux/amd64 -f deploy/runpod/Dockerfile -t <user>/dan-worker:<ver> --push .`
   from the repo root. Bump the tag every build and update the endpoint's image; FlashBoot caches per tag.
4. **Endpoint** (CONTRACTS "Storage and cost rules": never pay for idle): 32 GB RTX 5090 only, CUDA 12.8+,
   **active (min) workers 0, max 10, idle timeout 5 s**, FlashBoot on, 3900 s backstop timeout (each request also
   sends its own), container disk 80 GB, R2 keys as RunPod secrets. **No network volume** (it bills monthly while
   idle): every asset bundles use is baked into `/assets` by `stage_assets.sh` + the Dockerfile; anything else
   (Dan's own B-roll, new Storyblocks clips) travels as job `inputs`. `rp.py configure` applies these settings
   through the RunPod REST v2 API (`PATCH https://api.runpod.io/v2/serverless/{id}`; v1 `rest.runpod.io` was
   retired 2026-11-15) and `rp.py settings` warns about an active worker or an attached volume.
   Trade-off of 5 s: a job arriving later pays a FlashBoot cold start instead of every batch paying minutes of idle.
5. **Submit by hand**: keys in `deploy/.env` (the user types them; never ask in chat), then
   `python3 deploy/runpod/rp.py push <bundle_dir> <job.json>` and `rp.py submit <job.json> --wait`, or
   `rp.py sample` / `rp.py bench <source.mp4>`. `rp.py health` shows workers and queue.
6. **Read results**: `ok` false means entry exit != 0, timeout (124) or a missing output; read `error` and
   `log_tail` (last 4000 chars), and `stages` for where time went. The piece's QA verdict is in `qa.json`.

## Rules

- `DAN_VENC` unset must never change a Mac command. No `-hwaccel cuda` or NVENC flags outside `venc.py`/`bench.sh`.
- Bundles reference `/assets/...` and `$DAN_TOOLS`, never `/Users/...` (lane A's `relocate.py check` enforces it).
- Never print or log R2/RunPod keys; the handler strips them from the entry's env.
- Nothing posts from here: outputs land in R2 `pieces/<id>/`, the swipe app decides.

## Costs, readout and kill switch

- **Billed:** worker run time per second, from start to stop: cold start + every job + the 5 s idle timeout.
  Serverless 5090 list price $1.89/h = about $0.000525/s (Nov 2026; `GPU_PRICE_PER_S` in `deploy/.env`).
- **Not billed:** the endpoint itself with 0 active workers and an empty queue, the image, queue waiting. No volume.
- Example: 30 Shorts at ~90 s on 10 workers = 2,700 s work + ~300 s cold starts + 50 s idle = about $1.60 per batch.
- `rp.py cost --day [--date YYYY-MM-DD]`: (executionTime + delayTime) x price from
  `GET /v2/serverless/{id}/metrics/requests` (an upper bound), next to RunPod's billed amount from
  `GET /v2/billing/serverless?serverlessId=..&bucketSize=day` (API key needs `billing:read`). No API lists past jobs.
- `rp.py stop` = kill switch (`workers.max` 0 + `POST https://api.runpod.ai/v2/{id}/purge-queue`, max 2 per 10 s);
  `rp.py start` restores the saved max. Keys only from `deploy/.env`, never printed.
- The handler returns each job's own `seconds` (+ `cost_usd_est` when `GPU_PRICE_PER_S` is set) and kills the
  entry's whole process group when it ends, so no leftover process keeps a worker busy.
- The automatic hard stop (0 queued + 0 running for 30 s -> max 0) and the daily budget are lane C's orchestrator.

## Pitfalls

- BtbN prunes old ffmpeg autobuilds: if the build 404s on ffmpeg, take a newer `autobuild-*` URL + sha256.
- matte_tools.py runs BiRefNet on CPU (`CPUExecutionProvider`): matting is the slow stage even on a 5090 until that
  line changes (owner: whoever owns `tools/cinematic` logic, not the encoder lane).
- `-level:v 4.2` is only for 1080x1920 Shorts; 4K masters use `args master` (no level cap) or NVENC refuses.
- macOS bash 3.2: empty arrays under `set -u` need `${A[@]+"${A[@]}"}`.
