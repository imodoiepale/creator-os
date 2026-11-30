"""Dan Autopilot GPU worker: runs one render bundle (deploy/CONTRACTS.md "Render bundle").

RunPod serverless:   the image's CMD runs `python -u handler.py`; event["input"] is job.json.
Local (this Mac):    python3 deploy/runpod/handler.py --local job.json --root <dir>
                     R2 keys become files under <dir> (sources/..., bundles/<job_id>.tar.gz or
                     bundles/<job_id>/, pieces/...). DAN_VENC is forced to libx264 unless --keep-venc.

Per job: fetch inputs + bundle -> run `entry` (bash) in the job folder with the job env and timeout
-> upload outputs -> return {"job_id", "ok", "outputs", "seconds", "log_tail", "timing", "stages", "qa"?}.
The bundle is job["bundle_key"] when the orchestrator sends it (null = no bundle), else bundles/<job_id>.tar.gz.
"qa" is the parsed out/.../qa.json when the job declares one. ok=false means an infra failure (entry exit != 0,
timeout, missing output); a QA failure is ok=true + qa.pass=false.
kind "transcribe" with no entry is built in: faster-whisper (WHISPER_MODEL, default large-v3), word timestamps ->
transcript.json as a list of segments {"s", "e", "t", "w": [[start, end, word, probability], ...]}.
kind "tts" with no entry is built in: DepthMe's ElevenLabs voice -> voice.wav (48 kHz mono) + words.json
([{"w","s","e"}], the DepthMe templates' word timings). job["tts"] = {"text" | "text_path", "voice_id"?, "model"?,
"settings"?}. Key and voice: ELEVENLABS_API_KEY / DEPTHME_VOICE_ID from the job env, else the worker env (an endpoint
secret is better: a job env travels in the RunPod request). Never logged. TTS_MOCK=1 = a local stand-in voice.

Env the entry script sees: DAN_VENC, DAN_ENGINE (/opt/dan-engine in the image, the repo locally),
DAN_TOOLS (engine tools/, has venc.py), DAN_ASSETS (/assets in the image, library/ locally), DAN_JOB_ID, DAN_PIECE_ID, DAN_SOURCE_ID, plus the job's "env".
A line `::stage <name>` printed by the entry starts a timed stage (bench.sh uses it).

R2 env (worker only, set as RunPod endpoint secrets): R2_ACCOUNT_ID, R2_ACCESS_KEY_ID,
R2_SECRET_ACCESS_KEY, R2_BUCKET (optional R2_ENDPOINT overrides the account URL).
"""
import argparse
import json
import os
import shutil
import re
import subprocess
import sys
import tarfile
import tempfile
import time
from pathlib import Path, PurePosixPath

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
LOG_TAIL = 4000


def _default(var, image_path, local_path):
    v = os.environ.get(var)
    if v:
        return v
    return image_path if Path(image_path).exists() else str(local_path)


DAN_ENGINE = _default("DAN_ENGINE", "/opt/dan-engine", REPO)          # engine code: tools/, vendor/
DAN_TOOLS = _default("DAN_TOOLS", f"{DAN_ENGINE}/tools", Path(DAN_ENGINE) / "tools")
DAN_ASSETS = _default("DAN_ASSETS", "/assets", REPO / "library")
VOLUME_ASSETS = os.environ.get("DAN_VOLUME_ASSETS", "/runpod-volume/assets")  # big assets on a network volume


def link_volume_assets():
    """NOT RECOMMENDED (CONTRACTS "Storage and cost rules": no network volume, it bills monthly while idle).
    Everything bundles use is baked into /assets. Kept only so a volume, if someone attaches one anyway,
    is linked in next to the baked folders instead of being ignored. No volume = no-op."""
    vol, dst = Path(VOLUME_ASSETS), Path(DAN_ASSETS)
    if not vol.is_dir() or not dst.is_dir():
        return []
    linked = []

    def merge(src, to):  # link what is missing; descend where both sides have a real folder
        for x in sorted(src.iterdir()):
            t = to / x.name
            if x.is_dir() and t.is_dir() and not t.is_symlink():
                merge(x, t)
            elif not t.exists() and not t.is_symlink():
                t.symlink_to(x); linked.append(str(t))
    merge(vol, dst)
    lib = Path(DAN_ENGINE) / "library"  # engine paths (…/library/broll) resolve too
    if lib.is_dir():
        for x in dst.iterdir():
            if not (lib / x.name).exists():
                (lib / x.name).symlink_to(x)
    return linked


