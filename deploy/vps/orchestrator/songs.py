"""Songs -> lyric videos, with no model deciding anything (CONTRACTS "Songs").

A source of kind 'song' (title, artist, lyrics, templates and picture in sources.song) goes uploaded -> transcribing
(the worker listens with the voice filter off, `transcribe_job`) -> planning -> here: the pasted lyrics are laid on the
heard words and one 9x16 piece + render job is written per template. Every choice is a fixed rule in the
kinetic-lyric-video engine (lvs.shorts), so a song costs GPU seconds and no tokens. Fix notes are small commands
(`note_help`), not prompts."""
from __future__ import annotations

import io
import json
import logging
import os
import re
import sys
import tarfile
import tempfile
import time
import uuid
import zlib
from concurrent.futures import Future, ThreadPoolExecutor
from pathlib import Path

from psycopg.types.json import Jsonb

log = logging.getLogger("songs")

RECIPE = "lyric-video"
SKILL = ".claude/skills/kinetic-lyric-video"
PLAN_TRIES = 30                                         # 1, 2, 4 ... then 60 minutes apart: a little over a day
MIN_HEARD = float(os.environ.get("SONG_MIN_HEARD", "0.45"))   # below this the pasted lyrics are not this song (or not this language)
IMAGE_KEY = re.compile(r"assets/ugc/[0-9a-f-]{36}\.(jpg|png|webp)")
PLATFORMS = ["tiktok", "instagram", "youtube"]
LISTEN = """#!/bin/bash
set -euo pipefail
export PYTHONPATH="$PWD/kit/engine"
python3 -m lvs.wordtime in/song out/transcript.json "${SONG_LANG:-}"
"""
RENDER = """#!/bin/bash
set -euo pipefail
export PYTHONPATH="$PWD/kit/engine"
python3 -m lvs.shorts spec.json
"""


class SongError(Exception):
    """Something the person who uploaded the song can fix; the text is shown in the app."""


def skill_dir() -> Path:
    for root in (Path(os.environ.get("ENGINE_DIR", "/engine")), *Path(__file__).resolve().parents):
        if (root / SKILL / "engine/lvs/shorts.py").exists():
            return root / SKILL
    raise FileNotFoundError(f"{SKILL} is not in the engine folder")


def lvs():
    """(shorts, wordtime, parse_lyrics) from the skill: the same code the worker runs."""
    p = str(skill_dir() / "engine")
    if p not in sys.path:
        sys.path.insert(0, p)
    from lvs import align, shorts, wordtime
    return shorts, wordtime, align.parse_lyrics


def bundle(entry: str, spec: dict | None = None) -> bytes:
    """tar.gz with run.sh + the engine (and, to render, its templates and fonts). About 1 MB."""
    buf, root = io.BytesIO(), skill_dir()
    with tarfile.open(fileobj=buf, mode="w:gz") as tar:
        def add(name: str, data: bytes) -> None:
            ti = tarfile.TarInfo(name)
            ti.size, ti.mode = len(data), 0o644
            tar.addfile(ti, io.BytesIO(data))
        add("run.sh", entry.encode())
        if spec:
            add("spec.json", json.dumps(spec, ensure_ascii=False).encode())
        for sub in ["engine"] + (["templates", "fonts", "looks"] if spec else []):
            for f in sorted((root / sub).rglob("*")):
                if f.is_file() and "__pycache__" not in f.parts:
                    add(f"kit/{f.relative_to(root).as_posix()}", f.read_bytes())
    return buf.getvalue()


def transcribe_job(job_id: str, source_id: str, src_key: str, song: dict) -> dict:
    """A song's own transcribe job. The worker's built-in one filters for speech, which drops sung choruses."""
    env = {"SONG_LANG": song["lang"]} if re.fullmatch(r"[a-z]{2}", song.get("lang") or "") else {}
    return {"job_id": job_id, "kind": "transcribe", "piece_id": None, "source_id": source_id,
            "inputs": [{"r2_key": src_key, "path": "in/song"}], "entry": "run.sh", "bundle_key": f"bundles/{job_id}.tar.gz",
            "outputs": [{"path": "out/transcript.json", "r2_key": f"sources/{source_id}/transcript.json"}],
            "env": env, "timeout_s": 1800}


