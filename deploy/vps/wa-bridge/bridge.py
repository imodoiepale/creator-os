"""Dan Autopilot - WhatsApp bridge (lane C): Evolution API <-> Hermes.

Evolution API keeps the WhatsApp link (Baileys, QR-paired once). This bridge:
  POST /evolution   Evolution's webhook (MESSAGES_UPSERT). A message in an allowed chat from an allowed
                    sender that starts with the trigger word ("hermes ...", "/status") goes to Hermes'
                    API server; the answer is sent back into the same chat (group or DM).
  POST /notify      {"text": "..."} -> every chat in WA_ALERT_JIDS (the orchestrator's alerts, the daily
                    health report). Header X-Bridge-Token required.
  GET  /health

Commands (run inside the container):
  python bridge.py setup    create the Evolution instance, point its webhook here, print how to pair
  python bridge.py groups   list the WhatsApp groups the paired number is in (to pick group JIDs)
  python bridge.py send "<text>" [jid]   test message
  python bridge.py create-group "<name>" <number> [number ...]   make a group (paired number is admin),
                    prints its JID for WA_ALERT_JIDS / WA_ALLOWED_CHATS

Env: EVOLUTION_URL, EVOLUTION_API_KEY, WA_INSTANCE, WA_BRIDGE_TOKEN, WA_ALERT_JIDS (comma list of
group JIDs like 1203...@g.us and/or numbers), WA_ALLOWED_CHATS (chats Hermes may answer in; default =
WA_ALERT_JIDS), WA_ALLOWED_SENDERS (phone numbers allowed to ask; empty = nobody, alerts only),
WA_TRIGGER (default "hermes"), HERMES_API_URL, HERMES_API_KEY, DATABASE_URL (dan_app role: lesson proposals),
BRANDS_FILE (default /config/brands.json).

Lessons (library/lessons/README.md), deterministic, no LLM, same sender/chat allow-list as Hermes:
  hermes lesson: <rule>          propose a lesson for the default brand (first in brands.json)
  hermes lesson <brand>: <rule>  for another brand id from brands.json (e.g. james)
  approve <n> / reject <n>       decide proposal n (decided_by = the sender's number)
  python bridge.py selftest      checks the command parser
Nothing here posts to social media; it only talks in WhatsApp chats Dan chose.
"""
from __future__ import annotations

import hmac
import json
import logging
import os
import re
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import requests

log = logging.getLogger("wa-bridge")

EVO = os.environ.get("EVOLUTION_URL", "http://evolution:8080").rstrip("/")
INSTANCE = os.environ.get("WA_INSTANCE", "dan-autopilot")
TOKEN = os.environ.get("WA_BRIDGE_TOKEN", "")
HERMES = os.environ.get("HERMES_API_URL", "http://hermes:8642").rstrip("/")
SELF_URL = os.environ.get("WA_BRIDGE_URL", "http://wa-bridge:8090")


def _list(name: str) -> list[str]:
    return [x.strip() for x in os.environ.get(name, "").split(",") if x.strip()]


ALERT_JIDS = _list("WA_ALERT_JIDS")
ALLOWED_CHATS = set(_list("WA_ALLOWED_CHATS") or ALERT_JIDS)
ALLOWED_SENDERS = {re.sub(r"\D", "", x) for x in _list("WA_ALLOWED_SENDERS")}
TRIGGER = os.environ.get("WA_TRIGGER", "hermes").lower()


def _brands() -> dict[str, str]:
    for f in (os.environ.get("BRANDS_FILE"), "/config/brands.json",
              os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "brands.json")):
        if f and os.path.isfile(f):
            with open(f, encoding="utf-8") as fh:
                return {b["id"]: b.get("name", b["id"]) for b in json.load(fh)}
    return {"dan": "Dan Mejia"}


BRANDS = _brands()
DEFAULT_BRAND = next(iter(BRANDS))


