# Dan Autopilot orchestrator (lane C): deterministic job loop + Claude Code headless.
# Node (Claude Code CLI, HyperFrames), Python (loop, engine tools), ffmpeg (ffprobe for planning).
FROM node:22.23.5-bookworm-slim

ARG CLAUDE_CODE_VERSION=2.1.329
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_BREAK_SYSTEM_PACKAGES=1 \
    DISABLE_AUTOUPDATER=1 CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 \
    ENGINE_DIR=/engine WORK_DIR=/work DAN_ORCH_DIR=/app

RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-pip python3-venv ffmpeg jq ca-certificates \
      fonts-dejavu-core tini sudo git openssh-client \
 && rm -rf /var/lib/apt/lists/* \
 && ln -sf /usr/bin/python3 /usr/local/bin/python \
 && npm install -g @anthropic-ai/claude-code@${CLAUDE_CODE_VERSION} \
 && npm cache clean --force

WORKDIR /app
COPY requirements.txt requirements.lock ./
# exact versions + sha256 of every package, transitive ones too (SECURITY.md F20)
RUN pip3 install --require-hashes -r requirements.lock
COPY *.py entrypoint.sh ./
COPY claude-agent /usr/local/bin/claude-agent
COPY sudoers-agent /etc/sudoers.d/agent

# run as an unprivileged user; the node image already has uid 1000 "node", rename it "dan".
# Claude runs as a second user, "agent" (uid 1001), started through sudo by claude_runner (SECURITY.md F1):
# it shares only /work (group "work", setgid) with dan, never /secrets or dan's environment.
RUN usermod -l dan -d /home/dan -m node && groupmod -n dan node \
 && groupadd -g 1100 work && useradd -m -u 1001 -d /home/agent -s /bin/bash agent \
 && usermod -aG work dan && usermod -aG work agent \
 && mkdir -p /work /engine /home/dan/.claude /home/agent/.claude \
 && chown -R dan:dan /home/dan && chown -R agent:agent /home/agent && chmod 700 /home/dan /home/agent \
 && chown dan:work /work && chmod 2775 /work \
 && chmod 0755 /usr/local/bin/claude-agent && chmod 0440 /etc/sudoers.d/agent && visudo -cf /etc/sudoers.d/agent
USER dan
ENV HOME=/home/dan AGENT_USER=agent AGENT_HOME=/home/agent

ENTRYPOINT ["/usr/bin/tini", "--", "/app/entrypoint.sh"]
CMD ["python3", "/app/orchestrator.py"]
