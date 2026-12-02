"""Creator OS UGC worker: a RunPod serverless ComfyUI endpoint (built from ngoma infra/runpod/handler.py).

Only installed API templates run: <ROOT>/workflow-api/<name>.json, exported from the ngoma canvases (MiniMax H3
IMG+Audio-To-Video, WAN 2.2 I2V, Klein headswap, H3 RefMod, WAN T2V + LoRA) and named in WORKFLOWS below. A template
marks what changes per job with placeholder strings, replaced here from the request:
    "{{image}}"  the subject image file name (copied into ComfyUI/input/)
    "{{audio}}"  the voice file name (ComfyUI/input/)          "{{lora}}"  the LoRA file name (models/loras/)
    "{{prompt}}" "{{script}}"  text                            "{{width}}" "{{height}}" "{{seed}}"  numbers
Request (deploy/vps/orchestrator/characters.py ugc_input):
    {"job_id", "workflow_name", "dry_run", "inputs": [{"name", "url"}], "lora": {"name", "url"} | null,
     "vars": {...}, "mux_audio": "voice.wav" | null, "outputs": [{"path": "video.mp4"|"thumb.jpg", "r2_key", "url"}]}
Inputs are fetched from presigned R2 GETs, outputs PUT to presigned R2 URLs: the worker holds no storage keys.
Answer: {"job_id", "ok", "outputs": [{"path", "r2_key"}], "seconds", "log_tail", "qa": {"duration_s"}} or {"ok": false, "error"}.
"""
import hashlib
import json
import os
import pathlib
import re
import shutil
import subprocess
import time
import urllib.request

ROOT = pathlib.Path(os.environ.get("EPALLE_ROOT", "/runpod-volume/epalle"))
COMFY = "http://127.0.0.1:8188"
WORKFLOWS = {"ugc-h3-talking", "ugc-wan22-i2v", "ugc-klein-headswap", "ugc-refmod", "ugc-wan-t2v-lora", "smoke-test"}
NAME = re.compile(r"^[A-Za-z0-9_.-]{1,80}$")
URL_OK = re.compile(r"^https://[a-z0-9.-]+\.r2\.cloudflarestorage\.com/")
MAX_INPUT = 200 << 20


def request(path, payload=None):
    data = None if payload is None else json.dumps(payload).encode()
    req = urllib.request.Request(COMFY + path, data=data, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def fetch(url, dest):
    if not URL_OK.match(url):
        raise ValueError("inputs must be presigned R2 URLs")
    with urllib.request.urlopen(url, timeout=600) as r, open(dest, "wb") as f:
        n = 0
        for chunk in iter(lambda: r.read(8 << 20), b""):
            n += len(chunk)
            if n > MAX_INPUT:
                raise ValueError("input over 200 MB")
            f.write(chunk)


def put(url, path):
    if not URL_OK.match(url):
        raise ValueError("outputs must be presigned R2 URLs")
    with open(path, "rb") as f:
        req = urllib.request.Request(url, data=f, method="PUT", headers={"Content-Length": str(os.path.getsize(path))})
        urllib.request.urlopen(req, timeout=1800).close()


def fill(node, vals):
    """Replace "{{name}}" placeholders anywhere in the graph; numbers stay numbers."""
    if isinstance(node, dict):
        return {k: fill(v, vals) for k, v in node.items()}
    if isinstance(node, list):
        return [fill(v, vals) for v in node]
    if isinstance(node, str):
        m = re.fullmatch(r"\{\{(\w+)\}\}", node)
        if m and m.group(1) in vals:
            return vals[m.group(1)]
        return re.sub(r"\{\{(\w+)\}\}", lambda x: str(vals.get(x.group(1), x.group(0))), node)
    return node


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *args], check=True, capture_output=True, timeout=900)


def duration(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                       capture_output=True, text=True, timeout=60)
    try:
        return round(float(r.stdout.strip()), 2)
    except ValueError:
        return None


