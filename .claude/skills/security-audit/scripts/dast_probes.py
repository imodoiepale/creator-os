#!/usr/bin/env python3
"""Dynamic probes for the swipe app: auth, CSRF, rate limits, upload abuse, webhook replay, SSRF, headers,
path traversal. ONLY against a local throwaway app (local_app.sh): it refuses any host but 127.0.0.1/localhost.

  APP_URL=http://127.0.0.1:3310 SEC_PASSWORD_FILE=... SEC_WEBHOOK_FILE=... python3 dast_probes.py [--json out.json]

Each probe prints PASS/FAIL with the finding id from deploy/SECURITY.md. Exit 1 if any probe fails.
Stdlib only."""
from __future__ import annotations

import argparse
import hashlib
import hmac
import http.client
import http.server
import json
import os
import random
import sys
import threading
import time
import urllib.parse

APP = os.environ.get("APP_URL", "http://127.0.0.1:3310").rstrip("/")
U = urllib.parse.urlparse(APP)
if U.hostname not in ("127.0.0.1", "localhost", "::1"):
    sys.exit(f"refusing to probe {U.hostname}: local throwaway app only")
RESULTS: list[dict] = []


def req(method, path, body=None, headers=None, cookie=None, raw=False):
    c = http.client.HTTPConnection(U.hostname, U.port or 80, timeout=60)
    h = {"Origin": APP} if method not in ("GET", "HEAD") else {}
    h.update(headers or {})
    if cookie:
        h["Cookie"] = cookie
    if body is not None and not isinstance(body, (bytes, bytearray)):
        body = json.dumps(body).encode()
        h.setdefault("Content-Type", "application/json")
    c.request(method, path, body=body, headers=h)
    r = c.getresponse()
    data = r.read()
    c.close()
    return r.status, {k.lower(): v for k, v in r.getheaders()}, (data if raw else data.decode("utf8", "replace"))


def check(fid, name, ok, detail=""):
    RESULTS.append({"id": fid, "name": name, "pass": bool(ok), "detail": detail})
    print(f"{'PASS' if ok else 'FAIL'}  [{fid}] {name}" + (f"  ({detail})" if detail else ""), flush=True)


def ip():
    return f"198.51.100.{random.randint(1, 254)}"


