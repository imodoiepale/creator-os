#!/usr/bin/env python3
"""James' house look helpers: which style a source is (studio / handheld), a light skin-safe grade, and which
caption groups become a point graphic (card + big word).

    python3 house.py detect <video>         -> {"style": "studio"|"handheld", "shift_px": .., "luma": .., "grade": ".."}
    python3 house.py selftest

The look itself (palette, fonts, sizes) is ../house.json, swappable without code changes.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

try:
    import numpy as np
except ImportError:   # a worker without numpy still renders: studio, no auto grade
    np = None

_here = Path(__file__).resolve().parent   # house.json sits next to this file in the kit, one up in the repo
HOUSE = json.loads(next(p for p in (_here / "house.json", _here.parent / "house.json") if p.exists()).read_text())
SW, SH = 160, 284   # analysis size (9:16-ish, aspect does not matter for the ratios used)


def frames(video, n=24, start=0.0, dur=None):
    """n grey frames, evenly spread (at 4 fps from start), as float arrays."""
    fps = 4
    args = ["ffmpeg", "-nostdin", "-v", "error", "-ss", f"{start:.2f}", "-i", str(video)]
    if dur:
        args += ["-t", f"{dur:.2f}"]
    args += ["-vf", f"fps={fps},scale={SW}:{SH},format=gray", "-frames:v", str(n), "-f", "rawvideo", "-"]
    raw = subprocess.run(args, capture_output=True, check=True).stdout
    k = len(raw) // (SW * SH)
    return np.frombuffer(raw[:k * SW * SH], np.uint8).reshape(k, SH, SW).astype(np.float32)


def shift(a, b):
    """global translation between two frames by phase correlation (px at analysis size)."""
    fa, fb = np.fft.fft2(a - a.mean()), np.fft.fft2(b - b.mean())
    r = fa * np.conj(fb)
    r = np.abs(np.fft.ifft2(r / (np.abs(r) + 1e-6)))
    y, x = np.unravel_index(np.argmax(r), r.shape)
    y, x = (y - SH if y > SH // 2 else y), (x - SW if x > SW // 2 else x)
    return float(np.hypot(x, y))


def edges(x):
    gy, gx = np.gradient(x)
    return np.hypot(gx, gy)


def detect(video, start=0.0, dur=None):
    """studio = still framing (phone/camera on a stand); handheld = the frame wanders. Phase correlation of edge
    images 0.25 s apart: a fixed camera peaks at 0 (the still background outweighs the moving person), a hand-held
    one at 1-25 px nearly every step (bigger jumps are scene changes or noise and are ignored)."""
    if np is None:   # the GPU worker has no numpy: still grade, from ffmpeg's own brightness measure
        luma = ff_luma(video, start, dur)
        g = grade(luma if luma is not None else HOUSE["grade"]["target_luma"])
        return {"style": "studio", "moving_share": None, "luma": luma, "grade": g}
    f = frames(video, 32, start, dur)
    s = [shift(edges(a), edges(b)) for a, b in zip(f, f[1:])]
    moving = float(np.mean([1 <= x <= 25 for x in s])) if s else 0.0
    luma = float(f.mean() / 255)
    style = "handheld" if moving >= HOUSE["style_thresholds"]["handheld_share"] else "studio"
    return {"style": style, "moving_share": round(moving, 2), "luma": round(luma, 3), "grade": grade(luma)}


def ff_luma(video, start=0.0, dur=None):
    """mean brightness 0..1 from ffmpeg signalstats (YAVG of 2 fps frames, limited range 16-235); None if unreadable."""
    args = ["ffmpeg", "-nostdin", "-v", "error", "-ss", f"{start:.2f}", "-i", str(video)]
    if dur:
        args += ["-t", f"{min(dur, 60):.2f}"]
    args += ["-vf", "fps=2,scale=160:-2,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-", "-f", "null", "-"]
    try:
        out = subprocess.run(args, capture_output=True, text=True, timeout=120).stdout
    except (OSError, subprocess.SubprocessError):
        return None
    ys = [float(m) for m in re.findall(r"YAVG=([\d.]+)", out)]
    return round(min(1.0, max(0.0, (sum(ys) / len(ys) - 16) / 219)), 3) if ys else None


def grade(luma):
    """light touch-up: lift mid-tones toward target with gamma (keeps blacks and skin hue), a hair of contrast,
    saturation capped near 1. Bright sources get only the contrast/saturation polish."""
    g = HOUSE["grade"]
    lift = min(g["max_lift"], max(0.0, (g["target_luma"] - luma) * 1.6))
    if luma > g["bright_luma"]:  # over-exposed (white wall, sun): ease the mid-tones down a touch instead
        lift = -min(0.2, (luma - g["bright_luma"]) * 2.0)
    gamma = round(1 + lift, 3)
    # the cobalt house tint: shadows a touch blue, highlights a touch warm so skin stays natural
    return (f"eq=gamma={gamma}:contrast={g['contrast']}:saturation={g['saturation']},"
            f"colorbalance=bs={g.get('shadow_blue', 0.04)}:rs=-0.02:rh=0.02:bh=-0.02")


NUM = re.compile(r"\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|million|24/7|percent)\b", re.I)
STRONG = re.compile(r"\b(never|always|free|every|only|first|future|secret|fast|faster|automatic|automatically|step|engine|agent|ai)\b", re.I)


def pick_graphics(captions, total, numbers_only=False):
    """caption groups that earn a point graphic: numbers first, then strong claims. Spaced out and capped so the
    full-frame shot stays the default. Returns [{t0, t1, setup, payoff}] in output time."""
    G = HOUSE["graphic"]
    cands = []
    for k, c in enumerate(captions):
        words = [w["text"] for w in c["words"]]
        txt = " ".join(words)
        score = 2 if NUM.search(txt) else 1 if STRONG.search(txt) and not numbers_only else 0
        if score and c["t0"] > 1.2:  # never on the hook second: his face sells the hook
            cands.append((score, k))
    out, used = [], 0.0
    for score, k in sorted(cands, key=lambda x: (-x[0], x[1])):
        c = captions[k]
        t0 = c["t0"]
        # the beat runs over this group and the next one or two, inside min_s..max_s
        t1 = t0
        for nxt in captions[k:k + 3]:
            if nxt["t1"] - t0 <= G["max_s"]:
                t1 = nxt["t1"]
        t1 = max(t1, t0 + G["min_s"])
        if any(not (t1 + G["gap_s"] <= o["t0"] or t0 >= o["t1"] + G["gap_s"]) for o in out):
            continue
        if used + (t1 - t0) > G["max_share"] * total or t1 > total - 0.3:
            continue
        words = [w["text"].strip(",.!?") for w in c["words"]]
        m = next((w for w in words if NUM.search(w)), None) or next((w for w in words if STRONG.search(w)), words[-1])
        # setup = the few words he says just before the payoff word (what the big word answers)
        before = [w["text"] for g in captions[max(0, k - 1):k + 1] for w in g["words"]]
        cut = len(before) - 1 - before[::-1].index(next(w["text"] for w in c["words"] if w["text"].strip(",.!?") == m))
        out.append({"t0": round(t0, 2), "t1": round(t1, 2), "payoff": m, "setup": " ".join(before[max(0, cut - 4):cut])})
        used += t1 - t0
    return sorted(out, key=lambda g: g["t0"])


def find_brands(captions, total, logos_dir, busy=()):
    """when James says a tool or platform -> [{t0, t1, slug, title, hex, beat}] in output time. First mention only
    (again after gap_s), at most `max`, never inside a busy window (a point graphic) or the last 0.5 s. The first
    mention with room after it gets beat=True: a 1.3 s full-screen logo beat (our tech B-roll) before the chip."""
    B, Cc = HOUSE["brands"], HOUSE["callouts"]
    idx = json.loads((Path(logos_dir) / "index.json").read_text()) if (Path(logos_dir) / "index.json").exists() else {}
    out, last = [], {}
    for g in captions:
        for w in g["words"]:
            slug = B.get(re.sub(r"[^a-z0-9]", "", w["text"].lower()))
            if not slug or slug not in idx or w["t"] < 1.2 or w["t"] > total - 0.5:
                continue
            if w["t"] - last.get(slug, -1e9) < Cc["gap_s"] or len(out) >= Cc["max"]:
                continue
            t0 = max(0.0, w["t"] - 0.08)
            t1 = min(total - 0.3, t0 + max(Cc["hold_s"][0], min(Cc["hold_s"][1], g["t1"] - t0 + 0.6)))
            if any(t0 < b["t1"] + 0.05 and t1 > b["t0"] - 0.05 for b in list(busy) + out):
                continue
            last[slug] = w["t"]
            out.append({"t0": round(t0, 2), "t1": round(t1, 2), "slug": slug, **idx[slug], "beat": False})
    for c in out:   # one logo beat per piece, where his face has time to come back after it
        if c["t1"] + 1.5 < total:
            c["beat"] = True
            break
    return out


def selftest():
    # synthetic: a still noisy frame stays still -> studio; the same frame shaken 6 px -> handheld
    rng = np.random.default_rng(1)
    base = rng.random((SH + 40, SW + 40)).astype(np.float32) * 255
    still = [base[20:20 + SH, 20:20 + SW] for _ in range(6)]
    shaky = [base[20 + d:20 + d + SH, 20 - d:20 - d + SW] for d in (0, 6, -5, 4, -6, 3)]
    sh = lambda fs: np.mean([1 <= shift(edges(a), edges(b)) <= 25 for a, b in zip(fs, fs[1:])])
    assert sh(still) == 0 and sh(shaky) == 1, (sh(still), sh(shaky))
    assert "gamma=1.0:" in grade(0.5) and float(grade(0.74).split("gamma=")[1].split(":")[0]) < 1 and float(grade(0.25).split("gamma=")[1].split(":")[0]) > 1.2
    caps = [{"t0": i * 1.0, "t1": i * 1.0 + 0.9, "words": [{"text": t}]} for i, t in
            enumerate(["welcome", "to", "the", "future", "brands", "edit", "videos", "24/7", "with", "an", "engine", "called", "creator", "os"])]
    gs = pick_graphics(caps, 14.0)
    assert gs and gs[0]["payoff"] in ("future", "24/7") and any(g["payoff"] == "24/7" for g in gs), gs
    assert sum(g["t1"] - g["t0"] for g in gs) <= 0.3 * 14 + 1e-6
    lg = Path(__file__).resolve().parent.parent / "logos"
    if not (lg / "index.json").exists():
        lg = Path(__file__).resolve().parent / "logos"
    caps2 = [{"t0": 2.0, "t1": 3.0, "words": [{"text": "upload", "t": 2.0}, {"text": "to", "t": 2.3}, {"text": "Drive.", "t": 2.5}]},
             {"t0": 8.0, "t1": 9.0, "words": [{"text": "post", "t": 8.0}, {"text": "on", "t": 8.2}, {"text": "TikTok", "t": 8.4}]},
             {"t0": 11.0, "t1": 12.0, "words": [{"text": "TikTok", "t": 11.0}]}]
    br = find_brands(caps2, 20.0, lg)
    assert [b["slug"] for b in br] == ["googledrive", "tiktok"] and br[0]["beat"] and not br[1]["beat"], br
    assert find_brands(caps2, 20.0, lg, busy=[{"t0": 2.0, "t1": 4.0}])[0]["slug"] == "tiktok"
    print("house selftest ok", gs)


if __name__ == "__main__":
    if sys.argv[1:2] == ["detect"]:
        print(json.dumps(detect(sys.argv[2])))
    elif sys.argv[1:2] == ["selftest"]:
        selftest()
    else:
        sys.exit(__doc__)
