#!/usr/bin/env python3
"""Pair James' camera take with his screen recording and find the offset between them.

    python3 pair.py CAMERA SCREEN [--out pair.json] [--trim DIR] [--force-method audio|timestamp|name]
    python3 pair.py --scan DIR [--out sessions.json]       classify every video in DIR and pair them

Convention: lag_s = how many seconds after the camera the screen recording started
            (negative = it started before). screen_t = camera_t - lag_s.
Shared span (camera time): span.camera_in .. span.camera_out; the same span in screen time is
span.screen_in .. span.screen_out.

Methods, in order:
  audio      both files have real sound: cross-correlate the speech envelope (100 Hz) for the coarse lag,
             then GCC-PHAT on 8 kHz audio for the fine lag, checked in 3 windows across the overlap (drift).
  timestamp  recording start times from file names (WIN_20260110_13_47_58, Screen_Recording_20260110-134805,
             Screen Recording 2026-01-10 at 13.48.05, PXL_20260110_134805123 ...), else creation_time tags.
             Approximate (about +-1 s): flagged verify_offset.
  name       the two names share a stem after removing role words (lesson3-cam / lesson3-screen) but no times:
             lag 0, flagged lag_unknown.
If nothing matches, ok=false with a reason, so the session is flagged instead of guessed.
Needs ffmpeg/ffprobe and numpy.
"""
import json
import math
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

SR = 8000
HOP = 80  # 10 ms envelope hop
MIN_SPAN = 5.0
PHAT_MIN = 0.08  # GCC-PHAT peak a fine window needs to count (calibrated in pair_test.sh)
VIDEO_EXT = {".mp4", ".mov", ".m4v", ".mkv", ".webm", ".avi"}


# ---------- probing ----------
def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                          "format=duration:format_tags=creation_time,com.apple.quicktime.creationdate:stream=codec_type,start_time",
                          "-of", "json", str(path)], capture_output=True, text=True, check=True)
    j = json.loads(out.stdout)
    tags = j.get("format", {}).get("tags", {}) or {}
    st = lambda kind: next((float(x.get("start_time") or 0) for x in j.get("streams", []) if x.get("codec_type") == kind), 0.0)
    return {"path": str(Path(path).resolve()), "duration": float(j["format"].get("duration") or 0),
            # decoded audio starts at its first sample; this puts it back on the video clock
            "audio_offset_s": round(st("audio") - st("video"), 6),
            "has_audio_stream": any(s.get("codec_type") == "audio" for s in j.get("streams", [])),
            "creation_time": tags.get("com.apple.quicktime.creationdate") or tags.get("creation_time")}


def load_audio(path):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-map", "0:a:0", "-ac", "1", "-ar", str(SR),
                        "-f", "f32le", "-"], capture_output=True)
    return np.frombuffer(r.stdout, dtype=np.float32).copy() if r.returncode == 0 else np.zeros(0, np.float32)


