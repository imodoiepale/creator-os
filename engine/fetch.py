"""Instagram and the user's own clips -> data/items_instagram.json, data/items_own.json.

Instagram, two routes:
  instaloader (config instagram.login set): the whole profile - posts, reels, highlights,
    current stories - with likes, comments and views per post. Every reel link it finds
    is appended to sources/instagram_reels.txt so the catalogue stage tears them down too.
  Meta export (no login): Accounts Center -> Download your information, unzipped into
    data/instagram_export/ - the story archive and full-quality originals.
Per-post reach/saves/shares come from the owner's Insights CSV, merged in the stats stage.
YouTube is downloaded by creator-teardown in the catalogue stage.
"""
import json
from datetime import datetime, timezone
from pathlib import Path

from .common import DATA, ROOT, cfg, jsave, rel

VIDEO_EXT = {".mp4", ".mov", ".mkv", ".webm", ".m4v"}
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp", ".heic"}


# ---------------------------------------------------------------- Instagram
def instagram():
    """Instaloader when a login is configured (whole profile + per-post stats), else the Meta export."""
    c = cfg()["instagram"]
    if c.get("login"):
        instaloader_profile(c["profile"], c["login"])
        return
    export = ROOT / c["export_dir"]
    if not export.exists() or not any(export.rglob("*.json")):
        print(f"[fetch] instagram: no login in config.json and no export at {export} - skipping. "
              "Set instagram.login, or unzip the Meta export there (see START_HERE.md).")
        return
    index_export(export)


def instaloader_profile(profile, login):
    """The whole profile with instaloader, logged in as the account owner.

    Instagram walls profiles behind a login, so instaloader signs in once (it asks for the
    password itself, in the terminal - never pass it on the command line or in a chat) and
    keeps the session file for every later run. --fast-update stops at the first post already
    on disk, so re-runs only fetch new posts. It is slow on purpose (instaloader paces its own
    requests); a 429 means wait an hour and re-run - pushing harder gets the account limited.
    """
    import subprocess
    import sys
    dest = ROOT / "raw" / "instagram"
    dest.mkdir(parents=True, exist_ok=True)
    cmd = [sys.executable, "-m", "instaloader", "--login", login, "--no-compress-json",
           "--fast-update", "--highlights", "--stories", "--no-profile-pic",
           "--dirname-pattern", str(dest / "{target}"), profile]
    print(f"[fetch] instaloader {profile} as {login} (first run asks for the password once)", flush=True)
    subprocess.run(cmd)  # non-zero = rate limit or a private item; index what arrived
    index_instaloader(dest)


def index_instaloader(dest):
    """Every post instaloader saved -> items_instagram.json, with likes, comments and views."""
    out = []
    for jf in sorted(Path(dest).rglob("*.json")):
        try:
            node = json.loads(jf.read_text(encoding="utf-8")).get("node", {})
        except Exception:
            continue
        if not (node.get("shortcode") or node.get("id")):
            continue
        base = jf.name[: -len(".json")]
        vids = sorted(jf.parent.glob(base + "*.mp4"))
        imgs = sorted(jf.parent.glob(base + "*.jpg"))
        media = vids[0] if vids else (imgs[0] if imgs else None)
        if not media:
            continue
        caps = (node.get("edge_media_to_caption") or {}).get("edges") or []
        ts = node.get("taken_at_timestamp")
        folder = jf.parent.name
        kind = ("story" if folder.startswith(":stories") or "highlight" in folder.lower()
                else "reel" if node.get("product_type") == "clips" else "post")
        code = node.get("shortcode")
        out.append(dict(
            platform="instagram", id=code or str(node["id"]), kind=kind,
            media="video" if vids else "image", path=rel(media), thumb=rel(imgs[0]) if imgs else None,
            title=None, caption=caps[0]["node"]["text"] if caps else None, timestamp=ts,
            upload_date=datetime.fromtimestamp(ts, timezone.utc).strftime("%Y%m%d") if ts else None,
            duration=node.get("video_duration"),
            url=f"https://www.instagram.com/p/{code}/" if code else None, tags=[],
            stats=dict(views=node.get("video_play_count") or node.get("video_view_count"),
                       likes=(node.get("edge_media_preview_like") or node.get("edge_liked_by") or {}).get("count"),
                       comments=(node.get("edge_media_to_comment") or {}).get("count"))))
    jsave(DATA / "items_instagram.json", out)
    reels = [i["url"] for i in out if i["kind"] == "reel" and i["url"]]
    # hand every reel to the catalogue stage too, so the teardown measures them like the Shorts
    links = ROOT / "sources" / "instagram_reels.txt"
    have = set(links.read_text(encoding="utf-8").split()) if links.exists() else set()
    new = [u for u in reels if u not in have]
    if new:
        with open(links, "a", encoding="utf-8") as f:
            f.write("\n".join(new) + "\n")
    print(f"[fetch] instaloader indexed {len(out)} items ({len(reels)} reels, {len(new)} new reel links "
          "added to sources/instagram_reels.txt)", flush=True)


