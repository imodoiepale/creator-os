# Creator OS UGC endpoint: ComfyUI lives on the network volume (ngoma layout, /runpod-volume/epalle), this image only
# carries the handler. Build: docker build -t <you>/creator-os-ugc:1 deploy/runpod/ugc
FROM python:3.11-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/* \
 && pip install --no-cache-dir runpod==1.7.9
COPY handler.py /handler.py
CMD ["python", "-u", "/handler.py"]