def handler(job):
    t0 = time.time()
    inp = job.get("input") or {}
    name = inp.get("workflow_name", "smoke-test")
    if name not in WORKFLOWS:
        return {"ok": False, "error": f"workflow {name!r} is not allowed on this endpoint"}
    template = ROOT / "workflow-api" / f"{name}.json"
    if not template.exists():
        return {"ok": False, "error": f"template {name} not installed (export the canvas as API JSON to {template})"}
    raw = template.read_text()
    fingerprint = hashlib.sha256(raw.encode()).hexdigest()
    if inp.get("dry_run", True):
        return {"ok": True, "validated_template": name, "workflow_sha256": fingerprint, "queued": False}
    job_id = re.sub(r"[^A-Za-z0-9_-]", "_", str(inp.get("job_id") or job.get("id")))[:120]
    work = ROOT / "jobs" / job_id
    shutil.rmtree(work, ignore_errors=True)
    work.mkdir(parents=True)
    comfy_in = ROOT / "ComfyUI" / "input" / job_id
    comfy_in.mkdir(parents=True, exist_ok=True)
    vals = {k: v for k, v in (inp.get("vars") or {}).items() if re.fullmatch(r"\w{1,32}", k)}
    try:
        for i in inp.get("inputs") or []:
            if not NAME.match(str(i.get("name", ""))):
                return {"ok": False, "error": "bad input name"}
            fetch(i["url"], comfy_in / i["name"])
            stem = i["name"].rsplit(".", 1)[0]
            vals["image" if stem == "subject" else "audio" if stem == "voice" else stem] = f"{job_id}/{i['name']}"
        lora = inp.get("lora")
        if lora:
            if not NAME.match(str(lora.get("name", ""))) or not lora["name"].endswith(".safetensors"):
                return {"ok": False, "error": "bad lora name"}
            dest = ROOT / "ComfyUI" / "models" / "loras" / lora["name"]
            if not dest.exists():   # the trainer also copies it to the volume; R2 is the fallback
                fetch(lora["url"], dest)
            vals["lora"] = lora["name"]
        graph = fill(json.loads(raw), vals)
        for n in graph.values():
            if n.get("class_type") in ("SaveImage", "VHS_VideoCombine", "SaveVideo"):
                n["inputs"]["filename_prefix"] = f"ugc/{job_id}/out"
        submit = request("/prompt", {"prompt": graph, "client_id": job_id})
        pid = submit.get("prompt_id")
        if not pid:
            return {"ok": False, "error": "ComfyUI rejected the template", "details": submit.get("node_errors", {})}
        limit = time.time() + int(inp.get("timeout_s") or 1800)
        rec = None
        while time.time() < limit:
            data = request("/history/" + pid)
            if pid in data:
                rec = data[pid]
                break
            time.sleep(2)
        if rec is None:
            return {"ok": False, "error": "timed out; the prompt may still be running", "prompt_id": pid}
        if rec.get("status", {}).get("status_str") == "error":
            return {"ok": False, "error": "ComfyUI execution failed", "prompt_id": pid,
                    "log_tail": json.dumps(rec.get("status", {}).get("messages", []))[-1500:]}
        base = (ROOT / "ComfyUI" / "output").resolve()
        files = []
        for node in rec.get("outputs", {}).values():
            for key in ("videos", "gifs", "images"):
                for a in node.get(key, []):
                    p = (base / a.get("subfolder", "") / a.get("filename", "")).resolve()
                    if p.is_relative_to(base) and p.is_file():
                        files.append(p)
        video = next((f for f in files if f.suffix in (".mp4", ".webm", ".mov")), None)
        if video is None:
            return {"ok": False, "error": "the workflow produced no video", "prompt_id": pid}
        final = work / "video.mp4"
        voice = comfy_in / str(inp.get("mux_audio") or "")
        if inp.get("mux_audio") and voice.is_file():   # silent engines (WAN, RefMod) get the Fish voice laid in
            ffmpeg("-i", str(video), "-i", str(voice), "-map", "0:v:0", "-map", "1:a:0", "-c:v", "libx264", "-crf", "19",
                   "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", str(final))
        else:
            ffmpeg("-i", str(video), "-c:v", "libx264", "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "aac",
                   "-movflags", "+faststart", str(final))
        ffmpeg("-ss", "0.5", "-i", str(final), "-frames:v", "1", "-q:v", "3", str(work / "thumb.jpg"))
        done = []
        for o in inp.get("outputs") or []:
            src = work / pathlib.Path(str(o.get("path"))).name
            if src.is_file():
                put(o["url"], src)
                done.append({"path": o["path"], "r2_key": o.get("r2_key")})
        return {"job_id": job_id, "ok": True, "outputs": done, "seconds": round(time.time() - t0, 1),
                "workflow_sha256": fingerprint, "qa": {"duration_s": duration(str(final))}, "log_tail": f"{name} ok"}
    except Exception as e:  # noqa: BLE001 - the orchestrator re-tries / parks the piece
        return {"ok": False, "error": f"{type(e).__name__}: {str(e)[:800]}"}
    finally:
        shutil.rmtree(comfy_in, ignore_errors=True)


if __name__ == "__main__":
    if os.environ.get("SELF_CHECK") == "1":
        g = fill({"1": {"inputs": {"image": "{{image}}", "w": "{{width}}", "text": "say {{script}}"}}},
                 {"image": "j/subject.jpg", "width": 720, "script": "hi"})
        assert g["1"]["inputs"] == {"image": "j/subject.jpg", "w": 720, "text": "say hi"}
        assert handler({"input": {"workflow_name": "rm-rf"}})["ok"] is False
        try:
            fetch("http://evil.example/x", "/tmp/x")
            raise AssertionError("non-R2 url accepted")
        except ValueError:
            pass
        print("ugc handler ok")
        raise SystemExit(0)
    import runpod
    ROOT.mkdir(parents=True, exist_ok=True)
    (ROOT / "logs").mkdir(exist_ok=True)
    log = (ROOT / "logs" / "serverless-ugc.log").open("a")
    proc = subprocess.Popen([str(ROOT / "venv/bin/python"), str(ROOT / "ComfyUI/main.py"), "--listen", "127.0.0.1",
                             "--port", "8188", "--user-directory", str(ROOT / "ComfyUI/user")],
                            cwd=ROOT / "ComfyUI", stdout=log, stderr=subprocess.STDOUT)
    for _ in range(180):
        try:
            request("/system_stats")
            break
        except Exception:  # noqa: BLE001
            if proc.poll() is not None:
                raise RuntimeError("ComfyUI failed to start; see logs/serverless-ugc.log")
            time.sleep(2)
    else:
        raise RuntimeError("ComfyUI startup timeout")
    runpod.serverless.start({"handler": handler})
