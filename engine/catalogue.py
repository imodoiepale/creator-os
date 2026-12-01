"""Stage: the full-catalogue teardown, driven through NextWork's creator-teardown.

The teardown is built for "top 8 plus a control group". Here it runs on every
video a source has, in the same order its SKILL.md uses, so every measurement
(cuts, zooms, OCR'd captions, faces, graphics with fitted eases, sound effects,
music, hooks, winners vs control) exists for the whole catalogue. Output lands in
creator-teardowns/<source name>/ exactly as that skill writes it, so the
ai-editor's start / clips / style-edit skills read it with no conversion.

Every step is the teardown's own and is cached per video, so re-running after a
crash or a rate limit only does what is missing.
"""
import json
import subprocess
import sys

from .common import ROOT, cfg, jload

TD = ROOT / "vendor" / "ai-video-editor" / "plugins" / "creator-teardown" / "skills" / "creator-teardown" / "scripts"
TEARDOWNS = ROOT / "creator-teardowns"


def _run(script, *args, ok=(0,)):
    # run.py re-launches the script with the editor venv's python, wherever AI_EDITOR_HOME puts it
    cmd = [sys.executable, str(TD / "run.py"), str(TD / script), *map(str, args)]
    if script == "fetch.py":
        cmd = [sys.executable, str(TD / "fetch.py"), *map(str, args)]
    print("  $", " ".join(cmd[1:])[:220], flush=True)
    r = subprocess.run(cmd, cwd=ROOT)
    if r.returncode not in ok:
        print(f"  ! {script} {args[0] if args else ''} exited {r.returncode} - continuing; "
              "re-run `engine.py catalogue` to retry (finished videos are cached)", flush=True)
    return r.returncode


def run_source(src, limit=None):
    name = src["name"]
    print(f"\n=== teardown: {name} ({src.get('note', '')})", flush=True)
    if src.get("urls"):
        f = ROOT / src["urls"]
        if not f.exists() or not [l for l in f.read_text(encoding="utf-8").splitlines()
                                  if l.strip() and not l.startswith("#")]:
            print(f"  skip: {f} is empty (see START_HERE.md)", flush=True)
            return
        _run("fetch.py", "list", name, "--urls", f)
    else:
        _run("fetch.py", "list", src["handle"], "--platform", src["platform"],
             "--limit", limit or src.get("limit", 1000))
    vids = (jload(TEARDOWNS / name / "videos.json") or {}).get("videos", [])
    if not vids:
        print(f"  no videos listed for {name}", flush=True)
        return
    # all of them: --top takes N winners plus 2 median controls, so N = count - 2 covers everything
    top = str(max(1, (min(len(vids), int(limit)) if limit else len(vids)) - 2))
    _run("visual.py", "download", name, "--top", top)
    _run("fetch.py", "transcribe", name, "--top", top)
    _run("metrics.py", name)
    _run("visual.py", "measure", name)
    _run("look.py", "measure", name)
    _run("gemini.py", "look", name, ok=(0, 2))       # 2 = no Gemini key; the skill's haiku fallback covers it
    _run("graphics.py", "measure", name)
    _run("gemini.py", "kinds", name, ok=(0, 2))
    _run("sound.py", "measure", name)
    _run("report.py", "build", name)
    print(f"=== {name}: creator-teardowns/{name}/teardown.html, look.md, style.json", flush=True)


def sources():
    """Write sources/youtube_long.txt from the channel's videos tab (the Shorts tab is listed natively)."""
    out = ROOT / "sources"
    out.mkdir(exist_ok=True)
    url = f'https://www.youtube.com/{cfg()["youtube"]["handle"]}/videos'
    r = subprocess.run([sys.executable, "-m", "yt_dlp", "--flat-playlist", "--print", "url", url],
                       capture_output=True, text=True)
    urls = [u.strip() for u in r.stdout.splitlines() if u.startswith("http")]
    if urls:
        (out / "youtube_long.txt").write_text("\n".join(urls) + "\n", encoding="utf-8")
    ig = out / "instagram_reels.txt"
    if not ig.exists():
        ig.write_text("# One Instagram reel or post link per line, e.g. https://www.instagram.com/reel/XXXX/\n"
                      "# Copy them from the profile (Share > Copy link). Single links are not login-walled.\n",
                      encoding="utf-8")
    print(f"[sources] {len(urls)} long-form urls -> sources/youtube_long.txt", flush=True)


def main(only=None, limit=None):
    sources()
    for src in cfg()["sources"]:
        if not only or src["name"] == only:
            run_source(src, limit)