def segments(raw) -> list[dict]:
    """The worker's transcript, or the {"segments": [{"words": [{word,start,end}]}]} form."""
    if isinstance(raw, dict):
        raw = [dict(s=s["start"], e=s["end"], t=s.get("text", ""), w=[[w["start"], w["end"], w["word"], 1] for w in s.get("words") or []])
               for s in raw.get("segments") or []]
    return raw


def copy_set(title: str, artist: str, first: str) -> dict:
    """The post texts, in the form the copy writers fill (meta.copy), so no writer is called."""
    tags = [re.sub(r"[^0-9a-z]", "", t.lower()) for t in (artist, title)]
    return {"titles": [f"{artist} - {title} (Lyrics)", f"{title} by {artist} | Lyric video", f"{title} - {artist} lyrics"],
            "captions": [f"{title} by {artist}. Full lyrics.", f"\"{first}\"\n{title} - {artist}", f"Sing it with me: {title} by {artist}."],
            "hashtags": ["#" + t for t in dict.fromkeys([t for t in tags if t] + ["lyrics", "lyricvideo", "newmusic", "songlyrics"])]}


# ---------------------------------------------------------------- fix notes
def note_help(templates: list[str]) -> str:
    return ('what works in a note: "+0.2" or "-0.2" (words later / earlier, in seconds), "old words => new words", '
            f'"title: ...", "artist: ...", "hook", "full", or a template name ({", ".join(templates)})')


def reword(lines: list[dict], old: str, new: str, norm) -> int:
    """Every run of words that reads `old` becomes `new`, inside the same stretch of time. Returns how many."""
    a, b, n = [norm(w) for w in old.split() if norm(w)], new.split(), 0
    if not a or not b:
        return 0
    for L in lines:
        ws, i = L["words"], 0
        while i + len(a) <= len(ws):
            if [norm(w["w"]) for w in ws[i:i + len(a)]] != a:
                i += 1
                continue
            t0, t1 = ws[i]["start"], ws[i + len(a) - 1]["end"]
            if len(a) == len(b):
                put = [dict(w=t, start=w["start"], end=w["end"]) for t, w in zip(b, ws[i:])]
            else:
                d = (t1 - t0) / len(b)
                put = [dict(w=t, start=t0 + k * d, end=t0 + (k + 1) * d) for k, t in enumerate(b)]
            ws[i:i + len(a)] = put
            i, n = i + len(b), n + 1
        L["line"] = " ".join(w["w"] for w in ws)
    return n


def letters(shorts, lines: list[dict], title: str, artist: str) -> None:
    bad = shorts.unsupported(" ".join(x["line"] for x in lines) + title + artist)
    if bad:
        raise SongError(f"The five templates only have Latin letters; this has: {' '.join(bad[:12])}")


