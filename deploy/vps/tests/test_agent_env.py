#!/usr/bin/env python3
"""deploy/SECURITY.md F1/F4: Claude's env is an allowlist and every GPU job passes the gate.
   python3 deploy/vps/tests/test_agent_env.py"""
import os
import sys
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "orchestrator"))
from agent_env import agent_env, run_as_agent, validate_gpu_payload  # noqa: E402

fails = []


def check(name, ok, detail=""):
    print(("PASS  " if ok else "FAIL  ") + name + (f"  ({detail})" if detail and not ok else ""))
    if not ok:
        fails.append(name)


base = {"PATH": "/usr/bin", "HOME": "/home/dan", "DATABASE_URL": "postgres://dan:pw@postgres/dan",
        "PLANNER_DATABASE_URL": "postgres://dan_planner:pw@postgres/dan", "R2_BUCKET": "b", "R2_ACCESS_KEY_ID": "k",
        "R2_SECRET_ACCESS_KEY": "s", "CLAUDE_CODE_OAUTH_TOKEN": "oauth", "DAN_JOB_ID": "1",
        "TELEGRAM_BOT_TOKEN": "x", "POSTIZ_API_KEY": "x", "RUNPOD_API_KEY": "x", "HERMES_API_KEY": "x",
        "EVOLUTION_API_KEY": "x", "WA_BRIDGE_TOKEN": "x", "STORYBLOCKS_PRIVATE_KEY": "x", "APP_PASSWORD_HASH": "x",
        "CONVERSION_WEBHOOK_SECRET": "x", "GOOGLE_APPLICATION_CREDENTIALS": "/secrets/drive.json",
        "ELEVENLABS_API_KEY": "x", "POSTGRES_PASSWORD": "x", "ANTHROPIC_API_KEY": "sk-x", "SOMETHING_NEW_SECRET": "x",
        "DAN_SECRET_THING": "x"}
e = agent_env(base)
leaked = sorted(k for k in e if any(w in k for w in ("TELEGRAM", "POSTIZ", "RUNPOD", "HERMES", "EVOLUTION", "WA_",
                                                       "STORYBLOCKS", "APP_PASSWORD", "CONVERSION", "GOOGLE", "ELEVEN",
                                                       "POSTGRES", "ANTHROPIC", "SOMETHING_NEW", "DAN_SECRET")))
check("Claude's env holds none of the other services' secrets", not leaked, str(leaked))
check("Claude gets the planner DB role, not the owner", e.get("DATABASE_URL", "").startswith("postgres://dan_planner"))
check("Claude keeps what it needs (OAuth token, R2, job ids)", all(k in e for k in ("CLAUDE_CODE_OAUTH_TOKEN", "R2_BUCKET", "DAN_JOB_ID", "PATH")))
check("API key passes only in CLAUDE_AUTH=api mode", "ANTHROPIC_API_KEY" in agent_env(base, api_mode=True))
os.environ["AGENT_USER"] = "agent"
cmd = run_as_agent(["claude", "-p", "x"], {"PATH": "/usr/bin", "DAN_JOB_ID": "1"})
check("claude runs as the agent user through the sudo wrapper",
      cmd[:4] == ["sudo", "-n", "-u", "agent"] and cmd[5] == "/usr/local/bin/claude-agent" and cmd[6:] == ["-p", "x"], str(cmd))
del os.environ["AGENT_USER"]

jid, pid, sid = str(uuid.uuid4()), str(uuid.uuid4()), str(uuid.uuid4())
row = {"id": jid, "kind": "render", "piece_id": pid, "source_id": sid}
good = {"job_id": jid, "kind": "render", "piece_id": pid, "source_id": sid, "bundle_key": f"bundles/{jid}.tar.gz",
        "inputs": [{"r2_key": f"sources/{sid}/original.mp4", "path": "in/original.mp4"},
                   {"r2_key": f"sources/{sid}/transcript.json", "path": "in/transcript.json"}],
        "outputs": [{"path": "out/video.mp4", "r2_key": f"pieces/{pid}/video.mp4"},
                    {"path": "out/qa.json", "r2_key": f"pieces/{pid}/qa.json"}],
        "env": {"DAN_VENC": "h264_nvenc", "LANGUAGE": "en"}, "timeout_s": 3600}
