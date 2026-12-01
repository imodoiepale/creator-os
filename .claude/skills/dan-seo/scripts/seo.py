"""Assemble + check the SEO fields every piece carries (title, description, hashtags, tags).

  python3 seo.py build draft.json [--out seo.json]   # draft -> final JSON (prints it), exit 1 on any failed check
  python3 seo.py check seo.json                      # checks only
  python3 seo.py chapters words.json [--min-gap 60]  # candidate chapter starts from a word-timed transcript

draft.json (Claude writes the words; this script fixes the format and checks it):
{
  "brand": "dan" | "depthme" | "james",
  "format": "short" | "long",          # short = Shorts/Reels/TikTok 9x16 (and 4x5), long = YouTube 16x9
  "title": "...",
  "title_ideas": ["...15"], "top3": [{"title": "...", "why": "..."}], "monk_titles": ["..."],   # kept, not checked
  "hook": "one line",                  # short
  "explore": "In this short, we explore ...",
  "insights": ["5 bullets, lower-case start"],
  "close": ["line 1", "line 2"],       # closing two-liner
  "summary": "2-4 sentence paragraph", # long
  "chapters": [["0:00", "Intro"], ...],# long, first must be 0:00, >= 3, each >= 10 s apart
  "depthme": true | false,             # include the DepthMe block (rules in SKILL.md)
  "full_video": "https://youtu.be/..." # optional: the long-form link for the Shorts CTA
  "hashtags": ["#mindfulness", ...],   # 8-12 for short, 3-5 for long (YouTube shows the first 3 above the title)
  "tags": ["guided meditation", ...]   # joined with ", ", <= 500 chars
}
Output keys used by the app and planner: title, description, hashtags (space-joined string, as in
pieces.hashtags), tags (comma-joined string), plus title_ideas / top3 / monk_titles when present.
"""
import json, re, sys
from pathlib import Path

BRANDS = {
    "dan": {
        "channel": "Dan Free Mind",
        "cta_short": "👉 Watch the full video on my YouTube channel Dan Free Mind for the complete lesson.",
        "like": "If this helped you, like, subscribe, comment your thoughts, and share this with someone who needs this reminder today.",
        "like_long": "If this helped you, like, subscribe, and comment your thoughts. Share it with someone who needs this reminder today.",
        "first_person": True,
    },
    "depthme": {
        "channel": "DepthMe",
        "cta_short": "👉 Try a 5-minute ritual free at www.depthme.app",
        "like": "Save this for the next time your mind won't slow down, and share it with someone who needs it.",
        "like_long": "Save this, share it with someone who needs it, and start your daily ritual at www.depthme.app",
        "first_person": False,
    },
    "james": {   # slot: same structure; fill channel/CTA lines when the James brand is set up (lane james-engine)
        "channel": "James",
        "cta_short": "👉 Watch the full video on my channel.",
        "like": "If this helped you, like, subscribe, and share it with someone who needs it.",
        "like_long": "If this helped you, like, subscribe, and share it with someone who needs it.",
        "first_person": True,
    },
}

DEPTHME_BLOCK = """If you've been feeling like your mind is constantly talking... overthinking, repeating the same patterns, or just not giving you peace - you're not alone.

That's actually why I built DepthMe.

It's a simple tool to help you slow down, become aware of that inner voice, and start shifting it - through short rituals, journaling, and guided reflection.

Nothing complicated. Just something you can use daily to reconnect with yourself and feel a bit more clear and grounded.

If that resonates with you, you can check it out at
www.depthme.app"""

LIMITS = {"short": {"title": 100, "hashtags": (8, 12)}, "long": {"title": 70, "hashtags": (3, 5)}}
DESC_MAX = 5000          # YouTube hard limit
TAGS_MAX = 500           # YouTube tags field limit (counted with the ", " separators)


def norm_tag(h):
    h = re.sub(r"[^0-9A-Za-z_]", "", h.lstrip("#"))
    return "#" + h.lower() if h else ""


