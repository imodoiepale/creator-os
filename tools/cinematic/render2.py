"""v2 body picture (cut2 + shots2 + proxy2): talk crops (reference framing), B-roll with slow cinematic moves (cv2 sub-pixel), motion-graphic beats composited per shot,
cut-out monks over the giant type.  usage: render2.py talk|broll|fx|concat"""
import json, subprocess, sys, os
import numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sys as _sys, os as _os; _sys.path.append(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))); from venc import x264  # DAN_VENC encoder switch (tools/venc.py); unset = libx264, args unchanged
FF = "/Users/aktorking/.local/bin/ffmpeg"; FPS = 30
S = json.load(open("shots2.json")); shots = S["shots"]; NF = S["nf"]; C = json.load(open("cut2.json"))
PW, PH = 2560, 1440; CX = 0.515; BOT = 0.99; P = Path("pieces7"); P.mkdir(exist_ok=True); (P / "base").mkdir(exist_ok=True); (P / "matte").mkdir(exist_ok=True)
pf = np.zeros(NF, dtype=np.int64)
for sp in C["spans"]:
    for j in range(sp["f1"] - sp["f0"]):
        if sp["f0"] + j < NF: pf[sp["f0"] + j] = sp["af"] + j
def ranges(f0, f1):
    idx = pf[f0:f1]; out = []; a = p = idx[0]
    for v in idx[1:]:
        if v != p + 1: out.append((int(a), int(p) + 1)); a = v
        p = v
    out.append((int(a), int(p) + 1)); return out
def src(f0, f1):
    rg = ranges(f0, f1); base = max(0, rg[0][0] - 30); fc = [f"[0:v]trim=start_frame={a-base}:end_frame={b-base},setpts=PTS-STARTPTS[t{q}]" for q, (a, b) in enumerate(rg)]
    fc.append("".join(f"[t{q}]" for q in range(len(rg))) + f"concat=n={len(rg)}:v=1:a=0[v]" if len(rg) > 1 else "[t0]null[v]")
    return ["-ss", f"{base / FPS:.5f}", "-i", "proxy2.mp4"], ";".join(fc)
def window(z):
    w = PW / z; h = PH / z; return min(max(CX * PW - w / 2, 0), PW - w), min(max(BOT * PH - h, 0), PH - h), w, h
ENC = ["-an", *x264("-c:v", "libx264", "-crf", "14", "-preset", "veryfast", "-pix_fmt", "yuv420p"), "-r", str(FPS)]
def talk_piece(s, out):
    n = s["f1"] - s["f0"]
    if Path(out).exists() and Path(out).stat().st_size > 1000: return out
    inp, fc = src(s["f0"], s["f1"]); z0, z1 = s.get("z0", 1.08), s.get("z1", 1.08)
    if abs(z0 - z1) < 1e-3:
        x0, y0, w, h = window(z0)
        subprocess.run([FF, "-v", "error", "-y", *inp, "-filter_complex", fc.replace("[v]", "[vv]") + f";[vv]crop={w:.2f}:{h:.2f}:{x0:.2f}:{y0:.2f},scale=1920:1080:flags=lanczos,setsar=1,format=yuv420p[o]", "-map", "[o]", "-frames:v", str(n), *ENC, str(out)], check=True); return out
    rd = subprocess.Popen([FF, "-v", "error", *inp, "-filter_complex", fc, "-map", "[v]", "-frames:v", str(n), "-fps_mode", "passthrough", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], stdout=subprocess.PIPE)
    wr = subprocess.Popen([FF, "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", "1920x1080", "-r", str(FPS), "-i", "-", *ENC, str(out)], stdin=subprocess.PIPE); k = 0
    while True:
        buf = rd.stdout.read(PW * PH * 3)
        if len(buf) < PW * PH * 3: break
        f = np.frombuffer(buf, np.uint8).reshape(PH, PW, 3); u = k / max(n - 1, 1); e = u * u * (3 - 2 * u); x0, y0, w, h = window(z0 + (z1 - z0) * e); sc = 1920 / w
        wr.stdin.write(cv2.warpAffine(f, np.array([[sc, 0, -x0 * sc], [0, sc, -y0 * sc]], np.float32), (1920, 1080), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).tobytes()); k += 1
    wr.stdin.close(); wr.wait(); rd.wait(); return out