WORK_BASE = os.environ.get("DAN_WORK", "/tmp/dan-jobs")


def safe_rel(p):
    """Bundle paths must stay inside the job folder."""
    pp = PurePosixPath(p)
    if pp.is_absolute() or ".." in pp.parts or not str(pp).strip():
        raise ValueError(f"unsafe path in job: {p!r}")
    return Path(*pp.parts)


# ---------------------------------------------------------------- what a job may touch (deploy/SECURITY.md F4, F2)
_UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")


def allowed_output(key, job):
    """job.json is written by Claude (model output): a job may only write its own piece's folder, or its
    source's transcript. Without this a prompt-injected plan could overwrite another piece's video (which
    Dan would then approve) or a raw source."""
    if not isinstance(key, str) or key != key.strip() or key.startswith("/") or ".." in key.split("/"):
        return False
    kind = job.get("kind", "render")
    sid, pid = str(job.get("source_id") or ""), str(job.get("piece_id") or "")
    if kind == "transcribe":
        return bool(_UUID.match(sid)) and key == f"sources/{sid}/transcript.json"
    return bool(_UUID.match(pid)) and key.startswith(f"pieces/{pid}/") and len(key) > len(f"pieces/{pid}/")


# The bundle gets a fresh env built from this allowlist, never a copy of the worker's env: RunPod injects
# endpoint secrets (R2, ElevenLabs, anything added later) into the worker env, and a deny-list misses new ones.
BUNDLE_ENV_KEEP = {"PATH", "LANG", "LC_ALL", "TZ", "TERM", "HF_HOME", "HF_HUB_OFFLINE", "HF_HUB_DISABLE_TELEMETRY",
                   "LD_LIBRARY_PATH", "CUDA_VISIBLE_DEVICES", "NVIDIA_VISIBLE_DEVICES", "NVIDIA_DRIVER_CAPABILITIES",
                   "VIRTUAL_ENV", "PYTHONUNBUFFERED", "R2_BUCKET"}
BUNDLE_ENV_PREFIXES = ("DAN_", "HYPERFRAMES_", "UV_", "NODE_", "PLAYWRIGHT_", "CUDA_", "NVIDIA_")
SECRET_HINT = re.compile(r"(KEY|SECRET|TOKEN|PASSWORD|CREDENTIAL|WEBHOOK)", re.I)


def bundle_env(base):
    env = {k: v for k, v in base.items()
           if (k in BUNDLE_ENV_KEEP or k.startswith(BUNDLE_ENV_PREFIXES)) and not SECRET_HINT.search(k)}
    return env


# Entry scripts run as this unprivileged user when the handler is root (the image creates it). As root, a
# bundle could read the handler's own environment (R2 keys) from /proc/1/environ; as another uid it cannot.
RENDER_UID = int(os.environ.get("DAN_RENDER_UID", "0") or 0)


def _drop_to_render_user(work):
    if not RENDER_UID or os.geteuid() != 0:
        return {}
    for root, dirs, files in os.walk(work):
        for n in dirs + files:
            try:
                os.lchown(os.path.join(root, n), RENDER_UID, RENDER_UID)
            except OSError:
                pass
    os.chown(work, RENDER_UID, RENDER_UID)
    return {"user": RENDER_UID, "group": RENDER_UID, "extra_groups": []}


