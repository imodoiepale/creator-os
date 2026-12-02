#!/usr/bin/env python3
"""Turn one chosen stretch of a paired session into a render plan for render_short.py.

    python3 build_plan.py --pair pair.json --words words.json --spans "0.5-7.75,9.92-12.85,..." \
        --focus focus.json --screen-kind phone --out plan.json \
        [--camera-graded graded.mp4] [--kit ../../Assets/james-kit] [--ui-terms "Settings,Private,DNS"] \
        [--title "..."] [--no-music] [--hook-words 3] [--style auto|studio|handheld]

words.json: [{"text", "t"}] in camera seconds, or the transcript shape [{"s","e","t","w":[[s,e,word,p],...]}].
spans: the camera-time pieces of the take that make the short, in order (jump cuts between them).
Rules (References/03-LOCKED-LAYOUT.md section 6):
  - hook: the first caption opens on FACE with the 120% -> 100% zoom and the flare
  - a caption group that names a UI term, or has a tap or typing under it -> SPLIT on the latest local
    screen event (top by default, bottom when that spot sits in the lower 38% of the screen); the rotated
    stage word is the UI term
  - typing with no talking -> SCREEN
  - everything else -> FACE, punching 100% / 110% on alternate phrases
  - a designed transition (flash or invert, alternating) on every second state change, a whoosh on each
  - a click on every tap, typing under typed text, riser + sub on the hook
The plan is plain JSON: edit any shot by hand before rendering.
"""
import json
import re
import sys
from pathlib import Path

STOP = set("a an the and or but so to of in on at for from with you your i i'm we us it it's is are be going want just this that then go guys".split())
UI_DEFAULT = ["settings", "connections", "more", "private", "dns", "hostname", "save", "automatic", "recommended", "adguard",
              "dns.adguard.com", "click", "tap", "type", "scroll", "menu", "button", "tab", "field", "toggle", "select", "open"]


VERBS = {"click", "tap", "type", "scroll", "select", "open"}


def arg(a, k, d=None):
    return a[a.index(k) + 1] if k in a else d


def load_words(p):
    d = json.loads(Path(p).read_text())
    if isinstance(d, dict) and "words" in d:
        d = d["words"]
    out = []
    for x in d:
        if "w" in x and isinstance(x["w"], list):
            out += [{"text": w[2].strip(), "t": float(w[0])} for w in x["w"] if w[2].strip()]
        else:
            out.append({"text": x["text"], "t": float(x["t"])})
    return out


def clean(w):
    return re.sub(r"[^\w.\-']", "", w.lower()).strip(".")


