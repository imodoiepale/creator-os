# UGC endpoint (`ugc_gen`)

A second RunPod **serverless** endpoint, separate from the render worker. It runs ComfyUI from the network volume
(the ngoma layout: `/runpod-volume/epalle/{ComfyUI,venv,workflow-api}`) and executes only the templates in
`WORKFLOWS` in `handler.py`. Built from ngoma `infra/runpod/handler.py`; differences: presigned R2 in/out instead of
base64, `{{placeholder}}` vars, the Fish voice muxed onto silent engines, an allowlist of template names.

| engine (app) | template | ngoma canvas |
|---|---|---|
| `h3` one image | `ugc-h3-talking` | MiniMax-H3-Simple-WF / IMG + Audio-To-Video |
| `wan22` one image | `ugc-wan22-i2v` | WAN 2.2 I2V |
| `headswap` one image | `ugc-klein-headswap` | Icekiub Klein edit (headswap) |
| `refmod` character | `ugc-refmod` | h3-refmods / dainamo-refmod-generate |
| `lora` character | `ugc-wan-t2v-lora` | WAN T2V + character LoRA |

## Set up (once; each step that starts a GPU needs the owner's OK)
1. Export each canvas as **API JSON**, replace the per-job values with `{{image}}`, `{{audio}}`, `{{prompt}}`,
   `{{script}}`, `{{lora}}`, `{{width}}`, `{{height}}`, `{{seed}}`, and copy it to
   `/runpod-volume/epalle/workflow-api/<template>.json` on the volume.
2. `docker build -t <you>/creator-os-ugc:1 deploy/runpod/ugc && docker push <you>/creator-os-ugc:1`
3. RunPod console: new serverless endpoint from that image, attach the same network volume, GPU 48 GB+, max workers 1-2.
4. `RUNPOD_UGC_ENDPOINT_ID=<id>` in `deploy/.env`. Without it `ugc_gen` jobs stop after the script and voice and wait.
5. Smoke test without spending on a graph: send `{"input": {"workflow_name": "ugc-h3-talking", "dry_run": true}}`.

Self-check (no GPU): `SELF_CHECK=1 python handler.py`.

Training pods (`lora_train`) are not this endpoint: see `deploy/vps/orchestrator/characters.py` (image
`LORA_POD_IMAGE`, default `ostris/aitoolkit`, GPU `LORA_GPU_TYPE`, `$LORA_GPU_USD_H`, `RUNPOD_VOLUME_ID`).
