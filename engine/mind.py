"""Stage: the mind - a linked markdown vault of everything the catalogue taught us.

  mind/00_INDEX.md            the map: formats, winners, sound kinds, moves, months
  mind/formats/<source>.md    one per source: its measured style (look.md) and its winners
  mind/posts/<id>.md          one per post: stats, hook, transcript head, every move it uses
  mind/sound/<kind>.md        one per sound-effect kind: how often, in winners, examples
  mind/moves/<move>.md        one per edit move (cut kinds, punch/push zooms, pans)
  mind/pace/<bin>.md          fast / medium / slow cutting, so pace links posts together
  mind/months/<YYYY-MM>.md    what he posted each month and how it did (growth inflections)
  mind/thumbnails/<group>.md  thumbnail anatomy, winners vs rest, with the montage
  mind/hooks/, mind/topics/   written by Claude in the semantic pass (see the skill)

Every note links with [[wikilinks]], so it opens as a graph in Obsidian and
`/graphify mind` builds the queryable knowledge graph from it (god nodes =
the moves and kinds the winners share). Regenerated whole each run; anything
hand-written lives in hooks/ and topics/, which this stage never touches.
"""
import shutil
from collections import defaultdict
from datetime import datetime, timezone

from .common import LIB, MIND, ROOT, cfg, jload, median
from .stats import mark_scaled, rows as stat_rows

TD = ROOT / "creator-teardowns"
GENERATED = ("formats", "posts", "sound", "moves", "pace", "months", "thumbnails")


def _write(rel_path, text):
    p = MIND / rel_path
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text, encoding="utf-8")


def _pace(cuts_per_10s):
    if cuts_per_10s is None:
        return None
    return "pace-fast" if cuts_per_10s >= 3 else "pace-medium" if cuts_per_10s >= 1.2 else "pace-slow"


