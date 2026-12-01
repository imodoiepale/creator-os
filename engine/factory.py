"""The daily plan: how today's N pieces split across the editor's skills.

Writes out/<date>/plan.md - a checklist Claude works through with the
danmejia-factory skill - and out/<date>/plan.json. Nothing renders here: every
piece goes through NextWork's skills (clips / start / cut / style-edit /
product-video), which keep their two human approvals (the cut page and the stills
sheet). Approvals are batched - one sitting approves a whole wave.

Mix (config.json factory.mix, shares of the daily target):
  clips    chops from long videos (his long-form, podcasts, your long takes) - the clips skill
  edits    your raw talking-head takes dropped in inbox/ - start -> cut -> style-edit
  product  DepthMe app pieces from depthme.app - the product-video skill
  broll    script + B-roll + voice pieces assembled from library/broll (+ Storyblocks)
When a lane has less material than its share, the rest rolls to the next lane.
"""
import json
from datetime import date

from .common import OUT, ROOT, cfg, jload, jsave

VIDEO = {".mp4", ".mov", ".m4v", ".mkv", ".webm"}
DEFAULT_MIX = {"clips": 0.4, "edits": 0.3, "product": 0.2, "broll": 0.1}


def material():
    inbox = sorted(p for p in (ROOT / "inbox").glob("*") if p.suffix.lower() in VIDEO) \
        if (ROOT / "inbox").exists() else []
    longs = sorted(p for p in (ROOT / "inbox_long").glob("*") if p.suffix.lower() in VIDEO) \
        if (ROOT / "inbox_long").exists() else []
    lt = ROOT / "sources" / "youtube_long.txt"
    long_urls = [u for u in lt.read_text(encoding="utf-8").split() if u.startswith("http")] if lt.exists() else []
    done = set()
    for p in OUT.glob("*/plan.json"):
        done |= {x.get("input") for x in (jload(p) or {}).get("pieces", []) if x.get("status") == "done"}
    return ([str(p) for p in inbox if str(p) not in done], [str(p) for p in longs if str(p) not in done],
            [u for u in long_urls if u not in done])


def day(n=None):
    f = cfg()["factory"]
    n = n or f.get("daily_target", 30)
    mix = f.get("mix", DEFAULT_MIX)
    inbox, longs, long_urls = material()
    hooks = sorted(p.stem for p in (ROOT / "mind" / "hooks").glob("*.md") if p.stem != "README")
    want = {k: round(n * v) for k, v in mix.items()}
    pieces, carry = [], 0
    # clips: each long source yields 3-5 clips, so a few sources fill the lane
    k = want["clips"] + carry
    for src in (longs + long_urls):
        if k <= 0:
            break
        take = min(5, k)
        pieces.append(dict(lane="clips", input=src, count=take, skill="ai-editor:clips", status="todo"))
        k -= take
    carry = max(k, 0)
    k = want["edits"] + carry
    for src in inbox[:k]:
        pieces.append(dict(lane="edits", input=src, count=1, skill="ai-editor:start", status="todo"))
    carry = max(k - len(inbox), 0)
    k = want["product"] + carry
    angles = ["ritual in 60s", "voice clone - hear yourself", "gratitude streak", "shadow work prompt",
              "morning vs night guide", "affirmations in your own voice", "journal to ritual", "premium tour"]
    for j in range(k):
        pieces.append(dict(lane="product", input=f.get("brand_url", "https://depthme.app"),
                           angle=angles[j % len(angles)], count=1, skill="ai-editor:product-video", status="todo"))
    for j in range(want.get("broll", 0)):
        pieces.append(dict(lane="broll", input="script", count=1, hook=hooks[j % len(hooks)] if hooks else None,
                           skill="danmejia-factory (broll lane)", status="todo"))
    out = OUT / date.today().isoformat()
    out.mkdir(parents=True, exist_ok=True)
    jsave(out / "plan.json", {"date": date.today().isoformat(), "target": n, "pieces": pieces})
    total = sum(p["count"] for p in pieces)
    L = [f"# Factory plan {date.today()} - {total} pieces (target {n})", "",
         f"Material: {len(inbox)} raw takes in inbox/, {len(longs)} long files in inbox_long/, "
         f"{len(long_urls)} long-form URLs. Hooks known: {len(hooks)}.", "",
         "Run with the danmejia-factory skill: wave 1 = every cut page, one approval; wave 2 = every "
         "stills sheet, one approval; then render all. Finished files go to out/<date>/pending/.", "",
         "| # | lane | skill | input | count | note |", "|---|---|---|---|---|---|"]
    for j, p in enumerate(pieces, 1):
        L.append(f'| {j} | {p["lane"]} | {p["skill"]} | {p["input"]} | {p["count"]} | '
                 f'{p.get("angle") or p.get("hook") or ""} |')
    if total < n:
        L += ["", f"**Short by {n - total}**: drop more raw takes in inbox/ or long videos in inbox_long/."]
    (out / "plan.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    print(f"[day] {total} pieces planned -> {out / 'plan.md'}")
    return 0


if __name__ == "__main__":
    print(json.dumps(material(), indent=1))