def main():
    a = sys.argv[1:]
    if "--pair" not in a or "--words" not in a or "--spans" not in a:
        sys.exit(__doc__)
    pair = json.loads(Path(arg(a, "--pair")).read_text())
    words = load_words(arg(a, "--words"))
    spans = [tuple(map(float, s.split("-"))) for s in arg(a, "--spans").split(",")]
    focus = json.loads(Path(arg(a, "--focus")).read_text()) if "--focus" in a else {"events": [], "typing": []}
    kind = arg(a, "--screen-kind", "desktop")
    ui = set(UI_DEFAULT) | {clean(x) for x in arg(a, "--ui-terms", "").split(",") if x}
    out_path = Path(arg(a, "--out", "plan.json")).resolve()
    lag = float(pair.get("lag_s") or 0) if pair.get("ok") else None
    screen = pair.get("screen", {}).get("path") if lag is not None else None
    rel = lambda p: str(Path(p).resolve()) if p else None

    # 1. output timeline
    segs, acc = [], 0.0
    for i, o in spans:
        segs.append({"in": i, "out": o, "t0": acc})
        acc += o - i
    total = acc
    to_out = lambda ct: next((s["t0"] + ct - s["in"] for s in segs if s["in"] - 1e-6 <= ct <= s["out"] + 1e-6), None)
    ws = []
    for w in words:
        t = to_out(w["t"])
        if t is not None and t < total - 0.05:
            ws.append({"text": w["text"], "t": round(t, 3), "ct": w["t"]})

    # 2. caption groups: 2-4 words, break on punctuation or a 0.45 s gap, key word last
    def key_index(g):
        uiw = [k for k, w in enumerate(g) if clean(w["text"]) in ui]
        if uiw:
            return uiw[-1]
        cand = [(len(clean(w["text"])), k) for k, w in enumerate(g) if clean(w["text"]) not in STOP]
        return max(cand)[1] if cand else len(g) - 1

    groups, cur = [], []
    for k, w in enumerate(ws):
        cur.append(w)
        nx = ws[k + 1] if k + 1 < len(ws) else None
        end = re.search(r"[.,!?]$", w["text"]) or not nx or nx["t"] - w["t"] > 0.45
        if (end and len(cur) >= 2) or len(cur) >= 4 or not nx:
            groups.append(cur)
            cur = []
    split_groups = []
    for g in groups:  # keep the key word last: split after it
        ki = key_index(g)
        split_groups += [g[: ki + 1], g[ki + 1:]] if ki < len(g) - 1 and len(g) - ki - 1 >= 2 else [g]
    groups = [g for g in split_groups if g]
    caps = []
    for gi, g in enumerate(groups):
        t0 = max(0.0, g[0]["t"] - 0.05)
        nxt = groups[gi + 1][0]["t"] - 0.05 if gi + 1 < len(groups) else total
        t1 = min(nxt, g[-1]["t"] + 0.9, total)
        ki = key_index(g)
        caps.append({"t0": round(t0, 3), "t1": round(max(t1, t0 + 0.3), 3),
                     "words": [{"text": w["text"].rstrip(",."), "t": w["t"], **({"key": True} if k == ki else {})} for k, w in enumerate(g)]})

    # 3. shots
    ev = focus.get("events", [])
    loc = [e for e in ev if e["kind"] == "local" and e["area"] < 0.1]
    pages = [e["t"] for e in ev if e["kind"] == "page"]
    for e in loc:  # a tap: tiny, or a small change (dot + row highlight) right before the page changes
        e["tap"] = e["area"] < 0.01 or (e["area"] < 0.07 and any(0 < p - e["t"] <= 0.5 for p in pages)
                                         and not any(0 <= e["t"] - p <= 0.15 for p in pages))
    typing = focus.get("typing", [])
    H = focus.get("height") or 1

    def latest_local(ct0, ct1):
        """latest small screen change at or before the end of the words (camera time -> screen time)"""
        if lag is None:
            return None
        s0, s1 = ct0 - lag, ct1 - lag
        taps = [e for e in loc if e["tap"] and s0 - 3.0 <= e["t"] <= s1 + 0.3]
        if taps:  # a tap, the cursor or typed text: the exact spot he is talking about
            return taps[-1]
        c = [e for e in loc if e["t"] <= s1 + 0.3]
        return c[-1] if c else None

    def typing_in(ct0, ct1):
        return lag is not None and any(a0 + lag < ct1 and a1 + lag > ct0 for a0, a1 in typing)

    shots = []
    side_flip = 0
    for gi, c in enumerate(caps):
        ct0 = c["words"][0]["ct"] if "ct" in c["words"][0] else None
        g = groups[gi]
        ct0, ct1 = g[0]["ct"], g[-1]["ct"] + 0.3
        names_ui = any(clean(w["text"]) in ui for w in g)
        e = latest_local(ct0, ct1)
        on_screen = lag is not None and (ct0 - lag) >= 0 and (ct1 - lag) <= pair["span"]["screen_out"]
        if gi == 0 or not on_screen or not (names_ui or typing_in(ct0, ct1)) or e is None:
            shots.append({"t0": c["t0"], "state": "face"})
            continue
        st = "split_bottom" if e["y"] > H * 0.75 else "split_top"
        kw = next((w["text"] for w in c["words"] if w.get("key")), c["words"][-1]["text"])
        if clean(kw) in VERBS:  # "click" / "tap": name the stage after the thing, from this or the next line
            nxt = [w["text"] for cc in caps[gi:gi + 2] for w in cc["words"] if clean(w["text"]) in ui and clean(w["text"]) not in VERBS]
            kw = nxt[0] if nxt else kw
        zoom = 1.12 if kind == "phone" and e["tap"] else 1.0  # phone rows are full-width: zoom frames height, never cuts labels
        if kind == "desktop":
            zoom = 2.0 if e["area"] < 0.01 else 1.4
        shots.append({"t0": c["t0"], "state": st, "focus": {"x": e["x"], "y": e["y"]}, "zoom": zoom,
                      "word": max(re.findall(r"[A-Za-z]+", kw) or [kw], key=len).upper()})
    if not shots or shots[0]["t0"] > 0:
        shots.insert(0, {"t0": 0.0, "state": "face"})
    shots[0]["t0"] = 0.0
    # typing with no talking -> full SCREEN
    if lag is not None:
        for a0, a1 in typing:
            o0, o1 = to_out(a0 + lag), to_out(a1 + lag)
            if o0 is None or o1 is None or o1 - o0 < 1.0:
                continue
            talking = any(o0 < w["t"] < o1 for w in ws)
            if not talking:
                fe = next((e for e in reversed(loc) if e["t"] <= a1), None)
                shots.append({"t0": round(o0, 3), "state": "screen", "focus": {"x": fe["x"], "y": fe["y"]} if fe else None, "zoom": 1.2, "word": "TYPE"})
                after = max((s for s in shots if s["t0"] <= o1 and s is not shots[-1]), key=lambda s: s["t0"])
                shots.append(dict(after, t0=round(o1, 3)))
    shots.sort(key=lambda s: s["t0"])
    # merge neighbours with the same state and focus
    merged = []
    for s in shots:
        if merged and merged[-1]["state"] == s["state"] and merged[-1].get("focus") == s.get("focus"):
            continue
        merged.append(s)
    for k, s in enumerate(merged):
        s["t1"] = merged[k + 1]["t0"] if k + 1 < len(merged) else total
    merged = [s for s in merged if s["t1"] - s["t0"] >= 0.2]
    # a face flash under 1.2 s between two screen steps reads as a jitter: keep the step on screen
    for k in range(1, len(merged) - 1):
        s = merged[k]
        if s["state"] == "face" and s["t1"] - s["t0"] < 1.2 and merged[k - 1]["state"] != "face" and merged[k + 1]["state"] != "face":
            merged[k] = dict(merged[k - 1], t0=s["t0"], t1=s["t1"])
    m2 = []
    for s in merged:
        if m2 and m2[-1]["state"] == s["state"] and m2[-1].get("focus") == s.get("focus"):
            m2[-1]["t1"] = s["t1"]
            continue
        m2.append(s)
    merged = m2
    for k, s in enumerate(merged):
        s["t1"] = round(merged[k + 1]["t0"] if k + 1 < len(merged) else total, 3)
    # cap a state at 3 s: face punches 100/110, split re-zooms
    final = []
    for s in merged:
        t, n = s["t0"], 0
        while s["t1"] - t > 3.2:
            final.append(dict(s, t0=round(t, 3), t1=round(t + 2.4, 3), **({"punch": 1.1 if n % 2 else 1.0} if s["state"] == "face" else {"zoom": round(min(s.get("zoom", 1) * (1.1 if n % 2 == 0 else 1.0), 1.15 if kind == "phone" else 3.0), 2)})))
            t += 2.4
            n += 1
        final.append(dict(s, t0=round(t, 3)))
    punch = 0
    changes = 0
    phone_left = True
    # the riser's peak (1.65 s into the file) lands on the hook word at 0.98 s
    sfx = [{"t": 0.0, "file": "Flare.wav", "db": -18, "ss": 0.67}, {"t": 0.9, "file": "Cinematic Sub Drop - 03.wav", "db": -24, "dur": 2.0}]
    for k, s in enumerate(final):
        if s["state"] == "face":
            s.setdefault("punch", 1.1 if punch % 2 else 1.0)
            punch += 1
        if s["state"] != "face" and (k == 0 or final[k - 1].get("word") != s.get("word")):
            s["phone_side"] = "left" if phone_left else "right"
            phone_left = not phone_left
        elif s["state"] != "face":
            s["phone_side"] = final[k - 1].get("phone_side", "left")
        if k and final[k - 1]["state"] != s["state"]:
            changes += 1
            if changes % 2 == 0:
                s["tx"] = ["flash", "invert"][(changes // 2) % 2]
                sfx.append({"t": max(0, s["t0"] - 0.12), "file": "T1.wav" if s["tx"] == "invert" else "Fast swish.wav",
                            "db": -24 if s["tx"] == "invert" else -21, "dur": 0.6})
            else:
                s["tx"] = "cut"
    final[0]["hook_zoom"] = True
    # taps and typing sounds (screen time -> output time)
    if lag is not None:
        for e in loc:
            if e["tap"]:
                o = to_out(e["t"] + lag)
                if o is not None and not any(a0 <= e["t"] <= a1 for a0, a1 in typing) \
                        and not any(x["file"] == "Click_04.wav" and abs(x["t"] - o) < 0.35 for x in sfx):
                    sfx.append({"t": round(o, 3), "file": "Click_04.wav", "db": -28, "dur": 0.4})
        for a0, a1 in typing:
            o0, o1 = to_out(a0 + lag), to_out(a1 + lag)
            if o0 is not None and o1 is not None:
                sfx.append({"t": round(o0, 3), "file": "typing_keyboard.mp3", "db": -34, "dur": round(o1 - o0 + 0.2, 2)})
    plan = {
        "brand": "james", "title": arg(a, "--title", ""), "fps": 30,
        "camera": rel(pair["camera"]["path"]), "camera_graded": rel(arg(a, "--camera-graded")),
        "screen": rel(screen), "lag_s": lag or 0.0, "screen_kind": kind,
        "kit": rel(arg(a, "--kit")) if "--kit" in a else "kit",
        "segments": [{"in": s["in"], "out": s["out"]} for s in segs],
        "shots": final, "captions": caps, "sfx": sorted(sfx, key=lambda x: x["t"]),
        "music": None if "--no-music" in a else {"file": "epale-cobalt-arp.wav", "db": -20},
        # house look: auto = render_short detects tripod (studio: captions + graphics) vs handheld (no captions)
        "style": arg(a, "--style", "auto"), "hook": {}, "end_card": True, "out": "out/video.mp4", "thumb_at": 1.5,
        "planned_s": round(total, 3),
    }
    out_path.write_text(json.dumps(plan, indent=1))
    st = {}
    for s in final:
        st[s["state"]] = round(st.get(s["state"], 0) + s["t1"] - s["t0"], 2)
    print(f"{out_path}: {total:.2f}s, {len(final)} shots {st}, {len(caps)} caption lines, {len(sfx)} sfx", file=sys.stderr)


if __name__ == "__main__":
    main()