def login(password, xff=None):
    st, h, _ = req("POST", "/api/login", {"password": password}, headers={"X-Forwarded-For": xff or ip()})
    cookie = None
    for part in (h.get("set-cookie") or "").split(","):
        if "dan_session=" in part:
            cookie = part.split(";")[0].strip()
    return st, h, cookie


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--json")
    a = ap.parse_args()
    pw = open(os.environ["SEC_PASSWORD_FILE"]).read().strip()
    secret = open(os.environ["SEC_WEBHOOK_FILE"]).read().strip()

    # ---------------- auth wall
    st, h, cookie = login(pw)
    check("F0", "login with the right password works", st == 200 and cookie, f"status {st}")
    flags = (h.get("set-cookie") or "").lower()
    check("F0", "session cookie is HttpOnly + SameSite=Lax", "httponly" in flags and "samesite=lax" in flags)
    private = ["/api/pieces", "/api/queue", "/api/calendar", "/api/stats", "/api/insights", "/api/integrations",
               "/api/uploads", "/api/studio", "/api/hermes", "/api/storyblocks/search?q=x", "/home", "/assistant"]
    leaks = []
    for p in private:
        st, h, _ = req("GET", p)
        if not (st == 401 or (st in (302, 307, 308) and "/login" in h.get("location", ""))):
            leaks.append(f"{p}={st}")
    check("F0", "every private route needs a session", not leaks, ", ".join(leaks))
    forged = []
    for c in ["dan_session=9999999999.AAAA", "dan_session=1.x", f"dan_session={int(time.time()) - 10}.{'A' * 43}", "dan_session=.."]:
        st, _, _ = req("GET", "/api/pieces", cookie=c)
        if st != 401:
            forged.append(c)
    check("F0", "forged / expired session cookies are refused", not forged, ", ".join(forged))

    # ---------------- headers
    st, h, _ = req("GET", "/login")
    missing = [k for k in ("content-security-policy", "x-content-type-options", "x-frame-options", "referrer-policy", "permissions-policy") if k not in h]
    check("F10", "security headers on pages", not missing, "missing " + ", ".join(missing) if missing else h.get("content-security-policy", "")[:60])
    check("F10", "no X-Powered-By", "x-powered-by" not in h)
    csp = h.get("content-security-policy", "")
    check("F10", "CSP forbids framing and plugins", "frame-ancestors 'none'" in csp and "object-src 'none'" in csp)

    # ---------------- CSRF
    st, _, _ = req("POST", "/api/pieces/00000000-0000-0000-0000-000000000000", {"action": "reject"},
                   headers={"Origin": "https://post.example.com", "Sec-Fetch-Site": "same-site"}, cookie=cookie)
    check("F11", "cross-site POST with a valid session is refused (sibling subdomain)", st == 403, f"status {st}")
    st, _, _ = req("POST", "/api/pieces/00000000-0000-0000-0000-000000000000", {"action": "reject"},
                   headers={"Origin": "https://evil.example"}, cookie=cookie)
    check("F11", "cross-origin POST with a valid session is refused", st == 403, f"status {st}")
    st, _, _ = req("POST", "/api/login", {"password": "x"}, headers={"Origin": "https://evil.example", "X-Forwarded-For": ip()})
    check("F11", "login CSRF refused", st == 403, f"status {st}")
    st, _, _ = req("POST", "/api/pieces/00000000-0000-0000-0000-000000000000", {"action": "reject"}, cookie=cookie)
    check("F11", "same-origin POST still works (404/400 for a missing piece, not 403)", st != 403, f"status {st}")

    # ---------------- login brakes
    real = "203.0.113.77"
    codes = [login("wrong-" + str(i), xff=f"{ip()}, {real}")[0] for i in range(9)]
    check("F12", "8 wrong passwords from one client -> 429, even when the client rotates the first X-Forwarded-For hop",
          codes[-1] == 429, f"codes {codes}")
    st, _, _ = req("POST", "/api/login", b"{" + b"a" * 200_000 + b"}", headers={"X-Forwarded-For": ip(), "Content-Type": "application/json"})
    check("F13", "oversized login body refused before parsing", st in (413, 429), f"status {st}")
    codes = [login("wrong-g" + str(i), xff=f"192.0.2.{i % 250 + 1}")[0] for i in range(45)]
    check("F12", "wrong passwords spread over many IPs hit the global brake", 429 in codes, f"first 429 at try {codes.index(429) + 1 if 429 in codes else '-'}")

    # ---------------- webhook
    body = json.dumps({"event": "install", "platform": "tiktok", "id": f"probe-{time.time()}"}).encode()
    sig = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    st, _, _ = req("POST", "/api/conversions", body, headers={"X-Signature": "0" * 64, "Content-Type": "application/json"})
    check("F14", "webhook with a bad signature refused", st == 401, f"status {st}")
    st1, _, _ = req("POST", "/api/conversions", body, headers={"X-Signature": sig, "Content-Type": "application/json"})
    st2, _, _ = req("POST", "/api/conversions", body, headers={"X-Signature": sig, "Content-Type": "application/json"})
    check("F14", "signed webhook accepted once, replay refused", st1 == 200 and st2 == 409, f"first {st1}, replay {st2}")
    big = json.dumps({"event": "install", "pad": "x" * 40_000}).encode()
    st, _, _ = req("POST", "/api/conversions", big, headers={"X-Signature": hmac.new(secret.encode(), big, hashlib.sha256).hexdigest()})
    check("F14", "oversized webhook body refused", st == 413, f"status {st}")

    # ---------------- tracked links
    st, h, _ = req("GET", "/go/abcdef12?p=tiktok")
    loc = h.get("location", "")
    check("F15", "/go redirects only to the configured target", st == 302 and loc.startswith("https://example.invalid/landing"), loc[:60])
    codes = {req("GET", f"/go/abcdef12?p=x{i}", headers={"X-Forwarded-For": "203.0.113.5"})[0] for i in range(40)}
    check("F15", "/go keeps redirecting under a burst (no 500s)", codes == {302}, str(codes))

    # ---------------- uploads
    def start(size, name="a.mp4"):
        st, _, b = req("POST", "/api/uploads", {"filename": name, "type": "video/mp4", "size": size, "title": "probe"}, cookie=cookie)
        return st, (json.loads(b) if b.startswith("{") else {})
    st, up = start(5000)
    uid = up.get("id")
    check("F8", "upload start ok", st == 200 and uid, f"status {st}")
    if uid:
        st, _, _ = req("PUT", f"/api/uploads/{uid}?n=1", b"MZ\x90\x00" + b"\x00" * 5000, headers={"Content-Type": "application/octet-stream"}, cookie=cookie)
        st2, _, _ = req("POST", f"/api/uploads/{uid}", {"action": "complete", "parts": 1}, cookie=cookie)
        check("F8", "a non-video file (EXE header) is refused", st == 400 or st2 == 400, f"part {st}, complete {st2}")
    st, up = start(5000)
    uid = up.get("id")
    if uid:
        st, _, _ = req("PUT", f"/api/uploads/{uid}?n=9", b"\x00\x00\x00\x20ftypisom" + b"\x00" * 100, headers={"Content-Type": "application/octet-stream"}, cookie=cookie)
        check("F8", "parts beyond the declared size are refused", st == 400, f"part 9 of a 5 KB upload -> {st}")
        ftyp = b"\x00\x00\x00\x20ftypisom" + b"\x00" * (8 * 1024 * 1024 - 12)
        req("PUT", f"/api/uploads/{uid}?n=1", ftyp, headers={"Content-Type": "application/octet-stream"}, cookie=cookie)
        req("PUT", f"/api/uploads/{uid}?n=2", b"\x00" * (8 * 1024 * 1024), headers={"Content-Type": "application/octet-stream"}, cookie=cookie)
        st, _, _ = req("POST", f"/api/uploads/{uid}", {"action": "complete", "parts": 2}, cookie=cookie)
        check("F8", "16 MB uploaded against a 5 KB declaration is refused at complete", st == 400, f"status {st}")
    st, up = start(3000)
    uid = up.get("id")
    if uid:
        req("PUT", f"/api/uploads/{uid}?n=1", b"\x00\x00\x00\x20ftypisom" + b"\x00" * 2988, headers={"Content-Type": "application/octet-stream"}, cookie=cookie)
        st, _, b = req("POST", f"/api/uploads/{uid}", {"action": "complete", "parts": 1}, cookie=cookie)
        check("F8", "a real small MP4 upload still completes", st == 200, f"status {st} {b[:80]}")
    ids = [start(5000)[1].get("id") for _ in range(14)]
    check("F8", "open uploads are capped", None in ids, f"{sum(1 for i in ids if i)} of 14 opened")
    for i in ids:
        if i:
            req("POST", f"/api/uploads/{i}", {"action": "abort"}, cookie=cookie)

    # ---------------- media traversal (local storage mode route)
    bad = []
    for p in ["/api/media/..%2f..%2f..%2fetc%2fpasswd", "/api/media/%2e%2e/%2e%2e/package.json", "/api/media/pieces/..%2f..%2f..%2f.env"]:
        st, _, b = req("GET", p, cookie=cookie)
        if st == 200:
            bad.append(p)
    check("F16", "media route stays inside its storage folder", not bad, ", ".join(bad))

    # ---------------- SSRF through slide JSON
    hits = []

    class Canary(http.server.BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            hits.append(self.path)
            self.send_response(200)
            self.send_header("Content-Type", "image/jpeg")
            self.end_headers()
            self.wfile.write(b"\xff\xd8\xff\xd9")

        def log_message(self, *a):
            pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Canary)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    canary = f"http://127.0.0.1:{srv.server_address[1]}/internal-canary"
    st, _, b = req("POST", "/api/studio", {"storyline": "list", "topic": "probe"}, cookie=cookie)
    did = json.loads(b).get("id") if st == 200 else None
    if did:
        st, _, b = req("GET", f"/api/studio/{did}", cookie=cookie)
        piece = json.loads(b)
        slides = piece["slides"]
        for s in slides["slides"]:
            s["preview_url"] = canary
            s["png_key"] = "sources/../../etc/passwd"
            s["image_key"] = "sources/secret/original.mp4"
        req("PATCH", f"/api/studio/{did}", {"slides": slides}, cookie=cookie)
        req("GET", f"/api/carousel/{did}/slide/1?live=1", cookie=cookie, raw=True)
        time.sleep(1)
        check("F9", "slide preview URLs cannot make the server fetch internal addresses", not hits, f"canary hit {hits[:1]}")
        req("POST", f"/api/studio/{did}", {"action": "delete"}, cookie=cookie)
    else:
        check("F9", "SSRF probe could not create a draft", False, f"status {st} {b[:80]}")
    srv.shutdown()

    # ---------------- logout
    st, h, _ = req("POST", "/api/logout", cookie=cookie)
    check("F0", "logout clears the cookie", st == 200 and "max-age=0" in (h.get("set-cookie") or "").lower())

    failed = [r for r in RESULTS if not r["pass"]]
    print(f"\n{len(RESULTS) - len(failed)}/{len(RESULTS)} probes passed")
    if a.json:
        json.dump(RESULTS, open(a.json, "w"), indent=1)
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
