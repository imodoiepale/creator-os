# Hermes Agent as the Dan Autopilot operator: Telegram alerts, daily health cron, "status" answers.
# Derived image only to add psql (the docs recommend derived images for system packages).
FROM nousresearch/hermes-agent:v0.23.3
USER root
RUN apt-get update \
 && apt-get install -y --no-install-recommends postgresql-client \
 && rm -rf /var/lib/apt/lists/*
# config.yaml, skills and scripts are mounted at /opt/dan-hermes and copied into /opt/data by setup.sh
# The base image's PID 1 is root (s6 /init, then main-wrapper.sh). Check on the server who runs the gateway:
#   docker compose exec hermes ps -o user,pid,cmd ax | grep -i hermes
# If it is root, the terminal tool can read /proc/1/environ (Telegram, Anthropic, API keys): see SECURITY.md F5.
