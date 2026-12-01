# syntax=docker/dockerfile:1.7
# Dan Autopilot GPU worker for RunPod serverless (RTX 5090, Blackwell sm_120 -> CUDA 12.8).
# Build from the REPO ROOT (the context is filtered by Dockerfile.dockerignore next to this file):
#   docker buildx build --platform linux/amd64 -f deploy/runpod/Dockerfile -t <registry>/dan-worker:0.1.0 --push .
# Every version below is pinned. To bump one, change its ARG (and its sha256 where there is one).

ARG CUDA_IMAGE=nvidia/cuda:12.8.1-cudnn-runtime-ubuntu22.04
FROM ghcr.io/astral-sh/uv:0.13.9 AS uv
FROM ${CUDA_IMAGE}

ARG PYTHON_VERSION=3.11.18
# BtbN static GPL build: NVENC/NVDEC (ffnvcodec), libass, zimg (zscale), libvmaf, x264. Autobuilds are
# pruned after a while: if this URL 404s, take a newer autobuild tag + its sha256 from the releases page.
ARG FFMPEG_URL=https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-11-19-12-39/ffmpeg-n8.1.3-36-ge22a4510c9-linux64-gpl-8.1.tar.xz
ARG FFMPEG_SHA256=f35327acf7cc44f2ef606101c1321d949ae2bcc88fd02b160c09386d5ba53acf
ARG NODE_VERSION=22.23.5
ARG NODE_SHA256=cdeb8670a0c81f51b4dc4ac61919f9b1ad917b304bf8221eb939570663d240f8
# HyperFrames: the version the DepthMe templates pin (templates/*/package.json)
ARG HYPERFRAMES_VERSION=0.9.72
ARG TORCH_VERSION=2.11.0+cu128
ARG WITH_TORCH=1
# faster-whisper models the engine loads by name (repo@revision), baked into the HF cache
ARG WHISPER_MODELS="large-v3@edaa852ec7e145841d8ffdb056a99866b5f0a478 medium@08e178d48790749d25932bbc082711ddcfdfbc4f small.en@d1d751a5f8271d482d14ca55d9e2deeebbae577f base.en@3d3d5dee26484f91867d81cb899cfcf72b96be6c tiny@d90ca5fe260221311c53c58e660288d3deb8d356"

ENV DEBIAN_FRONTEND=noninteractive \
    LANG=C.UTF-8 \
    PYTHONUNBUFFERED=1 \
    UV_PYTHON_INSTALL_DIR=/opt/python \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    VIRTUAL_ENV=/opt/venv \
    PATH=/opt/venv/bin:/opt/node/bin:/usr/local/bin:/usr/local/sbin:/usr/sbin:/usr/bin:/sbin:/bin \
    NVIDIA_DRIVER_CAPABILITIES=compute,video,utility \
    DAN_ENGINE=/opt/dan-engine \
    DAN_TOOLS=/opt/dan-engine/tools \
    DAN_ASSETS=/assets \
    DAN_VENC=h264_nvenc \
    DAN_WORK=/tmp/dan-jobs \
    HF_HOME=/models/hf \
    HYPERFRAMES_FFMPEG_PATH=/usr/local/bin/ffmpeg \
    HYPERFRAMES_NO_TELEMETRY=1 \
    HYPERFRAMES_SKIP_SKILLS=1 \
    HF_HUB_DISABLE_TELEMETRY=1

# System libraries: zsh (tools/bin/ffprobe wrapper), fontconfig for libass, the usual chrome-headless-shell deps for HyperFrames.
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl xz-utils bash zsh tar git fontconfig fonts-liberation fonts-dejavu-core \
      libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 \
      libxfixes3 libxrandr2 libgbm1 libpango-1.0-0 libcairo2 libasound2 libxshmfence1 libx11-xcb1 libxss1 \
      libgl1 libglib2.0-0 libgomp1 \
 && rm -rf /var/lib/apt/lists/*

# ffmpeg + ffprobe (static, NVENC capable)
RUN curl -fsSL "$FFMPEG_URL" -o /tmp/ff.tar.xz \
 && echo "$FFMPEG_SHA256  /tmp/ff.tar.xz" | sha256sum -c - \
 && tar -xJf /tmp/ff.tar.xz -C /tmp \
 && install -m 0755 /tmp/ffmpeg-*/bin/ffmpeg /tmp/ffmpeg-*/bin/ffprobe /usr/local/bin/ \
 && rm -rf /tmp/ff.tar.xz /tmp/ffmpeg-* \
 && ffmpeg -hide_banner -encoders | grep -q h264_nvenc \
 && for f in ass subtitles zscale libvmaf scale_cuda; do ffmpeg -hide_banner -filters | grep -qw "$f" || { echo "ffmpeg lacks $f"; exit 1; }; done

