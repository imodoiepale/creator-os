"""Storyblocks for the planner, without giving it the keys (deploy/SECURITY.md F1).

Claude plans from untrusted transcripts and can run python, so STORYBLOCKS_* stay in the orchestrator. This tiny
HTTP server (127.0.0.1 only, inside the orchestrator container) is what `autopilot.py sb-search / sb-fetch` call:
  GET /search?kind=video|image&q=<words>[&orientation=portrait|landscape][&n=12]   free, returns ids + previews
  GET /fetch?kind=video|image&id=<id>    licenses + downloads ONE item into R2 storyblocks/<kind>/<id>.<ext>
                                        (cached: a second fetch of the same id costs nothing) -> {"r2_key": ...}
Downloads are capped per UTC day (STORYBLOCKS_DAILY_CAP, default 60). Run `python storyblocks_broker.py` to self-check.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import threading
import time
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

BASE = "https://api.storyblocks.com"
PORT = int(os.environ.get("STORYBLOCKS_BROKER_PORT", "8765"))
CAP = int(os.environ.get("STORYBLOCKS_DAILY_CAP", "60"))
_count = {"day": "", "n": 0}
_lock = threading.Lock()


def configured() -> bool:
    e = os.environ
    return all(e.get(k) for k in ("STORYBLOCKS_PUBLIC_KEY", "STORYBLOCKS_PRIVATE_KEY", "STORYBLOCKS_USER_ID", "STORYBLOCKS_PROJECT_ID"))


def signed(resource: str, params: dict) -> str:
    e = os.environ
    expires = int(time.time()) + 3600
    mac = hmac.new(f"{e['STORYBLOCKS_PRIVATE_KEY']}{expires}".encode(), resource.encode(), hashlib.sha256).hexdigest()
    q = {"APIKEY": e["STORYBLOCKS_PUBLIC_KEY"], "EXPIRES": expires, "HMAC": mac,
         "user_id": e["STORYBLOCKS_USER_ID"], "project_id": e["STORYBLOCKS_PROJECT_ID"],
         **{k: v for k, v in params.items() if v not in (None, "")}}
    return f"{BASE}{resource}?{urllib.parse.urlencode(q)}"


def _get(url: str, timeout: int = 30):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "creator-os"}), timeout=timeout) as r:
        return json.loads(r.read())


def search(kind: str, q: str, orientation: str = "", n: int = 12) -> list[dict]:
    path = "/api/v2/videos/search" if kind == "video" else "/api/v2/images/search"
    d = _get(signed(path, {"keywords": q, "results_per_page": min(max(n, 1), 40), "safe_search": "true",
                           "orientation": orientation or None}))
    out = []
    for r in d.get("results") or []:
        out.append({"id": r.get("id"), "title": r.get("title"), "duration": r.get("duration"),
                    "thumbnail": r.get("thumbnail_url"), "preview": r.get("preview_urls", {}).get("_480p") if isinstance(r.get("preview_urls"), dict) else r.get("preview_url")})
    return out


def pick_link(links: dict, kind: str) -> str | None:
    """Best download URL: 1080p (then 4K/720p) MP4 for video, JPG for images."""
    flat = {}
    for k, v in (links or {}).items():
        if isinstance(v, str):
            flat[k] = v
        elif isinstance(v, dict):
            for k2, v2 in v.items():
                if isinstance(v2, str):
                    flat[f"{k}{k2}"] = v2
    if kind == "image":
        return next((u for k, u in flat.items() if re.search(r"jpe?g", k + u, re.I)), next(iter(flat.values()), None))
    for want in ("1080", "HD", "4K", "2160", "720"):
        u = next((u for k, u in flat.items() if want.lower() in k.lower() and "mp4" in (k + u).lower()), None)
        if u:
            return u
    return next((u for u in flat.values() if ".mp4" in u.lower()), next(iter(flat.values()), None))


def fetch(kind: str, item_id: str, store) -> dict:
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,40}", item_id or ""):
        raise ValueError("bad id")
    ext = "mp4" if kind == "video" else "jpg"
    key = f"storyblocks/{kind}/{item_id}.{ext}"
    if store.exists(key):
        return {"r2_key": key, "cached": True}
    with _lock:
        day = time.strftime("%Y-%m-%d", time.gmtime())
        if _count["day"] != day:
            _count.update(day=day, n=0)
        if _count["n"] >= CAP:
            raise RuntimeError(f"daily Storyblocks download cap reached ({CAP})")
        _count["n"] += 1
    res = f"/api/v2/{'videos' if kind == 'video' else 'images'}/stock-item/download/{urllib.parse.quote(item_id)}"
    url = pick_link(_get(signed(res, {})), kind)
    if not url:
        raise RuntimeError(f"no download link for {kind} {item_id}")
    tmp = f"/tmp/sb-{item_id}.{ext}"
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "creator-os"}), timeout=300) as r, open(tmp, "wb") as fh:
        while chunk := r.read(1 << 20):
            fh.write(chunk)
    store.put_file(tmp, key)
    os.unlink(tmp)
    return {"r2_key": key, "cached": False}


CDN_HOSTS = {h for h in os.environ.get("STORYBLOCKS_CDN_HOSTS", "dm0qx8t0i9gc9.cloudfront.net").split(",") if h}


def fetch_url(kind: str, item_id: str, url: str, store) -> dict:
    """Store a download link the planner got from the Storyblocks MCP (get_download_url). No keys needed; only
    https links on Storyblocks' own CDN are accepted, so this cannot be used to fetch anything else."""
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,40}", item_id or ""):
        raise ValueError("bad id")
    u = urllib.parse.urlparse(url or "")
    if u.scheme != "https" or u.hostname not in CDN_HOSTS:
        raise ValueError(f"only https links on {sorted(CDN_HOSTS)} are accepted")
    ext = "jpg" if kind == "image" else ("mov" if u.path.lower().endswith(".mov") else "mp4")
    key = f"storyblocks/{kind}/{item_id}.{ext}"
    if store.exists(key):
        return {"r2_key": key, "cached": True}
    tmp = f"/tmp/sb-{item_id}.{ext}"
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "creator-os"}), timeout=300) as r, open(tmp, "wb") as fh:
        while chunk := r.read(1 << 20):
            fh.write(chunk)
    store.put_file(tmp, key); os.unlink(tmp)
    return {"r2_key": key, "cached": False}