check("a normal render job passes", validate_gpu_payload(row, good) is None, str(validate_gpu_payload(row, good)))
other = str(uuid.uuid4())
bad = {
    "output into another piece": {"outputs": [{"path": "out/video.mp4", "r2_key": f"pieces/{other}/video.mp4"}]},
    "output over a raw source": {"outputs": [{"path": "out/x", "r2_key": f"sources/{sid}/original.mp4"}]},
    "traversal in an output": {"outputs": [{"path": "out/x", "r2_key": f"pieces/{pid}/../{other}/video.mp4"}]},
    "someone else's bundle": {"bundle_key": f"bundles/{other}.tar.gz"},
    "job id swapped": {"job_id": other},
    "piece id swapped": {"piece_id": other},
    "input from bundles/": {"inputs": [{"r2_key": f"bundles/{other}.tar.gz", "path": "in/x"}]},
    "absolute input": {"inputs": [{"r2_key": "/etc/passwd", "path": "in/x"}]},
    "LD_PRELOAD in job env": {"env": {"LD_PRELOAD": "/tmp/x.so"}},
    "secret-looking job env": {"env": {"MY_API_KEY": "x"}},
    "12 h timeout": {"timeout_s": 43200},
}
for name, change in bad.items():
    check(f"refused: {name}", validate_gpu_payload(row, {**good, **change}) is not None)
trow = {"id": jid, "kind": "transcribe", "piece_id": None, "source_id": sid}
tjob = {"job_id": jid, "kind": "transcribe", "source_id": sid, "bundle_key": None, "entry": None,
        "inputs": [{"r2_key": f"sources/{sid}/original.mp4", "path": "in/original.mp4"}],
        "outputs": [{"path": "out/transcript.json", "r2_key": f"sources/{sid}/transcript.json"}],
        "env": {"WHISPER_MODEL": "large-v3", "WORD_TIMESTAMPS": "1"}, "timeout_s": 3600}
check("a transcribe job passes", validate_gpu_payload(trow, tjob) is None, str(validate_gpu_payload(trow, tjob)))
song = {**tjob, "bundle_key": f"bundles/{jid}.tar.gz", "entry": "run.sh"}
check("a song's transcribe job may carry its own bundle", validate_gpu_payload(trow, song) is None, str(validate_gpu_payload(trow, song)))
check("refused: transcribe with someone else's bundle", validate_gpu_payload(trow, {**tjob, "bundle_key": f"bundles/{other}.tar.gz"}) is not None)
check("refused: a song bundle writing outside its transcript", validate_gpu_payload(
    trow, {**song, "outputs": [{"path": "out/x", "r2_key": f"sources/{sid}/original.mp4"}]}) is not None)
ttrow = {"id": jid, "kind": "tts", "piece_id": pid, "source_id": sid}
tts = {"job_id": jid, "kind": "tts", "piece_id": pid, "source_id": sid, "inputs": [], "entry": None, "bundle_key": None,
       "tts": {"text": "hi"}, "outputs": [{"path": "out/voice.wav", "r2_key": f"pieces/{pid}/voice.wav"}], "env": {}, "timeout_s": 600}
check("refused: tts carrying a bundle", validate_gpu_payload(ttrow, {**tts, "bundle_key": f"bundles/{jid}.tar.gz"}) is not None)
check("a tts job passes", validate_gpu_payload(ttrow, tts) is None, str(validate_gpu_payload(ttrow, tts)))
print(f"\n{'FAIL' if fails else 'PASS'}: {len(fails)} failed")
sys.exit(1 if fails else 0)