def has_sound(x):
    """A usable audio track: above digital silence and not a constant level. Webcams can sit only a few dB
    over their own noise floor, so this is loose on purpose; the window check in audio_lag decides the match."""
    if len(x) < SR:
        return False
    fr = x[: len(x) // HOP * HOP].reshape(-1, HOP)
    db = 10 * np.log10((fr ** 2).mean(axis=1) + 1e-12)
    p10, p95 = np.percentile(db, [10, 95])
    return bool(p95 > -80 and p95 - p10 > 3)


# ---------- audio method ----------
def envelope(x):
    """Speech envelope at 100 Hz: log energy of a pre-emphasised signal, mean removed and normalised."""
    y = np.append(x[0], x[1:] - 0.95 * x[:-1])
    fr = y[: len(y) // HOP * HOP].reshape(-1, HOP)
    e = np.log((fr ** 2).mean(axis=1) + 1e-9)
    k = 101  # 1 s moving mean removes level and mic colour
    m = np.convolve(e, np.ones(k) / k, mode="same")
    e = e - m
    e = np.clip(e, -6, 6)
    return (e - e.mean()) / (e.std() + 1e-9)


def xcorr(a, b):
    """Full cross-correlation c[L] = sum a[n+L] b[n], returned with the lag axis."""
    n = len(a) + len(b) - 1
    nf = 1 << (n - 1).bit_length()
    c = np.fft.irfft(np.fft.rfft(a, nf) * np.conj(np.fft.rfft(b, nf)), nf)
    c = np.concatenate([c[-(len(b) - 1):], c[: len(a)]])
    lags = np.arange(-(len(b) - 1), len(a))
    return c, lags


def gcc_phat(a, b, max_shift):
    n = len(a) + len(b)
    nf = 1 << (n - 1).bit_length()
    A, B = np.fft.rfft(a, nf), np.fft.rfft(b, nf)
    R = A * np.conj(B)
    c = np.fft.irfft(R / (np.abs(R) + 1e-12), nf)
    c = np.concatenate([c[-max_shift:], c[: max_shift + 1]])
    i = int(np.argmax(c))
    # parabolic interpolation for sub-sample precision
    if 0 < i < len(c) - 1:
        y0, y1, y2 = c[i - 1], c[i], c[i + 1]
        d = 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2 + 1e-12)
    else:
        d = 0.0
    return (i - max_shift + d), float(c[i])


def audio_lag(cam, scr):
    ec, es = envelope(cam), envelope(scr)
    c, lags = xcorr(ec, es)
    # normalise by the number of overlapping hops so short overlaps don't win by accident
    ov = np.minimum(len(ec), lags + len(es)) - np.maximum(0, lags)
    valid = ov >= MIN_SPAN * 100
    if not valid.any():
        return None
    cn = np.where(valid, c / np.maximum(ov, 1), -np.inf)
    i = int(np.argmax(cn))
    peak = float(cn[i])
    v = cn[valid]
    z = float((peak - np.median(v)) / (1.4826 * np.median(np.abs(v - np.median(v))) + 1e-9))
    excl = np.abs(lags - lags[i]) > 50  # second best more than 0.5 s away
    second = float(np.max(np.where(valid & excl, cn, -np.inf)))
    coarse = float(lags[i] * HOP / SR)  # seconds: camera index = screen index + lag
    # fine: GCC-PHAT on raw audio, three windows across the overlap
    lag_n = int(round(coarse * SR))
    c_in, c_out = max(0, lag_n), min(len(cam), lag_n + len(scr))
    fines = []
    W = int(min(20 * SR, (c_out - c_in) / 3))
    if W >= 3 * SR:
        for k in range(3):
            a0 = c_in + int((c_out - c_in - W) * k / 2)
            a = cam[a0: a0 + W]
            b = scr[a0 - lag_n: a0 - lag_n + W]
            if len(a) == len(b) == W:
                d, pk = gcc_phat(a, b, int(0.08 * SR))
                fines.append((float((lag_n + d) / SR), float(pk), float((a0 + W / 2) / SR)))
    good = [f for f in fines if f[1] > PHAT_MIN]
    fine = float(np.median([f[0] for f in good])) if good else coarse
    drift_ms = 1000 * (max(f[0] for f in good) - min(f[0] for f in good)) if len(good) >= 2 else None
    # the same sound in both files lines up sample-exactly in every window; a lookalike envelope does not
    agree = len(good) >= 2 and drift_ms is not None and drift_ms <= 60 and abs(fine - coarse) <= 0.15
    return {"lag_s": round(fine, 4), "coarse_lag_s": round(coarse, 3), "windows_agree": agree, "corr": round(peak, 3), "z": round(z, 1),
            "peak_ratio": round(peak / second, 2) if second > 0 else None,
            "windows": [{"at_camera_s": round(f[2], 1), "lag_s": round(f[0], 4), "phat_peak": round(f[1], 3)} for f in fines],
            "drift_ms": round(drift_ms, 1) if drift_ms is not None else None}


# ---------- timestamp and name methods ----------
NAME_TS = [
    (re.compile(r"(20\d\d)(\d\d)(\d\d)[_\-](\d\d)[_\-]?(\d\d)[_\-]?(\d\d)(\d{0,3})"), "%Y%m%d%H%M%S"),
    (re.compile(r"(20\d\d)-(\d\d)-(\d\d)[ _T-]+(?:at[ _])?(\d\d)[.\-_:](\d\d)[.\-_:](\d\d)()"), "%Y%m%d%H%M%S"),
]
ROLE_WORDS = re.compile(r"(screen[ _\-]?(recording|rec|capture)?|screenrec|recording|record|capture|camera|cam|face|webcam|scr|win|img|pxl|vid)", re.I)


def name_time(path):
    s = Path(path).stem
    for rx, _ in NAME_TS:
        m = rx.search(s)
        if m:
            y, mo, d, h, mi, se, ms = m.groups()
            try:
                t = datetime(int(y), int(mo), int(d), int(h), int(mi), int(se))
            except ValueError:
                continue
            return t.timestamp() + (int(ms.ljust(3, "0")) / 1000 if ms else 0)
    return None


def tag_time(p):
    s = p.get("creation_time")
    if not s:
        return None
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")).astimezone(timezone.utc).timestamp()
    except ValueError:
        return None


def stem_key(path):
    s = Path(path).stem.lower()
    for rx, _ in NAME_TS:
        s = rx.sub(" ", s)
    s = ROLE_WORDS.sub(" ", s)
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    return s


# ---------- span ----------
def flat(res):
    """sessions-table fields next to the nested span (CONTRACTS: span_in_s / span_out_s in camera time)"""
    if res.get("span"):
        res["span_in_s"], res["span_out_s"] = res["span"]["camera_in"], res["span"]["camera_out"]
    return res


def span(lag, cam_dur, scr_dur):
    ci, co = max(0.0, lag), min(cam_dur, lag + scr_dur)
    return {"camera_in": round(ci, 3), "camera_out": round(co, 3), "screen_in": round(ci - lag, 3),
            "screen_out": round(co - lag, 3), "duration": round(max(0.0, co - ci), 3)}


def pair(camera, screen, force=None):
    pc, ps = probe(camera), probe(screen)
    res = {"ok": False, "method": None, "lag_s": None, "confidence": 0.0, "span": None, "flags": {},
           "camera": pc, "screen": ps, "convention": "screen_t = camera_t - lag_s"}
    tried = []
    # 1. audio
    if force in (None, "audio"):
        ca = load_audio(camera) if pc["has_audio_stream"] else np.zeros(0, np.float32)
        sa = load_audio(screen) if ps["has_audio_stream"] else np.zeros(0, np.float32)
        pc["has_sound"], ps["has_sound"] = has_sound(ca), has_sound(sa)
        if pc["has_sound"] and ps["has_sound"]:
            a = audio_lag(ca, sa)
            tried.append("audio")
            if a:
                shift = pc["audio_offset_s"] - ps["audio_offset_s"]
                a["audio_lag_s"], a["lag_s"] = a["lag_s"], round(a["lag_s"] + shift, 4)
                for w in a["windows"]:
                    w["lag_s"] = round(w["lag_s"] + shift, 4)
                res["audio"] = a
                strong = a["windows_agree"] and a["z"] >= 8 and a["corr"] >= 0.25
                if strong:
                    sp = span(a["lag_s"], pc["duration"], ps["duration"])
                    res.update(ok=sp["duration"] >= MIN_SPAN, method="audio", lag_s=a["lag_s"], span=sp,
                               confidence=round(min(1.0, a["corr"] * 1.5), 2))
                    if a["drift_ms"] is not None and a["drift_ms"] > 40:
                        res["flags"]["drift"] = f"{a['drift_ms']} ms across the span: one recorder has a variable frame rate"
                    if not res["ok"]:
                        res["flags"]["short_overlap"] = "overlap shorter than 5 s"
                    return res
                res["flags"]["audio_mismatch"] = "audio did not match (different takes, or one track is not his voice)"
    # 2. timestamps
    if force in (None, "timestamp"):
        tried.append("timestamp")
        nc, ns = name_time(camera), name_time(screen)
        tc, ts = tag_time(pc), tag_time(ps)
        src, lag = None, None
        if nc is not None and ns is not None:
            src, lag = "file names", ns - nc
        elif tc is not None and ts is not None:
            src, lag = "creation_time tags", ts - tc
        if lag is not None:
            sp = span(lag, pc["duration"], ps["duration"])
            if sp["duration"] >= MIN_SPAN and abs(lag) < 6 * 3600:
                res.update(ok=True, method="timestamp", lag_s=round(lag, 3), span=sp, confidence=0.4)
                res["flags"]["verify_offset"] = f"lag from {src}, accurate to about 1 s"
                return res
            res["flags"]["no_overlap"] = f"{src} put the recordings {lag:.0f} s apart"
    # 3. names
    if force in (None, "name"):
        tried.append("name")
        kc, ks = stem_key(camera), stem_key(screen)
        if kc and kc == ks:
            sp = span(0.0, pc["duration"], ps["duration"])
            res.update(ok=True, method="name", lag_s=0.0, span=sp, confidence=0.2)
            res["flags"]["lag_unknown"] = "paired by name only; set the lag by hand in the app"
            return res
    res["reason"] = "no match by " + ", ".join(tried)
    return res


def trim(res, outdir):
    """Cut both files to the shared span (re-encoded so the cut is frame-exact)."""
    import os
    out = Path(outdir); out.mkdir(parents=True, exist_ok=True)
    venc = os.environ.get("DAN_VENC", "libx264")
    q = ["-crf", "18", "-preset", "veryfast"] if venc == "libx264" else ["-cq", "19", "-preset", "p5"]
    sp = res["span"]
    for role, a, b in (("camera", sp["camera_in"], sp["camera_out"]), ("screen", sp["screen_in"], sp["screen_out"])):
        dst = out / f"{role}_trim.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{a:.3f}", "-i", res[role]["path"], "-t", f"{b - a:.3f}",
                        "-c:v", venc, *q, "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", str(dst)], check=True)
        res.setdefault("trimmed", {})[role] = str(dst)
    return res