def apply_note(spec: dict, note: str, templates: list[str], norm) -> list[str]:
    """Changes spec in place. Returns what was done; raises SongError if any part is not understood."""
    done, words = [], sum(len(x["words"]) for x in spec["lines"])
    note = re.sub(r"\n\n\(Owner's reason: .*\)\s*$", "", note or "", flags=re.S)       # the editor inbox adds it (app lib/pieces.ts)
    parts = [p.strip() for p in re.split(r"[\n;]+", note) if p.strip()]
    if len(parts) > 20:
        raise SongError("more than 20 changes in one note")
    for part in parts:
        low = part.lower()
        if m := re.fullmatch(r"([+-]\d*\.?\d+)\s*(s|sec|seconds)?", low):
            spec["shift"] = round(max(-10.0, min(10.0, float(spec.get("shift") or 0) + float(m[1]))), 3)
            done.append(f"words moved {m[1]} s")
        elif m := re.fullmatch(r"(.+?)\s*(?:=>|->)\s*(.+)", part):
            n = reword(spec["lines"], m[1], m[2], norm)
            if not n:
                raise SongError(f'"{m[1]}" is not in the lyrics on screen')
            if sum(len(x["words"]) for x in spec["lines"]) > 2 * words + 50:
                raise SongError("that adds more words than the song has time for")
            done.append(f'"{m[1]}" is now "{m[2]}" ({n}x)')
        elif m := re.fullmatch(r"(title|artist)\s*:\s*(.+)", part, re.I):
            spec[m[1].lower()] = m[2][:120]
            done.append(f"{m[1].lower()} is now {m[2][:120]}")
        elif low in ("hook", "full"):
            spec["length"] = low
            done.append(f"length is now {low}")
        elif (name := re.sub(r"[^a-z]+", "-", low).strip("-")) in templates:
            spec["template"] = name
            done.append(f"template is now {name}")
        else:
            raise SongError(f'"{part[:80]}" is not something a lyric video can do by itself')
    if not done:
        raise SongError("the note is empty")
    return done


