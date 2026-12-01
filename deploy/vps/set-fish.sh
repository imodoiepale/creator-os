#!/bin/bash
# Save the Fish Audio API key (hidden) on the server AND on the RunPod worker, which does the narration.
#   ssh -t hermes bash /opt/creator-os/deploy/vps/set-fish.sh
# Nothing is printed or logged. Template id: RUNPOD_TEMPLATE_ID in deploy/.env, else creator-os-worker's.
set -euo pipefail
cd "$(dirname "$0")"
ENV="$(cd .. && pwd)/.env"
printf 'Fish Audio API key (fish.audio -> API keys, hidden): '; IFS= read -rs k; echo
[ ${#k} -ge 16 ] || { echo "that does not look like a key, nothing changed"; exit 1; }
FISH="$k" python3 - "$ENV" <<'PY'
import json, os, pathlib, sys, urllib.request
p = pathlib.Path(sys.argv[1]); key = os.environ["FISH"]
lines = p.read_text().splitlines(True)
lines = [l for l in lines if not l.startswith("FISH_API_KEY=")] + [f"FISH_API_KEY={key}\n"]
p.write_text("".join(lines)); p.chmod(0o600)
env = {}
for l in lines:
    if "=" in l and not l.startswith("#"):
        a, b = l.split("=", 1); env[a] = b.strip().strip("'\"")
tenv = {k: env[k] for k in ("R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET", "FISH_API_KEY") if env.get(k)}
tenv["FISH_VOICE_ID"] = env.get("FISH_VOICE_ID") or "a9a2840a820b499d8ac74a8d2bea5591"
tenv["FISH_TTS_MODEL"] = env.get("FISH_TTS_MODEL") or "drama-3"
def gql(q, v):
    r = urllib.request.Request("https://api.runpod.io/graphql", method="POST", data=json.dumps({"query": q, "variables": v}).encode(),
        headers={"Authorization": "Bearer " + env["RUNPOD_API_KEY"], "Content-Type": "application/json", "User-Agent": "creator-os"})
    with urllib.request.urlopen(r, timeout=60) as resp:
        return json.loads(resp.read())
tid = env.get("RUNPOD_TEMPLATE_ID") or "66y1xst3l2"
d = gql("mutation($i: SaveTemplateInput) { saveTemplate(input: $i) { id } }", {"i": {"id": tid, "name": "creator-os-worker",
    "imageName": env.get("RUNPOD_IMAGE") or "ghcr.io/imodoiepale/creator-os-worker:4615eab54c031fcf327ada76c36112437e087a5a",
    "isServerless": True, "containerDiskInGb": 30, "volumeInGb": 0, "dockerArgs": "",
    "env": [{"key": a, "value": b} for a, b in tenv.items()]}})
if d.get("errors"):
    print("saved on the server, but RunPod refused the update:", str(d["errors"])[:300]); sys.exit(1)
print("saved on the server and on the RunPod worker template")
PY
unset k
docker compose up -d --force-recreate orchestrator >/dev/null 2>&1 && echo "orchestrator restarted"
