#!/usr/bin/env python3
"""Fast rules + learned-weights Shorts planner. Strategies and signals: library/FAST_EDIT_STRATEGIES.md.

  plan.py plan  --transcript t.json [--video v.mov | --frames f.json] [--every 2] [--out slate.json] [--brand dan]
  plan.py frames --video v.mov [--every 2] --out frames.json     snapshot signals only
  plan.py learn [--export pieces.json]     update weights.json from pieces (DATABASE_URL / psql, or an export)
  plan.py check                            self-check on a synthetic transcript (no video, no DB)

stdlib only; ffmpeg for frames. Output slate.json is what `autopilot.py slate --file` takes.
"""
import argparse, colorsys, json, os, re, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
WEIGHTS = HERE / "weights.json"
DEFAULTS = {"strategies": {s: {"weight": 1.0, "approved": 0, "rejected": 0} for s in
                           ("hook-first", "talking-head-hold", "broll-on-silence", "walk-and-talk", "screen-split", "face-opinion")},
            "params": {"win_min": 70, "win_max": 100, "cut_gap": 0.8, "max_pieces": 30, "min_score": 1.5,
                       "hook_w": 1.0, "broll_n": 2, "dur_min": 60, "dur_max": 90, "outro_s": 3.73},
            "updated": None, "seen": 0}
BANNED = re.compile(r"\b(mit|ait|meditation instructor training|luang pi duke)\b", re.I)
HOOK = re.compile(r"\b(why|how|what|you|your|never|always|secret|truth|stop|nobody|most people|real|problem|mistake)\b", re.I)
CLOSE = re.compile(r"(so yeah|thank you|remember|that's why|that is why|the key is|just try|in the end|this is how)", re.I)
FILLER = re.compile(r"^(um+|uh+|erm|like|you know)$", re.I)
OUTRO_S = 3.73
# per-brand overrides of DEFAULTS["params"] (james-shorts: 20-60 s stretches, 2.6 s EPALE end card, 3-10 pieces)
BRAND_PARAMS = {"james": {"win_min": 20, "win_max": 150, "dur_min": 20, "dur_max": 152.6, "outro_s": 2.6,
                          "max_pieces": 10, "cut_gap": 0.6, "broll_n": 0, "full_point": True}}
# the point is not finished when the next line carries it on ("because...", "so then...", "which means...")
CONT = re.compile(r"^(because|so|and|but|which|then|that's because|meaning|like|or)", re.I)
UI = re.compile(r"\b(tap|click|open|press|select|scroll|type|swipe|settings|button|menu|app|screen|search|toggle|"
                r"install|download|link|tab|chrome|extension|page|go to|here)\b", re.I)
UI_BOTTOM = re.compile(r"\b(keyboard|save|send|done|bottom|submit)\b", re.I)
# a thought never starts on a continuation word or ends on a dangling one (unpunctuated whisper text)
BAD_START = re.compile(r"^(but|and|or|so|because|that's|that|which|then|might|it|this|also)\b", re.I)
BAD_END = re.compile(r"\b(but|and|or|the|a|to|of|because|so|that|if|is|your|my|it|with|for|in|like)$", re.I)