class Lane:
    def __init__(self, orch) -> None:
        self.o, self.store = orch, orch.store
        self.pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="songs")
        self.tasks: dict[str, tuple[dict, Future]] = {}
        self.waits: dict[str, tuple[int, float]] = {}   # song -> (tries so far, not before): storage or Storyblocks was down

    @property
    def db(self):                                       # main() reconnects after an error: never keep the old connection
        return self.o.db

    def tick(self) -> None:
        for key, (row, fut) in list(self.tasks.items()):
            if fut.done():
                del self.tasks[key]
                (self.fixed if row.get("note") is not None else self.planned)(row, fut)
        for r in self.db.execute(
                "SELECT s.id, s.brand, s.title, s.song, s.r2_key FROM sources s WHERE s.kind='song' AND s.status='planning' "
                "AND NOT EXISTS (SELECT 1 FROM pieces p WHERE p.source_id=s.id) ORDER BY s.created_at").fetchall():
            if str(r["id"]) not in self.tasks and time.time() >= self.waits.get(str(r["id"]), (0, 0))[1]:
                self.tasks[str(r["id"])] = (dict(r), self.pool.submit(self.plan, dict(r)))
        grace = float(os.environ.get("FIX_GRACE_S", "15"))
        for r in self.db.execute(
                "SELECT p.id, p.source_id, p.title, p.fix_note AS note, p.meta->'lyric' AS lyric, s.r2_key FROM pieces p "
                "JOIN sources s ON s.id=p.source_id WHERE p.status='fix_requested' AND p.recipe=%s "
                "AND p.updated_at < now() - make_interval(secs => %s)", (RECIPE, grace)).fetchall():
            if str(r["id"]) not in self.tasks:
                row = {**r, "note": r["note"] or ""}
                self.tasks[str(r["id"])] = (row, self.pool.submit(self.fix, row))

    # ---------------------------------------------------------------- song -> pieces (worker thread: storage only, no DB)
    def plan(self, src: dict) -> list[dict]:
        sid, song = str(src["id"]), src["song"] or {}
        shorts, wordtime, parse_lyrics = lvs()
        templates = [t for t in shorts.names() if t in (song.get("templates") or list(shorts.names()))]
        raw = self.store.get_bytes(f"sources/{sid}/transcript.json")
        if not raw:
            raise RuntimeError("the transcript is not in storage yet")
        segs = segments(json.loads(raw))
        if not wordtime.words_of(segs):
            raise SongError("No singing was heard in this file. Is it an instrumental?")
        heard, skipped, text = None, 0, (song.get("lyrics") or "").strip()
        if text:
            with tempfile.TemporaryDirectory() as d:
                f = Path(d, "lyrics.txt")
                f.write_text(text, encoding="utf8")
                parsed = parse_lyrics(f)
            if not parsed:
                raise SongError("The lyrics box has only section names in it.")
            lines, heard = wordtime.align(parsed, segs)
            if heard < MIN_HEARD:
                raise SongError(f"Only {heard:.0%} of the pasted lyrics were heard in the song. Check that they are the lyrics of "
                                "this recording, or pick its language.")
            skipped = len(parsed) - len(lines)
        else:
            lines = wordtime.draft(segs)
        title, artist = shorts.clean(song.get("title") or "") or "Untitled", shorts.clean(song.get("artist") or "")
        letters(shorts, lines, title, artist)
        lines = [{"line": x["line"], "section": x["section"],
                  "words": [{"w": w["w"], "start": round(w["start"], 3), "end": round(w["end"], 3)} for w in x["words"]]} for x in lines]
        own = self.image(song)
        return [self.build(sid, src["r2_key"], str(uuid.uuid4()), own or self.auto_image(sid, shorts.names()[t]["queries"]),
                           {"title": title, "artist": artist, "template": t, "length": "hook" if song.get("length") == "hook" else "full",
                            "shift": 0.0, "lines": lines}, heard, skipped) for t in templates]

    def image(self, song: dict) -> str | None:
        """The picture chosen in the app: an upload, or a Storyblocks photo (downloaded once, then cached)."""
        key, sb = song.get("image_key"), song.get("image_id")
        if key:
            if not IMAGE_KEY.fullmatch(str(key)) or not self.store.exists(key):
                raise SongError("The uploaded picture is gone: choose one again.")
            return key
        if sb:
            return self.photo(str(sb))
        return None

    def photo(self, item: str) -> str:
        import storyblocks_broker as sb
        app = f"storyblocks/images/{item}.jpg"          # the app's carousels keep theirs here
        if re.fullmatch(r"\d{1,20}", item) and self.store.exists(app):
            return app
        return sb.fetch("image", item, self.store)["r2_key"]

    def auto_image(self, sid: str, queries: list[str]) -> str | None:
        """No picture chosen: the template's own searches, a different photo per song. None = the engine's drawn sky."""
        import storyblocks_broker as sb
        if not sb.configured():
            return None
        for q in queries:
            try:
                hits = [h for h in sb.search("image", q, "portrait", 12) if h.get("id")]
                if hits:
                    return self.photo(str(hits[zlib.crc32(f"{sid}{q}".encode()) % len(hits)]["id"]))
            except Exception as e:  # noqa: BLE001 - a lyric video without a photo still works
                log.warning("storyblocks %r: %s", q, e)
        return None

    def build(self, sid: str, src_key: str, pid: str, image: str | None, spec: dict, heard: float | None, skipped: int = 0) -> dict:
        """Uploads the spec + the bundle; returns everything the database rows need."""
        jid = str(uuid.uuid4())
        spec = {**spec, "audio": "in/song", "image": "in/bg" + Path(image).suffix if image else None, "image_key": image}
        key = f"pieces/{pid}/spec-{jid}.json"            # one per render: a fix that is cut short is simply done again
        self.store.put_bytes(json.dumps(spec, ensure_ascii=False).encode(), key)
        self.store.put_bytes(bundle(RENDER, spec), f"bundles/{jid}.tar.gz")
        out = [{"path": f"out/{f}", "r2_key": f"pieces/{pid}/{f}"} for f in ("video.mp4", "thumb.jpg", "qa.json")]
        payload = {"job_id": jid, "kind": "render", "piece_id": pid, "source_id": sid, "entry": "run.sh", "after": [],
                   "bundle_key": f"bundles/{jid}.tar.gz", "outputs": out, "env": {"DAN_VENC": "h264_nvenc"}, "timeout_s": 7200,
                   "inputs": [{"r2_key": src_key, "path": "in/song"}]
                   + ([{"r2_key": image, "path": spec["image"]}] if image else [])}
        return {"pid": pid, "jid": jid, "payload": payload, "spec": spec, "spec_key": key, "heard": heard, "skipped": skipped}

    # ---------------------------------------------------------------- database (main thread)
    def job(self, b: dict, sid: str) -> None:
        self.db.execute("INSERT INTO jobs (id, kind, source_id, piece_id, payload, status) VALUES (%s,'render',%s,%s,%s,'queued')",
                        (b["jid"], sid, b["pid"], Jsonb(b["payload"])))

    def planned(self, src: dict, fut: Future) -> None:
        from common import alert
        sid = str(src["id"])
        try:
            made = fut.result()
        except Exception as e:  # noqa: BLE001 - the app shows the reason on the song
            why = str(e) if isinstance(e, SongError) else f"lyric video: {e}"
            n = self.waits.get(sid, (0, 0))[0] + 1
            if not isinstance(e, SongError) and n <= PLAN_TRIES:    # the song is paid for and transcribed: wait for what was down
                self.waits[sid] = (n, time.time() + min(3600, 60 * 2 ** (n - 1)))
                log.warning("song %s waits (try %d): %s", src["title"], n, e, exc_info=n == 1)
                if n == 3:
                    alert(f"Creator OS: the lyric videos for \"{src['title']}\" are waiting and will be tried again for a day: {e}"[:500])
                return
            self.waits.pop(sid, None)
            log.warning("song %s failed: %s", src["title"], why, exc_info=not isinstance(e, SongError))
            self.db.execute("UPDATE sources SET status='failed', error=%s, eta_at=NULL, updated_at=now(), "
                            "stage_times = stage_times || jsonb_build_object('failed', now()) WHERE id=%s", (why[:500], sid))
            alert(f"Creator OS: the lyric videos for \"{src['title']}\" were not made. {why[:300]}")
            return
        self.waits.pop(sid, None)
        with self.db.transaction():
            for i, b in enumerate(made):
                sp = b["spec"]
                cp = copy_set(sp["title"], sp["artist"], sp["lines"][0]["line"])
                self.db.execute(
                    "INSERT INTO pieces (id, source_id, format, recipe, title, caption, hashtags, platforms, brand, status, meta, stage_times) "
                    "VALUES (%s,%s,'9x16',%s,%s,%s,%s,%s,%s,'planned',%s, jsonb_build_object('queued', now()))",
                    (b["pid"], sid, RECIPE, cp["titles"][i % 3], cp["captions"][i % 3], [t[1:] for t in cp["hashtags"]], PLATFORMS,
                     src["brand"], Jsonb({"copy": {"free": {"ok": True, **cp}, "template": True}, "copy_applied": True,
                                          "lyric": self.meta(b)})))
                self.job(b, sid)
            self.db.execute("UPDATE sources SET status='rendering', updated_at=now(), "
                            "stage_times = stage_times || jsonb_build_object('rendering', now()) WHERE id=%s", (sid,))
        log.info("song %s -> %d lyric video(s)", src["title"], len(made))

    @staticmethod
    def meta(b: dict) -> dict:
        return {"template": b["spec"]["template"], "spec_key": b["spec_key"], "image_key": b["spec"]["image_key"],
                "heard": round(b["heard"], 3) if b["heard"] is not None else None, "skipped": b["skipped"]}

    # ---------------------------------------------------------------- fix notes
    def fix(self, row: dict) -> dict:
        shorts, wordtime, _ = lvs()
        was = row["lyric"] or {}
        raw = self.store.get_bytes(was.get("spec_key") or "")
        if not raw:
            raise SongError("its plan has expired (30 days): upload the song again")
        spec = json.loads(raw)
        before = (spec["title"], spec["artist"])
        done = apply_note(spec, row["note"], list(shorts.names()), wordtime.norm)
        spec["title"], spec["artist"] = shorts.clean(spec["title"]), shorts.clean(spec["artist"])
        if not spec["title"] or not any(shorts.clean(x["line"]) for x in spec["lines"]):
            raise SongError("that would leave no title or no words")
        letters(shorts, spec["lines"], spec["title"], spec["artist"])
        b = self.build(str(row["source_id"]), row["r2_key"], str(row["id"]), spec["image_key"], spec, was.get("heard"), was.get("skipped") or 0)
        return {**b, "done": done, "renamed": (spec["title"], spec["artist"]) != before}

    def fixed(self, row: dict, fut: Future) -> None:
        from common import alert
        try:
            b = fut.result()
        except Exception as e:  # noqa: BLE001 - the piece goes back to the feed as it was
            if not isinstance(e, SongError):
                log.warning("fix note on %s failed", row["title"], exc_info=True)
            self.db.execute("UPDATE pieces SET status='ready', updated_at=now() WHERE id=%s AND status='fix_requested'", (row["id"],))
            alert(f"Creator OS: \"{row['title']}\" is back in the feed unchanged: {e}. {note_help(list(lvs()[0].names()))}.")
            return
        with self.db.transaction():
            if not self.db.execute(
                    "UPDATE pieces SET status='planned', attempts=0, updated_at=now(), meta = (meta - 'postfix_tried') || %s, "
                    "stage_times = stage_times || jsonb_build_object('queued', now()) WHERE id=%s AND status='fix_requested'",
                    (Jsonb({"lyric": self.meta(b)}), row["id"])).rowcount:
                return                                  # the swipe was undone meanwhile
            if b["renamed"]:
                sp = b["spec"]
                cp = copy_set(sp["title"], sp["artist"], sp["lines"][0]["line"])
                self.db.execute("UPDATE pieces SET title=%s, caption=%s, hashtags=%s, meta = meta || %s WHERE id=%s",
                                (cp["titles"][0], cp["captions"][0], [t[1:] for t in cp["hashtags"]],
                                 Jsonb({"copy": {"free": {"ok": True, **cp}, "template": True}}), row["id"]))
            self.job(b, str(row["source_id"]))
        log.info("fix note on %s: %s", row["title"], ", ".join(b["done"]))