# ------------------------------------------------------------------ lesson commands
def parse_command(text: str, trigger: str = TRIGGER, brands: dict | None = None) -> tuple | None:
    """('lesson', brand, rule) | ('approve'|'reject', n) | ('error', reply) | None (not a lesson command)."""
    brands = BRANDS if brands is None else brands
    t = re.escape(trigger)
    m = re.match(rf"\s*{t}[\s,]+lessons?(?:\s+([a-z0-9][a-z0-9-]{{0,31}}))?\s*:\s*(.*)$", text, re.I | re.S)
    if m:
        brand, rule = (m.group(1) or next(iter(brands))).lower(), " ".join(m.group(2).split())
        if brand not in brands:
            return ("error", f"Unknown brand '{brand}'. Brands: {', '.join(brands)}.")
        if not rule:
            return ("error", f"Write the rule after the colon: {trigger} lesson: <rule>")
        return ("lesson", brand, rule[:1000])
    m = re.match(rf"\s*(?:{t}[\s,]+)?(approve|reject)\s+#?(\d{{1,9}})\s*$", text, re.I)
    return (m.group(1).lower(), int(m.group(2))) if m else None


def run_command(cmd: tuple, sender: str, source: str = "whatsapp") -> str:
    if cmd[0] == "error":
        return cmd[1]
    import psycopg  # only the lesson commands need the database
    with psycopg.connect(os.environ["DATABASE_URL"], autocommit=True) as c:
        if cmd[0] == "lesson":
            _, brand, rule = cmd
            n = c.execute("INSERT INTO lesson_proposals (brand, text, source) VALUES (%s,%s,%s) RETURNING id",
                          (brand, rule, source)).fetchone()[0]
            return f"Lesson #{n} proposed for {BRANDS.get(brand, brand)}: {rule}. Reply approve {n} or reject {n}."
        action, n = cmd
        status = "approved" if action == "approve" else "rejected"
        row = c.execute("UPDATE lesson_proposals SET status=%s, decided_by=%s, decided_at=now() "
                        "WHERE id=%s AND status='proposed' RETURNING brand, text", (status, "+" + sender, n)).fetchone()
        if row:
            tail = " The orchestrator will write and commit it." if status == "approved" else ""
            return f"Lesson #{n} {status} for {BRANDS.get(row[0], row[0])}: {row[1][:200]}.{tail}"
        cur = c.execute("SELECT status FROM lesson_proposals WHERE id=%s", (n,)).fetchone()
        return f"Lesson #{n} is {cur[0]}, nothing changed." if cur else f"There is no lesson #{n}."


def evo(method: str, path: str, **kw) -> requests.Response:
    return requests.request(method, f"{EVO}{path}", timeout=30,
                            headers={"apikey": os.environ["EVOLUTION_API_KEY"],
                                     "Content-Type": "application/json"}, **kw)


def send_text(jid: str, text: str) -> bool:
    """Evolution v2 takes {number, text}; older docs show {number, textMessage: {text}}: try both."""
    for body in ({"number": jid, "text": text}, {"number": jid, "textMessage": {"text": text}}):
        r = evo("POST", f"/message/sendText/{INSTANCE}", json=body)
        if r.status_code < 300:
            return True
        last = f"{r.status_code} {r.text[:200]}"
    log.warning("sendText to %s failed: %s", jid, last)
    return False


def ask_hermes(chat: str, sender: str, text: str) -> str:
    r = requests.post(f"{HERMES}/v1/chat/completions", timeout=300, headers={
        "Authorization": f"Bearer {os.environ['HERMES_API_KEY']}", "Content-Type": "application/json",
        "X-Hermes-Session-Id": f"whatsapp-{chat}"}, json={
        "model": "hermes-agent",
        "messages": [{"role": "user", "content": f"[WhatsApp, from +{sender}] {text}"}]})
    r.raise_for_status()
    return r.json()["choices"][0]["message"]["content"].strip()


