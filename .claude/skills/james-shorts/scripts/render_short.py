#!/usr/bin/env python3
"""Render one EPALE 9:16 short from a plan (camera + screen session) with ffmpeg + libass only.

    python3 render_short.py plan.json [--draft] [--only-chunks] [--final-only]   (--final-only reuses work/body.mp4)

Layout is the locked EPALE layout (References/03-LOCKED-LAYOUT.md): grey mesh wall, rounded cards with soft
shadows, states face / split_top / split_bottom / screen, captions on the wall, hook flare, 2.6 s end card.
Every encode goes through $DAN_VENC (libx264 default on the Mac, h264_nvenc on the RunPod worker).
Paths in the plan are relative to the plan file. The kit (fonts, mesh, end card, textures, sfx, music, rnnoise)
is plan["kit"], else $JAMES_KIT, else ./kit (unpacked from in/kit.tar.gz if that exists).
Writes plan["out"] (default out/video.mp4), out/thumb.jpg, out/qa.json and, when music is used,
out/video_no_music.mp4.
"""
import json
import math
import os
import shutil
import subprocess
import sys
import tarfile
import time
from pathlib import Path

W, H, FPS = 1080, 1920, 30
# ---- the locked layout (x, y, w, h, radius); camera scale/centre are for a 1920x1080 source ----
LAYOUT = {
    "face": {"spk": (60, 245, 960, 640, 40), "spk_s": 0.72, "spk_c": (1080, 445), "band": 1075},
    "split_top": {"stage": (60, 235, 960, 480, 36), "spk": (60, 945, 960, 540, 36), "spk_s": 0.55, "spk_c": (1080, 480), "band": 830},
    "split_bottom": {"spk": (60, 235, 960, 540, 36), "stage": (60, 1005, 960, 480, 36), "spk_s": 0.55, "spk_c": (1080, 480), "band": 890},
    "screen": {"stage": (60, 235, 960, 900, 40), "band": 1250},
    # house look (04-HOUSE-LOOK.md): James fills the frame by default; the card is only for a point graphic
    "full": {"spk": (0, 0, W, H, 0), "band": 1344},
    "card": {"spk": (80, 800, 920, 1010, 44), "band": 1344},
    "logo": {"band": 1344},   # house: 1.3 s full-screen logo beat when he names a tool (our tech B-roll)
}
sys.path.insert(0, str(Path(__file__).resolve().parent))
import house  # noqa: E402
INK, COBALT, NAVY = "0B0F1A", "1F5BFF", "060A18"
KEY_FONTS = ["Gloock", "Elsie Swash Caps Black", "Inter Tight Black"]  # family names inside the kit fonts
T0 = time.time()


def log(*a):
    print(f"[{time.time() - T0:6.1f}s]", *a, file=sys.stderr, flush=True)


def run(cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, text=True, **kw)
    if r.returncode:
        sys.stderr.write(" ".join(map(str, cmd))[:3000] + "\n" + r.stderr[-3000:])
        raise SystemExit(f"ffmpeg failed ({r.returncode})")
    return r


_NVENC = None


def nvenc_ok():
    """some GPU types / drivers refuse to open h264_nvenc ("Generic error in an external library"): test once with a
    1-frame encode and fall back to libx264 for the whole render instead of failing it"""
    global _NVENC
    if _NVENC is None:
        r = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-f", "lavfi", "-i", "color=black:s=256x256:d=0.1", "-frames:v", "1",
                            "-c:v", "h264_nvenc", "-f", "null", "-"], capture_output=True, text=True)
        _NVENC = r.returncode == 0
        if not _NVENC:
            log("h264_nvenc unavailable on this worker, encoding with libx264:", r.stderr.strip()[-200:])
    return _NVENC


def venc(kind):
    v = os.environ.get("DAN_VENC", "libx264")
    if v == "h264_nvenc" and not nvenc_ok():
        v = "libx264"
    if v == "h264_nvenc":
        if kind == "inter":
            return ["-c:v", "h264_nvenc", "-preset", "p4", "-rc", "vbr", "-cq", "15", "-b:v", "0", "-pix_fmt", "yuv420p"]
        return ["-c:v", "h264_nvenc", "-preset", "p5", "-tune", "hq", "-rc", "vbr", "-cq", "19", "-b:v", "0", "-spatial-aq", "1",
                "-temporal-aq", "1", "-profile:v", "high", "-level:v", "4.2", "-maxrate", "14M", "-bufsize", "28M", "-pix_fmt", "yuv420p", "-g", "60"]
    if kind == "inter":
        return ["-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p"]
    if kind == "draft":
        return ["-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p"]
    return ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-profile:v", "high", "-level:v", "4.2", "-maxrate", "14M",
            "-bufsize", "28M", "-pix_fmt", "yuv420p", "-g", "60", "-movflags", "+faststart"]


def probe(p):
    j = json.loads(run(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height:stream_tags=rotate:stream_side_data=rotation",
                        "-of", "json", str(p)]).stdout)
    v = next((s for s in j["streams"] if s["codec_type"] == "video"), {})
    rot = abs(int(float(v.get("tags", {}).get("rotate", 0) or next((d.get("rotation", 0) for d in v.get("side_data_list", [])), 0)))) % 180
    w, h = (v.get("height"), v.get("width")) if rot == 90 else (v.get("width"), v.get("height"))  # phone video: ffmpeg auto-rotates
    return {"w": w, "h": h, "dur": float(j["format"]["duration"]),
            "audio": any(s["codec_type"] == "audio" for s in j["streams"])}


def ease(expr_t, d):
    """smoothstep 0..1 over d seconds, as an ffmpeg expression in expr_t"""
    u = f"min(max(({expr_t})/{d},0),1)"
    return f"({u}*{u}*(3-2*{u}))"


# ---------------- masks (rounded corners, shadows) ----------------
def mask(cache, w, h, r):
    p = cache / f"mask_{w}x{h}_r{r}.png"
    if not p.exists():
        e = f"255*clip({r}+0.5-hypot(max(max({r}-X\\,X-({w}-1-{r}))\\,0)\\,max(max({r}-Y\\,Y-({h}-1-{r}))\\,0))\\,0\\,1)"
        run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=black:s={w}x{h}:d=0.04,format=gray", "-vf", f"geq=lum='{e}'", "-frames:v", "1", str(p)])
    return p


def shadow(cache, w, h, r, pad=70, sigma=22, alpha=0.38):
    p = cache / f"shadow_{w}x{h}_r{r}.png"
    if not p.exists():
        m = mask(cache, w, h, r)
        run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(m), "-f", "lavfi", "-i", f"color=black:s={w + 2 * pad}x{h + 2 * pad}:d=0.04",
             "-filter_complex", f"[0]pad={w + 2 * pad}:{h + 2 * pad}:{pad}:{pad}:black,gblur=sigma={sigma},lutyuv=y='val*{alpha}'[a];[1]format=rgba[c];[c][a]alphamerge",
             "-frames:v", "1", str(p)])
    return p