# ---------------------------------------------------------------- storage
class LocalStore:
    def __init__(self, root):
        self.root = Path(root).resolve()

    def _p(self, key):
        return self.root / safe_rel(key)

    def get(self, key, dest):
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(self._p(key), dest)

    def exists(self, key):
        return self._p(key).exists()

    def get_bundle(self, key, dest):
        d = self.root / safe_rel(key[:-len(".tar.gz")] if key.endswith(".tar.gz") else key)
        if d.is_dir():  # an unpacked bundle folder is fine locally
            shutil.copytree(d, dest, dirs_exist_ok=True)
            return True
        if self.exists(key):
            tmp = dest / ".bundle.tar.gz"
            self.get(key, tmp)
            _untar(tmp, dest)
            return True
        return False

    def put(self, src, key):
        out = self._p(key)
        out.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, out)


class R2Store:
    def __init__(self):
        import boto3
        from botocore.config import Config
        ep = os.environ.get("R2_ENDPOINT") or f"https://{os.environ['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com"
        self.bucket = os.environ["R2_BUCKET"]
        self.s3 = boto3.client("s3", endpoint_url=ep, region_name="auto",
                               aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
                               aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
                               config=Config(retries={"max_attempts": 8, "mode": "adaptive"}))
        from boto3.s3.transfer import TransferConfig
        self.tc = TransferConfig(multipart_chunksize=64 * 2**20, max_concurrency=16)

    def get(self, key, dest):
        dest.parent.mkdir(parents=True, exist_ok=True)
        self.s3.download_file(self.bucket, key, str(dest), Config=self.tc)

    def exists(self, key):
        try:
            self.s3.head_object(Bucket=self.bucket, Key=key)
            return True
        except Exception:
            return False

    def get_bundle(self, key, dest):
        if not self.exists(key):
            return False
        tmp = dest / ".bundle.tar.gz"
        self.get(key, tmp)
        _untar(tmp, dest)
        return True

    def put(self, src, key):
        ct = {".mp4": "video/mp4", ".jpg": "image/jpeg", ".json": "application/json"}.get(Path(src).suffix, "application/octet-stream")
        self.s3.upload_file(str(src), self.bucket, key, Config=self.tc, ExtraArgs={"ContentType": ct})


def _untar(tgz, dest):
    with tarfile.open(tgz) as t:
        t.extractall(dest, filter="data")  # refuses absolute paths, .. and device files
    tgz.unlink()
    # a bundle packed as bundle/... : lift its contents up one level
    inner = dest / "bundle"
    if inner.is_dir() and not (dest / "job.json").exists() and (inner / "job.json").exists():
        for x in inner.iterdir():
            shutil.move(str(x), dest / x.name)
        inner.rmdir()


# ---------------------------------------------------------------- transcribe (built in)
_WHISPER = None


def whisper():
    global _WHISPER
    if _WHISPER is None:
        from faster_whisper import WhisperModel
        name = _whisper_name()
        local = Path(os.environ.get("DAN_WHISPER_DIR", "/models/faster-whisper-large-v3"))
        cuda = _has_cuda()
        _WHISPER = WhisperModel(str(local) if local.exists() and name == "large-v3" else name,
                                device="cuda" if cuda else "cpu",
                                compute_type="float16" if cuda else "int8")
    return _WHISPER


def _whisper_name():
    return os.environ.get("WHISPER_MODEL") or os.environ.get("DAN_WHISPER_MODEL") or "large-v3"


def _has_cuda():
    try:
        import ctranslate2
        return ctranslate2.get_cuda_device_count() > 0
    except Exception:
        return False


def transcribe(src, out, language=None, log=print):
    wav = out.with_suffix(".16k.wav")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-vn", "-ac", "1", "-ar", "16000", str(wav)], check=True)
    segs, info = whisper().transcribe(str(wav), word_timestamps=True, vad_filter=True, language=language,
                                      beam_size=5, condition_on_previous_text=False)
    res = []
    for s in segs:
        res.append({"s": round(s.start, 3), "e": round(s.end, 3), "t": s.text.strip(),
                    "w": [[round(w.start, 3), round(w.end, 3), w.word, round(w.probability, 3)] for w in (s.words or [])]})
        log(f"transcribe {round(s.end)}/{round(info.duration)} s")
    wav.unlink(missing_ok=True)
    out.parent.mkdir(parents=True, exist_ok=True)
    # the shape the recipes read (dan-shorts-chop references/server-mode.md 1, masterpiece tx2, book-doc vo/tx.json):
    # a list of segments {"s", "e", "t", "w": [[start, end, word, probability], ...]}
    out.write_text(json.dumps(res, ensure_ascii=False))
    log(f"transcript: {len(res)} segments, {info.duration:.0f} s, language {info.language}, model {_whisper_name()}")


