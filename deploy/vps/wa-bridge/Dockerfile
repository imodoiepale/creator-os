# Dan Autopilot WhatsApp bridge (lane C): Evolution API <-> Hermes
FROM python:3.12.16-slim-bookworm
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app
RUN pip install requests==2.34.2 "psycopg[binary]==3.3.9"
COPY bridge.py .
RUN useradd -m -u 1000 dan
USER dan
CMD ["python", "bridge.py"]
