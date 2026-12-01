"""`engine.py selfcheck`: the engine's own logic, offline, in seconds.

The heavy lifting (teardown, cut, render) has its own self-checks in vendor/
(`setup.py demo`, each script's `demo`); this covers what this engine adds:
ranking winners, reading the Meta export, scene cuts on footage the teardown
never saw, B-roll search, and the daily plan split.
"""
import json
import subprocess
import tempfile
from pathlib import Path


def main():
    from . import broll, factory, fetch, mind, stats

    # winners are ranked inside each platform+format, never across them
    rs = [dict(platform="youtube", kind="short", views=v, id=str(v)) for v in (10, 500, 40, 3000, 7)] + \
         [dict(platform="youtube", kind="long", views=v, id=f"L{v}") for v in (100, 90)]
    stats.mark_scaled(rs)
    assert [r["id"] for r in rs if r.get("scaled")] == ["3000", "L100"], rs

    # Meta export: nested media found, timestamps inherited, mojibake repaired
    data = {"ig_reels_media": [{"media": [{"uri": "media/reels/1.mp4", "creation_timestamp": 1700000000,
                                           "title": "cafÃ©"}]}]}
    found = list(fetch._walk(data, {}))
    assert found and found[0][0]["uri"] == "media/reels/1.mp4" and fetch._fix("cafÃ©") == "café"

    # instaloader output -> items with stats, reels handed to the catalogue as links
    with tempfile.TemporaryDirectory() as td:
        td = Path(td)
        prof = td / "raw" / "danmejia3d"
        prof.mkdir(parents=True)
        (td / "sources").mkdir()
        node = {"shortcode": "ABC123", "product_type": "clips", "taken_at_timestamp": 1700000000,
                "video_view_count": 900, "edge_media_preview_like": {"count": 40},
                "edge_media_to_comment": {"count": 3},
                "edge_media_to_caption": {"edges": [{"node": {"text": "hook line"}}]}}
        (prof / "2023-11-14_22-13-20_UTC.json").write_text(json.dumps({"node": node}))
        (prof / "2023-11-14_22-13-20_UTC.mp4").write_bytes(b"")
        old = fetch.DATA, fetch.ROOT
        fetch.DATA, fetch.ROOT = td, td
        try:
            fetch.index_instaloader(td / "raw")
        finally:
            fetch.DATA, fetch.ROOT = old
        it = json.loads((td / "items_instagram.json").read_text())[0]
        assert it["kind"] == "reel" and it["stats"] == {"views": 900, "likes": 40, "comments": 3}, it
        assert "https://www.instagram.com/p/ABC123/" in (td / "sources" / "instagram_reels.txt").read_text()

    # pace bins used to link posts in the mind
    assert mind._pace(3.5) == "pace-fast" and mind._pace(1.5) == "pace-medium" and mind._pace(0.4) == "pace-slow"

    with tempfile.TemporaryDirectory() as td:
        td = Path(td)
        # scene cuts on synthetic footage: red 2 s, then blue 2 s -> one cut near 2.0
        clip = td / "two.mp4"
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "color=red:s=320x568:d=2",
                        "-f", "lavfi", "-i", "color=blue:s=320x568:d=2", "-filter_complex",
                        "[0:v][1:v]concat=n=2:v=1[v]", "-map", "[v]", "-pix_fmt", "yuv420p", str(clip)], check=True)
        cuts = broll.scene_cuts(clip)
        assert len(cuts) == 1 and abs(cuts[0] - 2.0) < 0.15, cuts

        # B-roll search: tags beat auto descriptors, own footage wins ties
        old = broll.INDEX, broll.B
        broll.B, broll.INDEX = td, td / "index.json"
        (td / "index.json").write_text(json.dumps([
            dict(id="a", owner="creator", auto=["bright"], tags=["lake", "sunrise"], dur=3, file="a"),
            dict(id="b", owner="own", auto=["bright"], tags=["lake", "sunrise"], dur=3, file="b"),
            dict(id="c", owner="own", auto=["dark"], tags=[], dur=3, file="c")]))
        hits = [c["id"] for c in broll.search("calm lake at sunrise")]
        broll.INDEX, broll.B = old
        assert hits == ["b", "a"], hits

    # the daily plan never plans more pieces than asked and rolls empty lanes forward
    from datetime import date
    orig = factory.material, factory.OUT
    with tempfile.TemporaryDirectory() as td:
        factory.material = lambda: (["take1.mp4", "take2.mp4"], [], ["https://youtu.be/x"])
        factory.OUT = Path(td)  # never touch a real plan made today
        try:
            factory.day(10)
        finally:
            factory.material, factory.OUT = orig
        plan = json.loads((Path(td) / date.today().isoformat() / "plan.json").read_text())
    total = sum(p["count"] for p in plan["pieces"])
    assert total == 10, plan
    assert {p["lane"] for p in plan["pieces"]} == {"clips", "edits", "product", "broll"}, plan
    print("selfcheck ok")
    return 0