def selfcheck() -> None:
    norm = lvs()[1].norm
    W = lambda s, a: [dict(w=w, start=a + i, end=a + i + 0.9) for i, w in enumerate(s.split())]
    spec = {"shift": 0.0, "template": "golden-hour", "length": "full", "title": "A", "artist": "B",
            "lines": [{"line": "My desire burns", "section": "", "words": W("My desire burns", 1)},
                      {"line": "my desire, my desire", "section": "", "words": W("my desire, my desire", 10)}]}
    done = apply_note(spec, "+0.25; my desire => my own fire\nSpotlight", ["golden-hour", "spotlight"], norm)
    assert spec["shift"] == 0.25 and spec["template"] == "spotlight" and "(3x)" in done[1], done
    assert spec["lines"][0]["line"] == "my own fire burns" and spec["lines"][1]["line"] == "my own fire my own fire"
    w = spec["lines"][0]["words"]
    assert w[0]["start"] == 1 and abs(w[2]["end"] - 2.9) < 1e-6 and w[3]["start"] == 3, w     # the neighbours keep their time
    for bad in ("make it better", "", "nothing like this => x"):
        try:
            apply_note(spec, bad, ["golden-hour"], norm)
            raise AssertionError(bad)
        except SongError:
            pass
    assert segments({"segments": [{"start": 0, "end": 1, "words": [{"word": "hi", "start": 0, "end": 1}]}]})[0]["w"][0][2] == "hi"
    with tarfile.open(fileobj=io.BytesIO(bundle(RENDER, spec))) as t:
        n = t.getnames()
    assert {"run.sh", "spec.json", "kit/engine/lvs/shorts.py", "kit/templates/spotlight.toml"} <= set(n) and any(x.endswith(".ttf") for x in n)
    assert copy_set("My Song", "E.P.", "x")["hashtags"][:2] == ["#ep", "#mysong"]
    print("songs ok")


if __name__ == "__main__":
    selfcheck()