def tile(C, slug, hexc, s):
    """app-icon tile: the brand's real glyph (kit logos/, Simple Icons CC0) in white on its own colour, rounded.
    Near-black brands get the house stage tone lifted so the tile still reads on the ink stage."""
    p = C.cache / f"tile_{slug}_{s}.png"
    if not p.exists():
        r, g, b = (int(hexc[k:k + 2], 16) for k in (0, 2, 4))
        col = "2A2D33" if r + g + b < 90 else hexc
        m = mask(C.cache, s, s, int(s * 0.23))
        run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c=0x{col}:s={s}x{s}:d=0.04", "-i", str(C.kit / "logos" / f"{slug}.png"),
             "-i", str(m), "-filter_complex", f"[1:v]scale={int(s * 0.56)}:-1,format=rgba[g];[0:v]format=rgba[t];[t][g]overlay=(W-w)/2:(H-h)/2[tg];"
             f"[2:v]format=gray[m];[tg][m]alphamerge", "-frames:v", "1", str(p)])
    return p


# ---------------- chunk rendering ----------------
class Ctx:
    pass


def esc_txt(cache, text, name):
    p = cache / f"{name}.txt"
    p.write_text(text)
    return str(p).replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")


def ffpath(p):
    return str(p).replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'").replace(",", "\\,")


def cam_crop(C, card, s, c, punch):
    """camera crop rectangle for a card; s/c are for a 1920x1080 source, scaled to the real source."""
    x, y, w, h, r = card
    cw, ch = C.cam_dims["w"], C.cam_dims["h"]
    if cw / ch > 1.3 and s:  # landscape webcam: keep the measured framing
        k = cw / 1920.0
        sw, sh = w / (s * punch) * k, h / (s * punch) * k
        cx, cy = c[0] * k, c[1] * k
    else:  # portrait or square camera: cover the card, face high
        sc = max(w / cw, h / ch) * punch
        sw, sh = w / sc, h / sc
        cx, cy = cw / 2, ch * 0.42
    sw, sh = min(sw, cw), min(sh, ch)
    x0 = min(max(cx - sw / 2, 0), cw - sw)
    y0 = min(max(cy - sh / 2, 0), ch - sh)
    return int(sw) // 2 * 2, int(sh) // 2 * 2, int(x0), int(y0)