MAN = {}
for f in ("broll/manifest.json", "broll2/manifest2.json"):
    if os.path.exists(f):
        for m in json.load(open(f)): MAN[m["key"]] = m
for m in MAN.values():   # a planner that couldn't see the clip may leave these out: measure them here, don't crash
    if ("duration" not in m or "fps" not in m) and os.path.exists(m.get("file", "")):
        _p = json.loads(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                                        "stream=r_frame_rate:format=duration", "-of", "json", m["file"]],
                                       capture_output=True, text=True).stdout or "{}")
        m.setdefault("duration", float((_p.get("format") or {}).get("duration") or 0))
        _r = ((_p.get("streams") or [{}])[0].get("r_frame_rate") or "30/1").split("/")
        m.setdefault("fps", float(_r[0]) / float(_r[1] or 1) if len(_r) == 2 and float(_r[1] or 0) else 30.0)
    m.setdefault("duration", 0.0)
OPT = {"s20_buddha": dict(z=1.2, top=True), "s27_phone": dict(reverse=True)}
MOVES = [("push", 1.0, 1.075), ("drift", 1.1, 1.1, -.028, .028), ("pull", 1.08, 1.0), ("drift", 1.1, 1.1, .028, -.028), ("push", 1.03, 1.1)]
BW, BH_ = 2560, 1440
def broll_piece(s, out, idx):
    n = s["f1"] - s["f0"]
    if Path(out).exists() and Path(out).stat().st_size > 1000: return out
    m = MAN[s["key"]]; need = n / FPS; uw = m.get("usable_window_s"); off = (uw[0] if uw else (0.3 if m["duration"] >= need + .8 else 0.0)); fr_ = m.get("fps", 30.0); opt = OPT.get(s["key"], {})
    conv = f"fps={FPS}" if abs(fr_ - 30) < .1 or fr_ > 45 else f"framerate=fps={FPS}:interp_start=0:interp_end=255:scene=100"
    vf = f"{conv},scale={BW}:{BH_}:force_original_aspect_ratio=increase:flags=lanczos,crop={BW}:{BH_},setsar=1,trim=duration={need + .2:.3f},setpts=PTS-STARTPTS"
    vf += ",reverse,setpts=PTS-STARTPTS" if opt.get("reverse") else ",tpad=stop_mode=clone:stop_duration=2"
    rd = subprocess.Popen([FF, "-v", "error", "-ss", f"{off}", "-i", m["file"], "-vf", vf, "-frames:v", str(n), "-fps_mode", "passthrough", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], stdout=subprocess.PIPE)
    wr = subprocess.Popen([FF, "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", "1920x1080", "-r", str(FPS), "-i", "-", *ENC, str(out)], stdin=subprocess.PIPE)
    mv = MOVES[idx % len(MOVES)]; zb = opt.get("z", 1.0); sx = m.get("subject_x", .5); k = 0; last = None
    while k < n:
        buf = rd.stdout.read(BW * BH_ * 3)
        if len(buf) == BW * BH_ * 3: last = np.frombuffer(buf, np.uint8).reshape(BH_, BW, 3)
        elif last is None: raise RuntimeError("no frames " + m["file"])
        u = k / max(n - 1, 1); e = u * u * (3 - 2 * u); z = (mv[1] + (mv[2] - mv[1]) * e) * zb; w = BW / z; h = BH_ / z
        cx = sx * .35 + .5 * .65 + (mv[3] + (mv[4] - mv[3]) * e if mv[0] == "drift" else 0)
        x0 = min(max(cx * BW - w / 2, 0), BW - w); y0 = 0.0 if opt.get("top") else (BH_ - h) / 2; sc = 1920 / w
        wr.stdin.write(cv2.warpAffine(last, np.array([[sc, 0, -x0 * sc], [0, sc, -y0 * sc]], np.float32), (1920, 1080), flags=cv2.INTER_LINEAR if sc < 1 else cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).tobytes()); k += 1
    wr.stdin.close(); wr.wait(); rd.kill(); return out