def serve(store) -> ThreadingHTTPServer:
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):   # keep request URLs out of the logs
            pass

        def do_GET(self):
            u = urllib.parse.urlparse(self.path); qs = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
            kind = "image" if qs.get("kind") == "image" else "video"
            try:
                if u.path == "/fetch-url":   # from the MCP's get_download_url: no keys needed
                    body = {"ok": True, **fetch_url(kind, qs.get("id", ""), qs.get("url", ""), store)}
                    raise StopIteration
                if not configured():
                    raise RuntimeError("Storyblocks keys are not set on the server: use the storyblocks MCP + sb-fetch --url")
                if u.path == "/search":
                    body = {"ok": True, "results": search(kind, qs.get("q", ""), qs.get("orientation", ""), int(qs.get("n", 12)))}
                elif u.path == "/fetch":
                    body = {"ok": True, **fetch(kind, qs.get("id", ""), store)}
                else:
                    body = {"ok": False, "error": "unknown path"}
                code = 200
            except StopIteration:
                code = 200
            except Exception as e:  # noqa: BLE001 - the planner reads the message, the keys never leave
                body, code = {"ok": False, "error": str(e)[:300]}, 502
            data = json.dumps(body).encode()
            self.send_response(code); self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data)

    srv = ThreadingHTTPServer(("127.0.0.1", PORT), H)
    threading.Thread(target=srv.serve_forever, daemon=True, name="storyblocks").start()
    return srv


if __name__ == "__main__":
    assert pick_link({"MP4": {"_1080p": "https://x/a_1080.mp4", "_720p": "https://x/a_720.mp4"}}, "video") == "https://x/a_1080.mp4"
    assert pick_link({"JPG": "https://x/i.jpg"}, "image") == "https://x/i.jpg"
    os.environ.update(STORYBLOCKS_PUBLIC_KEY="p", STORYBLOCKS_PRIVATE_KEY="s", STORYBLOCKS_USER_ID="u", STORYBLOCKS_PROJECT_ID="j")
    url = signed("/api/v2/videos/search", {"keywords": "calm sea"})
    assert "HMAC=" in url and "keywords=calm+sea" in url and "s" not in urllib.parse.parse_qs(urllib.parse.urlparse(url).query).get("APIKEY", [""])[0][1:]
    try:
        fetch("video", "../etc", None)
        raise AssertionError("bad id accepted")
    except ValueError:
        pass
    for bad in ("http://dm0qx8t0i9gc9.cloudfront.net/a.mp4", "https://evil.example/a.mp4", "file:///etc/passwd"):
        try:
            fetch_url("video", "1", bad, None); raise AssertionError(bad)
        except ValueError:
            pass
    print("storyblocks broker ok")
