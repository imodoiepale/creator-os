"""Stage 2: one row per post with its performance, and the "what scaled" report.

Public counts (views/likes/comments) come from the fetch stage. The numbers that
actually explain a win - CTR, average view duration, reach, saves, shares - only
exist in the owner's exports, so drop them in data/ and they are merged:
  data/youtube_studio.csv      YouTube Studio > Analytics > Advanced > Content > export
                               (the "Content" column holds the video id)
  data/instagram_insights.csv  Meta Business Suite > Insights > Content > export
                               (matched on Permalink or Post ID)
Unknown columns are kept verbatim, prefixed yt_/ig_, so nothing is thrown away.
"""
import csv
import re
import time
from collections import defaultdict
from datetime import datetime, timezone

from .common import DATA, cfg, creator_videos, listed, median


def _num(v):
    if v in (None, ""):
        return None
    try:
        return float(str(v).replace(",", "").replace("%", ""))
    except ValueError:
        return None


def _load_csv(name):
    p = DATA / name
    if not p.exists():
        return []
    with open(p, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def rows():
    yt = {r.get("Content", "").strip(): r for r in _load_csv("youtube_studio.csv")}
    ig = _load_csv("instagram_insights.csv")
    now = time.time()
    out = []
    seen = set()
    for i in listed():
        if (i['platform'], i['id']) in seen:
            continue
        seen.add((i['platform'], i['id']))
        if i["platform"] == "own":
            continue
        s = i.get("stats") or {}
        r = dict(key=f'{i["platform"]}_{i["id"]}', platform=i["platform"], kind=i["kind"],
                 media=i["media"], id=i["id"], title=(i.get("title") or "")[:200],
                 upload_date=i.get("upload_date"), duration=i.get("duration"),
                 views=s.get("views"), likes=s.get("likes"), comments=s.get("comments"), saves=s.get("saves"))
        ts = i.get("timestamp")
        if not ts and i.get("upload_date"):
            ts = datetime.strptime(i["upload_date"], "%Y%m%d").replace(tzinfo=timezone.utc).timestamp()
        if ts:
            dt = datetime.fromtimestamp(ts, timezone.utc)
            r.update(age_days=round((now - ts) / 86400, 1), weekday=dt.strftime("%a"),
                     hour_utc=dt.hour if i.get("timestamp") else None, month=dt.strftime("%Y-%m"))
        extra = yt.get(i["id"]) if i["platform"] == "youtube" else next(
            (x for x in ig if i["id"] in (x.get("Permalink", "") + x.get("Post ID", ""))), None)
        for k, v in (extra or {}).items():
            r[("yt_" if i["platform"] == "youtube" else "ig_") + k] = v
        if r["views"] is None and extra:  # IG views only exist in the insights export
            r["views"] = _num(extra.get("Views") or extra.get("Plays") or extra.get("Reach"))
        v = r["views"]
        r["engagement"] = round(((r["likes"] or 0) + (r["comments"] or 0)) / v, 4) if v else None
        r["views_per_day"] = round(v / max(r.get("age_days") or 1, 1), 1) if v else None
        t = r["title"]
        r.update(title_words=len(t.split()), title_question="?" in t,
                 title_number=bool(re.search(r"\d", t)), hashtags=t.count("#"))
        out.append(r)
    return out


def mark_scaled(rs):
    """Top share by views within each platform+format, so a Short never competes with a long-form."""
    share = cfg()["scaled_top_share"]
    by = defaultdict(list)
    for r in rs:
        by[f'{r["platform"]}_{r["kind"]}'].append(r)
    for g in by.values():
        ranked = sorted((r for r in g if r["views"] is not None), key=lambda r: -r["views"])
        n = max(1, round(len(ranked) * share)) if ranked else 0
        for rank, r in enumerate(ranked, 1):
            r["rank_in_group"], r["scaled"] = rank, rank <= n
    return by


def write_csv(rs, path):
    cols = []
    for r in rs:
        cols += [k for k in r if k not in cols]
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        w.writerows(rs)


def _cmp(win, rest, field, fmt="{:.1f}"):
    a, b = median([r.get(field) for r in win]), median([r.get(field) for r in rest])
    f = lambda x: "-" if x is None else fmt.format(x)
    return f"| {field} | {f(a)} | {f(b)} |"


def report(by):
    L = ["# What scaled: @danfreemind (YouTube) + @danmejia3d (Instagram)", "",
         f"Generated {datetime.now():%Y-%m-%d %H:%M}. 'Scaled' = top {int(cfg()['scaled_top_share'] * 100)}% "
         "by views inside each platform+format. Public counts only unless the Studio/Insights CSVs "
         "are in data/; CTR and retention are what separate a thumbnail win from a content win.", ""]
    for g, rs in sorted(by.items()):
        withv = [r for r in rs if r["views"] is not None]
        win = [r for r in withv if r.get("scaled")]
        rest = [r for r in withv if not r.get("scaled")]
        L += [f"## {g} ({len(rs)} posts, {len(withv)} with view counts)", ""]
        if not withv:
            L += ["No view counts yet - add the insights CSV for this platform.", ""]
            continue
        L += ["| metric | winners (median) | rest (median) |", "|---|---|---|",
              _cmp(win, rest, "views", "{:,.0f}"), _cmp(win, rest, "views_per_day", "{:,.1f}"),
              _cmp(win, rest, "engagement", "{:.3f}"), _cmp(win, rest, "duration"),
              _cmp(win, rest, "title_words"), _cmp(win, rest, "hashtags"),
              f"| title has '?' | {sum(r['title_question'] for r in win)}/{len(win)} | "
              f"{sum(r['title_question'] for r in rest)}/{len(rest)} |",
              f"| title has a number | {sum(r['title_number'] for r in win)}/{len(win)} | "
              f"{sum(r['title_number'] for r in rest)}/{len(rest)} |", ""]
        L += ["### Top 15", "", "| # | views | eng | dur | date | title |", "|---|---|---|---|---|---|"]
        for r in sorted(withv, key=lambda r: -r["views"])[:15]:
            L.append(f'| {r["rank_in_group"]} | {r["views"]:,.0f} | {r["engagement"] or 0:.3f} | '
                     f'{r["duration"] or "-"} | {r["upload_date"]} | {r["title"][:80].replace("|", "/")} |')
        months = defaultdict(list)
        for r in withv:
            if r.get("month"):
                months[r["month"]].append(r["views"])
        if months:
            L += ["", "### Growth by month (median views, posts)", "", "| month | median views | posts |",
                  "|---|---|---|"]
            L += [f"| {m} | {median(v):,.0f} | {len(v)} |" for m, v in sorted(months.items())]
        days = defaultdict(list)
        for r in withv:
            if r.get("weekday"):
                days[r["weekday"]].append(r["views"])
        if days:
            L += ["", "### Weekday (median views)", "",
                  " / ".join(f"{d} {median(v):,.0f} ({len(v)})" for d, v in days.items())]
        L.append("")
    L += ["## For Claude to fill after the style stages", "",
          "- Hook patterns that recur in winners (read data/style_metrics.csv hook_text + work/*/hook.jpg)",
          "- Topic clusters of winners vs rest", "- Inflection points: what changed in format the month growth jumped", ""]
    (DATA / "report.md").write_text("\n".join(L), encoding="utf-8")


def main():
    rs = rows()
    by = mark_scaled(rs)
    write_csv(rs, DATA / "stats.csv")
    report(by)
    print(f"[stats] {len(rs)} rows -> data/stats.csv, data/report.md "
          f"({len(creator_videos())} creator videos on disk)", flush=True)