def mask_png():
    p = "mg/subject_mask.png"
    if os.path.exists(p): return p
    m = np.full((1080, 1920), 255, np.uint8)
    # static camera at zoom 1.08: tree haze and the two blue vases never belong to the cut-out
    for x0, y0, x1, y1 in ((250, 240, 455, 640), (455, 240, 525, 455), (640, 240, 700, 470), (1395, 280, 1660, 590), (1230, 280, 1275, 440), (320, 760, 472, 1040), (1468, 770, 1560, 1040)):
        m[y0:y1, x0:x1] = 0
    m = cv2.GaussianBlur(m, (0, 0), 7); cv2.imwrite(p, m); return p
def fx_piece(s):
    n = s["f1"] - s["f0"]; out = P / f"p{s['i']:03d}.mp4"
    if out.exists() and out.stat().st_size > 1000: return str(out)
    base = P / "base" / f"b{s['i']:03d}.mp4"
    if s["base"] == "talk": talk_piece(dict(s, z0=1.08, z1=1.08), str(base))
    else: broll_piece(s, str(base), s["i"])
    mg = f"mg/{s['id']}.mov"
    if not s["matte"]:
        subprocess.run([FF, "-v", "error", "-y", "-i", str(base), "-i", mg, "-filter_complex", "[0:v][1:v]overlay=0:0:format=auto:eof_action=pass,format=yuv420p[v]", "-map", "[v]", "-frames:v", str(n), *ENC, str(out)], check=True); return str(out)
    import matte_tools as MT
    SP_ = {x["id"]: x for x in json.load(open("mg/spec.json"))}[s["id"]]; k0 = max(0, round((SP_.get("at", 0.0) - .35) * FPS))
    al = MT.biref_alphas(str(base), n, k0, step=3, region=(340, 360, 1560, 1080))  # BiRefNet needs no exclusion zones; they sliced Luang Pi River's robe
    MT.composite(base, out, n, back=mg, silhouette=s["mgtype"] == "silhouette", alphas=al)
    return str(out)
if __name__ == "__main__":
    mode = sys.argv[1]
    if mode == "talk":
        with ThreadPoolExecutor(3) as ex: list(ex.map(lambda s: talk_piece(s, str(P / f"p{s['i']:03d}.mp4")), [s for s in shots if s["type"] == "talk"]))
        print("TALK2-DONE")
    elif mode == "broll":
        L = [s for s in shots if s["type"] == "broll"]
        with ThreadPoolExecutor(3) as ex: list(ex.map(lambda a: broll_piece(a[1], str(P / f"p{a[1]['i']:03d}.mp4"), a[0]), enumerate(L)))
        print("BROLL2-DONE")
    elif mode == "fx":
        for s in shots:
            if s["type"] == "fx": fx_piece(s); print(s["id"], flush=True)
        print("FX2-DONE")
    else:
        names = [P / f"p{s['i']:03d}.mp4" for s in shots]
        bad = []
        for s, q in zip(shots, names):
            r = subprocess.run(["/Users/aktorking/.local/bin/ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=nb_frames", "-of", "csv=p=0", str(q)], capture_output=True, text=True).stdout.strip().strip(",")
            if r != str(s["f1"] - s["f0"]): bad.append((s["i"], s["type"], s.get("id") or s.get("key"), s["f1"] - s["f0"], r))
        print("bad pieces:", bad)
        (P / "list.txt").write_text("".join(f"file '{q.name}'\n" for q in names))
        subprocess.run([FF, "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(P / "list.txt"), "-c", "copy", "body2_plain.mp4"], check=True); print("body2_plain ok")