# ------------------------------------------------------------------ inbound
def message_text(msg: dict) -> str:
    m = msg or {}
    return (m.get("conversation") or (m.get("extendedTextMessage") or {}).get("text")
            or (m.get("imageMessage") or {}).get("caption") or "").strip()


def handle_upsert(payload: dict) -> None:
    if str(payload.get("event", "")).lower().replace("_", ".") not in ("messages.upsert", ""):
        return
    items = payload.get("data")
    for d in items if isinstance(items, list) else [items or {}]:
        key = d.get("key") or {}
        if key.get("fromMe"):
            continue
        chat = key.get("remoteJid", "")
        sender_jid = key.get("participant") or d.get("participant") or chat
        sender = re.sub(r"\D", "", sender_jid.split("@")[0].split(":")[0])
        text = message_text(d.get("message"))
        low = text.lower()
        cmd = parse_command(text)
        if not (cmd or low.startswith(TRIGGER) or low.startswith("/")):
            continue
        # only people Dan listed may ask, and only in the chats he chose or in their own DM
        if sender not in ALLOWED_SENDERS:
            log.info("ignored sender %s in %s (not in WA_ALLOWED_SENDERS)", sender, chat)
            continue
        if chat.endswith("@g.us") and chat not in ALLOWED_CHATS:
            log.info("ignored group %s (not in WA_ALLOWED_CHATS)", chat)
            continue
        if cmd:
            try:
                reply = run_command(cmd, sender)
            except Exception as e:  # noqa: BLE001
                log.warning("lesson command failed: %s", type(e).__name__)
                reply = "Could not save that right now (database). Try again or use the app's Rules tab."
            send_text(chat, reply[:4000])
            continue
        question = text[len(TRIGGER):].lstrip(" ,:") if low.startswith(TRIGGER) else text
        try:
            answer = ask_hermes(chat, sender, question or "status")
        except Exception as e:  # noqa: BLE001
            log.warning("hermes failed: %s", e)
            answer = "Hermes is not answering right now. Alerts still arrive here."
        send_text(chat, answer[:4000])


class Handler(BaseHTTPRequestHandler):
    def _ok(self, code: int = 200, body: dict | None = None) -> None:
        data = json.dumps(body or {"ok": code < 300}).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _authed(self) -> bool:
        return bool(TOKEN) and hmac.compare_digest(self.headers.get("X-Bridge-Token", ""), TOKEN)

    def do_GET(self):  # noqa: N802
        self._ok(200, {"ok": True, "alert_chats": len(ALERT_JIDS)}) if self.path == "/health" else self._ok(404)

    def do_POST(self):  # noqa: N802
        n = int(self.headers.get("Content-Length") or 0)
        try:
            body = json.loads(self.rfile.read(n) or b"{}")
        except json.JSONDecodeError:
            return self._ok(400)
        if not self._authed():
            return self._ok(401)
        if self.path.startswith("/evolution"):
            threading.Thread(target=handle_upsert, args=(body,), daemon=True).start()
            return self._ok(200)
        if self.path == "/notify":
            text = str(body.get("text") or "")[:4000]
            sent = sum(send_text(j, text) for j in ALERT_JIDS) if text else 0
            return self._ok(200 if sent or not ALERT_JIDS else 502, {"ok": True, "sent": sent})
        self._ok(404)

    def log_message(self, fmt, *args):  # quiet access log
        log.debug(fmt, *args)


# ------------------------------------------------------------------ commands
def setup() -> None:
    r = evo("POST", "/instance/create", json={"instanceName": INSTANCE, "qrcode": True,
                                               "integration": "WHATSAPP-BAILEYS"})
    print("create instance:", r.status_code, "(already exists is fine)" if r.status_code in (400, 403, 409)
          else "", r.text[:200])
    r = evo("GET", f"/instance/connectionState/{INSTANCE}")
    print("connection state:", r.status_code, r.text[:200])
    hook = {"enabled": True, "url": f"{SELF_URL}/evolution", "events": ["MESSAGES_UPSERT"],
            "headers": {"X-Bridge-Token": TOKEN}, "byEvents": False, "base64": False}
    r = evo("POST", f"/webhook/set/{INSTANCE}", json={"webhook": hook})
    if r.status_code >= 300:
        r = evo("POST", f"/webhook/set/{INSTANCE}", json=hook)
    print("webhook:", r.status_code, r.text[:200])
    print("\nPair the phone: open the Evolution manager through the SSH tunnel (README step 6b),\n"
          f"instance '{INSTANCE}' -> QR code, then WhatsApp -> Settings -> Linked devices -> Link a device.")