def build_chunk(C, i, sh, dst):
    st = LAYOUT[sh["state"]]
    d = sh["t1"] - sh["t0"]
    inputs, fl = [], []

    def inp(args):
        inputs.extend(args)
        return sum(1 for a in inputs if a == "-i") - 1

    if sh["state"] in ("full", "card", "logo"):  # house stage: ink with a soft vignette (only seen around the card)
        fl.append(f"color=c=0x{C.look['palette']['stage']}:s={W}x{H}:d={d:.3f}:r={FPS},vignette=angle=0.9,setsar=1,format=yuv420p[bg0]")
    if sh["state"] == "logo":  # logo beat: the brand tile rises 90 px into the centre over a soft glow of its colour
        b, S = sh["brand"], 360
        it = inp(["-loop", "1", "-framerate", str(FPS), "-t", f"{d:.3f}", "-i", str(tile(C, b["slug"], b["hex"], S))])
        ys = f"'{(H - S) // 2 - 120}+90*(1-{ease('t', 0.45)})'"
        fl.append(f"[{it}:v]format=rgba,split[tl][tg];[tg]scale={S * 3 // 2}:{S * 3 // 2},pad={S * 3}:{S * 3}:(ow-iw)/2:(oh-ih)/2:color=black@0,gblur=sigma=90,colorchannelmixer=aa=0.6[glow]")
        fl.append(f"[bg0][glow]overlay={(W - 3 * S) // 2}:{(H - 3 * S) // 2 - 120}:shortest=1[bg1];"
                  f"[tl]fade=t=in:st=0:d=0.25:alpha=1[tla];[bg1][tla]overlay={(W - S) // 2}:{ys}:shortest=1[bg2]")
        fl.append("[bg2]format=yuv420p[out]")
        run(["ffmpeg", "-nostdin", "-v", "error", "-y", *inputs, "-filter_complex", ";".join(fl), "-map", "[out]", "-frames:v",
             str(round(d * FPS)), "-r", str(FPS), *venc("inter"), "-an", str(dst)])
        return
    if sh["state"] not in ("full", "card"):
        mesh_t = sh["t0"] % max(1.0, C.mesh_dur - d - 0.1)
        ib = inp(["-ss", f"{mesh_t:.3f}", "-t", f"{d:.3f}", "-i", str(C.kit / "mesh_v.mp4")])
        fl.append(f"[{ib}:v]fps={FPS},scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1,format=yuv420p[bg0]")
    cur = "bg0"
    layers = []  # (label, x, y, w, h, r)

    # speaker card
    if "spk" in st:
        x, y, w, h, r = st["spk"]
        punch = sh.get("punch", 1.0)
        cw, chh, cx, cy = cam_crop(C, st["spk"], st.get("spk_s"), st.get("spk_c"), 1.0 if sh.get("hook_zoom") else punch)
        ic = inp(["-ss", f"{sh['src'] :.3f}", "-t", f"{d:.3f}", "-i", str(C.cam_pic)])
        gr = f"{C.grade}," if C.grade else ""
        if sh.get("hook_zoom"):
            z = f"(1.2-0.2*{ease('in/' + str(FPS), 1.05)})"
            fl.append(f"[{ic}:v]fps={FPS},crop={cw}:{chh}:{cx}:{cy},{gr}scale={w * 2}:{h * 2},zoompan=z='{z}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s={w}x{h}:fps={FPS},format=rgba[spk]")
        else:
            fl.append(f"[{ic}:v]fps={FPS},crop={cw}:{chh}:{cx}:{cy},{gr}scale={w}:{h}:flags=lanczos,format=rgba[spk]")
        layers.append(("spk", x, y, w, h, r))

    # screen stage
    if "stage" in st:
        x, y, w, h, r = st["stage"]
        foc = sh.get("focus") or {}
        z = float(sh.get("zoom", 1.0))
        it = inp(["-loop", "1", "-t", f"{d:.3f}", "-i", str(C.kit / "textures" / "plaster_dark.jpg")])
        fl.append(f"[{it}:v]scale={max(w, h)}:{max(w, h)}:force_original_aspect_ratio=increase,crop={w}:{h},"
                  f"colorchannelmixer=rr=.42:gg=.55:bb=.95,eq=brightness=-0.06:contrast=1.08,fps={FPS},format=rgba[stg0]")
        isr = inp(["-ss", f"{max(0.0, sh['src'] - C.lag):.3f}", "-t", f"{d:.3f}", "-i", str(C.scr)])
        sw, shh = C.scr_info["w"], C.scr_info["h"]
        fx, fy = foc.get("x", sw / 2), foc.get("y", shh / 2)
        px_, py_ = sh.get("prev_focus", (fx, fy))
        phone = C.screen_kind == "phone"
        if phone:
            pw = 410 if h <= 500 else 560
            ph = h
            dev_left = sh.get("phone_side", "left") == "left"
            pxs = 40 if dev_left else w - 40 - pw
            k = pw * z / sw  # scale of the phone frame
            vw, vh = int(sw * k) // 2 * 2, int(shh * k) // 2 * 2
            # active row framed at 45% of the panel height every step
            ax = lambda f: min(max(f * k - pw / 2, 0), vw - pw)
            ay = lambda f: min(max(f * k - ph * 0.45, 0), max(0, vh - ph))
            X = f"({ax(px_):.1f}+({ax(fx) - ax(px_):.1f})*{ease('t', 0.3)})"
            Y = f"({ay(py_):.1f}+({ay(fy) - ay(py_):.1f})*{ease('t', 0.3)})"
            fl.append(f"[{isr}:v]fps={FPS},scale={vw}:{vh}:flags=lanczos,pad=max(iw\\,{pw}):max(ih\\,{ph}):0:0:black,crop={pw}:{ph}:'{X}':'{Y}',format=rgba[scr]")
            pm = mask(C.cache, pw, ph, 30)
            ipm = inp(["-loop", "1", "-t", f"{d:.3f}", "-i", str(pm)])
            fl.append(f"[{ipm}:v]fps={FPS},format=gray[scrm];[scr][scrm]alphamerge[scra]")
            fl.append(f"[stg0][scra]overlay={pxs}:0[stg1]")
            stg = "stg1"
            word = (sh.get("word") or "").upper()
            if word:
                side_w = w - pw - 80
                fs = int(min(118, (h - 70) / (0.64 * max(1, len(word))), side_w * 0.62))
                tf = esc_txt(C.cache, word, f"w{i}")
                ff = ffpath(C.fonts / "InterTight-Black.ttf")
                fl.append(f"color=black@0:s={h}x{int(fs * 1.45)}:d={d:.3f}:r={FPS},format=rgba,drawtext=fontfile='{ff}':textfile='{tf}':fontsize={fs}:"
                          f"fontcolor=0xE8ECF2:x=(w-tw)/2:y=(h-th)/2:shadowcolor=black@0.55:shadowx=6:shadowy=6,transpose=2[wd]")
                cx_word = (pxs + pw + w) / 2 if dev_left else pxs / 2
                fl.append(f"[{stg}][wd]overlay={cx_word:.0f}-overlay_w/2:(main_h-overlay_h)/2[stg2]")
                stg = "stg2"
        else:  # desktop: a crop of the screen around the focus fills the stage
            k = w * z / sw
            vw, vh = int(sw * k) // 2 * 2, int(shh * k) // 2 * 2
            ax = lambda f: min(max(f * k - w / 2, 0), max(0, vw - w))
            ay = lambda f: min(max(f * k - h / 2, 0), max(0, vh - h))
            X = f"({ax(px_):.1f}+({ax(fx) - ax(px_):.1f})*{ease('t', 0.3)})"
            Y = f"({ay(py_):.1f}+({ay(fy) - ay(py_):.1f})*{ease('t', 0.3)})"
            fl.append(f"[{isr}:v]fps={FPS},scale={vw}:{vh}:flags=lanczos,pad=max(iw\\,{w}):max(ih\\,{h}):(ow-iw)/2:(oh-ih)/2:black,crop={w}:{h}:'{X}':'{Y}',format=rgba[stg2]")
            stg = "stg2"
        fl.append(f"[{stg}]null[stage]")
        layers.append(("stage", x, y, w, h, r))

    for lab, x, y, w, h, r in layers:
        if not r:  # full frame: no card, no shadow
            fl.append(f"[{cur}][{lab}]overlay=0:0:shortest=1[{lab}o]")
            cur = f"{lab}o"
            continue
        pad = 70
        # card beat: the card rises 70 px into place over 0.4 s (eased), shadow with it
        ye = (lambda o: f"'{y + o}+70*(1-{ease('t', 0.4)})'") if sh["state"] == "card" else (lambda o: y + o)
        ish = inp(["-loop", "1", "-t", f"{d:.3f}", "-i", str(shadow(C.cache, w, h, r, pad))])
        im = inp(["-loop", "1", "-t", f"{d:.3f}", "-i", str(mask(C.cache, w, h, r))])
        fl.append(f"[{im}:v]fps={FPS},format=gray[{lab}m];[{lab}][{lab}m]alphamerge[{lab}a]")
        fl.append(f"[{cur}][{ish}:v]overlay={x - pad}:{ye(18 - pad)}:shortest=1[{lab}s]")
        fl.append(f"[{lab}s][{lab}a]overlay={x}:{ye(0)}:shortest=1[{lab}o]")
        cur = f"{lab}o"
    tx = sh.get("tx", "cut")
    if tx == "flash":
        fl.append(f"[{cur}]fade=t=in:st=0:d={4 / FPS:.3f}:color=white[o]")
    elif tx == "invert":
        fl.append(f"[{cur}]negate=enable='lt(t,{2.5 / FPS:.3f})'[o]")
    else:
        fl.append(f"[{cur}]null[o]")
    fl.append("[o]format=yuv420p[out]")
    run(["ffmpeg", "-nostdin", "-v", "error", "-y", *inputs, "-filter_complex", ";".join(fl), "-map", "[out]", "-frames:v", str(round(d * FPS)),
         "-r", str(FPS), *venc("inter"), "-an", str(dst)])


# ---------------- captions (ASS) ----------------
def ass_time(t):
    t = max(0, t)
    return f"{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}"


def ass_color(hexrgb, a="00"):
    r, g, b = hexrgb[0:2], hexrgb[2:4], hexrgb[4:6]
    return f"&H{a}{b}{g}{r}&"


