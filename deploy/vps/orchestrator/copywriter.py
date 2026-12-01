"""Two copy writers, side by side: Claude Opus 5.5 (Claude Code login) and a free OpenRouter model.

Both get the SAME brief (dan-seo rules + the piece) and must answer one JSON line:
  {"titles": [3 strings], "captions": [3 strings], "hashtags": ["#tag", ...]}
The app shows both sets so the team can pick per piece, and Reports count which writer wins.
ponytail: options are checked with simple shape rules here, not seo.py build (that needs the long-form fields).
Run `python copywriter.py` for the self-check.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import time
import urllib.request
from pathlib import Path

ENGINE = os.environ.get("ENGINE_DIR", "/engine")
LIMIT_RE = re.compile(r"hit your .{0,40}limit|usage limit|rate limit", re.I)
FREE_MODELS = [m for m in os.environ.get("COPY_FREE_MODELS", "nvidia/nemotron-3-ultra-550b-a55b:free,google/gemma-4-31b-it:free,openrouter/free").split(",") if m]


def rules() -> str:
    f = Path(ENGINE, ".claude/skills/dan-seo/SKILL.md")
    return f.read_text()[:9000] if f.is_file() else "Short, curiosity-led titles; captions open with the hook line."


def brief(p: dict, brand: dict, transcript: str = "") -> str:
    kind = {"9x16": "short vertical video (Reels / TikTok / Shorts)", "16x9": "long YouTube video", "4x5": "carousel"}.get(p["format"], p["format"])
    who = f"Creator (UGC): {p['meta'].get('creator')}. Original file: {p['meta'].get('creator_file')}.\n" if p["meta"].get("ugc") else ""
    return (f"Brand: {brand.get('name')} ({brand.get('handle')}). {brand.get('tagline') or ''}\n"
            f"Brand voice note: {brand.get('drafterNote') or '-'}\n"
            f"Piece: {kind}, {round(p.get('duration_s') or 0)} s.\n{who}"
            f"What is said (transcript, may be empty): {transcript[:2500] or '-'}\n")


def prompt(p: dict, brand: dict, transcript: str = "") -> str:
    return ("You write social copy for one piece. Follow these house SEO rules where they apply to a "
            f"{'short' if p['format'] != '16x9' else 'long'} piece:\n<rules>\n{rules()}\n</rules>\n\n"
            f"{brief(p, brand, transcript)}\n"
            "Write 3 different titles (max 90 characters, no clickbait lies) and 3 different captions "
            "(each opens with a strong hook line, 2-5 short lines, ends with a soft call to action), "
            "plus 8-12 hashtags. Answer with ONE line of JSON only: "
            '{"titles": ["...","...","..."], "captions": ["...","...","..."], "hashtags": ["#a","#b"]}')


def parse(text: str) -> dict:
    """The last {...} in the text, checked and normalised; raises ValueError when unusable."""
    m = None
    for m in re.finditer(r"\{.*\}", text or "", re.S):
        pass
    if not m:
        raise ValueError("no JSON in the answer")
    d = json.loads(m.group(0))
    titles = [str(t).strip().strip('"')[:100] for t in d.get("titles", []) if str(t).strip()][:3]
    caps = [str(c).strip() for c in d.get("captions", []) if str(c).strip()][:3]
    tags = []
    for t in d.get("hashtags", []):
        t = "#" + re.sub(r"[^\w]", "", str(t).lstrip("#")).lower()
        if len(t) > 1 and t not in tags:
            tags.append(t)
    if len(titles) < 3 or len(caps) < 3:
        raise ValueError(f"need 3 titles and 3 captions, got {len(titles)} and {len(caps)}")
    return {"titles": titles, "captions": caps, "hashtags": tags[:12]}


def opus(text: str) -> dict:
    """claude -p, no tools, one turn, on the Claude Code login (same account as planning)."""
    import claude_runner
    from common import claude_usage
    from agent_env import agent_env
    t0 = time.time()
    env = agent_env(os.environ, api_mode=os.environ.get("CLAUDE_AUTH", "subscription") == "api")
    if os.environ.get("AGENT_USER"):
        env["HOME"] = os.environ.get("AGENT_HOME", "/home/agent")
    cmd = ["claude", "-p", text, "--output-format", "json", "--model", os.environ.get("CLAUDE_MODEL", "claude-opus-5-5"),
           "--effort", "low", "--max-turns", "2", "--allowedTools", "Read", "--disallowedTools", claude_runner.DISALLOWED]
    r = subprocess.run(claude_runner.run_as_agent(cmd, env), cwd=ENGINE, env=env, capture_output=True, text=True, timeout=600)
    try:
        res = json.loads(r.stdout)
    except json.JSONDecodeError:
        res = {"result": r.stdout[-800:] + r.stderr[-400:], "is_error": True}
    out = res.get("result") or ""
    ms = int((time.time() - t0) * 1000)
    if LIMIT_RE.search(out):
        return {"ok": False, "limited": True, "error": out[:200], "ms": ms}
    try:
        return {"ok": True, "model": "claude-opus-5-5", **parse(out), "ms": ms, "usage": claude_usage(res)}
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "error": f"{e}: {out[:200]}", "ms": ms}


def free(text: str) -> dict:
    t0, err = time.time(), ""
    for model in FREE_MODELS:
        body = {"model": model, "messages": [{"role": "user", "content": text}], "temperature": 0.8}
        req = urllib.request.Request("https://openrouter.ai/api/v1/chat/completions", method="POST", data=json.dumps(body).encode(),
                                     headers={"Authorization": "Bearer " + os.environ["OPENROUTER_API_KEY"],
                                              "Content-Type": "application/json", "X-Title": "Creator OS"})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                body = json.loads(r.read())
            out, u = body["choices"][0]["message"]["content"], body.get("usage") or {}
            return {"ok": True, "model": model, **parse(out), "ms": int((time.time() - t0) * 1000),
                    "usage": {"tokens_in": u.get("prompt_tokens") or 0, "tokens_out": u.get("completion_tokens") or 0,
                              "usd": u.get("cost") or 0}}
        except Exception as e:  # noqa: BLE001 - try the next free model
            err = f"{model}: {e}"[:200]
    return {"ok": False, "error": err, "ms": int((time.time() - t0) * 1000)}


if __name__ == "__main__":
    good = parse('noise {"titles":["a","b","c"],"captions":["x","y","z"],"hashtags":["Mind Set","#mind","#mind"]}')
    assert good["titles"] == ["a", "b", "c"] and good["hashtags"] == ["#mindset", "#mind"]
    try:
        parse('{"titles":["a"],"captions":[]}')
        raise AssertionError("short answer accepted")
    except ValueError:
        pass
    assert LIMIT_RE.search("You've hit your 5-hour limit · resets 4:30pm")
    p = {"format": "9x16", "duration_s": 22, "meta": {"ugc": True, "creator": "Flare Creatives", "creator_file": "x.mp4"}}
    assert "Flare Creatives" in prompt(p, {"name": "DepthMe"}) and '"titles"' in prompt(p, {"name": "DepthMe"})
    print("copywriter ok")
