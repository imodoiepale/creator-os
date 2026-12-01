"""Storyblocks stock footage into the same B-roll library the factory searches.

Keys live in .env (never in chat, never in config.json):
  STORYBLOCKS_PUBLIC_KEY, STORYBLOCKS_PRIVATE_KEY, STORYBLOCKS_PROJECT_ID, STORYBLOCKS_USER_ID
They come from a Storyblocks API (partner/enterprise) account - a normal
subscription has no API access; ask Storyblocks for API keys.

Auth is Storyblocks' HMAC scheme: HMAC-SHA256 of the request path, keyed with
private_key + expires. Written from the v2 API docs as remembered, NOT yet run
against a live key: on the first `storyblocks search`, if it returns 401/404,
check the endpoint paths below against https://documentation.storyblocks.com.

  py engine.py storyblocks search "calm lake sunrise"
  py engine.py storyblocks get <stock_item_id> ["title words for tags"]
"""
import hashlib
import hmac
import json
import time
import urllib.parse
import urllib.request

from .common import LIB, env, jload, jsave

BASE = "https://api.storyblocks.com"
SEARCH = "/api/v2/videos/search"
DOWNLOAD = "/api/v2/videos/stock-item/download/{id}"
INDEX = LIB / "broll" / "index.json"


def _get(resource, **params):
    pub, priv = env("STORYBLOCKS_PUBLIC_KEY"), env("STORYBLOCKS_PRIVATE_KEY")
    if not (pub and priv):
        raise SystemExit("Storyblocks keys missing: add STORYBLOCKS_PUBLIC_KEY / STORYBLOCKS_PRIVATE_KEY "
                         "(+ PROJECT_ID, USER_ID) to .env - see START_HERE.md")
    expires = str(int(time.time()) + 3600)
    sig = hmac.new((priv + expires).encode(), resource.encode(), hashlib.sha256).hexdigest()
    q = dict(APIKEY=pub, EXPIRES=expires, HMAC=sig, project_id=env("STORYBLOCKS_PROJECT_ID", ""),
             user_id=env("STORYBLOCKS_USER_ID", ""), **params)
    with urllib.request.urlopen(f"{BASE}{resource}?{urllib.parse.urlencode(q)}", timeout=30) as r:
        return json.loads(r.read())


def search(keywords, n=20):
    res = _get(SEARCH, keywords=keywords, results_per_page=n, orientation="vertical")
    return res.get("results", res if isinstance(res, list) else [])


def get(stock_id, title=""):
    info = _get(DOWNLOAD.format(id=stock_id))
    # the response maps formats to URLs; prefer a 1080p MP4
    urls = info.get("MP4") or info
    url = next((v for k, v in (urls.items() if isinstance(urls, dict) else [])
                if "1080" in k and isinstance(v, str)), None) or next(
        (v for v in (urls.values() if isinstance(urls, dict) else []) if isinstance(v, str) and v.startswith("http")), None)
    if not url:
        raise SystemExit(f"no download url in response: {json.dumps(info)[:300]}")
    out = LIB / "broll" / "storyblocks" / f"{stock_id}.mp4"
    out.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(url, timeout=120) as r, open(out, "wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)
    index = jload(INDEX, [])
    cid = f"storyblocks_{stock_id}"
    if cid not in {c["id"] for c in index}:
        index.append(dict(id=cid, file=f"storyblocks/{stock_id}.mp4", source="storyblocks", owner="stock",
                          start=0, dur=None, face=None, auto=[], tags=[w.lower() for w in title.split() if len(w) > 2]))
        jsave(INDEX, index)
    print(f"[storyblocks] {out}")
    return out


def cli(rest):
    if not rest or rest[0] not in ("search", "get"):
        print(__doc__)
        return 2
    if rest[0] == "search":
        for r in search(" ".join(rest[1:])):
            print(f'{r.get("id")}\t{r.get("duration", "")}s\t{r.get("title", "")}')
    else:
        get(rest[1], " ".join(rest[2:]))
    return 0