# Node 22 + HyperFrames CLI + its pinned headless Chrome
RUN curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz" -o /tmp/node.tar.xz \
 && echo "$NODE_SHA256  /tmp/node.tar.xz" | sha256sum -c - \
 && mkdir -p /opt/node && tar -xJf /tmp/node.tar.xz -C /opt/node --strip-components=1 && rm /tmp/node.tar.xz \
 && npm install -g --no-fund --no-audit "hyperframes@${HYPERFRAMES_VERSION}" \
 && hyperframes browser ensure \
 && hyperframes --help >/dev/null \
 && cd /tmp && npx --yes "hyperframes@${HYPERFRAMES_VERSION}" --help >/dev/null   # warm npx's cache: bundles run `npx --yes hyperframes@<pin> render`

# Python 3.11 (python-build-standalone via uv) + the editor's locked deps + GPU extras
COPY --from=uv /uv /uvx /usr/local/bin/
COPY vendor/ai-video-editor/plugins/ai-editor/requirements/requirements.lock /tmp/requirements.lock
COPY deploy/runpod/requirements-gpu.txt /tmp/requirements-gpu.txt
RUN uv python install "$PYTHON_VERSION" \
 && uv venv /opt/venv --python "$PYTHON_VERSION" \
 && ln -sf /opt/venv/bin/python /usr/local/bin/python3 && ln -sf /opt/venv/bin/python /usr/local/bin/python \
 && uv pip install --no-cache --require-hashes --no-deps -r /tmp/requirements.lock \
 && uv pip uninstall onnxruntime \
 && uv pip install --no-cache -r /tmp/requirements-gpu.txt \
 && if [ "$WITH_TORCH" = "1" ]; then uv pip install --no-cache --index-url https://download.pytorch.org/whl/cu128 "torch==${TORCH_VERSION}"; fi \
 && python -c "import faster_whisper, ctranslate2, onnxruntime, cv2, numpy, runpod, boto3; print('py ok', onnxruntime.get_available_providers())"

# Whisper models baked in (no download at cold start); WhisperModel("large-v3") etc. find them in $HF_HOME
RUN for m in $WHISPER_MODELS; do python -c "import sys; from huggingface_hub import snapshot_download as s; n, r = sys.argv[1].split('@'); p = s('Systran/faster-whisper-' + n, revision=r); import pathlib; ref = pathlib.Path(p).parents[1] / 'refs' / 'main'; ref.parent.mkdir(parents=True, exist_ok=True); ref.write_text(r); print(p)" "$m"; done \
 && HF_HUB_OFFLINE=1 python -c "from faster_whisper import WhisperModel; WhisperModel('small', device='cpu', compute_type='int8'); print('whisper cache ok')"
ENV HF_HUB_OFFLINE=1

# Shared assets at /assets, mirroring library/. EVERYTHING bundles use is baked in: no network volume (CONTRACTS
# "Storage and cost rules": a volume bills every month even while no worker runs). Bundles carry anything else
# they need (Dan's own B-roll clips, new Storyblocks clips) as job inputs from R2.
COPY library/fonts      /assets/fonts
COPY library/sfx_dan    /assets/sfx_dan
COPY library/sound      /assets/sound
COPY library/graphics   /assets/graphics
COPY library/dan-text   /assets/dan-text
COPY library/styles     /assets/styles
COPY library/vfx        /assets/vfx
COPY library/thumbnails /assets/thumbnails
COPY library/models     /assets/models
COPY library/storyblocks /assets/storyblocks
# Staged by deploy/runpod/stage_assets.sh (read-only copies out of edits/ and ~/.ai-video-editor):
#  models/birefnet-portrait.onnx   BiRefNet portrait matte (ONNX 1024x1024) for tools/cinematic/matte_tools.py
#  edits/lumpi-river/{mg/tex, mg/chaos/tex, sfx_paths.json}   textures lane A's bundles reference as /assets/edits/...
#  home-models/yunet.onnx          the editor's face detector (~/.ai-video-editor/models)
COPY deploy/runpod/build-assets/models/ /assets/models/
COPY deploy/runpod/build-assets/edits/ /assets/edits/
COPY deploy/runpod/build-assets/home-models/ /root/.ai-video-editor/models/
#  hub/{DAN SOUNDTRAX, DAN SFX, VIRAL SFX PACK, ALL BROLLS, DAN ESSENTIALS (intros, end screens, Shorts outro)}:
#  the HUB folders lane A's relocate.py maps to /assets/hub (~1 GB; the finished Great Wall/remix renders are left out)
COPY deploy/runpod/build-assets/hub/ /assets/hub/
# DepthMe (CONTRACTS "DepthMe 10-a-day"): fonts (Outfit, JetBrains Mono, the serif italic stand-in until Instrument
# Serif's file is added), the guide art, and music/ when licensed beds are added there. Template bundles carry their
# own copy; /assets/depthme is the shared source (render.sh MUSIC=<file> picks a bed from /assets/depthme/music).
COPY .claude/skills/depthme-daily-10/templates/_assets/ /assets/depthme/
RUN mkdir -p /assets/edits/lumpi-river/models \
 && ln -sf /assets/models/birefnet-portrait.onnx /assets/edits/lumpi-river/models/birefnet-portrait.onnx
