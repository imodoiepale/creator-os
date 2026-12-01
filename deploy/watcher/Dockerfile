# Dan Autopilot Drive watcher (lane C)
FROM python:3.12.16-slim-bookworm
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app
COPY requirements.txt requirements.lock ./
# exact versions + sha256 of every package, transitive ones too (SECURITY.md F20)
RUN pip install --require-hashes -r requirements.lock
COPY watcher.py .
RUN useradd -m -u 1000 dan && mkdir -p /tmp/watcher && chown dan /tmp/watcher
USER dan
CMD ["python", "watcher.py"]
