"""P5: character LoRA training (`lora_train`) and character UGC (`ugc_gen`). Called from Orchestrator.tick().

The consent gate is in Postgres (schema.sql jobs_consent_gate refuses the INSERT/UPDATE); consent_ok() below repeats
it before any GPU is touched, so a consent revoked after the job was queued still stops it.

lora_train  (one approved lora row -> one RunPod POD, not serverless; ostris/ai-toolkit)
  queued   -> dataset manifest (refs + captions, presigned GETs), ai-toolkit config.yaml (ported from ngoma
              packages/engine/lora_train.py build_config) and pod_boot.sh go to R2 models/loras/<id>/job/; a pod is
              created by GraphQL podFindAndDeployOnDemand with BOOT_URL; status running, runpod_id = pod id
  running  -> the pod trains, PUTs models/loras/<id>.safetensors and models/loras/<id>/done.json (sha256, samples,
              or error), copies the LoRA to the network volume, and the orchestrator terminates the pod
              (a pod left up after LORA_MAX_S is terminated and the job fails). cost = pod seconds x LORA_GPU_USD_H.
  ponytail: captions come from character_assets.caption or the trigger word alone; the Qwen3-VL caption graph is the
            upgrade (run it as a ugc_gen-style serverless job before training).

ugc_gen  (one piece; payload from the app's "New UGC" sheet)
  script   -> Claude Opus writes the spoken script with library/ugc/RULES.md (thread pool), saved in payload.script
  voice    -> a `tts` job (Fish, existing GPU kind) for this piece: pieces/<pid>/voice.wav + words.json; payload.after
  gpu      -> the ComfyUI serverless endpoint RUNPOD_UGC_ENDPOINT_ID (deploy/runpod/ugc/handler.py) runs the
              installed workflow for the engine; video lands at pieces/<pid>/video.mp4, piece -> ready,
              meta.ai_generated = true (platform AI disclosure).

Mock mode (MOCK_RUNPOD=1 + STORAGE_DIR): MockPods and the MockRunPod stand in. Run `python characters.py` for the
self-check (no network, no database).
"""
from __future__ import annotations

import json
import logging
import os
import re
import time
import uuid
from datetime import date
from pathlib import Path
from typing import Any

import requests

try:
    from psycopg.types.json import Jsonb
except ImportError:   # the self-check below runs without the database driver
    Jsonb = None

log = logging.getLogger("characters")

LORA_GPU = os.environ.get("LORA_GPU_TYPE", "NVIDIA A100 80GB PCIe")
LORA_GPU_USD_H = float(os.environ.get("LORA_GPU_USD_H", "1.64"))
LORA_IMAGE = os.environ.get("LORA_POD_IMAGE", "ostris/aitoolkit:latest")
LORA_MAX_S = float(os.environ.get("LORA_MAX_S", str(4 * 3600)))
UGC_WORKFLOWS = {"h3": "ugc-h3-talking", "wan22": "ugc-wan22-i2v", "headswap": "ugc-klein-headswap",
                 "refmod": "ugc-refmod", "lora": "ugc-wan-t2v-lora"}
ENGINE = os.environ.get("ENGINE_DIR", "/engine")
UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")

# FLUX.2 Klein 9B / Krea 2, the ngoma volume layout (/workspace = the network volume on a pod).
BASES: dict[str, dict[str, Any]] = {
    "klein-9b": {"arch": "flux2", "path": "/workspace/epalle/models/diffusion_models/flux-2-klein-9b-fp8.safetensors",
                 "hf": "black-forest-labs/FLUX.2-klein-9B"},
    "krea-2": {"arch": "flux2", "path": "/workspace/epalle/models/diffusion_models/krea2_turbo_fp8_scaled.safetensors",
               "hf": "Comfy-Org/Krea-2"},
}


# ------------------------------------------------------------------ the gate (mirror of schema.sql consent_ok)
def consent_ok(kind: str | None, public_figure: Any, consent: dict | None) -> bool:
    c = consent or {}
    if c.get("rights") not in ("owned", "licensed") or public_figure is not False:
        return False
    return kind == "fictional" or (kind == "real" and all(str(c.get(k) or "").strip() for k in ("file_key", "by", "at")))