def groups() -> None:
    r = evo("GET", f"/group/fetchAllGroups/{INSTANCE}", params={"getParticipants": "false"})
    if r.status_code >= 300:
        sys.exit(f"fetchAllGroups failed: {r.status_code} {r.text[:300]}")
    for g in r.json():
        print(f"{g.get('id')}\t{g.get('subject')}")


def create_group(name: str, numbers: list[str]) -> None:
    """Evolution v2 POST /group/create {subject, participants}; the paired number becomes admin."""
    parts = [re.sub(r"\D", "", n) for n in numbers if re.sub(r"\D", "", n)]
    if not parts:
        sys.exit("give at least one participant number (country code, no +)")
    r = evo("POST", f"/group/create/{INSTANCE}", json={"subject": name, "participants": parts})
    if r.status_code >= 300:
        sys.exit(f"group/create failed: {r.status_code} {r.text[:300]}")
    g = r.json()
    print(f"{g.get('id') or (g.get('groupMetadata') or {}).get('id')}\t{name}")


def selftest() -> None:
    b = {"dan": "Dan Mejia", "depthme": "DepthMe", "james": "James Epale"}
    cases = {
        "hermes lesson: Never cut mid-breath": ("lesson", "dan", "Never cut mid-breath"),
        "Hermes Lesson james:  show the result   first ": ("lesson", "james", "show the result first"),
        "hermes lesson depthme: no health claims": ("lesson", "depthme", "no health claims"),
        "hermes lesson bob: x": ("error", "Unknown brand 'bob'. Brands: dan, depthme, james."),
        "hermes lesson:   ": ("error", "Write the rule after the colon: hermes lesson: <rule>"),
        "approve 12": ("approve", 12), "Reject #3": ("reject", 3), "hermes approve 7": ("approve", 7),
        "approve this one please": None, "approve 1 2": None, "hermes what is the status": None,
        "hermes lessons learned today?": None, "please approve 3": None,
    }
    bad = [(t, parse_command(t, "hermes", b), want) for t, want in cases.items() if parse_command(t, "hermes", b) != want]
    for t, got, want in bad:
        print(f"FAIL {t!r}: got {got!r}, want {want!r}")
    print(f"{'FAIL' if bad else 'PASS'}: {len(cases) - len(bad)}/{len(cases)} parser cases")
    sys.exit(1 if bad else 0)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s",
                        stream=sys.stdout)
    cmd = sys.argv[1] if len(sys.argv) > 1 else "serve"
    if cmd == "setup":
        return setup()
    if cmd == "selftest":
        return selftest()
    if cmd == "groups":
        return groups()
    if cmd == "create-group":
        return create_group(sys.argv[2], sys.argv[3:])
    if cmd == "send":
        jids = [sys.argv[3]] if len(sys.argv) > 3 else ALERT_JIDS
        return print({j: send_text(j, sys.argv[2]) for j in jids})
    if not TOKEN:
        sys.exit("WA_BRIDGE_TOKEN is required")
    log.info("WhatsApp bridge on :8090, instance %s, %d alert chat(s), %d allowed sender(s), trigger %r",
             INSTANCE, len(ALERT_JIDS), len(ALLOWED_SENDERS), TRIGGER)
    ThreadingHTTPServer(("0.0.0.0", 8090), Handler).serve_forever()


if __name__ == "__main__":
    main()
