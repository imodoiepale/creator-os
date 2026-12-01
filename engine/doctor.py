"""`engine.py doctor`: one line per requirement - ok / FIX (with the command) / optional.
Stdlib only, so it runs before setup has built anything."""
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PLUG = ROOT / "vendor" / "ai-video-editor" / "plugins"
SETUP = PLUG / "ai-editor" / "skills" / "setup" / "scripts" / "setup.py"
TDFETCH = PLUG / "creator-teardown" / "skills" / "creator-teardown" / "scripts" / "fetch.py"


def line(state, msg, fix=None):
    print(f"  {state:9} {msg}" + (f"\n            fix: {fix}" if fix else ""))
    return state == "FIX"


def main():
    print("danmejia-engine doctor\n")
    bad = 0
    bad += line("ok" if sys.version_info >= (3, 10) else "FIX", f"Python {sys.version.split()[0]}",
                None if sys.version_info >= (3, 10) else "winget install -e --id Python.Python.3.12")
    bad += line("ok" if PLUG.exists() else "FIX", "NextWork ai-video-editor vendored at vendor/",
                None if PLUG.exists() else "the zip is incomplete - re-extract it")
    for b in ("ffmpeg", "ffprobe", "node", "git"):
        ok = bool(shutil.which(b))
        fix = {"ffmpeg": "winget install -e --id Gyan.FFmpeg", "ffprobe": "winget install -e --id Gyan.FFmpeg",
               "node": "winget install -e --id OpenJS.NodeJS.LTS", "git": "winget install -e --id Git.Git"}[b]
        bad += line("ok" if ok else "FIX", b, None if ok else fix + "  (then open a new terminal)")
    free = shutil.disk_usage(ROOT).free / 1e9
    line("ok" if free > 80 else "warning", f"{free:.0f} GB free here (full catalogue + B-roll: plan 50-100 GB)")
    gpu = shutil.which("nvidia-smi") and subprocess.run(["nvidia-smi", "-L"], capture_output=True, text=True).stdout.strip()
    line("ok" if gpu else "optional", f"GPU: {gpu or 'none - Whisper runs on CPU (slower, same result)'}")
    print("\n--- ai-editor (renderer, transcription, venv) ---")
    r = subprocess.run([sys.executable, str(SETUP), "doctor"], capture_output=True, text=True)
    print(r.stdout.strip()[-2500:])
    bad += r.returncode != 0
    print("\n--- creator-teardown ---")
    r = subprocess.run([sys.executable, str(TDFETCH), "doctor"], capture_output=True, text=True, cwd=ROOT)
    print(r.stdout.strip()[-2000:])
    bad += r.returncode != 0
    print("\n--- inputs ---")
    ig = ROOT / "sources" / "instagram_reels.txt"
    n_ig = len([l for l in ig.read_text(encoding="utf-8").splitlines() if l.startswith("http")]) if ig.exists() else 0
    line("ok" if n_ig else "optional", f"{n_ig} Instagram reel links in sources/instagram_reels.txt")
    import json as _json
    login = (_json.loads((ROOT / "config.json").read_text(encoding="utf-8")).get("instagram") or {}).get("login")
    line("ok" if login else "optional", f"instaloader login: {login or 'not set (config.json instagram.login)'}")
    exp = ROOT / "data" / "instagram_export"
    line("ok" if exp.exists() and any(exp.rglob("*.json")) else "optional",
         "Meta data export in data/instagram_export/ (stories + originals)")
    for f, what in (("data/youtube_studio.csv", "YouTube Studio export (CTR, retention)"),
                    ("data/instagram_insights.csv", "Instagram Insights export (reach, saves, shares)")):
        line("ok" if (ROOT / f).exists() else "optional", f"{what}: {f}")
    envf = (ROOT / ".env").read_text(encoding="utf-8") if (ROOT / ".env").exists() else ""
    line("ok" if "STORYBLOCKS_PRIVATE_KEY=" in envf and "STORYBLOCKS_PRIVATE_KEY=\n" not in envf else "optional",
         "Storyblocks keys in .env")
    n_in = len(list((ROOT / "inbox").glob("*.*"))) if (ROOT / "inbox").exists() else 0
    line("ok" if n_in else "optional", f"{n_in} raw takes in inbox/ for the factory")
    print("\nReady." if not bad else f"\nNot ready: {bad} thing(s) to fix (run setup.ps1, or the fix lines above).")
    return 1 if bad else 0
