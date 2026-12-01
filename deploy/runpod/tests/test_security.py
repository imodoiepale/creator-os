"""Security tests for the GPU handler (deploy/SECURITY.md F2, F4). Runs on the Mac, no GPU, no R2:
   python3 deploy/runpod/tests/test_security.py
1. output keys outside the job's own piece / source folder are refused, and nothing is uploaded
2. the bundle never sees secrets: not the worker's R2/ElevenLabs/RunPod keys, not *_KEY/_SECRET/_TOKEN from job env
3. a symlinked output (pointing outside the job folder) is refused
4. a normal job still renders and uploads its outputs"""
import json
import os
import sys
import tempfile
import uuid
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
os.environ.update({"R2_ACCESS_KEY_ID": "AKIA-CANARY-R2", "R2_SECRET_ACCESS_KEY": "canary-r2-secret",
                   "ELEVENLABS_API_KEY": "canary-eleven", "RUNPOD_AI_API_KEY": "canary-runpod",
                   "SOME_NEW_TOKEN": "canary-new"})
import handler  # noqa: E402

fails = []


def check(name, ok, detail=""):
    print(("PASS  " if ok else "FAIL  ") + name + (f"  ({detail})" if detail and not ok else ""))
    if not ok:
        fails.append(name)


pid, sid = str(uuid.uuid4()), str(uuid.uuid4())
job = {"kind": "render", "piece_id": pid, "source_id": sid}
ok_keys = [f"pieces/{pid}/video.mp4", f"pieces/{pid}/qa.json"]
bad_keys = [f"pieces/{uuid.uuid4()}/video.mp4", f"sources/{sid}/original.mp4", f"pieces/{pid}/../x/video.mp4",
            f"/pieces/{pid}/video.mp4", f"pieces/{pid}/", "bundles/x.tar.gz", f" pieces/{pid}/v.mp4", None]
check("allowed_output accepts the job's own piece folder", all(handler.allowed_output(k, job) for k in ok_keys))
check("allowed_output refuses other pieces, sources, traversal, absolute, empty",
      not any(handler.allowed_output(k, job) for k in bad_keys),
      str([k for k in bad_keys if handler.allowed_output(k, job)]))
tjob = {"kind": "transcribe", "source_id": sid}
check("transcribe may only write its source's transcript",
      handler.allowed_output(f"sources/{sid}/transcript.json", tjob) and not handler.allowed_output(f"sources/{sid}/original.mp4", tjob))
check("a job without a piece id cannot write anything", not handler.allowed_output("pieces//video.mp4", {"kind": "render"}))


def run(outputs, script, env=None):
    root = Path(tempfile.mkdtemp(prefix="sec-root-"))
    jid = str(uuid.uuid4())
    bdir = root / "bundles" / jid
    bdir.mkdir(parents=True)
    (bdir / "render.sh").write_text("#!/bin/bash\nset -e\nmkdir -p out\n" + script)
    j = {"job_id": jid, "kind": "render", "piece_id": pid, "source_id": sid, "entry": "render.sh",
         "inputs": [], "outputs": outputs, "env": env or {}, "timeout_s": 60, "bundle_key": f"bundles/{jid}"}
    res = handler.run_job(j, handler.LocalStore(root), local=True)
    return res, root


res, root = run([{"path": "out/env.txt", "r2_key": f"pieces/{pid}/env.txt"}],
                "env > out/env.txt\n", env={"MY_API_KEY": "canary-jobenv", "LANGUAGE": "en"})
envtxt = (root / "pieces" / pid / "env.txt").read_text() if (root / "pieces" / pid / "env.txt").exists() else ""
check("a normal job renders and uploads its own outputs", res["ok"] and envtxt, json.dumps(res)[:300])
leaked = [c for c in ("canary-r2-secret", "AKIA-CANARY-R2", "canary-eleven", "canary-runpod", "canary-new", "canary-jobenv") if c in envtxt]
check("the bundle sees no secret (worker env or job env)", not leaked, f"leaked {leaked}")
check("ordinary job env still reaches the bundle", "LANGUAGE=en" in envtxt)

other = str(uuid.uuid4())
res, root = run([{"path": "out/video.mp4", "r2_key": f"pieces/{other}/video.mp4"}], "echo x > out/video.mp4\n")
check("a job writing another piece's video fails", not res["ok"] and not (root / "pieces" / other).exists(), json.dumps(res)[:300])

res, root = run([{"path": "out/video.mp4", "r2_key": f"pieces/{pid}/video.mp4"}], "ln -s /etc/hosts out/video.mp4\n")
check("a symlinked output is refused", not res["ok"] and not (root / "pieces" / pid / "video.mp4").exists(), json.dumps(res)[:300])

print(f"\n{'FAIL' if fails else 'PASS'}: {len(fails)} failed")
sys.exit(1 if fails else 0)