def main():
    for d in GENERATED:
        shutil.rmtree(MIND / d, ignore_errors=True)
    for d in ("hooks", "topics"):
        (MIND / d).mkdir(parents=True, exist_ok=True)
        if not (MIND / d / "README.md").exists():
            _write(f"{d}/README.md", f"# {d}\n\nWritten by Claude in the semantic pass: one note per recurring "
                   f"{d[:-1]} pattern, linking every post that uses it ([[posts/<id>]]) and the views it earned.\n")
    rs = stat_rows()
    mark_scaled(rs)
    meta = {(r["platform"], r["id"]): r for r in rs}
    by_sound, by_move, by_pace, by_month, by_source = (defaultdict(list) for _ in range(5))

    for src in cfg()["sources"]:
        sd = TD / src["name"]
        vj = jload(sd / "videos.json") or {}
        for v in vj.get("videos", []):
            r = meta.get((src["platform"], v["id"]), {})
            mp4 = sd / "video" / f'{v["id"]}.mp4'
            vis = jload(mp4.with_suffix(".visual.json")) or {}
            snd = jload(mp4.with_suffix(".sound.json")) or {}
            tx = sd / "transcripts" / f'{v["id"]}.txt'
            name = f'{src["platform"]}_{v["id"]}'
            links = [f'[[formats/{src["name"]}]]']
            kinds = sorted({s["kind"] for s in snd.get("sfx", [])})
            moves = sorted({f"cut-{k}" for k in vis.get("cut_kinds", [])} |
                           {f'zoom-{z["kind"]}' for z in vis.get("zooms", [])} |
                           ({"pan"} if (vis.get("camera") or {}).get("pans") else set()))
            pace = _pace(vis.get("cuts_per_10s"))
            ts = v.get("timestamp")
            month = datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m") if ts else None
            for k in kinds:
                links.append(f"[[sound/{k}]]")
                by_sound[k].append((name, r))
            for m in moves:
                links.append(f"[[moves/{m}]]")
                by_move[m].append((name, r))
            if pace:
                links.append(f"[[pace/{pace}]]")
                by_pace[pace].append((name, r))
            if month:
                links.append(f"[[months/{month}]]")
                by_month[month].append((name, r))
            by_source[src["name"]].append((name, r))
            head = tx.read_text(encoding="utf-8").splitlines()[:14] if tx.exists() else ["(not transcribed yet)"]
            music = (snd.get("music") or {})
            _write(f"posts/{name}.md", "\n".join([
                "---", f'title: "{(v.get("title") or "").replace(chr(34), "")[:120]}"',
                f"platform: {src['platform']}", f"source: {src['name']}", f"views: {v.get('view_count')}",
                f"likes: {v.get('like_count')}", f"comments: {v.get('comment_count')}",
                f"duration: {v.get('duration')}", f"scaled: {bool(r.get('scaled'))}",
                f"rank_in_group: {r.get('rank_in_group')}", f"url: {v.get('webpage_url')}", "---", "",
                f"# {v.get('title') or name}", "",
                f"**{(v.get('view_count') or 0):,} views** · {'WINNER' if r.get('scaled') else 'median/rest'} · "
                f"{vis.get('cuts_per_10s', '-')} cuts/10s · median shot {vis.get('median_shot_s', '-')} s · "
                f"{len(vis.get('zooms', []))} zooms · {len(snd.get('sfx', []))} sfx · "
                f"music {'yes' if music.get('present') else 'no'}", "",
                "Links: " + " ".join(links), "", "## Transcript (head)", "", *head, ""]))

    def table(members):
        rows = sorted(members, key=lambda x: -((x[1] or {}).get("views") or 0))
        return [f"- [[posts/{n}]] - {((r or {}).get('views') or 0):,.0f} views" + (" **winner**" if (r or {}).get("scaled") else "")
                for n, r in rows]

    def hub(folder, key, members, extra=()):
        win = sum(bool((r or {}).get("scaled")) for _, r in members)
        _write(f"{folder}/{key}.md", "\n".join([
            f"# {key}", "", f"{len(members)} posts, {win} of them winners "
            f"(median views {median([(r or {}).get('views') for _, r in members]) or 0:,.0f}).", "", *extra, "",
            "## Posts", "", *table(members), ""]))

    reg = jload(LIB / "sound" / "registry.json", {})
    for k, m in by_sound.items():
        r = reg.get(k, {})
        hub("sound", k, m, [f"On a cut: {r.get('on_cut_share')} · under the voice: {r.get('in_voice_share')} · "
                            f"median length {r.get('median_dur_s')} s", f"Samples: `library/sound/sfx/{k}/`"])
    for k, m in by_move.items():
        hub("moves", k, m, [f"Examples: `library/vfx/{k}/`"])
    for k, m in by_pace.items():
        hub("pace", k, m, ["fast >= 3 cuts/10 s, medium >= 1.2, slow below"])
    for k, m in by_month.items():
        hub("months", k, m)
    for name, m in by_source.items():
        look = TD / name / "look.md"
        hub("formats", name, m, ["## Measured look (from the teardown)", "",
                                 look.read_text(encoding="utf-8") if look.exists() else "(teardown not run yet)",
                                 "", f"Full page: `creator-teardowns/{name}/teardown.html`"])
    for grp, s in (jload(LIB / "thumbnails" / "summary.json", {}) or {}).items():
        _write(f"thumbnails/{grp}.md", "\n".join([f"# Thumbnails: {grp}", "", f"![[library/thumbnails/{grp}.jpg]]", ""]
                                                 + [f"- {k}: {v}" for k, v in s.items()]))

    winners = sorted((x for xs in by_source.values() for x in xs if (x[1] or {}).get("scaled")),
                     key=lambda x: -((x[1] or {}).get("views") or 0))
    _write("00_INDEX.md", "\n".join([
        f"# {cfg()['creator']} - the mind", "",
        f"Generated {datetime.now():%Y-%m-%d %H:%M}. Every post, format, sound kind and edit move, linked. "
        "Open in Obsidian for the graph, or run `/graphify mind` for the queryable knowledge graph.", "",
        "## Formats", "", *[f"- [[formats/{n}]] ({len(m)} posts)" for n, m in by_source.items()], "",
        "## Top winners", "", *table(winners[:25]), "",
        "## Sound kinds", "", *[f"- [[sound/{k}]] ({len(m)})" for k, m in sorted(by_sound.items(), key=lambda x: -len(x[1]))], "",
        "## Edit moves", "", *[f"- [[moves/{k}]] ({len(m)})" for k, m in sorted(by_move.items(), key=lambda x: -len(x[1]))], "",
        "## Pace", "", *[f"- [[pace/{k}]] ({len(m)})" for k, m in by_pace.items()], "",
        "## Months", "", *[f"- [[months/{k}]] ({len(m)} posts)" for k, m in sorted(by_month.items())], "",
        "## Written by Claude", "", "- [[hooks/README]] · [[topics/README]] · `library/STYLE_BIBLE.md`", ""]))
    print(f"[mind] {sum(len(m) for m in by_source.values())} posts, {len(by_sound)} sound kinds, "
          f"{len(by_move)} moves -> mind/ (next: /graphify mind)", flush=True)