def write_ass(C, path):
    small, key = 64, 118
    head = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,Inter Tight,{small},{ass_color(INK)},{ass_color(INK)},{ass_color(INK, 'FF')},{ass_color(NAVY, '60')},1,0,0,0,100,100,-1.3,0,1,0,0,5,60,60,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    ev = []
    for gi, g in enumerate(C.plan.get("captions", [])):
        t0, t1 = g["t0"], g["t1"]
        state = C.state_at(t0)
        y = LAYOUT[state]["band"]
        words = g["words"]
        ki = next((k for k, w in enumerate(words) if w.get("key")), len(words) - 1)
        pre, kw, post = words[:ki], words[ki], words[ki + 1:]
        font = KEY_FONTS[gi % 3]
        bold = 0
        ksize = int(key * (0.92 if font == "Inter Tight Black" else 1.0))
        txt = kw["text"]
        if font == "Inter Tight Black":
            txt = txt.upper()
        n_letters = max(1, len(txt))
        ksize = int(min(ksize, 900 / (0.58 * n_letters)))

        def small_run(ws):
            out = []
            for w in ws:
                dt = int(max(0, (w["t"] - 0.05 - t0) * 1000))
                out.append(f"{{\\alpha&HFF&\\t({dt},{dt + 70},\\alpha&H00&)}}{w['text']}")
            return " ".join(out)

        dk = int(max(0, (kw["t"] - 0.05 - t0) * 1000))
        fx = gi % 3
        if fx == 0:    # pop: 118% -> 100% with blur resolve
            kin = f"\\alpha&HFF&\\fscx118\\fscy{int(130 * 1.18)}\\blur8\\t({dk},{dk + 60},\\alpha&H00&)\\t({dk},{dk + 200},\\fscx100\\fscy130\\blur0)"
        elif fx == 1:  # tracking settle
            kin = f"\\alpha&HFF&\\fsp28\\blur4\\t({dk},{dk + 60},\\alpha&H00&)\\t({dk},{dk + 230},\\fsp-1\\blur0)"
        else:          # rise
            kin = f"\\alpha&HFF&\\blur6\\t({dk},{dk + 90},\\alpha&H00&\\blur0)"
        lines = []
        if pre:
            lines.append(small_run(pre))
        lines.append(f"{{\\fn{font}\\b{bold}\\fs{ksize}\\fscy130\\c{ass_color(COBALT)}\\3c{ass_color(COBALT)}\\4c{ass_color(NAVY)}\\4a&H00&\\xshad6\\yshad7\\bord0{kin}}}{txt}{{\\r}}")
        if post:
            lines.append(small_run(post))
        # centre the block on the band: approximate line heights
        hgt = small * 1.25 * (bool(pre) + bool(post)) + ksize * 1.3 * 1.1
        ev.append(f"Dialogue: 1,{ass_time(t0)},{ass_time(t1)},Cap,,0,0,0,,{{\\an8\\pos({W // 2},{int(y - hgt / 2)})}}" + "\\N".join(lines))
    path.write_text(head + "\n".join(ev) + "\n")


def write_house_ass(C, path):
    """house captions (studio only): 1-3 words, Inter Tight bone on the lower third, the key word in the display
    serif in the accent colour, each group resolving from a soft blur. Point graphics (both styles): a small setup
    line over one big payoff word that tilts up into place (\frx) over an accent extrude, the 3D feel."""
    L, P = C.look, C.look["palette"]
    disp, text, cap = L["fonts"]["display"]["family"], L["fonts"]["text"]["family"], L["captions"]
    ink = ass_color(P["ink"], "70")
    halo = ass_color(P["ink"], "90")  # soft dark halo (outline + blur) so bone text reads on a white shirt or wall
    head = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,{text},{cap['size']},{ass_color(P['bone'])},{ass_color(P['bone'])},{halo},{ink},0,0,0,0,100,100,-0.5,0,1,5,0,5,60,60,0,1