def _fix(s):
    # Meta exports UTF-8 text double-encoded as Latin-1 ("Ã©" for "é")
    if not isinstance(s, str):
        return s
    try:
        return s.encode("latin-1").decode("utf-8")
    except (UnicodeEncodeError, UnicodeDecodeError):
        return s


def _walk(node, ctx):
    """Yield (media_dict, inherited_context) for every dict carrying a media uri."""
    if isinstance(node, dict):
        ctx = dict(ctx)
        for k in ("creation_timestamp", "title"):
            if node.get(k):
                ctx[k] = node[k]
        if isinstance(node.get("uri"), str) and Path(node["uri"]).suffix.lower() in VIDEO_EXT | IMAGE_EXT:
            yield node, ctx
        for v in node.values():
            yield from _walk(v, ctx)
    elif isinstance(node, list):
        for v in node:
            yield from _walk(v, ctx)


def index_export(export):
    out, seen = [], set()
    for jf in sorted(export.rglob("*.json")):
        try:
            data = json.loads(jf.read_text(encoding="utf-8"))
        except Exception:
            continue
        for m, ctx in _walk(data, {}):
            uri = m["uri"]
            src = export / uri
            if uri in seen or not src.exists():
                continue
            seen.add(uri)
            low = uri.lower()
            kind = "story" if "stories" in low else "reel" if "reels" in low else "post"
            ts = m.get("creation_timestamp") or ctx.get("creation_timestamp")
            text = _fix(m.get("title") or ctx.get("title"))
            out.append(dict(
                platform="instagram", id=Path(uri).stem, kind=kind,
                media="video" if src.suffix.lower() in VIDEO_EXT else "image",
                path=rel(src), thumb=None, title=text, caption=text, timestamp=ts,
                upload_date=datetime.fromtimestamp(ts, timezone.utc).strftime("%Y%m%d") if ts else None,
                duration=None, url=None, tags=[], stats={}))
    jsave(DATA / "items_instagram.json", out)
    print(f"[fetch] instagram export indexed {len(out)} items "
          f"({sum(i['media'] == 'video' for i in out)} videos)", flush=True)


# ---------------------------------------------------------------- own clips
def own():
    """The user's own footage (inbox_broll/): feeds the B-roll library, never the style stats."""
    d = ROOT / cfg()["own_clips_dir"]
    d.mkdir(parents=True, exist_ok=True)
    out = [dict(platform="own", id=p.stem.replace(" ", "_"), kind="clip", media="video",
                path=rel(p), thumb=None, title=p.stem, caption=None, timestamp=None,
                upload_date=None, duration=None, url=None, tags=[], stats={})
           for p in sorted(d.rglob("*")) if p.suffix.lower() in VIDEO_EXT]
    jsave(DATA / "items_own.json", out)
    print(f"[fetch] own clips indexed {len(out)}", flush=True)


def main():
    instagram()
    own()
