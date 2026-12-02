"""Encode-only QA fixes without Claude (on the VPS, or NVENC on a warm RunPod worker): loudness to -14 LUFS (two-pass loudnorm, true peak
-1.5 dBTP) and the bitrate cap (14 Mb/s peak, H.264 high@4.2), re-measured afterwards. Used by the orchestrator when a
render's ONLY QA failures are these encoder settings (the edit itself passed), so a finished piece is never re-planned
or re-rendered for them. CLI: python3 postfix_encode.py <in.mp4> <out.mp4>   ->  prints the new measurements as JSON.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import tarfile
import tempfile
import time
import uuid

ENCODE_ONLY = {"bitrate_peak_mbps", "loudness_lufs", "true_peak_dbtp", "bitrate_mbps"}
TARGET_I, TARGET_TP, MAXRATE = -14.0, -1.5, "14M"


def _run(cmd: list[str]) -> str:
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=3600)
    if r.returncode != 0:
        raise RuntimeError(f"{cmd[0]} failed: {r.stderr[-400:]}")
    return r.stderr + r.stdout


def measure(path: str) -> dict:
    out = _run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"])
    i = re.findall(r"I:\s+(-?[\d.]+) LUFS", out); tp = re.findall(r"Peak:\s+(-?[\d.]+) dBFS", out)
    pk = 0.0   # peak video bitrate over 1 s windows
    pk_raw = _run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "packet=pts_time,size", "-of", "csv=p=0", path])
    win: dict[int, int] = {}
    for line in pk_raw.splitlines():
        p = line.split(",")
        if len(p) >= 2 and p[0] not in ("", "N/A"):
            win[int(float(p[0]))] = win.get(int(float(p[0])), 0) + int(p[1])
    if win:
        pk = max(win.values()) * 8 / 1e6
    return {"loudness_lufs": float(i[-1]) if i else None, "true_peak_dbtp": float(tp[-1]) if tp else None,
            "bitrate_peak_mbps": round(pk, 2)}


AUDIO_ONLY = {"loudness_lufs", "true_peak_dbtp"}


def fix(src: str, dst: str, fails=None) -> dict:
    """Smallest fix that works: loudness-only failures re-encode the AUDIO only (video stream copied, seconds);
    bitrate failures re-encode the video at preset veryfast with the cap."""
    audio_only = bool(fails) and set(fails) <= AUDIO_ONLY
    first = _run(["ffmpeg", "-hide_banner", "-i", src, "-af",
                  f"loudnorm=I={TARGET_I}:TP={TARGET_TP}:LRA=11:print_format=json", "-f", "null", "-"])
    st = json.loads(first[first.rindex("{"):first.rindex("}") + 1])
    af = (f"loudnorm=I={TARGET_I}:TP={TARGET_TP}:LRA=11:measured_I={st['input_i']}:measured_TP={st['input_tp']}:"
          f"measured_LRA={st['input_lra']}:measured_thresh={st['input_thresh']}:offset={st['target_offset']}:linear=true")
    cap = ["-maxrate", "10M", "-bufsize", "10M", "-profile:v", "high", "-level:v", "4.2", "-pix_fmt", "yuv420p", "-g", "60"]
    nvenc = os.environ.get("DAN_VENC") == "h264_nvenc"   # set on the RunPod worker (CONTRACTS "Encoder switch")
    video = (["-c:v", "copy"] if audio_only else
             ["-c:v", "h264_nvenc", "-preset", "p5", "-rc", "vbr", "-cq", "20", *cap] if nvenc else
             ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", *cap])
    _run(["ffmpeg", "-y", "-hide_banner", "-i", src, "-map", "0:v:0", "-map", "0:a:0?", "-af", af, "-ar", "48000",
          *video, "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", dst])
    return measure(dst)


def passes(m: dict) -> bool:
    return (m["loudness_lufs"] is not None and abs(m["loudness_lufs"] - TARGET_I) <= 1.0
            and (m["true_peak_dbtp"] is None or m["true_peak_dbtp"] <= -1.0) and m["bitrate_peak_mbps"] <= 16.0)


# ---------------------------------------------------------------- GPU offload (deploy/runpod, CONTRACTS "CPU offload")
# Rule: a VIDEO re-encode goes to the RunPod worker only when one is already warm (idle >= 1): NVENC does it in
# seconds, and the worker is billed anyway until its idle timeout. A cold start (~9 min queue measured) costs more
# than the ~100 s the 2-vCPU VPS needs, so then (and for audio-only fixes, ~45 s) the VPS keeps it. Any GPU failure
# falls back to the VPS.
GPU_POLL_S, GPU_WAIT_S = 3, 300


def gpu_worth_it(gpu, fails) -> bool:
    if gpu is None or (fails and set(fails) <= AUDIO_ONLY) or os.environ.get("POSTFIX_GPU", "1") == "0":
        return False
    try:
        return int((gpu.health().get("workers") or {}).get("idle") or 0) >= 1
    except Exception:  # noqa: BLE001 - RunPod down: VPS
        return False


def gpu_job(pid: str, key: str, fails) -> tuple[dict, dict]:
    """job.json (render kind + entry, the image already runs these) and the bundle files for one postfix."""
    job_id, out = str(uuid.uuid4()), f"pieces/{pid}/postfix"
    fl = ",".join(sorted(fails or []))
    job = {"job_id": job_id, "kind": "render", "piece_id": pid, "source_id": None,
           "bundle_key": f"bundles/{job_id}.tar.gz", "entry": "postfix.sh", "timeout_s": 600,
           "inputs": [{"r2_key": key, "path": "in/video.mp4"}],
           "outputs": [{"path": "out/video.mp4", "r2_key": f"{out}/video.mp4"},
                       {"path": "out/qa.json", "r2_key": f"{out}/qa.json"}],
           "env": {"DAN_VENC": "h264_nvenc", "POSTFIX_FAILS": fl}}
    sh = 'set -e\necho "::stage postfix"\npython3 postfix_encode.py in/video.mp4 out/video.mp4 "$POSTFIX_FAILS" > out/qa.json\n'
    return job, {"postfix.sh": sh, "postfix_encode.py": open(__file__).read()}


def fix_on_gpu(gpu, store, pid: str, key: str, fails, dst: str) -> tuple[dict, float]:
    """Runs one postfix on the warm worker; dst gets the new video. Returns (measurements, billed seconds)."""
    job, files = gpu_job(pid, key, fails)
    with tempfile.TemporaryDirectory() as tmp:
        tgz = os.path.join(tmp, "b.tar.gz")
        with tarfile.open(tgz, "w:gz") as t:
            for name, text in files.items():
                p = os.path.join(tmp, name); open(p, "w").write(text); t.add(p, arcname=name)
        store.put_file(tgz, job["bundle_key"])
    rid, t0 = gpu.run(job), time.time()
    while True:
        st = gpu.status(rid)
        if st.get("status") in ("COMPLETED", "FAILED", "CANCELLED", "TIMED_OUT"):
            break
        if time.time() - t0 > GPU_WAIT_S:
            gpu.cancel(rid); raise TimeoutError(f"postfix GPU job {rid} not done in {GPU_WAIT_S} s")
        time.sleep(GPU_POLL_S)
    secs = ((st.get("executionTime") or 0) + (st.get("delayTime") or 0)) / 1000
    out = st.get("output") or {}
    if not out.get("ok") or not out.get("qa"):
        raise RuntimeError(f"postfix GPU job {rid}: {out.get('error') or st.get('error') or st.get('status')}")
    store.get_file(job["outputs"][0]["r2_key"], dst)
    return out["qa"], secs


if __name__ == "__main__":
    if len(sys.argv) == 4:   # the GPU bundle passes the failing checks (empty = full re-encode)
        print(json.dumps(fix(sys.argv[1], sys.argv[2], fails=set(filter(None, sys.argv[3].split(","))) or None)))
        sys.exit()
    if len(sys.argv) == 3:
        print(json.dumps(fix(sys.argv[1], sys.argv[2])))
    else:   # self-check on a generated clip: loud tone + noise video
        import os, tempfile
        d = tempfile.mkdtemp(); a = os.path.join(d, "a.mp4"); b = os.path.join(d, "b.mp4")
        _run(["ffmpeg", "-y", "-f", "lavfi", "-i", "testsrc2=size=1080x1920:rate=30:duration=4", "-f", "lavfi",
              "-i", "sine=frequency=440:duration=4:sample_rate=48000", "-af", "volume=-24dB", "-c:v", "libx264",
              "-crf", "1", "-c:a", "aac", "-shortest", a])
        m = fix(a, b)
        assert passes(m), m
        c = os.path.join(d, "c.mp4"); _run(["ffmpeg", "-y", "-i", a, "-c:v", "libx264", "-crf", "23", "-maxrate", "5M", "-bufsize", "5M", "-c:a", "aac", c])
        e = os.path.join(d, "e.mp4"); m2 = fix(c, e, fails={"loudness_lufs"})
        assert passes(m2), m2
        j, files = gpu_job("00000000-0000-0000-0000-000000000000", "pieces/x/video.mp4", {"bitrate_peak_mbps"})
        assert {o["r2_key"].rsplit("/", 2)[0] for o in j["outputs"]} == {"pieces/00000000-0000-0000-0000-000000000000"}
        assert set(files) == {"postfix.sh", "postfix_encode.py"} and "SECRET" not in json.dumps(j["env"])
        assert not gpu_worth_it(None, {"bitrate_peak_mbps"})

        class _G:  # a warm endpoint
            def health(self): return {"workers": {"idle": 1}}
        assert gpu_worth_it(_G(), {"bitrate_peak_mbps"}) and not gpu_worth_it(_G(), {"loudness_lufs"})
        print("postfix ok", m, "| audio-only", m2, "| gpu job ok")