def build(d):
    b = BRANDS[d.get("brand", "dan")]
    fmt = d["format"]
    tags_h = [t for t in dict.fromkeys(norm_tag(h) for h in d.get("hashtags", [])) if t]
    parts = []
    if fmt == "short":
        parts.append(d["hook"].strip())
        parts.append(d["explore"].strip())
        parts.append("Key insights:\n" + "\n".join(f"• {i.strip()}" for i in d["insights"]))
        parts.append("\n".join(x.strip() for x in d["close"]))
        cta = b["cta_short"]
        if d.get("full_video") and d.get("brand", "dan") != "depthme":
            cta += f"\n{d['full_video']}"
        parts.append(cta)
        parts.append(b["like"])
        parts.append(" ".join(tags_h))
    else:
        parts.append(d["hook"].strip())
        parts.append(d["summary"].strip())
        if d.get("insights"):
            parts.append("In this video:\n" + "\n".join(f"• {i.strip()}" for i in d["insights"]))
        parts.append("Chapters:\n" + "\n".join(f"{t} {name}" for t, name in d["chapters"]))
        parts.append(b["like_long"])
        parts.append(" ".join(tags_h))
    if d.get("depthme") and d.get("brand", "dan") == "dan":
        parts.append(DEPTHME_BLOCK)
    desc = "\n\n".join(p for p in parts if p)
    tags = ", ".join(dict.fromkeys(t.strip().lower() for t in d.get("tags", []) if t.strip()))
    out = {"brand": d.get("brand", "dan"), "format": fmt, "title": d["title"].strip(), "description": desc,
           "hashtags": " ".join(tags_h), "tags": tags}
    for k in ("title_ideas", "top3", "monk_titles", "chapters"):
        if k in d:
            out[k] = d[k]
    return out


def secs(ts):
    s = 0
    for p in ts.split(":"):
        s = s * 60 + int(p)
    return s


def check(o):
    errs = []
    fmt = o["format"]
    lim = LIMITS[fmt]
    if len(o["title"]) > lim["title"]:
        errs.append(f"title {len(o['title'])} chars > {lim['title']} ({fmt})")
    if fmt == "short" and "#shorts" in o["title"].lower():
        errs.append("no #shorts in the title; it goes with the hashtags if at all")
    n = len(o["hashtags"].split())
    lo, hi = lim["hashtags"]
    if not lo <= n <= hi:
        errs.append(f"{n} hashtags, want {lo}-{hi} for {fmt}")
    if len(o["tags"]) > TAGS_MAX:
        errs.append(f"tags {len(o['tags'])} chars > {TAGS_MAX}")
    if len(o["description"]) > DESC_MAX:
        errs.append(f"description {len(o['description'])} chars > {DESC_MAX}")
    if re.search(r"[<>]", o["description"] + o["title"]):
        errs.append("YouTube rejects < or > in title/description")
    if fmt == "short":
        if "In this short, we explore" not in o["description"] and o["brand"] != "depthme":
            errs.append('short description needs "In this short, we explore ..."')
        if o["description"].count("\n• ") != 5:
            errs.append("short description needs exactly 5 key-insight bullets")
    else:
        ch = o.get("chapters") or []
        if len(ch) < 3 or ch[0][0] != "0:00":
            errs.append("long-form needs >= 3 chapters starting at 0:00")
        elif any(secs(b[0]) - secs(a[0]) < 10 for a, b in zip(ch, ch[1:])):
            errs.append("chapters must be >= 10 s apart and in order")
    if "mit" in re.findall(r"\b\w+\b", (o["title"] + " " + o["description"] + " " + o["tags"]).lower()):
        errs.append("MIT/AIT instructor training must never be mentioned")
    return errs


def chapters(words_path, min_gap=60):
    """Candidate chapter starts: sentence starts after the longest pauses, >= min_gap s apart.
    words.json = [{"word","start","end"}, ...] (whisper word timings). Claude names each chapter."""
    w = json.loads(Path(words_path).read_text())
    w = w.get("words", w) if isinstance(w, dict) else w
    gaps = sorted(((w[i]["start"] - w[i - 1]["end"], i) for i in range(1, len(w))
                   if w[i - 1]["word"].strip().endswith((".", "?", "!"))), reverse=True)
    picks = [0]
    for _, i in gaps:
        if all(abs(w[i]["start"] - w[p]["start"]) >= min_gap for p in picks):
            picks.append(i)
    for i in sorted(picks):
        t = int(w[i]["start"]) if i else 0
        print(f"{t // 60}:{t % 60:02d}  {' '.join(x['word'].strip() for x in w[i:i + 14])}")


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a or a[0] not in ("build", "check", "chapters"):
        print(__doc__); sys.exit(2)
    if a[0] == "chapters":
        chapters(a[1], int(a[a.index("--min-gap") + 1]) if "--min-gap" in a else 60); sys.exit(0)
    data = json.loads(Path(a[1]).read_text())
    o = build(data) if a[0] == "build" else data
    errs = check(o)
    if a[0] == "build":
        txt = json.dumps(o, indent=1, ensure_ascii=False)
        if "--out" in a:
            Path(a[a.index("--out") + 1]).write_text(txt)
        print(txt)
    for e in errs:
        print("FAIL:", e, file=sys.stderr)
    sys.exit(1 if errs else 0)
