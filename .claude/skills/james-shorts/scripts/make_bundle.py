#!/usr/bin/env python3
"""Write one render bundle (deploy/CONTRACTS.md "Render bundle") from a plan made by build_plan.py.

    python3 make_bundle.py --plan plan.json --piece-id <uuid> --session-id <uuid> \
        --camera-source <uuid> --camera-ext mov [--screen-source <uuid> --screen-ext mp4] \
        [--kit-key kit/james-kit-2.tar.gz] [--job-id <uuid>] [--timeout 900] --out bundles

Writes bundles/<job_id>/{job.json, render.sh, plan.json} and bundles/<job_id>.tar.gz (files at the archive root).
The plan is rewritten for the worker: camera -> in/camera.<ext>, screen -> in/screen.<ext>, kit -> "." (render.sh
unpacks in/kit.tar.gz into the job folder), out -> out/video.mp4. A graded camera plate is only kept if it is
an R2 input too (--graded-key); otherwise the plan drops it and the camera renders ungraded.
Fails if any Mac path is left in the plan.
"""
import json
import re
import shutil
import sys
import tarfile
import uuid
from pathlib import Path

RENDER_SH = """#!/usr/bin/env bash
# James render bundle entry. Runs in the job folder: in/camera.*, in/screen.* (if any), in/kit.tar.gz, plan.json.
set -euo pipefail
tar -xzf in/kit.tar.gz            # render_short.py, fonts/, mesh_v.mp4, end_v.mp4, textures/, sfx/, music/, models/
# the repo's render code + house look ride in the bundle (repo/), so look and code fixes ship without repacking the kit
for f in repo/*.py repo/*.json; do if [ -f "$f" ]; then cp -f "$f" .; fi; done
mkdir -p out
echo "::stage render"
python3 render_short.py plan.json # writes out/video.mp4 (+ out/video_no_music.mp4), out/thumb.jpg, out/qa.json; encodes via $DAN_VENC
"""


def arg(a, k, d=None):
    return a[a.index(k) + 1] if k in a else d


def main():
    a = sys.argv[1:]
    need = ["--plan", "--piece-id", "--session-id", "--camera-source", "--camera-ext"]
    if any(k not in a for k in need):
        sys.exit(__doc__)
    plan = json.loads(Path(arg(a, "--plan")).read_text())
    job_id = arg(a, "--job-id") or str(uuid.uuid4())
    piece, session = arg(a, "--piece-id"), arg(a, "--session-id")
    cam_src, cam_ext = arg(a, "--camera-source"), arg(a, "--camera-ext").lstrip(".")
    scr_src, scr_ext = arg(a, "--screen-source"), (arg(a, "--screen-ext") or "mp4").lstrip(".")
    kit_key = arg(a, "--kit-key", "kit/james-kit-2.tar.gz")
    out = Path(arg(a, "--out", "bundles")) / job_id
    out.mkdir(parents=True, exist_ok=True)

    inputs = [{"r2_key": f"sources/{cam_src}/original.{cam_ext}", "path": f"in/camera.{cam_ext}"}]
    plan["camera"] = f"in/camera.{cam_ext}"
    if plan.get("screen") and scr_src:
        inputs.append({"r2_key": f"sources/{scr_src}/original.{scr_ext}", "path": f"in/screen.{scr_ext}"})
        plan["screen"] = f"in/screen.{scr_ext}"
    else:
        plan["screen"] = None
        for s in plan["shots"]:
            s["state"] = "face" if s["state"] != "face" else s["state"]
    if arg(a, "--graded-key"):
        inputs.append({"r2_key": arg(a, "--graded-key"), "path": "in/camera_graded.mp4"})
        plan["camera_graded"] = "in/camera_graded.mp4"
    else:
        plan["camera_graded"] = None
    # Storyblocks B-roll the planner fetched with sb-fetch: plan["broll"] = [{r2_key, t0, t1, ss?}] (output time)
    for k, b in enumerate(plan.get("broll") or []):
        if str(b.get("r2_key", "")).startswith("storyblocks/"):
            ext = Path(b["r2_key"]).suffix or ".mp4"
            inputs.append({"r2_key": b["r2_key"], "path": f"in/broll_{k}{ext}"})
            b["path"] = f"in/broll_{k}{ext}"
    inputs.append({"r2_key": kit_key, "path": "in/kit.tar.gz"})
    plan.update(kit=".", out="out/video.mp4", piece_id=piece, session_id=session)

    txt = json.dumps(plan, indent=1)
    left = sorted(set(re.findall(r"(/Users/[^\"]+|/Volumes/[^\"]+|~/[^\"]+)", txt)))
    if left:
        sys.exit("Mac paths left in the plan:\n" + "\n".join(left))
    (out / "plan.json").write_text(txt)
    (out / "render.sh").write_text(RENDER_SH)
    (out / "render.sh").chmod(0o755)
    here = Path(__file__).resolve().parent
    (out / "repo").mkdir(exist_ok=True)
    for src in (here / "render_short.py", here / "house.py", here.parent / "house.json"):
        shutil.copyfile(src, out / "repo" / src.name)
    job = {"job_id": job_id, "kind": "render", "piece_id": piece, "source_id": cam_src, "session_id": session,
           "inputs": inputs, "entry": "render.sh",
           "outputs": [{"path": "out/video.mp4", "r2_key": f"pieces/{piece}/video.mp4"},
                       {"path": "out/thumb.jpg", "r2_key": f"pieces/{piece}/thumb.jpg"},
                       {"path": "out/qa.json", "r2_key": f"pieces/{piece}/qa.json"}],
           "env": {"DAN_VENC": "h264_nvenc"}, "timeout_s": int(arg(a, "--timeout", 900))}
    if plan.get("music"):
        job["outputs"].append({"path": "out/video_no_music.mp4", "r2_key": f"pieces/{piece}/video_no_music.mp4"})
    (out / "job.json").write_text(json.dumps(job, indent=2))
    tgz = out.parent / f"{job_id}.tar.gz"
    with tarfile.open(tgz, "w:gz") as t:
        for f in ("job.json", "render.sh", "plan.json", "repo"):
            t.add(out / f, arcname=f)
    print(json.dumps({"job_id": job_id, "dir": str(out), "tar": str(tgz)}))


if __name__ == "__main__":
    main()
