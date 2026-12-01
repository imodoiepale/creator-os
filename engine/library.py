"""Stage: the reusable style library, cut out of the full-catalogue teardown.

  library/styles/<source>/        style.json, look.md, teardown.md, report.json per source
  library/sound/sfx/<kind>/       every measured sound effect as its own wav, winners first
  library/sound/registry.json     per kind: count, share in winners, on-cut share, duration
  library/sound/music_ref/        15 s of audio from top performers that carry a music bed
  library/vfx/<type>/             1.5 s examples of each edit move (punch, push, cut kinds, pans)
  library/vfx/catalog.json        how often each move happens, overall and in winners
  library/graphics/index.json     every on-screen graphic the teardown cropped, by kind

The measurements are the teardown's (visual.py, sound.py, graphics.py); this stage
only turns them into files a person or the factory can pick up and reuse. A move
seen in the winners outranks one seen only in the median videos, because the point
is to reuse what scaled, not what the creator merely does.

ponytail: caps of 60 SFX and 15 VFX examples per kind keep the folder browsable;
raise PER_KIND / PER_VFX if a kind turns out to matter.
"""
import shutil
from collections import Counter, defaultdict

from .common import LIB, ROOT, cfg, jload, jsave, median, run
from .stats import mark_scaled, rows as stat_rows

TD = ROOT / "creator-teardowns"
PER_KIND, PER_VFX = 60, 15


def _videos():
    """(source, id, mp4, views, scaled) for every downloaded, measured video, best first."""
    rs = stat_rows()
    mark_scaled(rs)
    meta = {(r["platform"], r["id"]): r for r in rs}
    out = []
    for src in cfg()["sources"]:
        for mp4 in sorted((TD / src["name"] / "video").glob("*.mp4")):
            r = meta.get((src["platform"], mp4.stem), {})
            out.append(dict(source=src["name"], id=mp4.stem, mp4=mp4, views=r.get("views") or 0,
                            scaled=bool(r.get("scaled"))))
    return sorted(out, key=lambda v: (not v["scaled"], -v["views"]))


def styles():
    for src in cfg()["sources"]:
        d = TD / src["name"]
        if not d.exists():
            continue
        dst = LIB / "styles" / src["name"]
        dst.mkdir(parents=True, exist_ok=True)
        for f in ("style.json", "look.md", "teardown.md", "report.json", "metrics.json", "teardown.html"):
            if (d / f).exists():
                shutil.copy(d / f, dst / f)


def sound(vids):
    base = LIB / "sound"
    sfx_dir = base / "sfx"
    if sfx_dir.exists():
        shutil.rmtree(sfx_dir)
    kinds, stats = defaultdict(int), defaultdict(lambda: dict(n=0, winners=0, on_cut=0, in_voice=0, durs=[]))
    music = []
    for v in vids:
        sj = jload(v["mp4"].with_suffix(".sound.json"))
        if not sj:
            continue
        cuts = (jload(v["mp4"].with_suffix(".visual.json")) or {}).get("cuts", [])
        for s in sj.get("sfx", []):
            k = s.get("kind", "unknown")
            st = stats[k]
            st["n"] += 1
            st["winners"] += v["scaled"]
            st["on_cut"] += any(abs(s["t"] - c) < 0.15 for c in cuts)
            st["in_voice"] += bool(s.get("in_voice"))
            st["durs"].append(s.get("dur_s"))
            if kinds[k] >= PER_KIND:
                continue
            kinds[k] += 1
            out = sfx_dir / k / f'{v["source"]}_{v["id"]}_{s["t"]:07.2f}.wav'
            out.parent.mkdir(parents=True, exist_ok=True)
            # a hair of pre-roll so the transient is not clipped, then the measured length
            run(["ffmpeg", "-y", "-v", "error", "-ss", f'{max(0, s["t"] - 0.02):.3f}', "-i", v["mp4"],
                 "-t", f'{(s.get("dur_s") or 0.4) + 0.08:.3f}', "-vn", "-ac", "2", "-ar", "48000", out])
        m = sj.get("music") or {}
        if m.get("present") and v["scaled"]:
            music.append(v)
    reg = {k: dict(count=st["n"], in_winners=st["winners"],
                   on_cut_share=round(st["on_cut"] / st["n"], 3), in_voice_share=round(st["in_voice"] / st["n"], 3),
                   median_dur_s=median(st["durs"]), examples=f"sfx/{k}/")
           for k, st in sorted(stats.items(), key=lambda x: -x[1]["winners"])}
    jsave(base / "registry.json", reg)
    ref = base / "music_ref"
    ref.mkdir(parents=True, exist_ok=True)
    for v in music[:12]:
        dst = ref / f'{v["source"]}_{v["id"]}.mp3'
        if not dst.exists():
            run(["ffmpeg", "-y", "-v", "error", "-i", v["mp4"], "-t", "15", "-vn", "-b:a", "192k", dst])
    print(f"[library] sound: {sum(kinds.values())} effects in {len(kinds)} kinds, {len(music[:12])} music refs")


def vfx(vids):
    seen, counts, wins = Counter(), Counter(), Counter()
    for v in vids:
        vj = jload(v["mp4"].with_suffix(".visual.json"))
        if not vj:
            continue
        moves = [(t, f"cut-{k}") for t, k in zip(vj.get("cuts", []), vj.get("cut_kinds", []))]
        moves += [(z["t"], f'zoom-{z["kind"]}') for z in vj.get("zooms", [])]
        moves += [(p["t"], "pan") for p in (vj.get("camera") or {}).get("pans", [])]
        for t, typ in moves:
            counts[typ] += 1
            wins[typ] += v["scaled"]
            if seen[typ] >= PER_VFX:
                continue
            seen[typ] += 1
            out = LIB / "vfx" / typ / f'{v["source"]}_{v["id"]}_{t:07.2f}.mp4'
            out.parent.mkdir(parents=True, exist_ok=True)
            if not out.exists():
                run(["ffmpeg", "-y", "-v", "error", "-ss", f"{max(0, t - 0.75):.2f}", "-i", v["mp4"], "-t", "1.5",
                     "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-c:a", "aac", out])
    jsave(LIB / "vfx" / "catalog.json",
          {t: dict(count=counts[t], in_winners=wins[t], examples=f"{t}/") for t, _ in counts.most_common()})
    print(f"[library] vfx: {sum(counts.values())} moves, {len(counts)} types")


def graphics(vids):
    idx = []
    for v in vids:
        gj = jload(v["mp4"].with_suffix(".graphics.json"))
        for g in (gj or {}).get("graphics", []):
            idx.append(dict(source=v["source"], id=v["id"], scaled=v["scaled"], views=v["views"],
                            **{k: g.get(k) for k in g if not isinstance(g.get(k), (list, dict)) or k == "box"}))
    jsave(LIB / "graphics" / "index.json", idx)
    print(f"[library] graphics: {len(idx)} indexed (crops stay in creator-teardowns/<source>/graphics/)")


def main():
    vids = _videos()
    if not vids:
        print("[library] no downloaded videos yet - run `engine.py catalogue` first")
        return
    styles()
    sound(vids)
    vfx(vids)
    graphics(vids)
