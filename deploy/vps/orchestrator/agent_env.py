"""What Claude (claude -p) and its GPU jobs may see and do (deploy/SECURITY.md F1, F3, F4).

Claude reads untrusted text all day: transcripts (anyone can say anything on camera), Drive file names,
fix notes, feedback. It also has Bash(python3:*), so tool allowlists are not a boundary: whatever is in its
environment or readable by its uid can be sent anywhere it can reach. So:

1. agent_env(): Claude's process gets an env built from an ALLOWLIST, never a copy of the orchestrator's
   (which holds RunPod, Telegram, Postiz, Hermes, Evolution, Storyblocks, app and Drive secrets).
2. run_as_agent(): when AGENT_USER is set (the image creates "agent"), claude runs as that uid via sudo,
   so it cannot read /secrets/drive.json, the orchestrator's /proc/<pid>/environ, or the claude-home of dan.
3. validate_gpu_payload(): every GPU job Claude queued is checked by trusted code before it is sent to
   RunPod. Claude can write the jobs table directly (it has a DB URL), so the helper's own checks are
   advice, this is the gate.
"""
from __future__ import annotations

import os
import re

UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")

# Exact names Claude and the dan-autopilot helper need. Anything else (new secrets included) stays out.
AGENT_ENV_KEEP = {
    "PATH", "LANG", "LC_ALL", "TZ", "TERM", "HOME", "USER", "SHELL", "TMPDIR",
    "NODE_OPTIONS", "PYTHONUNBUFFERED", "PYTHONDONTWRITEBYTECODE",
    # Claude Code itself
    "CLAUDE_CODE_OAUTH_TOKEN", "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC", "DISABLE_AUTOUPDATER",
    "DISABLE_TELEMETRY", "DISABLE_ERROR_REPORTING", "HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY",
    "https_proxy", "http_proxy", "no_proxy",
    # the helper: database (the planner role, see PLANNER_DATABASE_URL) and the content bucket
    "DATABASE_URL", "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET", "R2_ENDPOINT",
    "STORAGE_MODE", "LOCAL_STORAGE_DIR", "STORAGE_DIR", "ALERT_LOG",
    # engine paths and job identity
    "ENGINE_DIR", "WORK_DIR",
}
AGENT_ENV_PREFIXES = ("DAN_", "MOCK_")   # MOCK_* only exist in the e2e test
SECRETISH = re.compile(r"(KEY|SECRET|TOKEN|PASSWORD|CREDENTIAL)", re.I)
ALWAYS_DROP = re.compile(r"(TELEGRAM|POSTIZ|HERMES|EVOLUTION|WA_|RUNPOD|STORYBLOCKS|CONVERSION|APP_PASSWORD|"
                         r"GOOGLE|DRIVE|ELEVENLABS|POSTGRES_PASSWORD|JWT|WEBHOOK)", re.I)


def agent_env(base: dict, api_mode: bool = False) -> dict:
    env = {k: v for k, v in base.items()
           if (k in AGENT_ENV_KEEP or (k.startswith(AGENT_ENV_PREFIXES) and not SECRETISH.search(k)))
           and not ALWAYS_DROP.search(k)}
    if api_mode and base.get("ANTHROPIC_API_KEY"):
        env["ANTHROPIC_API_KEY"] = base["ANTHROPIC_API_KEY"]
    # Claude gets the planner role (no DELETE, no DDL, no conversions/feedback writes) when it exists
    if base.get("PLANNER_DATABASE_URL"):
        env["DATABASE_URL"] = base["PLANNER_DATABASE_URL"]
    return env


def run_as_agent(cmd: list[str], env: dict) -> list[str]:
    """Prefix cmd with sudo to the agent user (sudoers: dan may run only /usr/local/bin/claude-agent as agent,
    keeping exactly the env names in /etc/sudoers.d/agent). No AGENT_USER = run as is (tests, the Mac)."""
    user = os.environ.get("AGENT_USER")
    if not user:
        return cmd
    keep = ",".join(sorted(env))
    return ["sudo", "-n", "-u", user, f"--preserve-env={keep}", "/usr/local/bin/claude-agent", *cmd[1:]]


# ---------------------------------------------------------------- GPU job gate
GPU_KINDS = {"transcribe", "render", "qa", "tts"}
MAX_TIMEOUT_S = int(os.environ.get("MAX_JOB_TIMEOUT_S", "7200"))
INPUT_PREFIXES = ("sources/", "pieces/", "storyblocks/", "assets/", "kit/")  # kit/: brand render kits
ENV_NAME = re.compile(r"^[A-Z][A-Z0-9_]{0,63}$")
ENV_DENY = re.compile(r"^(LD_|DYLD_|PYTHON(PATH|HOME|STARTUP)|NODE_OPTIONS|BASH_ENV|ENV|PATH|HOME|R2_|RUNPOD|AWS_)"
                      r"|KEY|SECRET|TOKEN|PASSWORD", re.I)


def _key_ok(k) -> bool:
    return isinstance(k, str) and 0 < len(k) < 512 and k == k.strip() and not k.startswith("/") \
        and ".." not in k.split("/") and "\\" not in k


def validate_gpu_payload(row: dict, payload: dict) -> str | None:
    """None if the job may go to RunPod, else why not. row = the jobs row (trusted ids), payload = its JSON."""
    kind = row.get("kind")
    jid, pid, sid = str(row.get("id") or ""), str(row.get("piece_id") or ""), str(row.get("source_id") or "")
    if kind not in GPU_KINDS:
        return f"kind {kind!r} is not a GPU job"
    if str(payload.get("job_id") or jid) != jid:
        return "payload job_id does not match the jobs row"
    if str(payload.get("kind") or kind) != kind:
        return "payload kind does not match the jobs row"
    for f, want in (("piece_id", pid), ("source_id", sid)):
        if payload.get(f) not in (None, "", want):
            return f"payload {f} does not match the jobs row"
    bk = payload.get("bundle_key")
    if kind == "tts" and bk:
        return "tts jobs carry no bundle"
    # a song's transcribe job brings its own listening script (songs.py); only ever its own bundle, and the output below
    # stays locked to that source's transcript
    if (kind in ("render", "qa") or bk) and bk != f"bundles/{jid}.tar.gz":
        return f"bundle_key must be bundles/{jid}.tar.gz"
    if kind == "render" and not UUID.match(pid):
        return "render job without a piece"
    for i in payload.get("inputs") or []:
        if not _key_ok(i.get("r2_key")) or not str(i["r2_key"]).startswith(INPUT_PREFIXES):
            return f"input {i.get('r2_key')!r} is outside sources/, pieces/, storyblocks/, assets/, kit/"
    outs = payload.get("outputs") or []
    for o in outs:
        k = o.get("r2_key")
        if kind == "transcribe":
            ok = k == f"sources/{sid}/transcript.json"
        else:
            ok = _key_ok(k) and UUID.match(pid) and str(k).startswith(f"pieces/{pid}/")
        if not ok:
            return f"output {k!r} is outside this job's folder"
    try:
        t = int(payload.get("timeout_s") or 0)
    except (TypeError, ValueError):
        return "timeout_s is not a number"
    if t > MAX_TIMEOUT_S:
        return f"timeout_s {t} over the {MAX_TIMEOUT_S} s cap"
    for k in (payload.get("env") or {}):
        if not ENV_NAME.match(str(k)) or ENV_DENY.search(str(k)):
            return f"job env {k!r} is not allowed"
    return None