# ------------------------------------------------------------------ inputs
def load_words(path):
    """Server faster-whisper segments [{s,e,t,w:[[s,e,word,p]]}] or ai-editor words [{text,start,end,type}]."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if isinstance(data, dict):
        data = data.get("segments") or data.get("words") or []
    out = []
    for d in data:
        if "w" in d:
            out += [(float(a), float(b), str(t).strip()) for a, b, t, *_ in d["w"]]
        elif d.get("type", "word") == "word" and "start" in d:
            out.append((float(d["start"]), float(d["end"]), str(d["text"]).strip()))
    return [w for w in out if w[2]]


def sentences(words, gap=0.6):
    """Split on punctuation or a pause; each sentence = (start, end, text, n_words, pause_after)."""
    out, cur = [], []
    for i, w in enumerate(words):
        cur.append(w)
        nxt = words[i + 1][0] if i + 1 < len(words) else w[1] + 2
        if w[2][-1:] in ".?!" or nxt - w[1] >= gap:
            out.append((cur[0][0], w[1], " ".join(x[2] for x in cur), len(cur), nxt - w[1], w[2][-1:] in ".?!"))
            cur = []
    return out


def frames(video, every=2.0, w=48, h=27):
    """One tiny RGB frame every `every` s (keyframes only, one ffmpeg pass) -> per-frame signals."""
    cmd = ["ffmpeg", "-v", "error", "-skip_frame", "nokey", "-i", str(video), "-vf",
           f"fps=1/{every},scale={w}:{h},format=rgb24", "-f", "rawvideo", "-"]
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    n, prev, out = w * h * 3, None, []
    for k in range(len(raw) // n):
        px = raw[k * n:(k + 1) * n]
        luma = skin = saff = flat = 0
        cx0, cx1, cy1 = w // 4, 3 * w // 4, 2 * h // 3
        cpx = 0
        for i in range(0, n, 3):
            r, g, b = px[i] / 255, px[i + 1] / 255, px[i + 2] / 255
            hh, s, v = colorsys.rgb_to_hsv(r, g, b)
            luma += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]
            if 0.04 <= hh <= 0.11 and s >= 0.6 and v >= 0.45:
                saff += 1
            if s < 0.08 and v > 0.85:
                flat += 1
            x, y = (i // 3) % w, (i // 3) // w
            if cx0 <= x < cx1 and y < cy1:
                cpx += 1
                if hh <= 0.14 and 0.18 <= s <= 0.68 and v >= 0.35 and r > g > b:
                    skin += 1
        motion = 0.0 if prev is None else sum(abs(a - b) for a, b in zip(px[::9], prev[::9])) / (n / 9)
        prev = px
        P = n // 3
        out.append({"t": round(k * every, 2), "luma": round(luma / P, 1), "motion": round(motion, 2),
                    "skin": round(skin / max(1, cpx), 3), "saffron": round(saff / P, 3), "screen": round(flat / P, 3)})
    return out


# ------------------------------------------------------------------ signals and strategy
def window_signals(fr, a, b):
    sel = [f for f in fr if a <= f["t"] <= b] or [{"luma": 120, "motion": 0, "skin": 0.15, "saffron": 0, "screen": 0}]
    avg = lambda k: sum(f[k] for f in sel) / len(sel)
    return {k: round(avg(k), 3) for k in ("luma", "motion", "skin", "saffron", "screen")}


def hook_score(text):
    t = text.lower()
    return min(4.0, len(HOOK.findall(t)) * 0.6 + (1.5 if t.rstrip().endswith("?") or t.split()[:1] in
                                                    (["why"], ["how"], ["what"], ["do"], ["have"]) else 0)
               + (0.8 if re.search(r"\d", t) else 0))


def pick_strategy(sig, pause_share, hook_pulled, paired=False):
    """Ordered rules; first match wins. Returns (strategy, why)."""
    if paired or sig["screen"] >= 0.25:
        return "screen-split", f"screen {sig['screen']}"
    if hook_pulled:
        return "hook-first", "strong hook later in the window"
    if sig["motion"] >= 6:
        return "walk-and-talk", f"motion {sig['motion']}"
    if pause_share >= 0.18 or sig["skin"] < 0.05:
        return "broll-on-silence", f"pauses {pause_share:.2f}, face {sig['skin']}"
    return "talking-head-hold", f"face {sig['skin']}, motion {sig['motion']}"


def plan(words, fr, W, brand="dan", paired=False, pair=None):
    """pair: james-intake pair.json (lag_s, span.camera_in/out, camera_only). Windows stay inside the shared span."""
    pair = pair or {}
    span = pair.get("span") or {}
    if pair and not pair.get("camera_only"):
        paired = True
        lo, hi = span.get("camera_in", 0), span.get("camera_out", 1e9)
        words = [w for w in words if lo <= w[0] and w[1] <= hi]
    P, S = W["params"], W["strategies"]
    sents = sentences(words)
    cands = []
    for i, s0 in enumerate(sents):
        # a clean start: the previous sentence really ended (punctuation or a 1 s pause)
        if i and not (sents[i - 1][5] or sents[i - 1][4] >= 1.0) or BAD_START.match(s0[2].strip()):
            continue
        for j in range(i, len(sents)):
            dur = sents[j][1] - s0[0]
            if dur > P["win_max"]:
                break
            if dur < P["win_min"] or not (sents[j][5] or sents[j][4] >= 1.0) or BAD_END.search(sents[j][2].strip(" .,?!")):
                continue
            if P.get("full_point") and (not sents[j][5] or (j + 1 < len(sents) and sents[j][4] < 1.2
                                                            and CONT.match(sents[j + 1][2].strip()))):
                continue   # james: the piece ends on a finished sentence, never mid-point
            body = sents[i:j + 1]
            text = " ".join(s[2] for s in body)
            if BANNED.search(text):
                continue
            ws = [w for w in words if s0[0] <= w[0] < sents[j][1]]
            spoken = sum(w[1] - w[0] for w in ws)
            cut_s = sum(y[0] - x[1] - 0.3 for x, y in zip(ws, ws[1:]) if y[0] - x[1] > P["cut_gap"])
            if not P["dur_min"] <= dur - cut_s + P["outro_s"] <= P["dur_max"]:   # hard gate, outro/end card included
                continue
            pause_share = 1 - spoken / dur
            wpm = len(ws) / dur * 60
            filler = sum(bool(FILLER.match(w[2].strip(",.?!"))) for w in ws) / max(1, len(ws))
            h0 = hook_score(s0[2])
            best = max(range(len(body)), key=lambda k: hook_score(body[k][2]))
            hb = hook_score(body[best][2])
            pulled = best > 0 and hb >= 2 and hb > h0 + 1 and body[best][1] - body[best][0] <= 8
            hook = max(h0, hb if pulled else 0) * P["hook_w"]
            close = (1.5 if CLOSE.search(sents[j][2]) else 0) + min(1.0, sents[j][4])
            density = max(0, 1.5 - abs(wpm - 150) / 60) - filler * 5
            sig = window_signals(fr, s0[0], sents[j][1])
            visual = (0.5 if sig["skin"] >= 0.08 else 0) + (0.5 if 60 <= sig["luma"] <= 200 else 0)
            if paired:
                ui = sum(bool(UI.search(x[2])) for x in body) / len(body)
                strat, why = ("screen-split", f"UI words in {ui:.0%} of sentences") if ui >= 0.25 else \
                    ("face-opinion", f"UI words in {ui:.0%} of sentences")
            else:
                strat, why = pick_strategy(sig, pause_share, pulled, paired)
            score = S[strat]["weight"] * (hook + close + density + visual)
            cands.append({"a": s0[0], "b": sents[j][1], "score": round(score, 2), "strategy": strat, "why": why,
                          "hook": body[best] if pulled else s0, "pulled": pulled, "sig": sig, "end": sents[j][2],
                          "wpm": round(wpm), "pause_share": round(pause_share, 3)})
    cands.sort(key=lambda c: -c["score"])
    chosen = []
    for c in cands:
        if len(chosen) >= P["max_pieces"] or c["score"] < P["min_score"]:
            break
        if all(c["b"] <= o["a"] or c["a"] >= o["b"] for o in chosen):
            chosen.append(c)
    chosen.sort(key=lambda c: c["a"])
    return [piece(c, words, P, brand, pair if paired else None) for c in chosen]


def layout(words, a, b, lag):
    """James' four states per sentence (james-shorts): hook on face, UI talk on a split, silent >= 2 s on screen
    (max 5 s), the rest on face. Returns [{camera_in, camera_out, screen_in, screen_out, state}]."""
    out = []
    for k, s in enumerate(x for x in sentences([w for w in words if a <= w[0] < b])):
        st = "face" if k == 0 else ("split_bottom" if UI_BOTTOM.search(s[2]) else "split_top") if UI.search(s[2]) else "face"
        out.append([s[0], s[1], st])
        if s[4] >= 2.0:
            out.append([s[1], min(s[1] + s[4], s[1] + 5.0), "screen"])
    merged = []
    for x in out:   # a face flash under 1.2 s between two screen steps is absorbed
        if merged and (merged[-1][2] == x[2] or (x[2] == "face" and x[1] - x[0] < 1.2 and merged[-1][2] != "face")):
            merged[-1][1] = x[1]
        else:
            merged.append(x)
    return [{"camera_in": round(x, 2), "camera_out": round(y, 2), "screen_in": round(x - lag, 2),
             "screen_out": round(y - lag, 2), "state": st} for x, y, st in merged]


def piece(c, words, P, brand, pair=None):
    a, b = c["a"], c["b"]
    spans = [[a, b]]
    if c["pulled"]:
        h = c["hook"]
        spans = [[h[0], h[1]], [a, h[0]], [h[1], b]]
        spans = [s for s in spans if s[1] - s[0] > 0.4]
    # cut only silences over cut_gap (keep 0.15 s air each side)
    cuts = []
    ws = [w for w in words if a <= w[0] < b]
    for x, y in zip(ws, ws[1:]):
        if y[0] - x[1] > P["cut_gap"]:
            cuts.append([round(x[1] + 0.15, 2), round(y[0] - 0.15, 2)])
    cut_s = sum(y - x for x, y in cuts)
    gaps = sorted(cuts, key=lambda g: g[0] - g[1])[:P["broll_n"]]
    broll = [{"at": g[0], "dur": 4.0, "query_from": " ".join(w[2] for w in ws if g[0] - 6 <= w[0] <= g[0])}
             for g in gaps] or [{"at": round(a + 5.5, 2), "dur": 4.0, "query_from": ""}]
    params = {"hook-first": {"hook_max_s": 8}, "talking-head-hold": {"scales": [1.0, 1.12], "hold_s": [3, 6]},
              "broll-on-silence": {"broll_s": [3.5, 5], "first_broll_s": 5.5}, "walk-and-talk": {"framing": "whole-body"},
              "screen-split": {"layout": "camera-top/screen-bottom"}, "face-opinion": {"punch": [1.0, 1.1], "hold_s": 3}}[c["strategy"]]
    hook_text = c["hook"][2].strip()
    dur = round(b - a - cut_s + P["outro_s"], 1)
    return {"format": "9x16", "recipe": "james-shorts" if brand == "james" else "dan-shorts-chop",
            "title": " ".join(hook_text.split()[:9]).rstrip(",.").capitalize(), "hook": hook_text,
            "caption": c["end"].strip(), "hashtags": [], "duration_s": dur,
            "meta": {"strategy": c["strategy"], "why": c["why"], "score": c["score"], "planner": "fastedit",
                     "spans": [[round(x, 2), round(y, 2)] for x, y in spans], "cuts": cuts, "broll": broll,
                     "params": params, "signals": {**c["sig"], "wpm": c["wpm"], "pause_share": c["pause_share"]},
                     # james house look: studio (tripod: captions + point graphics) or handheld (no captions);
                     # "auto" lets render_short detect it from the frames, James can override per piece
                     **({"style": "auto"} if brand == "james" else {}),
                     "captions": "james" if brand == "james" else "monk" if c["sig"]["saffron"] >= 0.08 else "civilian-v5",
                     **({"lag_s": pair.get("lag_s", 0), "camera_spans": [[round(x, 2), round(y, 2)] for x, y in spans],
                         "layout": layout(words, a, b, pair.get("lag_s", 0))} if pair else {})}}


# ------------------------------------------------------------------ learning
def weights_path(brand="dan"):
    """weights.json for dan; weights-<brand>.json for every other brand (each learns from its own pieces)."""
    return WEIGHTS if brand == "dan" else WEIGHTS.with_name(f"weights-{brand}.json")


def defaults(brand="dan"):
    W = json.loads(json.dumps(DEFAULTS))
    W["params"].update(BRAND_PARAMS.get(brand, {}))
    W["brand"] = brand
    return W


def load_weights(brand="dan"):
    W, f = defaults(brand), weights_path(brand)
    if f.exists():
        got = json.loads(f.read_text())
        W["strategies"].update(got.get("strategies", {})); W["params"].update(got.get("params", {}))
        W["updated"], W["seen"] = got.get("updated"), got.get("seen", 0)
    return W


GOOD, BAD = {"approved", "scheduled", "posted"}, {"rejected", "fix_requested"}


def learn(rows, W=None, brand=None):
    """rows: [{status, meta, reject_reason, fix_note, brand?}]. Only rows of this brand (rows without one count as dan).
    Recomputes counts from scratch (idempotent)."""
    brand = brand or (W or {}).get("brand") or "dan"
    W = W or load_weights(brand)
    rows = [r for r in rows if (r.get("brand") or "dan") == brand]
    P = {**defaults(brand)["params"], **{k: W["params"][k] for k in ("max_pieces", "min_score")}}
    for s in W["strategies"].values():
        s["approved"] = s["rejected"] = 0
    seen = 0
    for r in rows:
        note = (r.get("reject_reason") or "") + " " + (r.get("fix_note") or "")
        if r["status"] not in GOOD | BAD or "superseded" in note.lower():
            continue
        seen += 1
        strat = ((r.get("meta") or {}).get("strategy"))
        if strat in W["strategies"]:
            W["strategies"][strat]["approved" if r["status"] in GOOD else "rejected"] += 1
        n = note.lower()
        if r["status"] in BAD:
            if re.search(r"too long|shorter", n): P["win_max"] = max(P["win_min"] + 10, P["win_max"] - 3)
            if re.search(r"too short|longer", n): P["win_min"] = min(P["win_max"] - 10, P["win_min"] + 3)
            if "hook" in n: P["hook_w"] = round(min(2.0, P["hook_w"] + 0.1), 2)
            if re.search(r"more b-?roll", n): P["broll_n"] = min(4, P["broll_n"] + 1)
            if re.search(r"(less|too much) b-?roll", n): P["broll_n"] = max(1, P["broll_n"] - 1)
    for s in W["strategies"].values():
        s["weight"] = round(0.5 + (s["approved"] + 1) / (s["approved"] + s["rejected"] + 2), 3)
    W["params"], W["seen"], W["updated"] = P, seen, time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    return W


def db_rows():
    sql = ("SELECT coalesce(json_agg(json_build_object('status',status,'meta',meta,'reject_reason',reject_reason,"
           "'fix_note',fix_note,'brand',brand)),'[]') FROM pieces WHERE format='9x16'")
    url = os.environ.get("DATABASE_URL")
    if url:
        import psycopg  # already in the orchestrator image
        with psycopg.connect(url) as c:
            return c.execute(sql).fetchone()[0]
    return json.loads(subprocess.run(["psql", "-Atc", sql], capture_output=True, text=True, check=True).stdout)


# ------------------------------------------------------------------ self-check
def check():
    # 6 talks of ~85 s: sentence every ~6 s, one has a strong question 3 sentences in, one mentions MIT
    words, t = [], 0.0
    for talk in range(6):
        for k in range(14):
            txt = ("why do you never stop worrying about your problem?" if (talk == 1 and k == 3) else
                   "we spoke about MIT today and" if (talk == 4 and k == 5) else
                   "so yeah remember to breathe" if k == 13 else "the mind is quiet when we sit and watch it")
            for wd in txt.split():
                words.append((round(t, 2), round(t + 0.35, 2), wd)); t += 0.4
            t += 1.0 if k < 13 else 3.0
    W = learn([{"status": "approved", "meta": {"strategy": "hook-first"}},
               {"status": "rejected", "meta": {"strategy": "broll-on-silence"}, "reject_reason": "too long"},
               {"status": "rejected", "meta": {"strategy": "hook-first"}, "reject_reason": "superseded by re-plan"}],
              json.loads(json.dumps(DEFAULTS)))
    assert W["strategies"]["hook-first"]["approved"] == 1 and W["seen"] == 2, W
    assert W["strategies"]["hook-first"]["weight"] > 1.0 > W["strategies"]["broll-on-silence"]["weight"]
    assert W["params"]["win_max"] == 97
    W = json.loads(json.dumps(DEFAULTS))
    t0 = time.time()
    pcs = plan(words, [], W)
    assert pcs, "no pieces"
    for p in pcs:
        a, b = p["meta"]["spans"][0][0], max(s[1] for s in p["meta"]["spans"])
        assert 60 <= p["duration_s"] <= 90 + 1, p["duration_s"]
        txt = " ".join(w[2] for w in words if a <= w[0] < b)
        assert not BANNED.search(txt), "banned word planned"
    spans = sorted((p["meta"]["spans"][0][0], max(s[1] for s in p["meta"]["spans"])) for p in pcs)
    assert all(x[1] <= y[0] for x, y in zip(spans, spans[1:])), "overlap"
    assert any(p["meta"]["strategy"] == "hook-first" and p["hook"].startswith("why") for p in pcs), "hook not pulled"
    check_james(words)
    print(f"check ok: {len(pcs)} dan pieces in {time.time() - t0:.2f}s, strategies "
          f"{sorted({p['meta']['strategy'] for p in pcs})}")


def check_james(words):
    """James: paired source -> 20-60 s pieces inside the shared span, a layout with screen times = camera - lag,
    and weights learned only from james rows."""
    ui = []
    for k in range(60):   # a how-to: every other sentence names something on screen
        txt = "open settings and tap the extensions button." if k % 2 else "this one trick blocks every ad you see."
        t = k * 5.0
        ui += [(t + i * 0.4, t + i * 0.4 + 0.35, w) for i, w in enumerate(txt.split())]
    pair = {"ok": True, "lag_s": 2.5, "span": {"camera_in": 10.0, "camera_out": 280.0}}
    W = learn([{"status": "approved", "brand": "james", "meta": {"strategy": "screen-split"}},
               {"status": "rejected", "brand": "dan", "meta": {"strategy": "screen-split"}, "reject_reason": "no"}],
              defaults("james"))
    assert W["strategies"]["screen-split"]["approved"] == 1 and W["strategies"]["screen-split"]["rejected"] == 0, W
    assert W["params"]["win_max"] == 150 and weights_path("james").name == "weights-james.json"
    pcs = plan(ui, [], W, "james", pair=pair)
    assert pcs and len(pcs) <= 10
    for p in pcs:
        m = p["meta"]
        assert p["meta"]["style"] == "auto"
        assert p["caption"].rstrip()[-1:] in ".?!", p["caption"]   # full point: ends on a finished sentence
        assert p["recipe"] == "james-shorts" and 20 <= p["duration_s"] <= 152.6, p["duration_s"]
        assert m["strategy"] == "screen-split" and m["layout"][0]["state"] == "face", m["layout"][:2]
        assert all(10.0 <= x["camera_in"] and x["camera_out"] <= 280.0 for x in m["layout"])
        assert all(abs(x["camera_in"] - x["screen_in"] - 2.5) < 1e-6 for x in m["layout"])
        assert {x["state"] for x in m["layout"]} & {"split_top", "split_bottom"}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest="cmd", required=True)
    p = sp.add_parser("plan"); p.add_argument("--transcript", required=True); p.add_argument("--video")
    p.add_argument("--frames"); p.add_argument("--every", type=float, default=2.0); p.add_argument("--out", default="slate.json")
    p.add_argument("--brand", default="dan"); p.add_argument("--paired", action="store_true")
    p.add_argument("--pair", help="james-intake pair.json: windows inside the shared span, screen times via lag_s")
    f = sp.add_parser("frames"); f.add_argument("--video", required=True); f.add_argument("--every", type=float, default=2.0)
    f.add_argument("--out", required=True)
    l = sp.add_parser("learn"); l.add_argument("--export"); l.add_argument("--brand", default="dan")
    sp.add_parser("check")
    a = ap.parse_args()
    if a.cmd == "check":
        return check()
    if a.cmd == "learn":
        rows = json.loads(Path(a.export).read_text()) if a.export else db_rows()
        W = learn(rows, load_weights(a.brand), a.brand)
        weights_path(a.brand).write_text(json.dumps(W, indent=1) + "\n")
        return print(json.dumps({"ok": True, "seen": W["seen"], "weights": {k: v["weight"] for k, v in W["strategies"].items()}}))
    if a.cmd == "frames":
        t0 = time.time(); fr = frames(a.video, a.every)
        Path(a.out).write_text(json.dumps(fr))
        return print(json.dumps({"ok": True, "frames": len(fr), "seconds": round(time.time() - t0, 1)}))
    t0 = time.time()
    fr = json.loads(Path(a.frames).read_text()) if a.frames else frames(a.video, a.every) if a.video else []
    t1 = time.time()
    pair = json.loads(Path(a.pair).read_text()) if a.pair else None
    pcs = plan(load_words(a.transcript), fr, load_weights(a.brand), a.brand, a.paired, pair)
    Path(a.out).write_text(json.dumps(pcs, indent=1))
    print(json.dumps({"ok": True, "pieces": len(pcs), "frames_s": round(t1 - t0, 1), "plan_s": round(time.time() - t1, 2),
                      "strategies": {s: sum(p["meta"]["strategy"] == s for p in pcs) for s in DEFAULTS["strategies"]}}))


if __name__ == "__main__":
    main()