# ------------------------------------------------------------------ ai-toolkit config (ngoma build_config + to_yaml)
def build_config(name: str, trigger: str, base: str, steps: int, rank: int, pod_dir: str) -> dict[str, Any]:
    b = BASES[base]
    return {"job": "extension", "config": {"name": name, "process": [{
        "type": "sd_trainer", "training_folder": pod_dir, "device": "cuda:0", "trigger_word": trigger,
        "network": {"type": "lora", "linear": rank, "linear_alpha": rank},
        "save": {"dtype": "float16", "save_every": max(250, steps // 8), "max_step_saves_to_keep": 4},
        "datasets": [{"folder_path": f"{pod_dir}/dataset", "caption_ext": "txt", "caption_dropout_rate": 0.05,
                      "shuffle_tokens": False, "cache_latents_to_disk": True, "resolution": [512, 768, 1024]}],
        "train": {"batch_size": 1, "steps": steps, "gradient_accumulation_steps": 1, "train_unet": True,
                  "train_text_encoder": False, "gradient_checkpointing": True, "noise_scheduler": "flowmatch",
                  "optimizer": "adamw8bit", "lr": 1e-4, "dtype": "bf16", "ema_config": {"use_ema": True, "ema_decay": 0.99}},
        "model": {"name_or_path": b["path"], "arch": b["arch"], "quantize": True, "extras_name_or_path": b["hf"]},
        "sample": {"sampler": "flowmatch", "sample_every": max(250, steps // 8), "width": 1024, "height": 1024,
                   "prompts": [f"{trigger}, portrait, natural window light, phone photo",
                               f"{trigger}, holding a product, talking to camera, bedroom, ugc style"],
                   "seed": 42, "walk_seed": True, "guidance_scale": 4, "sample_steps": 20}}]},
        "meta": {"name": "[name]", "version": "1.0", "written_by": "creator-os characters.py", "date": date.today().isoformat()}}


def _scalar(v: Any) -> str:
    if isinstance(v, bool):
        return "true" if v else "false"
    if v is None:
        return "null"
    if isinstance(v, (int, float)):
        return repr(v) if isinstance(v, float) else str(v)
    if isinstance(v, list):
        return json.dumps(v)
    if isinstance(v, dict) and not v:
        return "{}"
    s = str(v)
    if (s == "" or re.search(r"[:#\[\]{},&*!|>'\"%@`]|^\s|\s$|^(true|false|null|yes|no|on|off|~)$", s, re.I)
            or s.startswith("-") or re.fullmatch(r"[-+]?(\d[\d_]*\.?\d*(e[-+]?\d+)?|\.\d+|0x[0-9a-f]+|\.inf|\.nan)", s, re.I)
            or re.fullmatch(r"\d{4}-\d{2}-\d{2}([T ].*)?", s)):
        return json.dumps(s)
    return s


def to_yaml(doc: Any, indent: int = 0) -> str:
    pad = "  " * indent
    if isinstance(doc, dict):
        out = []
        for k, v in doc.items():
            if isinstance(v, (dict, list)) and v and not (isinstance(v, list) and all(not isinstance(x, (dict, list)) for x in v)):
                out += [f"{pad}{k}:", to_yaml(v, indent + 1)]
            else:
                out.append(f"{pad}{k}: {_scalar(v)}")
        return "\n".join(out)
    if isinstance(doc, list):
        out = []
        for item in doc:
            if isinstance(item, dict):
                body = to_yaml(item, indent + 1).splitlines()
                out += [f"{pad}- {body[0].strip()}", *body[1:]]
            else:
                out.append(f"{pad}- {_scalar(item)}")
        return "\n".join(out)
    return f"{pad}{_scalar(doc)}"


# ------------------------------------------------------------------ the pod: boot script it runs
POD_BOOT = r"""#!/usr/bin/env bash
# creator-os lora_train pod boot. Env: JOB_URL (job.json, presigned GET). Everything else comes from job.json.
set -uo pipefail
W=/workspace/lora-$LORA_ID; mkdir -p $W/dataset && cd $W
curl -fsSL "$JOB_URL" -o job.json || exit 1
py() { python3 -c "import json,sys;d=json.load(open('job.json'));$1"; }
fail() { python3 - "$1" <<'PY'
import json,sys,urllib.request
d=json.load(open('job.json'));body=json.dumps({"ok":False,"error":sys.argv[1][-1500:]}).encode()
urllib.request.urlopen(urllib.request.Request(d["done_put"],data=body,method="PUT"),timeout=60)
PY
exit 1; }
py "open('config.yaml','w').write(d['config_yaml'])"
py "
import urllib.request
for i,r in enumerate(d['refs']):
    ext=r['ext']; urllib.request.urlretrieve(r['url'], f'dataset/{i:03d}{ext}')
    open(f'dataset/{i:03d}.txt','w').write(r['caption']+'\n')" || fail "dataset download failed"
TK=${AI_TOOLKIT_DIR:-/app/ai-toolkit}
test -f "$TK/run.py" || fail "ai-toolkit not found at $TK (LORA_POD_IMAGE)"
python3 "$TK/run.py" config.yaml > train.log 2>&1 || fail "$(tail -c 1500 train.log)"
OUT=$(ls -t $(py "print(d['pod_dir'])")/*/*.safetensors 2>/dev/null | head -1)
test -n "$OUT" || fail "training finished without a .safetensors"
VOL=$(py "print(d.get('volume_dir') or '')"); if [ -n "$VOL" ] && [ -d /workspace/epalle ]; then mkdir -p "$VOL" && cp "$OUT" "$VOL/"; fi
python3 - "$OUT" <<'PY'
import glob,hashlib,json,os,sys,urllib.request
d=json.load(open('job.json')); out=sys.argv[1]; h=hashlib.sha256()
with open(out,'rb') as f:
    for c in iter(lambda:f.read(8<<20),b''): h.update(c)
with open(out,'rb') as f:
    urllib.request.urlopen(urllib.request.Request(d['lora_put'],data=f,method='PUT',headers={'Content-Length':str(os.path.getsize(out))}),timeout=3600)
samples=[]
for i,(s,put) in enumerate(zip(sorted(glob.glob(os.path.dirname(out)+'/samples/*.jpg'))[-len(d['sample_puts']):],d['sample_puts'])):
    urllib.request.urlopen(urllib.request.Request(put['url'],data=open(s,'rb').read(),method='PUT'),timeout=300); samples.append(put['key'])
body=json.dumps({"ok":True,"sha256":h.hexdigest(),"bytes":os.path.getsize(out),"samples":samples}).encode()
urllib.request.urlopen(urllib.request.Request(d['done_put'],data=body,method='PUT'),timeout=60)
PY
"""


def presign(store, key: str, method: str = "get", expires: int = 6 * 3600) -> str:
    """A URL the pod / worker can use without our R2 keys. Local storage (tests) gets a file path."""
    if store.local:
        return str(Path(store.local, key))
    op = "get_object" if method == "get" else "put_object"
    return store.s3.generate_presigned_url(op, Params={"Bucket": store.bucket, "Key": key}, ExpiresIn=expires)


class Pods:
    """RunPod pods over GraphQL (ngoma infra/runpod/runpod_api.py). Only what training needs."""
    URL = "https://api.runpod.io/graphql"

    def __init__(self) -> None:
        self.h = {"Authorization": f"Bearer {os.environ['RUNPOD_API_KEY']}", "Content-Type": "application/json",
                  "User-Agent": "Mozilla/5.0 creator-os"}   # Cloudflare blocks bare clients (error 1010)

    def _gql(self, query: str, variables: dict) -> dict:
        r = requests.post(self.URL, headers=self.h, json={"query": query, "variables": variables}, timeout=60)
        r.raise_for_status()
        d = r.json()
        if d.get("errors"):
            raise RuntimeError(json.dumps(d["errors"])[:500])
        return d.get("data") or {}

    def create(self, name: str, env: dict[str, str]) -> str:
        inp = {"cloudType": "SECURE", "gpuCount": 1, "gpuTypeId": LORA_GPU, "name": name, "imageName": LORA_IMAGE,
               "containerDiskInGb": 80, "volumeInGb": 0, "dockerArgs": "bash -c 'curl -fsSL \"$BOOT_URL\" | bash'",
               "env": [{"key": k, "value": v} for k, v in env.items()]}
        if os.environ.get("RUNPOD_VOLUME_ID"):
            inp["networkVolumeId"] = os.environ["RUNPOD_VOLUME_ID"]
        d = self._gql("mutation ($input: PodFindAndDeployOnDemandInput) { podFindAndDeployOnDemand(input: $input) { id } }",
                      {"input": inp})
        return d["podFindAndDeployOnDemand"]["id"]

    def status(self, pod_id: str) -> str | None:
        d = self._gql("query ($id: String!) { pod(input: {podId: $id}) { id desiredStatus } }", {"id": pod_id})
        return (d.get("pod") or {}).get("desiredStatus")

    def terminate(self, pod_id: str) -> None:
        self._gql("mutation ($id: String!) { podTerminate(input: {podId: $id}) }", {"id": pod_id})


class MockPods:
    """Writes the LoRA and done.json after MOCK_RUNPOD_DELAY_S, like a finished pod."""

    def __init__(self, store) -> None:
        self.store, self.delay, self.pods = store, float(os.environ.get("MOCK_RUNPOD_DELAY_S", "2")), {}

    def create(self, name: str, env: dict[str, str]) -> str:
        pid = "mockpod-" + uuid.uuid4().hex[:10]
        self.pods[pid] = (time.time(), json.loads(Path(env["JOB_URL"]).read_text()))
        return pid

    def status(self, pod_id: str) -> str | None:
        t0, job = self.pods.get(pod_id, (0, None))
        if job and time.time() - t0 >= self.delay and not self.store.exists(job["done_key"]):
            self.store.put_bytes(b"MOCK LORA", job["lora_key"])
            self.store.put_bytes(json.dumps({"ok": True, "sha256": "0" * 64, "bytes": 9, "samples": []}).encode(), job["done_key"])
        return "RUNNING" if job else None

    def terminate(self, pod_id: str) -> None:
        self.pods.pop(pod_id, None)


# ------------------------------------------------------------------ the lane
def ugc_rules() -> str:
    f = Path(ENGINE, "library/ugc/RULES.md")
    return f.read_text()[:9000] if f.is_file() else "Hook in the first 2 seconds, one problem, one product, one CTA."


def script_prompt(p: dict, character: str | None) -> str:
    return ("You write the spoken script for ONE short UGC ad, filmed selfie-style by a creator. Follow these rules:\n"
            f"<rules>\n{ugc_rules()}\n</rules>\n\nProduct / offer: {p.get('product')}\nAngle: {p.get('angle')}\n"
            f"Speaker: {character or 'the person in the photo'}\nVariant {p.get('n', 1)} (make it differ from the others).\n"
            "15-35 seconds when spoken (40-90 words). No stage directions, no hashtags, no emojis. Answer with ONE line of "
            'JSON only: {"hook": "...", "script": "...", "visual": "one sentence: what the camera sees"}')


def parse_script(text: str) -> dict:
    m = None
    for m in re.finditer(r"\{.*\}", text or "", re.S):
        pass
    if not m:
        raise ValueError("no JSON in the answer")
    d = json.loads(m.group(0))
    words = len(str(d.get("script", "")).split())
    if not 20 <= words <= 140:
        raise ValueError(f"script has {words} words")
    return {"hook": str(d.get("hook", ""))[:200], "script": str(d["script"]).strip(), "visual": str(d.get("visual", ""))[:300]}


def write_script(text: str) -> dict:
    """Claude Opus (claude -p, same login as planning). MOCK_CLAUDE=1 answers a fixed script."""
    if os.environ.get("MOCK_CLAUDE") == "1":
        return parse_script('{"hook":"Nobody told me this","script":"' + " ".join(["word"] * 40) + '","visual":"selfie"}')
    import copywriter
    import subprocess
    import claude_runner
    from agent_env import agent_env
    env = agent_env(os.environ, api_mode=os.environ.get("CLAUDE_AUTH", "subscription") == "api")
    cmd = ["claude", "-p", text, "--output-format", "json", "--model", os.environ.get("CLAUDE_MODEL", "claude-opus-5-5"),
           "--effort", "low", "--max-turns", "2", "--allowedTools", "Read", "--disallowedTools", claude_runner.DISALLOWED]
    r = subprocess.run(claude_runner.run_as_agent(cmd, env), cwd=ENGINE, env=env, capture_output=True, text=True, timeout=600)
    out = (json.loads(r.stdout) if r.stdout.strip().startswith("{") else {}).get("result") or r.stdout[-800:]
    if copywriter.LIMIT_RE.search(out):
        raise RuntimeError("claude usage limit")
    return parse_script(out)


class Lane:
    def __init__(self, orch) -> None:
        self.o = orch
        mock = os.environ.get("MOCK_RUNPOD") == "1"
        self.pods = MockPods(orch.store) if mock else (Pods() if os.environ.get("RUNPOD_API_KEY") else None)
        self.ugc = None
        if mock:
            from runpod_client import MockRunPod
            self.ugc = MockRunPod(orch.store)
        elif os.environ.get("RUNPOD_UGC_ENDPOINT_ID"):
            from runpod_client import RunPod
            self.ugc = RunPod()
            self.ugc.endpoint = os.environ["RUNPOD_UGC_ENDPOINT_ID"]
            self.ugc.base = f"https://api.runpod.ai/v2/{self.ugc.endpoint}"
            self.ugc.mgmt = f"https://api.runpod.io/v2/serverless/{self.ugc.endpoint}"
        self.scripts: dict[str, Any] = {}

    @property
    def db(self):
        return self.o.db

    def _fail(self, j: dict, err: str, cost: float | None = None) -> None:
        res = {"error": err[:1500], **({"cost_usd": round(cost, 4)} if cost is not None else {})}
        self.db.execute("UPDATE jobs SET status='failed', finished_at=now(), result=%s, updated_at=now() WHERE id=%s",
                        (Jsonb(res), j["id"]))
        if j["kind"] == "lora_train":
            lid = (j["payload"] or {}).get("lora_id")
            self.db.execute("UPDATE loras SET status='failed', error=%s, cost_usd=%s, updated_at=now() WHERE id=%s",
                            (err[:500], cost, lid))
            self.db.execute("UPDATE characters SET status='failed', updated_at=now() WHERE id=(SELECT character_id FROM loras WHERE id=%s)", (lid,))
        elif j.get("piece_id"):
            self.db.execute("UPDATE pieces SET status='qa_failed', qa=%s, updated_at=now() WHERE id=%s",
                            (Jsonb({"pass": False, "failures": [f"ugc_gen: {err[:300]}"]}), j["piece_id"]))
        log.warning("%s job %s failed: %s", j["kind"], j["id"], err[:200])

    def _gate(self, j: dict) -> str | None:
        p = j["payload"] or {}
        if j["kind"] == "ugc_gen" and p.get("mode") == "one_image":
            s = p.get("subject") or {}
            return None if consent_ok(s.get("kind"), s.get("public_figure"), s.get("consent")) else "no consent record"
        cid = p.get("character_id")
        if j["kind"] == "lora_train":
            cid = (self.db.execute("SELECT character_id FROM loras WHERE id=%s", (p.get("lora_id"),)).fetchone() or {}).get("character_id")
        c = self.db.execute("SELECT kind, public_figure, consent FROM characters WHERE id=%s", (cid,)).fetchone() if cid else None
        return None if c and consent_ok(c["kind"], c["public_figure"], c["consent"]) else "no consent record"

    def tick(self) -> None:
        for j in self.db.execute("SELECT * FROM jobs WHERE kind IN ('lora_train','ugc_gen') AND status IN ('queued','running') "
                                 "ORDER BY created_at LIMIT 50").fetchall():
            try:
                if j["status"] == "queued" and (why := self._gate(j)):
                    self._fail(j, f"refused by the consent gate: {why}")
                elif j["kind"] == "lora_train":
                    self.train_step(j)
                else:
                    self.ugc_step(j)
            except Exception as e:  # noqa: BLE001 - one bad job never stops the loop
                log.exception("%s job %s", j["kind"], j["id"])
                if "consent gate" in str(e) or isinstance(e, ValueError):
                    self._fail(j, str(e))

    # -------------------------------------------------------------- lora_train
    def train_step(self, j: dict) -> None:
        store, p = self.o.store, j["payload"] or {}
        lid = p["lora_id"]
        lora_key, done_key = f"models/loras/{lid}.safetensors", f"models/loras/{lid}/done.json"
        if j["status"] == "running":
            age = time.time() - j["started_at"].timestamp()
            cost = age / 3600 * LORA_GPU_USD_H
            raw = store.get_bytes(done_key)
            if raw is None and self.pods.status(j["runpod_id"]) not in (None, "EXITED", "TERMINATED") and age < LORA_MAX_S:
                return
            self._stop(j["runpod_id"])
            done = json.loads(raw) if raw else {"ok": False, "error": f"pod gone or over {int(LORA_MAX_S)} s without a result"}
            if not done.get("ok") or not store.exists(lora_key):
                return self._fail(j, done.get("error") or "no LoRA file", cost)
            with self.db.transaction():
                self.db.execute("UPDATE loras SET status='done', r2_key=%s, sha256=%s, cost_usd=%s, samples=%s, updated_at=now() WHERE id=%s",
                                (lora_key, done.get("sha256"), round(cost, 4), Jsonb(done.get("samples") or []), lid))
                self.db.execute("UPDATE characters SET status='trained', updated_at=now() WHERE id=(SELECT character_id FROM loras WHERE id=%s)", (lid,))
                self.db.execute("UPDATE jobs SET status='done', finished_at=now(), result=%s, updated_at=now() WHERE id=%s",
                                (Jsonb({"cost_usd": round(cost, 4), "seconds": int(age), "lora_key": lora_key}), j["id"]))
            from common import alert
            alert(f"Creator OS: LoRA trained ({int(age // 60)} min, ${cost:.2f}). It is in the character's Studio card.")
            return
        if self.pods is None:
            return   # no RUNPOD_API_KEY: waits, visible as queued in the app
        r = self.db.execute("SELECT l.*, c.trigger, c.name FROM loras l JOIN characters c ON c.id=l.character_id WHERE l.id=%s", (lid,)).fetchone()
        refs = self.db.execute("SELECT r2_key, caption FROM character_assets WHERE character_id=%s AND kind='ref' ORDER BY created_at",
                               (r["character_id"],)).fetchall()
        name = f"{r['trigger']}-{str(lid)[:8]}"
        pod_dir = f"/workspace/lora-{lid}/out"
        cfg = to_yaml(build_config(name, r["trigger"], r["base"], int(r["steps"]), int(r["rank"]), pod_dir))
        job = {"lora_key": lora_key, "done_key": done_key, "pod_dir": pod_dir, "config_yaml": cfg,
               "lora_put": presign(store, lora_key, "put"), "done_put": presign(store, done_key, "put"),
               "volume_dir": "/workspace/epalle/ComfyUI/models/loras",
               "sample_puts": [{"key": k, "url": presign(store, k, "put")} for k in (f"models/loras/{lid}/sample-{i}.jpg" for i in range(2))],
               "refs": [{"url": presign(store, x["r2_key"]), "ext": Path(x["r2_key"]).suffix,
                         "caption": (x["caption"] or "").strip() if (x["caption"] or "").lower().startswith(r["trigger"])
                         else f"{r['trigger']} {x['caption'] or ''}".strip()} for x in refs]}
        store.put_bytes(json.dumps(job).encode(), f"models/loras/{lid}/job/job.json")
        store.put_bytes(POD_BOOT.encode(), f"models/loras/{lid}/job/pod_boot.sh")
        pod = self.pods.create(f"lora-{name}", {"LORA_ID": str(lid), "JOB_URL": presign(store, f"models/loras/{lid}/job/job.json"),
                                                "BOOT_URL": presign(store, f"models/loras/{lid}/job/pod_boot.sh")})
        with self.db.transaction():
            self.db.execute("UPDATE jobs SET status='running', runpod_id=%s, attempts=attempts+1, started_at=now(), updated_at=now() WHERE id=%s",
                            (pod, j["id"]))
            self.db.execute("UPDATE loras SET status='training', updated_at=now() WHERE id=%s", (lid,))
        log.info("lora %s: pod %s started (%d refs, %s steps, quote $%s)", lid, pod, len(refs), r["steps"], r["quote_usd"])

    def _stop(self, pod_id: str | None) -> None:
        if pod_id and self.pods:
            try:
                self.pods.terminate(pod_id)
            except Exception as e:  # noqa: BLE001 - logged loudly: a pod left up costs money
                log.error("could not terminate pod %s: %s", pod_id, e)
                from common import alert
                alert(f"Creator OS: could not stop RunPod pod {pod_id} after training. Stop it in the RunPod console.")

    # -------------------------------------------------------------- ugc_gen
    def ugc_step(self, j: dict) -> None:
        jid, pid, p = str(j["id"]), str(j["piece_id"]), dict(j["payload"] or {})
        if j["status"] == "running":
            return self._ugc_poll(j)
        if "script" not in p:
            fut = self.scripts.get(jid)
            if fut is None:
                who = None
                if p.get("character_id"):
                    who = (self.db.execute("SELECT name FROM characters WHERE id=%s", (p["character_id"],)).fetchone() or {}).get("name")
                self.scripts[jid] = self.o.copy_pool.submit(write_script, script_prompt(p, who))
                return
            if not fut.done():
                return
            del self.scripts[jid]
            try:
                p["script"] = fut.result()
            except Exception as e:  # noqa: BLE001
                return self._fail(j, f"script: {e}")
            voice = p.get("voice_id")
            if not voice and p.get("character_id"):
                voice = (self.db.execute("SELECT voice_id FROM characters WHERE id=%s", (p["character_id"],)).fetchone() or {}).get("voice_id")
            with self.db.transaction():
                tts = self.db.execute(
                    "INSERT INTO jobs (kind, piece_id, payload) VALUES ('tts', %s, %s) RETURNING id",
                    (pid, Jsonb({"kind": "tts", "piece_id": pid, "timeout_s": 600,
                                 "tts": {"text": p["script"]["script"], "provider": "fish", **({"voice_id": voice} if voice else {})},
                                 "outputs": [{"path": "voice.wav", "r2_key": f"pieces/{pid}/voice.wav"},
                                             {"path": "words.json", "r2_key": f"pieces/{pid}/words.json"}]}))).fetchone()["id"]
                p["after"] = [str(tts)]
                self.db.execute("UPDATE jobs SET payload=%s, updated_at=now() WHERE id=%s", (Jsonb(p), jid))
                self.db.execute("UPDATE pieces SET hook=%s, caption=coalesce(caption, %s), updated_at=now() WHERE id=%s",
                                (p["script"]["hook"], p["script"]["script"], pid))
            log.info("ugc_gen %s: script written, voice job %s", jid, tts)
            return
        if self.ugc is None or not self.o.deps_done(j):
            return
        job_input = self.ugc_input(j, p)
        rid = self.ugc.run(job_input)
        self.db.execute("UPDATE jobs SET status='running', runpod_id=%s, attempts=attempts+1, started_at=now(), updated_at=now() WHERE id=%s",
                        (rid, jid))
        self.db.execute("UPDATE pieces SET status='rendering', updated_at=now(), stage_times = stage_times || "
                        "jsonb_build_object('rendering', now()) WHERE id=%s", (pid,))
        log.info("ugc_gen %s -> UGC endpoint %s (%s)", jid, rid, job_input["workflow_name"])

    def ugc_input(self, j: dict, p: dict) -> dict:
        """The request for deploy/runpod/ugc/handler.py: presigned inputs, presigned output PUTs, template vars."""
        store, pid = self.o.store, str(j["piece_id"])
        engine = p.get("engine")
        if engine not in UGC_WORKFLOWS:
            raise ValueError(f"unknown engine {engine!r}")
        def inp(name: str, key: str) -> dict:
            return {"name": name, "r2_key": key, "url": presign(store, key)}
        inputs = [inp("voice.wav", f"pieces/{pid}/voice.wav")]
        lora = None
        if p["mode"] == "one_image":
            key = str(p.get("image_key") or "")
            if not re.fullmatch(r"assets/ugc/[0-9a-f-]{36}\.(jpg|png|webp)", key):
                raise ValueError("bad image_key")
            inputs.append(inp("subject" + Path(key).suffix, key))
        else:
            c = self.db.execute("SELECT trigger FROM characters WHERE id=%s", (p["character_id"],)).fetchone()
            ref = self.db.execute("SELECT r2_key FROM character_assets WHERE character_id=%s AND kind='ref' ORDER BY created_at LIMIT 1",
                                  (p["character_id"],)).fetchone()
            if ref:
                inputs.append(inp("subject" + Path(ref["r2_key"]).suffix, ref["r2_key"]))
            if engine == "lora":
                l = self.db.execute("SELECT r2_key FROM loras WHERE character_id=%s AND status='done' ORDER BY created_at DESC LIMIT 1",
                                    (p["character_id"],)).fetchone()
                if not l:
                    raise ValueError("this character has no trained LoRA yet")
                lora = {"name": f"{c['trigger']}.safetensors", "url": presign(store, l["r2_key"])}
        fmt = (self.db.execute("SELECT format FROM pieces WHERE id=%s", (pid,)).fetchone() or {}).get("format", "9x16")
        w, h = {"9x16": (720, 1280), "16x9": (1280, 720), "4x5": (864, 1080)}.get(fmt, (720, 1280))
        return {"job_id": str(j["id"]), "kind": "ugc_gen", "piece_id": pid, "workflow_name": UGC_WORKFLOWS[engine],
                "dry_run": False, "timeout_s": 1800, "inputs": inputs, "lora": lora, "mux_audio": "voice.wav",
                "vars": {"prompt": f"{(p['script'] or {}).get('visual', '')}. UGC selfie video, natural light, handheld phone"[:600],
                         "script": p["script"]["script"][:1500], "width": w, "height": h, "seed": int(uuid.UUID(str(j["id"])).int % 2**31)},
                "outputs": [{"path": "video.mp4", "r2_key": f"pieces/{pid}/video.mp4", "url": presign(store, f"pieces/{pid}/video.mp4", "put")},
                            {"path": "thumb.jpg", "r2_key": f"pieces/{pid}/thumb.jpg", "url": presign(store, f"pieces/{pid}/thumb.jpg", "put")}]}

    def _ugc_poll(self, j: dict) -> None:
        st = self.ugc.status(j["runpod_id"])
        if st.get("status") not in ("COMPLETED", "FAILED", "CANCELLED", "TIMED_OUT"):
            return
        secs = ((st.get("executionTime") or 0) + (st.get("delayTime") or 0)) / 1000
        cost = round(secs * float(os.environ.get("UGC_PRICE_PER_S", os.environ.get("GPU_PRICE_PER_S", "0.00053"))), 6)
        out = st.get("output") or {}
        if st["status"] != "COMPLETED" or not out.get("ok"):
            return self._fail(j, f"{st['status']}: {st.get('error') or out.get('error') or out.get('log_tail')}", cost)
        pid = str(j["piece_id"])
        with self.db.transaction():
            self.db.execute("UPDATE jobs SET status='done', finished_at=now(), result=%s, updated_at=now() WHERE id=%s",
                            (Jsonb({"cost_usd": cost, "seconds": secs, "outputs": out.get("outputs"), "log_tail": out.get("log_tail")}), j["id"]))
            self.db.execute("UPDATE pieces SET status='ready', video_key=%s, thumb_key=%s, duration_s=coalesce(%s, duration_s), "
                            "meta = coalesce(meta,'{}') || '{\"ai_generated\": true}', stage_times = stage_times || "
                            "jsonb_build_object('ready', now()), updated_at=now() WHERE id=%s",
                            (f"pieces/{pid}/video.mp4", f"pieces/{pid}/thumb.jpg", (out.get("qa") or {}).get("duration_s"), pid))
        log.info("ugc_gen %s: piece %s ready ($%s)", j["id"], pid, cost)


if __name__ == "__main__":   # self-check: the gate, the config and the script parser
    signed = {"rights": "owned", "file_key": "characters/x/consent/a.pdf", "by": "James", "at": "2026-12-01"}
    assert consent_ok("fictional", False, {"rights": "owned"})
    assert not consent_ok("real", False, {"rights": "owned"})
    assert consent_ok("real", False, signed)
    assert not consent_ok("real", True, signed) and not consent_ok("real", None, signed)
    assert not consent_ok("fictional", False, {"rights": "unclear"})
    y = to_yaml(build_config("nia-1", "nia_x", "klein-9b", 3000, 16, "/workspace/x"))
    assert "trigger_word: nia_x" in y and "resolution: [512, 768, 1024]" in y and "steps: 3000" in y and "arch: flux2" in y
    assert parse_script('x {"hook":"h","script":"' + "w " * 30 + '","visual":"v"}')["hook"] == "h"
    try:
        parse_script('{"script":"too short"}')
        raise AssertionError("short script accepted")
    except ValueError:
        pass
    assert set(UGC_WORKFLOWS) == {"h3", "wan22", "headswap", "refmod", "lora"}
    print("characters ok")
