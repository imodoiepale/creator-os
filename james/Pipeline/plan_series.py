#!/usr/bin/env python3
"""Split one transcript into a series of finished videos, each safely under its time limit.
Input: whisper JSON (whisper-cli -ojf -ml 1 -sow).
Usage: python3 -I Pipeline/plan_series.py <whisper.json> <out_dir> [--mode short|long] [--max SECONDS]
  short: parts up to 56 s of speech (under 60 s with the end screen)
  long:  parts up to 8 minutes
Writes part-01.json ... (segments in the format build_card.mjs reads) and series.json (summary).
Cuts only at sentence ends; silences over 0.45 s inside a part are removed."""
import json
import os
import re
import sys

args = sys.argv[1:]
src, out = args[0], args[1]
mode = args[args.index("--mode") + 1] if "--mode" in args else "short"
limit = float(args[args.index("--max") + 1]) if "--max" in args else (56.0 if mode == "short" else 480.0)

rows = json.load(open(src))["transcription"]
words = []
for r in rows:
    t = r["text"].strip()
    if t and not t.startswith("["):
        words.append({"text": t, "start": r["offsets"]["from"] / 1000, "end": r["offsets"]["to"] / 1000})
for a, b in zip(words, words[1:]):
    a["end"] = min(a["end"], b["start"] + 0.1)

# sentences
sents, cur = [], []
for w in words:
    cur.append(w)
    if re.search(r"[.!?]$", w["text"]):
        sents.append(cur)
        cur = []
if cur:
    sents.append(cur)


def spans(sent):
    """Break a sentence at long pauses so dead air is dropped."""
    out_, cur_ = [], [sent[0]]
    for a, b in zip(sent, sent[1:]):
        if b["start"] - a["end"] > 0.45:
            out_.append(cur_)
            cur_ = []
        cur_.append(b)
    out_.append(cur_)
    return out_


def length(sent):
    return sum(s[-1]["end"] - s[0]["start"] + 0.12 for s in spans(sent))


HOOKY = re.compile(r"\b(never|no|not|every|all|free|secret|stop|mistake|why|how|best|worst|money|\d+)\b", re.I)


def hook_score(sent):
    text = " ".join(w["text"] for w in sent)
    return len(HOOKY.findall(text)) * 2 + (1 if 4 <= len(sent) <= 16 else 0)


parts, part, dur = [], [], 0.0
for s in sents:
    L = length(s)
    if part and dur + L > limit:
        parts.append(part)
        part, dur = [], 0.0
    if L > limit:  # one very long sentence: cut it at pauses, in order
        for sp in spans(s):
            sL = sp[-1]["end"] - sp[0]["start"] + 0.12
            if part and dur + sL > limit:
                parts.append(part)
                part, dur = [], 0.0
            part.append(sp)
            dur += sL
        continue
    part.append(s)
    dur += L
if part:
    parts.append(part)

os.makedirs(out, exist_ok=True)
summary = []
for n, p in enumerate(parts, 1):
    seg = {}
    order = []
    hook_i = max(range(len(p)), key=lambda i: hook_score(p[i]))
    for si, s in enumerate(p):
        for ki, sp in enumerate(spans(s)):
            sid = f"S{si:02d}_{ki}"
            seg[sid] = {"in": round(max(0, sp[0]["start"] - 0.08), 3), "out": round(sp[-1]["end"] + 0.12, 3), "w": " ".join(f"{w['text']}@{w['start']:.2f}" for w in sp)}
            order.append(sid)
    hook_ids = [k for k in order if k.startswith(f"S{hook_i:02d}_")]
    total = round(sum(v["out"] - v["in"] for v in seg.values()), 2)
    with open(os.path.join(out, f"part-{n:02d}.json"), "w") as f:
        json.dump({"part": n, "of": len(parts), "mode": mode, "speech_seconds": total, "hook_segments": hook_ids, "order": [*hook_ids, *[k for k in order if k not in hook_ids]], "segments": seg}, f, indent=1)
    summary.append({"part": n, "speech_seconds": total, "hook": " ".join(w["text"] for w in p[hook_i])[:90]})
json.dump({"mode": mode, "limit": limit, "parts": summary}, open(os.path.join(out, "series.json"), "w"), indent=1)
print(f"{len(parts)} part(s), limit {limit:.0f}s")
for s in summary:
    print(f"  part {s['part']:02d}: {s['speech_seconds']:6.1f}s  hook: {s['hook']}")