Style: Set,{text},46,{ass_color(P['bone'], '30')},{ass_color(P['bone'])},{halo},{ink},0,0,0,0,100,100,1.5,0,1,4,0,5,60,60,0,1
Style: Pay,{disp},200,{ass_color(P['bone'])},{ass_color(P['bone'])},{ink},{ink},0,0,0,0,100,100,-2,0,1,0,0,5,60,60,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    ev = []
    gr = C.graphics
    in_g = lambda a, b: any(a < g["t1"] and b > g["t0"] for g in gr + C.beats)
    in_b = lambda a, b: False   # captions stay on over B-roll (his voice carries it)
    # hook title (Dan-style opener): the piece title in the top band, letters resolve, a cobalt rule under it
    hk = L.get("hook", {})
    title = (C.plan.get("hook_text") or C.plan.get("title") or "").strip()
    if hk.get("on") and title:
        words = title.split()
        lines, cur = [], ""
        for w in words:   # two lines at most, ~18 characters each
            if cur and len(cur) + 1 + len(w) > 16 and len(lines) < 1:
                lines.append(cur); cur = w
            else:
                cur = f"{cur} {w}".strip()
        lines.append(cur)
        size = hk.get("size", 84) if max(len(x) for x in lines) <= 16 else int(hk.get("size", 84) * 16 / max(len(x) for x in lines))
        t0, t1 = hk.get("t0", 0.15), min(hk.get("t1", 2.9), C.total - 0.5)
        y0 = hk.get("y", 330)
        for li, ln in enumerate(lines):
            accent = li == len(lines) - 1
            letters = "".join(f"{{\\alpha&HFF&\\blur8\\t({(li * 12 + k) * 22},{(li * 12 + k) * 22 + 200},\\alpha&H00&\\blur0)}}{ch}"
                              for k, ch in enumerate(ln))
            font = ((L["fonts"].get("key") or {}).get("families") or [disp])[0]
            ev.append(f"Dialogue: 4,{ass_time(t0)},{ass_time(t1)},Cap,,0,0,0,,{{\\pos({W // 2},{y0 + li * int(size * 1.12)})\\fn{font}"
                      f"\\fs{size}\\c{ass_color(P['accent'] if accent else P['bone'])}\\fad(0,220)}}{letters}")
        ry = y0 + len(lines) * int(size * 1.12) - int(size * 0.35)
        ev.append(f"Dialogue: 4,{ass_time(t0 + 0.35)},{ass_time(t1)},Cap,,0,0,0,,{{\\p1\\pos({W // 2 - 70},{ry})\\c{ass_color(P['accent'])}"
                  f"\\bord0\\fscx0\\t(0,420,\\fscx100)\\fad(0,220)}}m 0 0 l 140 0 140 6 0 6{{\\p0}}")

    def cascade(txt, step=28):  # letters arrive one after another, minimal and alive
        return "".join(f"{{\\alpha&HFF&\\t({k * step},{k * step + 120},\\alpha&H00&)}}{ch}" for k, ch in enumerate(txt))
    for b in C.brands:
        name = b["title"].replace("Google ", "") if b["slug"].startswith("google") and b["slug"] != "google" else b["title"]
        if b.get("beat"):
            y = (H - 360) // 2 - 120 + 360 + 110
            ev.append(f"Dialogue: 3,{ass_time(b['t0'])},{ass_time(min(b['t0'] + C.look['callouts']['beat_s'], C.total - 0.5))},Set,,0,0,0,,"
                      f"{{\\pos({W // 2},{y})\\fs64\\fsp14\\t(0,500,\\fsp2)\\fad(0,150)}}" + cascade(name.upper(), 40))
        else:
            y = C.look["callouts"]["y"] + 112 + 40
            ev.append(f"Dialogue: 3,{ass_time(b['t0'] + 0.1)},{ass_time(b['t1'])},Set,,0,0,0,,{{\\pos(476,{y})\\fs38\\fad(0,200)}}" + cascade(name.upper()))
    if True:   # running captions in both styles (handheld used to get none; Dan's Shorts always carry them)
        groups = []
        for g in C.plan.get("captions", []):
            ws = g["words"]
            for k in range(0, len(ws), cap["words_max"]):
                part = ws[k:k + cap["words_max"]]
                nxt = ws[k + cap["words_max"]]["t"] if k + cap["words_max"] < len(ws) else g["t1"]
                groups.append((max(g["t0"], part[0]["t"] - 0.05), nxt, part))
        # the key word rotates through his three display faces (Gloock, Elsie Swash Caps, Inter Tight Black)
        keyf = (L["fonts"].get("key") or {}).get("families") or [disp]
        for gi, (t0, t1, ws) in enumerate(groups):
            if t1 - t0 < 0.05 or in_g(t0, t1) or in_b(t0, t1):
                continue
            ki = next((k for k, w in enumerate(ws) if w.get("key")), None)
            out = []
            for k, w in enumerate(ws):
                dt = int(max(0, (w["t"] - 0.05 - t0) * 1000))
                tag = f"\\alpha&HFF&\\t({dt},{dt + 90},\\alpha&H00&)"
                if k == ki and len(w["text"]) > 2:
                    tag += f"\\fn{keyf[gi % len(keyf)]}\\fs{cap['key_size']}\\c{ass_color(P['accent'])}"
                out.append(f"{{{tag}}}{w['text']}{{\\r}}")
            ev.append(f"Dialogue: 1,{ass_time(t0)},{ass_time(t1)},Cap,,0,0,0,,{{\\pos({W // 2},{int(H * cap['y'])})"
                      f"\\blur9\\fscx104\\fscy104\\t(0,200,\\blur4\\fscx100\\fscy100)}}" + " ".join(out))
    for g in gr:
        t0, t1 = g["t0"], g["t1"]
        pay = g["payoff"].upper() if len(g["payoff"]) <= 4 else g["payoff"].capitalize()
        card = C.style == "studio"
        py = 470 if card else int(H * 0.74)
        fs = int(min(230 if card else 150, 900 / (0.56 * max(1, len(pay)))))
        # over the full frame (handheld) the payoff keeps a soft dark halo and skips the extrude: minimal
        end_blur = 0 if card else 4
        halo_tag = "" if card else f"\\bord6\\3c{ass_color(P['ink'])}\\3a&H90&"
        enter = f"\\alpha&HFF&\\frx55\\fscx114\\fscy114\\blur10\\t(60,480,0.6,\\alpha&H00&\\frx0\\fscx100\\fscy100\\blur{end_blur})"
        fade = "\\fad(0,180)"
        if card:
            ev.append(f"Dialogue: 2,{ass_time(t0)},{ass_time(t1)},Pay,,0,0,0,,{{\\pos({W // 2 + 6},{py + 9}){fade}\\fs{fs}\\c{ass_color(P['accent'])}\\blur2{enter}}}{pay}")
        ev.append(f"Dialogue: 3,{ass_time(t0)},{ass_time(t1)},Pay,,0,0,0,,{{\\pos({W // 2},{py}){fade}\\fs{fs}{halo_tag}{enter}}}{pay}")
        if g.get("setup"):
            sy = py - int(fs * 0.62) - 40
            ev.append(f"Dialogue: 3,{ass_time(t0)},{ass_time(t1)},Set,,0,0,0,,{{\\pos({W // 2},{sy}){fade}\\blur3\\alpha&HFF&\\t(0,260,\\alpha&H00&)}}{g['setup'].upper()}")
    path.write_text(head + "\n".join(ev) + "\n")


# ---------------- audio ----------------
def build_audio(C, work):
    segs = C.plan["segments"]
    ins, parts = [], []
    for k, s in enumerate(segs):
        ins += ["-ss", f"{s['in']:.3f}", "-t", f"{s['out'] - s['in']:.3f}", "-i", str(C.cam)]
        parts.append(f"[{k}:a]aformat=sample_rates=48000:channel_layouts=mono,afade=t=in:d=0.012,afade=t=out:st={s['out'] - s['in'] - 0.015:.3f}:d=0.015[s{k}]")
    rn = ffpath(C.kit / "models" / "rnnoise-bd.rnnn")
    pre = C.plan.get("voice_pregain_db", 14)
    chain = (f"highpass=f=100,lowpass=f=9500,volume={pre}dB,arnndn=m='{rn}':mix=0.92,highpass=f=90,"
             "agate=threshold=0.012:ratio=2.5:attack=12:release=220:range=0.25,acompressor=threshold=-24dB:ratio=3.5:attack=6:release=140:makeup=6dB,"
             "equalizer=f=220:t=q:w=1.1:g=-2.5,equalizer=f=3200:t=q:w=1.2:g=3.5,equalizer=f=7000:t=q:w=1.5:g=1.5")
    fc = ";".join(parts) + ";" + "".join(f"[s{k}]" for k in range(len(segs))) + f"concat=n={len(segs)}:v=0:a=1,{chain}[v]"
    voice = work / "voice.wav"
    run(["ffmpeg", "-nostdin", "-v", "error", "-y", *ins, "-filter_complex", fc, "-map", "[v]", "-ar", "48000", "-ac", "1", str(voice)])

    total = C.total
    sfx = C.plan.get("sfx", [])
    ins = ["-i", str(voice)]
    fl = ["[0:a]aformat=sample_rates=48000:channel_layouts=stereo,apad=whole_dur=" + f"{total:.3f}[vo]"]
    mix = ["[vo]"]
    for k, s in enumerate(sfx):
        f = C.kit / "sfx" / s["file"]
        if not f.exists():
            log("missing sfx", f)
            continue
        ins += ["-i", str(f)]
        n = len(ins) // 2 - 1
        ss = float(s.get("ss", 0))
        dur = f",atrim={ss}:{ss + s['dur']},asetpts=PTS-STARTPTS" if s.get("dur") else (f",atrim=start={ss},asetpts=PTS-STARTPTS" if ss else "")
        fl.append(f"[{n}:a]aformat=sample_rates=48000:channel_layouts=stereo{dur},volume={s.get('db', -24)}dB,adelay={int(s['t'] * 1000)}:all=1[x{k}]")
        mix.append(f"[x{k}]")
    fl.append("".join(mix) + f"amix=inputs={len(mix)}:normalize=0:duration=first[pre]")
    pre_mix = work / "mix_nomusic.wav"
    run(["ffmpeg", "-nostdin", "-v", "error", "-y", *ins, "-filter_complex", ";".join(fl), "-map", "[pre]", "-t", f"{total:.3f}", str(pre_mix)])
    outs = {"no_music": loudnorm(pre_mix, work / "final_nomusic.wav")}
    mu = C.plan.get("music")
    if mu:
        f = C.kit / "music" / mu["file"]
        run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(pre_mix), "-stream_loop", "-1", "-i", str(f), "-filter_complex",
             f"[1:a]aformat=sample_rates=48000:channel_layouts=stereo,volume={mu.get('db', -20)}dB,atrim=0:{total:.3f},afade=t=out:st={total - 1.5:.3f}:d=1.5[m];"
             f"[0:a]asplit[a][sc];[m][sc]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=300[md];[a][md]amix=inputs=2:normalize=0:duration=first[o]",
             "-map", "[o]", "-t", f"{total:.3f}", str(work / "mix_music.wav")])
        outs["music"] = loudnorm(work / "mix_music.wav", work / "final_music.wav")
    return outs