def scan(folder):
    sys.path.insert(0, str(Path(__file__).parent))
    from classify import classify
    files = sorted(p for p in Path(folder).rglob("*") if p.suffix.lower() in VIDEO_EXT)
    roles = [classify(p) for p in files]
    cams = [r["path"] for r in roles if r["role"] == "camera"]
    scrs = [r["path"] for r in roles if r["role"] == "screen"]
    cands = []
    for c in cams:
        for s in scrs:
            r = pair(c, s)
            if r["ok"]:
                cands.append(({"audio": 3, "timestamp": 2, "name": 1}[r["method"]] + r["confidence"], c, s, r))
    sessions, used = [], set()
    for _, c, s, r in sorted(cands, key=lambda x: -x[0]):
        if c in used or s in used:
            continue
        used |= {c, s}
        sessions.append(flat(r))
    for c in cams:
        if c not in used:
            sessions.append({"ok": True, "method": "camera_only", "camera": probe(c), "screen": None, "flags": {"camera_only": "no screen partner: face-only pieces"}})
    unmatched = [s for s in scrs if s not in used] + [r["path"] for r in roles if r["role"] == "unknown"]
    return {"roles": roles, "sessions": sessions, "unmatched": unmatched}


def main():
    a = sys.argv[1:]
    opt = lambda k: (a[a.index(k) + 1] if k in a else None)
    out, tdir, force = opt("--out"), opt("--trim"), opt("--force-method")
    if "--scan" in a:
        res = scan(opt("--scan"))
    else:
        pos = [x for i, x in enumerate(a) if not x.startswith("--") and (i == 0 or not a[i - 1].startswith("--"))]
        if len(pos) != 2:
            sys.exit(__doc__)
        res = flat(pair(pos[0], pos[1], force))
        if tdir and res["ok"]:
            trim(res, tdir)
    txt = json.dumps(res, indent=2, default=str)
    if out:
        Path(out).write_text(txt)
    print(txt)
    sys.exit(0 if res.get("ok", True) else 2)


if __name__ == "__main__":
    main()