# ---------------------------------------------------------------- tts (built in): DepthMe's ElevenLabs voice
ELEVEN_URL = "https://api.elevenlabs.io/v1/text-to-speech/{voice}/with-timestamps?output_format=mp3_44100_128"


def tts_words(chars, starts, ends):
    """ElevenLabs character alignment -> [{"w","s","e"}] words (punctuation stays on its word, like words.py)"""
    words, cur = [], None
    for ch, a, b in zip(chars, starts, ends):
        if ch.isspace():
            if cur: words.append(cur); cur = None
            continue
        if cur is None: cur = {"w": "", "s": round(float(a), 3), "e": round(float(b), 3)}
        cur["w"] += ch; cur["e"] = round(float(b), 3)
    if cur: words.append(cur)
    return words


def tts_mock(text, wav, log):
    """deterministic stand-in voice (no network, any OS): one soft tone per word, 2.6 words/s, pauses after punctuation"""
    words, t, parts = [], 0.0, []
    for w in text.split():
        d = max(0.16, 0.055 * len(w.strip(".,!?;:")) + 0.08)
        words.append({"w": w, "s": round(t, 3), "e": round(t + d, 3)})
        parts.append((t, d)); t += d + (0.32 if w[-1] in ".!?" else 0.14 if w[-1] in ",;:" else 0.05)
    import array, math, wave
    sr = 48000; buf = array.array("h", bytes(2 * int((t + 0.3) * sr)))
    for i, (a, d) in enumerate(parts):          # a soft tone per word with 15 ms fades
        f, i0, n = 196 + 20 * (i % 3), int(a * sr), int(d * sr); fd = int(0.015 * sr)
        for k in range(n):
            env = min(1.0, k / fd, (n - k) / fd)
            buf[i0 + k] = int(8000 * env * math.sin(2 * math.pi * f * k / sr))
    with wave.open(str(wav), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(buf.tobytes())
    log(f"tts mock: {len(words)} words, {t:.1f} s")
    return words


def tts_job(job, work, log):
    spec = job.get("tts") or {}
    env = {**os.environ, **{k: str(v) for k, v in (job.get("env") or {}).items()}}
    text = spec.get("text") or (work / safe_rel(spec["text_path"])).read_text()
    text = " ".join(text.split())
    outs = job.get("outputs") or []
    wav = work / safe_rel(next((o["path"] for o in outs if o["path"].endswith(".wav")), "out/voice.wav"))
    wj = work / safe_rel(next((o["path"] for o in outs if o["path"].endswith(".json")), "out/words.json"))
    wav.parent.mkdir(parents=True, exist_ok=True); wj.parent.mkdir(parents=True, exist_ok=True)
    if env.get("TTS_MOCK") == "1":
        words = tts_mock(text, wav, log)
    elif env.get("FISH_API_KEY") and (spec.get("provider") or env.get("TTS_PROVIDER") or "fish") == "fish":
        # Fish Audio (our own professional voices). drama-3 = the acting model: [free-text direction] and
        # <emphasis>/<slow>/<whisper>… tags. Fish returns audio only, so words come from whisper on that audio.
        import urllib.request, urllib.error
        voice = spec.get("voice_id") or env.get("FISH_VOICE_ID") or env.get("DEPTHME_VOICE_ID")
        model = spec.get("model") or env.get("FISH_TTS_MODEL") or "drama-3"
        body = {"text": text, "reference_id": voice, "format": "wav", "sample_rate": 48000, "normalize": True}
        req = urllib.request.Request("https://api.fish.audio/v1/tts", data=json.dumps(body).encode(), method="POST",
                                     headers={"Authorization": f"Bearer {env['FISH_API_KEY']}", "model": model,
                                              "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=600) as r:
                raw = wav.with_suffix(".fish.wav"); raw.write_bytes(r.read())
        except urllib.error.HTTPError as e:   # status and Fish's message only, never the key
            raise RuntimeError(f"Fish HTTP {e.code}: {e.read()[:300].decode(errors='replace')}") from None
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", str(wav)], check=True)
        raw.unlink()
        tx = wj.with_suffix(".tx.json"); transcribe(wav, tx, language=spec.get("language", "en"), log=log)
        words = [{"w": w[2].strip(), "s": w[0], "e": w[1]} for seg in json.loads(tx.read_text()) for w in seg["w"] if w[2].strip()]
        tx.unlink()
        log(f"tts: {len(words)} words, fish voice {str(voice)[:4]}…, model {model}")
    else:
        key, voice = env.get("ELEVENLABS_API_KEY"), spec.get("voice_id") or env.get("DEPTHME_VOICE_ID")
        if not key or not voice:
            raise ValueError("tts needs ELEVENLABS_API_KEY and DEPTHME_VOICE_ID (job env or endpoint secret)")
        import base64, urllib.request, urllib.error
        body = {"text": text, "model_id": spec.get("model", "eleven_multilingual_v2"),
                "voice_settings": spec.get("settings") or {"stability": 0.5, "similarity_boost": 0.8, "style": 0.0, "use_speaker_boost": True}}
        req = urllib.request.Request(ELEVEN_URL.format(voice=voice), data=json.dumps(body).encode(), method="POST",
                                     headers={"xi-api-key": key, "Content-Type": "application/json", "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                res = json.loads(r.read())
        except urllib.error.HTTPError as e:   # the status and ElevenLabs' message only, never the key
            raise RuntimeError(f"ElevenLabs HTTP {e.code}: {e.read()[:300].decode(errors='replace')}") from None
        mp3 = wav.with_suffix(".mp3"); mp3.write_bytes(base64.b64decode(res["audio_base64"]))
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(mp3), "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", str(wav)], check=True)
        mp3.unlink()
        al = res.get("alignment") or res.get("normalized_alignment") or {}
        words = tts_words(al.get("characters", []), al.get("character_start_times_seconds", []), al.get("character_end_times_seconds", []))
        log(f"tts: {len(words)} words, voice {voice[:4]}…, model {body['model_id']}")
    wj.write_text(json.dumps(words, separators=(",", ":"), ensure_ascii=False))


# ---------------------------------------------------------------- one job
def run_job(job, store, local=False, keep_venc=False, keep_dir=False):
    t0 = time.time()
    job_id = str(job["job_id"])
    kind = job.get("kind", "render")
    timing, stages, log_lines = {}, [], []
    work = Path(tempfile.mkdtemp(prefix=f"{job_id[:8]}-", dir=_mk(WORK_BASE)))

    def log(msg):
        line = f"[{time.time() - t0:7.1f}s] {msg}"
        log_lines.append(line)
        print(line, file=sys.stderr, flush=True)

    result = {"job_id": job_id, "ok": False, "outputs": [], "seconds": 0, "log_tail": "", "kind": kind}
    try:
        # 1. inputs + bundle
        t = time.time()
        for inp in job.get("inputs", []):
            store.get(inp["r2_key"], work / safe_rel(inp["path"]))
            log(f"in  {inp['r2_key']} -> {inp['path']}")
        # the orchestrator sends bundle_key (null for transcribe); without it the contract key is assumed
        bkey = job["bundle_key"] if "bundle_key" in job else f"bundles/{job_id}.tar.gz"
        has_bundle = bool(bkey) and store.get_bundle(bkey, work)
        if has_bundle:
            log(f"bundle {bkey} unpacked")
        elif bkey and "bundle_key" in job:
            raise FileNotFoundError(f"bundle {bkey} not found")
        timing["download"] = round(time.time() - t, 2)

        # 2. run
        t = time.time()
        entry = job.get("entry")
        for o in job.get("outputs", []):
            (work / safe_rel(o["path"])).parent.mkdir(parents=True, exist_ok=True)
        if kind == "tts" and not entry:
            tts_job(job, work, log)
            rc = 0
        elif kind == "transcribe" and not entry:
            src = work / safe_rel(job["inputs"][0]["path"])
            outs = job.get("outputs") or [{"path": "out/transcript.json"}]
            transcribe(src, work / safe_rel(outs[0]["path"]), (job.get("env") or {}).get("LANGUAGE"), log)
            rc = 0
        else:
            if not entry:
                raise ValueError(f"job kind {kind!r} needs an entry script")
            if not (work / safe_rel(entry)).exists():
                raise FileNotFoundError(f"entry {entry} not in bundle (bundle found: {has_bundle})")
            env = bundle_env(os.environ)
            env.update({"HOME": os.environ.get("DAN_RENDER_HOME", os.environ.get("HOME", "/root")),
                        "DAN_ENGINE": DAN_ENGINE, "DAN_TOOLS": DAN_TOOLS, "DAN_ASSETS": DAN_ASSETS, "DAN_JOB_ID": job_id,
                        "DAN_PIECE_ID": str(job.get("piece_id") or ""), "DAN_SOURCE_ID": str(job.get("source_id") or ""),
                        "DAN_JOB_DIR": str(work), "PYTHONUNBUFFERED": "1"})
            env.setdefault("DAN_VENC", "libx264" if local else "h264_nvenc")
            env.update({k: str(v) for k, v in (job.get("env") or {}).items()})
            if local and not keep_venc:
                env["DAN_VENC"] = "libx264"
            for k in [k for k in env if SECRET_HINT.search(k)]:
                env.pop(k, None)  # the bundle never sees storage, RunPod or ElevenLabs secrets, even via job env
            log(f"run {entry} (DAN_VENC={env['DAN_VENC']}, timeout {job.get('timeout_s', 3600)} s)")
            rc = _run(["bash", str(safe_rel(entry))], work, env, min(int(job.get("timeout_s", 3600)), MAX_TIMEOUT_S), log, stages,
                      **_drop_to_render_user(work))
        timing["run"] = round(time.time() - t, 2)

        # 3. outputs
        t = time.time()
        missing = []
        for o in job.get("outputs", []):
            if not allowed_output(o.get("r2_key"), job):
                raise ValueError(f"output key {o.get('r2_key')!r} is outside this job's piece/source folder")
            p = work / safe_rel(o["path"])
            if p.is_symlink():
                raise ValueError(f"output {o['path']} is a symlink")  # a bundle must not upload files outside its folder
            if p.exists() and p.stat().st_size > 0:
                store.put(p, o["r2_key"])
                result["outputs"].append({"path": o["path"], "r2_key": o["r2_key"], "bytes": p.stat().st_size})
                log(f"out {o['path']} -> {o['r2_key']} ({p.stat().st_size / 1e6:.1f} MB)")
            else:
                missing.append(o["path"])
        timing["upload"] = round(time.time() - t, 2)
        qa = next((work / safe_rel(o["path"]) for o in job.get("outputs", []) if o["path"].endswith("qa.json")), None)
        if qa and qa.exists():
            try:
                result["qa"] = json.loads(qa.read_text())
            except ValueError:
                log("qa.json is not valid JSON")
        if missing:
            log(f"missing outputs: {missing}")
        result["ok"] = rc == 0 and not missing
        if rc != 0:
            result["error"] = f"entry exited {rc}"
        elif missing:
            result["error"] = f"missing outputs: {missing}"
    except Exception as e:  # report, never crash the worker
        log(f"ERROR {type(e).__name__}: {e}")
        result["error"] = f"{type(e).__name__}: {e}"
    finally:
        result["seconds"] = round(time.time() - t0, 2)      # this job's own wall time on the worker (lane C logs cost per job)
        if os.environ.get("GPU_PRICE_PER_S"):
            result["cost_usd_est"] = round(result["seconds"] * float(os.environ["GPU_PRICE_PER_S"]), 5)
        result["timing"] = timing
        result["stages"] = stages
        result["log_tail"] = "\n".join(log_lines)[-LOG_TAIL:]
        if keep_dir:
            result["work_dir"] = str(work)
        else:
            shutil.rmtree(work, ignore_errors=True)
    return result


def _mk(p):
    Path(p).mkdir(parents=True, exist_ok=True)
    return p


MAX_TIMEOUT_S = int(os.environ.get("DAN_MAX_TIMEOUT_S", "7200"))


def _run(cmd, cwd, env, timeout, log, stages, **popen_user):
    """Run the entry in its own process group, stream its output into the log, time `::stage <name>` sections,
    enforce the timeout. When the entry exits (or times out) the WHOLE group is killed and the reader is joined, so
    nothing it started in the background (a preview server, a stray ffmpeg, Chrome) outlives the job, holds the
    output pipe open, or keeps a worker busy (= billed) after the handler has returned."""
    import signal, threading
    p = subprocess.Popen(cmd, cwd=cwd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                         bufsize=1, start_new_session=True, **popen_user)
    state = {"cur": None}

    def reader():
        for line in p.stdout:
            line = line.rstrip("\n")
            if line.startswith("::stage "):
                now = time.time(); cur = state["cur"]
                if cur and "_t" in cur:
                    cur["seconds"] = round(now - cur.pop("_t"), 2)
                state["cur"] = {"name": line[8:].strip(), "_t": now}; stages.append(state["cur"])
            log("  | " + line)
    rt = threading.Thread(target=reader, daemon=True); rt.start()
    try:
        rc = p.wait(timeout=timeout); timed_out = False
    except subprocess.TimeoutExpired:
        rc, timed_out = 124, True
    try:
        os.killpg(p.pid, signal.SIGKILL)          # the entry and anything it left running
    except (ProcessLookupError, PermissionError):
        pass
    if timed_out:
        p.wait()
    rt.join(timeout=5)                             # a grandchild that escaped the group cannot hang the job
    try:
        p.stdout.close()
    except Exception:
        pass
    cur = state["cur"]
    if cur and "_t" in cur:
        cur["seconds"] = round(time.time() - cur.pop("_t"), 2)
    if timed_out:
        log(f"TIMEOUT after {timeout} s: killed")
    return rc


# ---------------------------------------------------------------- entry points
def runpod_handler(event):
    job = event.get("input") or {}
    if not job.get("job_id"):
        return {"ok": False, "error": "input must be a job.json with job_id"}
    return run_job(job, R2Store())


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--local", metavar="JOB_JSON", help="run one job.json against local folders instead of R2")
    ap.add_argument("--root", help="folder that stands in for the R2 bucket (with --local)")
    ap.add_argument("--keep-venc", action="store_true", help="keep the job's DAN_VENC (e.g. h264_nvenc on a local GPU box)")
    ap.add_argument("--keep-dir", action="store_true", help="keep the job folder for inspection")
    a = ap.parse_args()
    if a.local:
        if not a.root:
            ap.error("--local needs --root")
        job = json.loads(Path(a.local).read_text())
        res = run_job(job, LocalStore(a.root), local=True, keep_venc=a.keep_venc, keep_dir=a.keep_dir)
        print(json.dumps(res, indent=2), flush=True)
        sys.stderr.flush()
        os._exit(0 if res["ok"] else 1)  # skip interpreter teardown: ctranslate2 aborts in it on macOS
    import runpod
    linked = link_volume_assets()
    print(f"worker up: engine {DAN_ENGINE}, assets {DAN_ASSETS} (+{len(linked)} from {VOLUME_ASSETS})", flush=True)
    runpod.serverless.start({"handler": runpod_handler})


if __name__ == "__main__":
    main()