def loudnorm(src, dst, I=-14, TP=-1.5):
    r = subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-nostats", "-i", str(src), "-af", f"loudnorm=I={I}:TP={TP}:LRA=11:print_format=json", "-f", "null", "-"],
                       capture_output=True, text=True)
    js = r.stderr[r.stderr.rfind("{"): r.stderr.rfind("}") + 1]
    m = json.loads(js)
    run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(src), "-af",
         f"loudnorm=I={I}:TP={TP}:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:"
         f"measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true,aresample=48000",
         "-c:a", "pcm_s16le", str(dst)])
    return dst


def measure(p):
    r = subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-nostats", "-i", str(p), "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    tail = r[r.rfind("Summary:"):]
    get = lambda k: float(tail.split(k)[1].split()[0]) if k in tail else None
    return {"lufs": get("I:"), "true_peak_db": get("Peak:")}


# ---------------- main ----------------
def main():
    args = sys.argv[1:]
    if not args:
        sys.exit(__doc__)
    plan_path = Path(args[0]).resolve()
    base = plan_path.parent
    plan = json.loads(plan_path.read_text())
    C = Ctx()
    C.plan = plan
    rel = lambda p: (base / p) if p and not os.path.isabs(p) else Path(p) if p else None
    kit = plan.get("kit") or os.environ.get("JAMES_KIT") or "kit"
    C.kit = rel(kit)
    if not C.kit.exists() and (base / "in" / "kit.tar.gz").exists():
        with tarfile.open(base / "in" / "kit.tar.gz") as t:
            t.extractall(C.kit)
    C.fonts = C.kit / "fonts"
    C.cam = rel(plan["camera"])
    # house look (default). plan["look"] = "locked" keeps the old cobalt-wall cards for old plans.
    C.house = plan.get("look", "house") != "locked"
    C.look = {**house.HOUSE, **plan.get("house", {})}
    C.cam_pic = rel(plan["camera"] if C.house else (plan.get("camera_graded") or plan["camera"]))
    C.scr = rel(plan.get("screen")) if plan.get("screen") else None
    C.lag = float(plan.get("lag_s", 0))
    C.screen_kind = plan.get("screen_kind", "desktop")
    if not C.cam.exists():
        sys.exit(f"camera missing: {C.cam}")
    C.cam_dims = probe(C.cam_pic)
    C.style, C.grade = "studio", None
    if C.house:
        seg0 = plan["segments"][0]
        det = house.detect(C.cam, seg0["in"], plan["segments"][-1]["out"] - seg0["in"])
        C.style = plan.get("style") if plan.get("style") in ("studio", "handheld") else det["style"]
        # the house grade measured here wins; a plan's own grade string (computed at planning time) only with grade_lock
        C.grade = None if plan.get("grade") == "off" else (plan.get("grade") if plan.get("grade_lock") else det["grade"])
        log("house look:", C.style, f"(detected {det['style']}, moving {det['moving_share']}, luma {det['luma']})", "grade:", C.grade)
    C.scr_info = probe(C.scr) if C.scr else None
    C.mesh_dur = probe(C.kit / "mesh_v.mp4")["dur"]
    work = base / "work"
    C.cache = work / "_cache"
    C.cache.mkdir(parents=True, exist_ok=True)
    out = rel(plan.get("out", "out/video.mp4"))
    out.parent.mkdir(parents=True, exist_ok=True)

    # output timeline from segments (jump cuts)
    segs = plan["segments"]
    acc, segmap = 0.0, []
    for s in segs:
        segmap.append((acc, acc + s["out"] - s["in"], s["in"]))
        acc += s["out"] - s["in"]
    C.total = acc
    src_of = lambda t: next((a + (t - o0)) for o0, o1, a in segmap if o0 - 1e-6 <= t < o1 + 1e-6)
    shots = sorted(plan["shots"], key=lambda s: s["t0"])
    C.graphics, C.brands, C.beats = [], [], []
    if C.house:
        # face shots fill the frame; a point graphic turns its stretch into the card beat (studio) or a lower
        # third over the full frame (handheld: numbers only, no card switching)
        C.graphics = plan.get("graphics")
        if C.graphics is None:
            C.graphics = house.pick_graphics(plan.get("captions", []), C.total, numbers_only=C.style == "handheld")
        # tools / platforms he names: a logo chip on the word, and once per piece a 1.3 s logo beat (tech B-roll)
        C.brands = plan.get("brands")
        if C.brands is None:
            C.brands = house.find_brands(plan.get("captions", []), C.total, C.kit / "logos", busy=C.graphics)
        bs = C.look["callouts"]["beat_s"]
        C.beats = [{"t0": b["t0"], "t1": round(min(b["t0"] + bs, C.total - 0.5), 2), **b} for b in C.brands if b.get("beat")]
        cut_ts = [t for g in C.graphics + C.beats for t in (g["t0"], g["t1"])]
        out_shots = []
        for sh in shots:
            if sh["state"] != "face":
                out_shots.append(sh)
                continue
            cuts = sorted({sh["t0"], sh["t1"], *[t for t in cut_ts if sh["t0"] < t < sh["t1"]]})
            for k, (a, b) in enumerate(zip(cuts, cuts[1:])):
                inside = lambda gs: next((g for g in gs if g["t0"] <= a + 1e-3 and b <= g["t1"] + 1e-3), None)
                beat = inside(C.beats)
                in_g = C.style == "studio" and inside(C.graphics)
                c = dict(sh, t0=a, t1=b, state="logo" if beat else "card" if in_g else "full")
                if beat:
                    c["brand"] = beat
                if k:
                    c.pop("hook_zoom", None)
                out_shots.append(c)
        shots = out_shots
    C.state_at = lambda t: next((s["state"] for s in shots if s["t0"] - 1e-6 <= t < s["t1"]), shots[-1]["state"])

    # split shots at segment boundaries so each chunk reads one continuous source span
    chunks = []
    prev_focus = None
    for sh in shots:
        cuts = sorted({sh["t0"], sh["t1"], *[o0 for o0, _, _ in segmap if sh["t0"] < o0 < sh["t1"]]})
        for k, (a, b) in enumerate(zip(cuts, cuts[1:])):
            if b - a < 0.5 / FPS:
                continue
            c = dict(sh, t0=a, t1=b, src=src_of(a))
            if k:
                c["tx"] = "cut"
                c.pop("hook_zoom", None)
            cam_only = ("face", "full", "card", "logo")
            if c["state"] not in cam_only and not C.scr:
                c["state"] = "full" if C.house else "face"
            if c["state"] not in cam_only:
                ss = c["src"] - C.lag
                if ss < 0 or ss + (b - a) > C.scr_info["dur"] + 0.05:
                    log(f"shot at {a:.2f}s needs screen time {ss:.2f}s outside the recording: face instead")
                    c["state"] = "full" if C.house else "face"
            f = c.get("focus")
            if c["state"] not in cam_only and f:
                c["prev_focus"] = (prev_focus or (f["x"], f["y"])) if k == 0 and sh.get("ease_from_prev", True) else (f["x"], f["y"])
                prev_focus = (f["x"], f["y"])
            chunks.append(c)
    # frame-exact chunk lengths
    fr = [round(c["t1"] * FPS) - round(c["t0"] * FPS) for c in chunks]
    log(f"{len(chunks)} chunks, {C.total:.2f}s + end card")

    files = []
    reuse = "--final-only" in args and (work / "body.mp4").exists()
    for i, c in enumerate(chunks):
        if reuse:
            break
        c["t1"] = c["t0"] + fr[i] / FPS
        if fr[i] <= 0:
            continue
        dst = work / f"chunk_{i:03d}.mp4"
        build_chunk(C, i, c, dst)
        files.append(dst)
    log("chunks done")
    if "--only-chunks" in args:
        return
    if not reuse:
        lst = work / "chunks.txt"
        lst.write_text("".join(f"file '{f.name}'\n" for f in files))
        run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(work / "body.mp4")])
    else:
        files = sorted(work.glob("chunk_*.mp4"))

    ass = work / "captions.ass"
    (write_house_ass if C.house else write_ass)(C, ass)
    audio = build_audio(C, work)
    log("audio done")

    end = C.kit / "end_v.mp4"
    has_end = plan.get("end_card", True) and end.exists()
    end_d = probe(end)["dur"] if has_end else 0
    flare = C.kit / "textures" / "flare.png"
    mode = "draft" if "--draft" in args else "final"
    # 1. body: captions + hook flare (one input or two, no concat in the graph: that combination stalled ffmpeg)
    ins = ["-i", str(work / "body.mp4")]
    fl, cur = [], "0:v"
    # Storyblocks B-roll (plan["broll"] = [{path, t0, t1, ss?}] in output time), Dan-style: full frame over his voice,
    # the camera's grade on it, never over a point graphic or logo beat, at most house broll.max_share of the piece
    busy, used = C.graphics + C.beats, 0.0
    for k, b in enumerate(plan.get("broll") or []):
        f = rel(b.get("path"))
        t0, t1 = float(b["t0"]), min(float(b["t1"]), C.total - 0.4)
        if not C.house or not f or not f.exists() or t1 - t0 < 0.8 or any(t0 < g["t1"] and t1 > g["t0"] for g in busy) \
                or used + (t1 - t0) > C.look.get("broll", {}).get("max_share", 0.25) * C.total:
            log("broll skipped", b)
            continue
        used += t1 - t0
        n = sum(1 for a in ins if a == "-i")
        ins += ["-ss", f"{float(b.get('ss', 0)):.3f}", "-t", f"{t1 - t0:.3f}", "-i", str(f)]
        gt = f",{C.grade}" if C.grade else ""
        fl.append(f"[{n}:v]fps={FPS},scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1{gt},format=yuva420p,"
                  f"fade=t=in:st=0:d=0.12:alpha=1,fade=t=out:st={t1 - t0 - 0.12:.3f}:d=0.12:alpha=1,"
                  f"setpts=PTS-STARTPTS+{t0:.3f}/TB[br{k}];[{cur}][br{k}]overlay=0:0:eof_action=pass[bo{k}]")
        cur = f"bo{k}"
    # logo chips (under the captions): the tile rises 26 px and fades in on the word, fades out with the line,
    # centred on the safe column (x 476), below the top 288 px of platform UI
    cy = C.look["callouts"]["y"] if C.house else 0
    for k, b in enumerate(c for c in getattr(C, "brands", []) if not c.get("beat")):
        n = sum(1 for a in ins if a == "-i")
        d, t0 = b["t1"] - b["t0"], b["t0"]
        ins += ["-loop", "1", "-framerate", str(FPS), "-t", f"{d:.3f}", "-i", str(tile(C, b["slug"], b["hex"], 112))]
        fl.append(f"[{n}:v]format=rgba,fade=t=in:st=0:d=0.25:alpha=1,fade=t=out:st={d - 0.22:.3f}:d=0.22:alpha=1,"
                  f"setpts=PTS-STARTPTS+{t0:.3f}/TB[ch{k}];[{cur}][ch{k}]overlay=x={476 - 56}:"
                  f"y='{cy}+26*(1-{ease('t-' + f'{t0:.3f}', 0.35)})':eof_action=pass[co{k}]")
        cur = f"co{k}"
    fl.append(f"[{cur}]subtitles='{ffpath(ass)}':fontsdir='{ffpath(C.fonts)}'[cap]")
    cur = "cap"
    if plan.get("hook", {}).get("flare", not C.house) and flare.exists():
        nf = sum(1 for a in ins if a == "-i")
        ins += ["-loop", "1", "-framerate", str(FPS), "-t", "1.3", "-i", str(flare)]
        # flare sweeps the top band left to right, peaks near 1 s, never over the face
        fl.append(f"[{nf}:v]format=rgba,colorchannelmixer=aa=0.85[fl];[{cur}][fl]overlay=x='-1920*0.46+1920*0.48*min(t/0.96\\,1)+1920*0.22*max(t-0.96\\,0)/0.3':y=-40:eof_action=pass[cf]")
        cur = "cf"
    fl.append(f"[{cur}]format=yuv420p,setsar=1[v]")
    run(["ffmpeg", "-nostdin", "-v", "error", "-y", *ins, "-filter_complex", ";".join(fl), "-map", "[v]", *venc(mode), "-r", str(FPS),
         "-frames:v", str(round(C.total * FPS)), str(work / "body_cap.mp4")])
    parts = [work / "body_cap.mp4"]
    # 2. end card, encoded with the same settings so the two join without re-encoding
    if has_end and C.house:
        # house end card: minimal and animated. The wordmark resolves letter by letter, one contact line, and the
        # partner logos (lifted from the EPALE end screen) rise in under them, on the same ink stage
        E, P = C.look["end"], C.look["palette"]
        ea = work / "end.ass"
        head = (f"[Script Info]\nScriptType: v4.00+\nPlayResX: {W}\nPlayResY: {H}\nWrapStyle: 2\nScaledBorderAndShadow: yes\n\n"
                "[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, "
                "Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n"
                f"Style: T,{C.look['fonts']['display']['family']},190,{ass_color(P['bone'])},{ass_color(P['bone'])},{ass_color(P['ink'])},{ass_color(P['ink'])},0,0,0,0,100,100,-1,0,1,0,0,5,0,0,0,1\n"
                f"Style: L,{C.look['fonts']['text']['family']},40,{ass_color(P['bone'], '40')},{ass_color(P['bone'])},{ass_color(P['ink'])},{ass_color(P['ink'])},0,0,0,0,100,100,3,0,1,0,0,5,0,0,0,1\n\n"
                "[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n")
        word = "".join(f"{{\\alpha&HFF&\\blur12\\t({k * 70},{k * 70 + 320},\\alpha&H00&\\blur0)}}{ch}" for k, ch in enumerate(E["title"]))
        ea.write_text(head + "\n".join([
            f"Dialogue: 1,0:00:00.00,{ass_time(end_d)},T,,0,0,0,,{{\\pos({W // 2},760)\\fscx104\\fscy104\\t(0,900,\\fscx100\\fscy100)}}{word}",
            f"Dialogue: 1,0:00:00.00,{ass_time(end_d)},L,,0,0,0,,{{\\pos({W // 2},{900})\\alpha&HFF&\\fsp12\\t(500,900,\\alpha&H00&\\fsp3)}}{E['line']}",
            f"Dialogue: 1,0:00:00.00,{ass_time(end_d)},L,,0,0,0,,{{\\p1\\pos({W // 2 - 60},{835})\\c{ass_color(P['accent'])}\\alpha&HFF&\\t(350,700,\\alpha&H00&)}}m 0 0 l 120 0 120 2 0 2{{\\p0}}",
        ]) + "\n")
        # partner logo strip, cut from the old end screen (x 220-860, y 950-1090 at 1080x1920)
        strip = C.cache / "end_strip.png"
        # the logos are light on a dark gradient: their brightness becomes the alpha of a bone-white strip
        run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-ss", "1.5", "-i", str(end), "-f", "lavfi", "-i", f"color=c=0x{P['bone']}:s=640x140:d=0.04",
             "-filter_complex", "[0:v]scale=1080:1920,crop=640:140:220:950,format=gray,lutyuv=y='clip((val-95)*2.6,0,255)'[a];"
             "[1:v]format=rgba[c];[c][a]alphamerge", "-frames:v", "1", str(strip)])
        run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c=0x{P['stage']}:s={W}x{H}:d={end_d:.3f}:r={FPS}",
             "-loop", "1", "-framerate", str(FPS), "-t", f"{end_d:.3f}", "-i", str(strip), "-filter_complex",
             f"[0:v]vignette=angle=0.9[bg];[1:v]format=rgba,fade=t=in:st=0.9:d=0.4:alpha=1[s];"
             f"[bg][s]overlay=220:'1010+30*(1-{ease('t-0.9', 0.45)})':shortest=1,subtitles='{ffpath(ea)}':fontsdir='{ffpath(C.fonts)}',"
             f"fade=t=out:st={end_d - 0.25:.3f}:d=0.25,setsar=1,format=yuv420p",
             *venc(mode), "-r", str(FPS), "-frames:v", str(round(end_d * FPS)), "-an", str(work / "end.mp4")])
        parts.append(work / "end.mp4")
    elif has_end:
        run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(end), "-vf", f"fps={FPS},scale={W}:{H},setsar=1,format=yuv420p",
             *venc(mode), "-r", str(FPS), "-an", str(work / "end.mp4")])
        parts.append(work / "end.mp4")
    (work / "final_parts.txt").write_text("".join(f"file '{p.name}'\n" for p in parts))
    run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(work / "final_parts.txt"), "-c", "copy", str(work / "picture.mp4")])
    total = C.total + end_d
    # 3. one mux per sound version
    for name, wav in audio.items():
        dst = out.with_name(out.stem + "_no_music.mp4") if (name == "no_music" and "music" in audio) else out
        run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(work / "picture.mp4"), "-i", str(wav), "-map", "0:v", "-map", "1:a",
             "-c:v", "copy", "-af", f"apad=whole_dur={total:.3f}", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-t", f"{total:.3f}",
             "-movflags", "+faststart", str(dst)])
        log("wrote", dst)
    final = out
    thumb = out.parent / "thumb.jpg"
    run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-ss", str(plan.get("thumb_at", 1.5)), "-i", str(final), "-frames:v", "1", "-q:v", "2", str(thumb)])
    pi = probe(final)
    loud = measure(final)
    qa = {"duration_s": round(pi["dur"], 3), "planned_s": round(total, 3), "width": pi["w"], "height": pi["h"], **loud,
          "chunks": len(files), "captions": len(plan.get("captions", [])), "encoder": "libx264" if os.environ.get("DAN_VENC") == "h264_nvenc" and not nvenc_ok() else os.environ.get("DAN_VENC", "libx264"),
          "render_seconds": round(time.time() - T0, 1)}
    checks = {"size": pi["w"] == W and pi["h"] == H, "duration": abs(pi["dur"] - total) < 0.25,
              "loudness": loud["lufs"] is not None and abs(loud["lufs"] + 14) <= 1.0,
              "true_peak": loud["true_peak_db"] is not None and loud["true_peak_db"] <= -0.9}
    qa["checks"] = checks
    qa["pass"] = all(checks.values())
    (out.parent / "qa.json").write_text(json.dumps(qa, indent=2))
    log("qa", json.dumps(qa))


if __name__ == "__main__":
    main()