RUN mkdir -p /usr/local/share/fonts/dan /usr/local/share/fonts/depthme && cp -r /assets/fonts/. /usr/local/share/fonts/dan/ \
 && cp /assets/depthme/fonts/*.ttf /assets/depthme/fonts/*.woff2 /usr/local/share/fonts/depthme/ 2>/dev/null; fc-cache -f >/dev/null

# Engine code (tools/, the vendored editor, library docs) at /opt/dan-engine
COPY tools  /opt/dan-engine/tools
COPY vendor/ai-video-editor /opt/dan-engine/vendor/ai-video-editor
COPY library/STYLE_BIBLE.md library/TEXT_BLUEPRINT.md library/WORKFLOW_360_VLOG.md library/GUIDED_MEDITATION_SPEC.md /opt/dan-engine/library/
COPY deploy/runpod/handler.py /opt/dan-engine/deploy/runpod/handler.py
# Compatibility: the engine's tools hard-code Mac paths (ffmpeg in ~/.local/bin, the repo, the HUB, the editor venv).
# The same paths exist here as links, so tools and bundle scripts run unchanged. library/<x> -> /assets/<x>.
ARG MAC_HOME=/Users/aktorking
RUN for d in /assets/*; do ln -sfn "$d" /opt/dan-engine/library/; done \
 && for h in /root "$MAC_HOME"; do mkdir -p "$h/.local/bin" \
      && ln -sf /usr/local/bin/ffmpeg "$h/.local/bin/ffmpeg" && ln -sf /usr/local/bin/ffprobe "$h/.local/bin/ffprobe" \
      && mkdir -p "$h/.ai-video-editor/venv/bin" && ln -sf /opt/venv/bin/python "$h/.ai-video-editor/venv/bin/python" \
      && ln -sf /opt/venv/bin/python "$h/.ai-video-editor/venv/bin/python3" \
      && mkdir -p "$h/.ai-video-editor/models" && ln -sf /root/.ai-video-editor/models/yunet.onnx "$h/.ai-video-editor/models/yunet.onnx"; done \
 && mkdir -p "$MAC_HOME/Downloads" "$MAC_HOME/Documents" \
 && ln -sfn /opt/dan-engine "$MAC_HOME/Downloads/danmejia-engine" \
 && ln -sfn /assets/hub "$MAC_HOME/Documents/DAN FREE MIND HUB" \
 && ln -sfn /assets/edits /opt/dan-engine/edits \
 && python /opt/dan-engine/tools/venc.py which | grep -q h264_nvenc

# Bundles (model-written render.sh) run as "render" (uid 1001), never as root (deploy/SECURITY.md F2): the handler
# keeps the R2 keys in its own process, which render cannot read (/proc/1/environ is root-only). render gets the
# Mac-path links under $MAC_HOME as its HOME, can read the engine and models, and write only the job folder,
# its home and the matte caches under /assets/edits.
RUN useradd -u 1001 -M -d "$MAC_HOME" -s /bin/bash render \
 && chmod 0711 /root && chmod -R o+rX /root/.ai-video-editor /root/.local \
 && chown -R render:render "$MAC_HOME" /assets/edits \
 && mkdir -p /tmp/dan-jobs && chmod 1777 /tmp/dan-jobs
ENV DAN_RENDER_UID=1001 DAN_RENDER_HOME=$MAC_HOME

WORKDIR /opt/dan-engine
CMD ["python", "-u", "/opt/dan-engine/deploy/runpod/handler.py"]
