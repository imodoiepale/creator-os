"""build.py n1 [stage ...] : monk Q&A Short from the two-camera interview (CLV2-2110 clean audio + ireA2223 picture).
Stages: pic (camera / B-roll / graphic pieces -> base.mp4), caps (monk subtitles + hook + top words .ass), mix (voice + music + SFX + outro hits),
asm (final 1080x1920 30 fps, level 4.2 / 14M, outro appended). Default: all.
Framing (spec 3, night monk Shorts): one fixed scale per camera per Short, face centred on x 540 and re-centred per shot;
CLV = wide (face ~0.27 of the width, eyes ~0.44 down), ire = close (face ~0.33, ~0.37 down). No zooms, no punch-ins."""
import importlib.util, json, os, subprocess, sys, numpy as np
ROOT = os.path.dirname(os.path.abspath(__file__)); os.chdir(ROOT); sys.path.insert(0, ROOT)
import mq
sys.path.insert(0, "/Users/aktorking/Downloads/danmejia-engine/tools/cinematic"); from sfx_tame import tame
FF = "ffmpeg"; FPS = 30; SR = 48000
BOOK = "/Users/aktorking/Downloads/danmejia-engine/edits/book-doc"
OUTRO = BOOK + "/gfx/out/v_outro_{}.mp4"; OF = 120
MUSIC_DIR = "/Users/aktorking/Documents/DAN FREE MIND HUB/DAN SOUNDTRAX/"
SFXP = {os.path.basename(p): p for p in json.load(open("/Users/aktorking/Downloads/danmejia-engine/tools/cinematic/sfx_paths.json")).values()}
TAGS = ["-pix_fmt", "yuv420p", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"]
# Expand-mind: ONE locked iPhone 4K HLG camera. Each speaker is a fixed 9:16 crop of the tone-mapped 4K frame (whole and seated,
# 846x1504 px, bottom at y 2110 = the floor in front of them), centred on his body; "wide" is the whole 16:9 frame in the rounded card.
CAM = dict(dan=dict(cx=1480, w=846, h=1504, top=606), lp=dict(cx=2296, w=846, h=1504, top=606),       # whole and seated
           danw=dict(cx=1480, w=1216, h=2160, top=0), lpw=dict(cx=2296, w=1216, h=2160, top=0))            # full height: the stupa sky above him (openers)
TONE = "zscale=t=linear:npl=600,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=mobius:param=0.3:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p,hue=h=8:s=0.88,eq=gamma=0.98"
FLARE = json.load(open("work/flare_fit.json"))       # the iPhone sun-ghost dot on Luang Pi Peem's sleeve, a straight-line drift
def deflare(t):
    x = FLARE["x"][0] + FLARE["x"][1] * t; y = FLARE["y"][0] + FLARE["y"][1] * t
    return f"delogo=x={int(x) - 28}:y={int(y) - 28}:w=56:h=56"
GRADE = "eq=contrast=1.04:saturation=1.06,unsharp=5:5:0.45:5:5:0"
# MIRROR=1 (Dan 2026-12-01: "brighten and mirror them so they look like a totally new episode"): footage only (camera, card,
# B-roll, cut-outs) is flipped left-right and lifted (gamma 1.2); captions, giant words, explainer graphics and the outro read normally.
MIR = os.environ.get("MIRROR") == "1"
FLIP = ",hflip" if MIR else ""
if MIR: GRADE = "eq=contrast=1.04:saturation=1.06,eq=gamma=1.2:brightness=0.03:saturation=1.07,unsharp=5:5:0.45:5:5:0"


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode: raise SystemExit(" ".join(map(str, cmd[:6])) + " ...\n" + r.stderr[-1500:])
    return r


def load(N):
    spec = importlib.util.spec_from_file_location("plan", f"{N}/plan.py"); P = importlib.util.module_from_spec(spec); spec.loader.exec_module(P)
    return P


def shots(P, end):
    out = []
    for i, (t0, kind, a) in enumerate(P.SHOTS):
        t1 = P.SHOTS[i + 1][0] if i + 1 < len(P.SHOTS) else end
        f0, f1 = round(t0 * FPS), round(t1 * FPS)
        if f1 - f0 < 12: raise SystemExit(f"shot under 12 frames at {t0}")
        # Dan 2026-11-23: every picture gets the screen time it deserves - no flash B-roll, no blink graphics
        if kind == "broll" and f1 - f0 < 75: raise SystemExit(f"B-roll at {t0} is only {(f1 - f0) / FPS:.2f}s (min 2.5 s)")
        if kind in ("gfx", "gfxo") and not a.get("plain") and f1 - f0 < 120: raise SystemExit(f"graphic at {t0} is only {(f1 - f0) / FPS:.2f}s (min 4 s)")
        out.append((f0, f1, kind, a))
    return out


def subs_of(S, f0, f1):
    t0, t1 = f0 / FPS, f1 / FPS; subs = []; base = 0.0
    for a, b in S:
        d = b - a; x0, x1 = max(t0, base), min(t1, base + d)
        if x1 - x0 > 1e-6: subs.append((a + x0 - base, round(x0 * FPS), round(x1 * FPS)))
        base += d
    return subs


def cam_piece(N, S, cam, f0, f1, o):
    """frames [f0, f1) of the cut from the raw, split on the spans: tone-mapped, sun-ghost removed, fixed crop of `cam`
    (dan / lp), or the whole frame inside the rounded card (wide)"""
    parts = []
    for k, (ss, g0, g1) in enumerate(subs_of(S, f0, f1)):
        nf = g1 - g0; p = f"{o}.{k}.mp4"; base = f"fps=30,{TONE},{deflare(ss + nf / FPS / 2)}"
        if cam == "wide":
            q = f"{o}.{k}_w.mp4"
            run([FF, "-v", "error", "-y", "-ss", f"{ss:.4f}", "-i", mq.RAW, "-an", "-vf", f"{base},scale=1920:1080:flags=lanczos,setsar=1{FLIP},tpad=stop_mode=clone:stop_duration=1,trim=end_frame={nf},format=yuv420p",
                 "-frames:v", str(nf), "-r", "30", "-c:v", "libx264", "-preset", "fast", "-crf", "12"] + TAGS + [q])
            card_sq(q, nf, p); os.remove(q)
        else:
            c_ = CAM[cam]
            run([FF, "-v", "error", "-y", "-ss", f"{ss:.4f}", "-i", mq.RAW, "-an", "-vf",
                 f"{base},crop={c_['w']}:{c_['h']}:{c_['cx'] - c_['w'] // 2}:{c_['top']},scale=1080:1920:flags=lanczos,{GRADE}{FLIP},setsar=1,tpad=stop_mode=clone:stop_duration=1,trim=end_frame={nf},format=yuv420p",
                 "-frames:v", str(nf), "-r", "30", "-c:v", "libx264", "-preset", "fast", "-crf", "14"] + TAGS + [p])
        parts.append(p)
    return parts, (cam,)


def card_sq(f, nf, o):
    """the two-shot in a rounded SQUARE card (1036 x 998, radius 48, Dan's Luang Pi River card) over the same frame blurred and darkened;
    held still - no push - so jump cuts inside a two-shot never zoom, cut and zoom again (Dan 2026-11-30). Crop centred between the monks."""
    from PIL import Image, ImageDraw
    mk = "work_card_sq_mask.png"
    if not os.path.exists(mk):
        im = Image.new("L", (1036, 998), 0); ImageDraw.Draw(im).rounded_rectangle((0, 0, 1035, 997), radius=48, fill=255); im.save(mk)
    run([FF, "-v", "error", "-y", "-i", f, "-loop", "1", "-i", mk, "-an", "-filter_complex",
         f"[0:v]fps=30,scale=1920:1080:flags=lanczos,setsar=1,{GRADE},split[a][b];[a]scale=-2:1920,crop=1080:1920,boxblur=40:3,eq=brightness=-0.25:saturation=0.8[bg];"
         f"[b]crop=1122:1080:{SQ_X0}:0,scale=1036:998:flags=lanczos,format=yuva420p[fg0];[1:v]format=gray,scale=1036:998[m];[fg0][m]alphamerge[fg];"
         f"[bg][fg]overlay=22:412:shortest=1,tpad=stop_mode=clone:stop_duration=2,trim=end_frame={nf},setsar=1,format=yuv420p[v]", "-map", "[v]",
         "-frames:v", str(nf), "-r", "30", "-c:v", "libx264", "-preset", "fast", "-crf", "15"] + TAGS + [o])
    return [o]


SQ_X0 = 381   # 1920-wide frame: monks' faces at x 730 / 1155, card crop 1122 wide centred on 942
if MIR: SQ_X0 = 1920 - 381 - 1122   # mirrored frame: the same two-shot crop, centred on 978


def card_piece(a, nf, o, fr):
    """whole 16:9 clip in a rounded card (1037 wide, radius 48) over its own blurred, darkened frame; slow 4 % push inside the card"""
    from PIL import Image, ImageDraw
    mk = "work_card_mask.png"
    if not os.path.exists(mk):
        im = Image.new("L", (1036, 582), 0); ImageDraw.Draw(im).rounded_rectangle((0, 0, 1035, 581), radius=48, fill=255); im.save(mk)
    d = nf / FPS; z = f"(1.0+0.04*(0.5-0.5*cos(PI*min(t/{max(d, .5):.3f}\\,1))))"
    run([FF, "-v", "error", "-y", "-ss", f"{a.get('ss', 0):.3f}", "-i", a["f"], "-loop", "1", "-i", mk, "-an", "-filter_complex",
         f"[0:v]{fr},scale=1920:1080:flags=lanczos,setsar=1,{'null' if a.get('nograde') else GRADE}{FLIP},split[a][b];[a]scale=-2:1920,crop=1080:1920,boxblur=40:3,eq=brightness=-0.25:saturation=0.8[bg];"
         f"[b]scale=w='trunc(1036*{z}/2)*2':h=-2:eval=frame:flags=bicubic,crop=1036:582,format=yuva420p[fg0];[1:v]format=gray,scale=1036:582[m];[fg0][m]alphamerge[fg];"
         f"[bg][fg]overlay=22:620:shortest=1,tpad=stop_mode=clone:stop_duration=2,trim=end_frame={nf},setsar=1,format=yuv420p[v]", "-map", "[v]",
         "-frames:v", str(nf), "-r", "30", "-c:v", "libx264", "-preset", "fast", "-crf", "15"] + TAGS + [o])
    return [o]


def broll_center(f, ss, d):
    """horizontal centre of the main face over the shot (YuNet on 6 frames) as a fraction of the width; None if no face"""
    import cv2
    det = cv2.FaceDetectorYN.create("/Users/aktorking/.ai-video-editor/models/yunet.onnx", "", (640, 360), 0.65)
    xs = []
    for k in range(6):
        t = ss + d * (k + .5) / 6
        r = subprocess.run([FF, "-v", "error", "-ss", f"{t:.3f}", "-i", f, "-frames:v", "1", "-vf", "scale=640:-2", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], capture_output=True).stdout
        if not r: continue
        h = len(r) // (640 * 3); img = np.frombuffer(r[:640 * 3 * h], np.uint8).reshape(h, 640, 3)
        det.setInputSize((640, h)); _, fc = det.detect(img)
        if fc is not None and len(fc):
            b = max(fc, key=lambda q: q[2] * q[3])
            if b[2] * b[3] > 640 * h * .002: xs.append((b[0] + b[2] / 2) / 640)
    return float(np.median(xs)) if len(xs) >= 2 else None


def broll_piece(a, nf, o):
    """full-frame 9:16 crop of a B-roll clip, subject at sx, slow 5 % push; 24/25/50 fps -> 30 by frame-rate conversion"""
    f = a["f"]; d = nf / FPS
    a = dict(a)
    dur = float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).stdout.strip())
    if a.get("ss", 0) + d > dur - .12:       # never run off the end of a clip (that froze the last frames)
        a["ss"] = max(0.0, dur - d - .15); print(f"  {os.path.basename(f)}: start moved to {a['ss']:.2f}s so it never freezes")
    if not a.get("card") and not a.get("sx_fixed"):
        c = broll_center(f, a.get("ss", 0), d)
        if c is not None: a["sx"] = c
    r = run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=r_frame_rate", "-of", "csv=p=0", f]).stdout.strip().split(",")[0].split("/")
    fps = float(r[0]) / float(r[1] if len(r) > 1 else 1); fr = "fps=30" if fps > 45 or abs(fps - 30) < .5 else "framerate=fps=30"
    if a.get("card"): return card_piece(a, nf, o, fr)
    z = f"(1.0+0.05*(0.5-0.5*cos(PI*min(t/{max(d, .5):.3f}\\,1))))"; sx = a.get("sx", .5)
    # a["low"] (0-1): soft darkening of the lower part so the subtitle reads on a bright clip (Dan 2026-11-30: no boxes, just legible)
    low = f",geq=lum='lum(X\\,Y)*(1-{a['low']:.2f}*clip((Y-1150)/450\\,0\\,1))':cb='cb(X\\,Y)':cr='cr(X\\,Y)'" if a.get("low") else ""
    run([FF, "-v", "error", "-y", "-ss", f"{a.get('ss', 0):.3f}", "-i", f, "-an", "-vf",
         f"{fr},scale=-2:1920:flags=lanczos,setsar=1,scale=w=-2:h='trunc(1920*{z}/2)*2':eval=frame:flags=bicubic,"
         f"crop=1080:1920:x='max(0\\,min(iw-1080\\,iw*{sx:.3f}-540))':y='(ih-1920)/2',{GRADE}{FLIP},setsar=1,format=yuv420p{low},"
         f"tpad=stop_mode=clone:stop_duration=2,trim=end_frame={nf},format=yuv420p",
         "-frames:v", str(nf), "-r", "30", "-c:v", "libx264", "-preset", "fast", "-crf", "15"] + TAGS + [o])
    return [o]


def gfx_piece(a, nf, o):
    run([FF, "-v", "error", "-y", "-i", a["f"], "-an", "-vf", f"fps=30,scale=1080:1920,setsar=1,tpad=stop_mode=clone:stop_duration=2,trim=end_frame={nf},format=yuv420p",
         "-frames:v", str(nf), "-r", "30", "-c:v", "libx264", "-preset", "fast", "-crf", "15"] + TAGS + [o])
    return [o]


def gfxo_piece(N, S, a, f0, f1, o):
    """an alpha explainer (gfx/scenes.py .mov) over the live shot of Dan, pushed back: darkened, cooled and blurred (he keeps talking behind it)"""
    parts, _ = cam_piece(N, S, a.get("cam", "lp"), f0, f1, o + "_cam")
    lst = o + "_cam.txt"; open(lst, "w").write("".join(f"file '{os.path.abspath(p)}'\n" for p in parts))
    run([FF, "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", o + "_cam.mp4"])
    nf = f1 - f0
    run([FF, "-v", "error", "-y", "-i", o + "_cam.mp4", "-i", a["f"], "-filter_complex",
         (f"[0:v]setsar=1[bg];" if a.get("plain") else f"[0:v]gblur=sigma=26,eq=brightness=-0.20:saturation=0.55,colorbalance=bs=.06:bm=.04,setsar=1[bg];")+
         f"[1:v]fps=30,format=rgba,tpad=stop_mode=clone:stop_duration=2[fg];[bg][fg]overlay=0:0:format=auto,trim=end_frame={nf},format=yuv420p[v]",
         "-map", "[v]", "-frames:v", str(nf), "-r", "30", "-c:v", "libx264", "-preset", "fast", "-crf", "15"] + TAGS + [o + ".mp4"])
    for p in parts + [o + "_cam.mp4", lst]: os.remove(p)
    return [o + ".mp4"]


def pic(N, P):
    S = mq.spans(N); end = sum(b - a for a, b in S); NF = round(end * FPS); w = f"{N}/work"; os.makedirs(w, exist_ok=True)
    files = []; log = []
    for k, (f0, f1, kind, a) in enumerate(shots(P, end)):
        o = f"{w}/s{k:02d}"
        if kind in CAM or kind == "wide": fs, info = cam_piece(N, S, kind, f0, f1, o); log.append((k, kind, f0 / FPS, f1 / FPS))
        elif kind == "gfxo": fs = gfxo_piece(N, S, a, f0, f1, o); log.append((k, kind, f0 / FPS, f1 / FPS, os.path.basename(a["f"])))
        elif kind == "broll": fs = broll_piece(a, f1 - f0, o + ".mp4"); log.append((k, kind, f0 / FPS, f1 / FPS, os.path.basename(a["f"])))
        else: fs = gfx_piece(a, f1 - f0, o + ".mp4"); log.append((k, kind, f0 / FPS, f1 / FPS, os.path.basename(a["f"])))
        files += fs
    open(f"{w}/list.txt", "w").write("".join(f"file '{os.path.abspath(f)}'\n" for f in files))
    run([FF, "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", f"{w}/list.txt", "-c", "copy", f"{w}/base.mp4"])
    got = int(run(["ffprobe", "-v", "error", "-count_packets", "-select_streams", "v:0", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", f"{w}/base.mp4"]).stdout.strip().strip(",").split(",")[0])
    for r in log: print("  shot", r)
    print(f"pic: base {got}/{NF} frames", "OK" if got == NF else "MISMATCH"); assert got == NF


# ------------------------------------------------------------------ captions (monk style) + hook + top words
def tass(t): t = max(t, 0); return f"{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}"
SAFE = 690


def wrap(txt, font, size):
    from PIL import ImageFont
    F = ImageFont.truetype(font, size); ws = txt.split(); lines = [""]
    for x in ws:
        c = (lines[-1] + " " + x).strip()
        if F.getlength(c) <= SAFE: lines[-1] = c
        else: lines.append(x)
    if len(lines) == 2:     # two lines: always the most balanced split (no lone word hanging on line 2)
        allw = ws; best = None
        for i in range(1, len(allw)):
            a, b = " ".join(allw[:i]), " ".join(allw[i:])
            if F.getlength(a) <= SAFE and F.getlength(b) <= SAFE:
                sc = abs(F.getlength(a) - F.getlength(b))
                if best is None or sc < best[0]: best = (sc, a, b)
        if best: lines = [best[1], best[2]]
    return lines


def fresh(N):
    """2026-11-23: voice.npy / words_out.json are made by work/voices.py from spans.json; a re-cut without them desyncs voice and picture"""
    for f in ("voice.npy", "words_out.json"):
        if os.path.getmtime(f"{N}/{f}") < os.path.getmtime(f"{N}/spans.json"): raise SystemExit(f"{N}/{f} is older than spans.json: run work/voices.py {N}")


CS = 64           # monk caption size (Dan 2026-11-29 set: 56 read too small on a full-body seated frame)
NOTE_Y = 1470     # bottom of a correction note (P.NOTES), just above a one-line subtitle, below the square card
def caps(N, P):
    """v5 monk captions (Dan 2026-11-28, all videos): Public Sans italic, pure white, *starred* words yellow; no outline, a separate soft
    blurred shadow; phrases by meaning (P.PHRASES); every word fades in with a soft blur on its OWN spoken onset; the line breathes
    (2 % slow scale) and blurs out when there is room before the next one; never two phrases at once; never over a graphic (HIDE)."""
    fresh(N)
    W = json.load(open(f"{N}/words_out.json")); end = sum(b - a for a, b in mq.spans(N))
    i = 0; units = []
    for ph in P.PHRASES:
        hidden = ph.startswith("#"); toks = ph.lstrip("#").split(); shown = []
        for t in toks:
            if t.startswith("[") and t.endswith("]"):                      # display-only word (a fix), timed with the next real word,
                body_ = t[1:-1]                                              # or [word@seconds] at its own measured time
                if "@" in body_:
                    w_, tt = body_.rsplit("@", 1); shown.append(dict(w=w_.replace("_", " "), y=False, s=float(tt), e=float(tt) + .4)); continue
                shown.append(dict(w=body_.replace("_", " "), y=False, fix=True)); continue
            skip = t.startswith("{") and t.endswith("}"); t_ = t.strip("{}"); yel = t_.startswith("*") and t_.rstrip(".,?!").endswith("*")
            raw_ = t_.replace("*", "")
            if i >= len(W) or mq.n_(W[i]["w"]) != mq.n_(raw_): raise SystemExit(f"phrase {ph!r}: '{raw_}' vs word {i} {W[i]['w'] if i < len(W) else 'END'}")
            if not skip: shown.append(dict(w=raw_.replace("_", " "), y=yel, s=W[i]["s"], e=W[i]["e"]))
            i += 1
        for k_, x in enumerate(shown):                                       # fixes take the time of their neighbour
            if x.get("fix"):
                nb = next((y for y in shown[k_ + 1:] if "s" in y), None) or next((y for y in reversed(shown[:k_]) if "s" in y), None)
                x["s"], x["e"] = nb["s"], nb["e"]
        if not shown: continue
        units.append(dict(words=shown, text=" ".join(x["w"] for x in shown), s=shown[0]["s"], e=shown[-1]["e"], hidden=hidden))
    if i != len(W): raise SystemExit(f"phrases cover {i} of {len(W)} words; next: {[w['w'] for w in W[i:i + 6]]}")
    hide = list(P.HIDE); font = "fonts/PublicSans-Italic.otf"; ev = []
    from PIL import ImageFont
    F = ImageFont.truetype(font, CS)
    shown_units = [u for u in units if not u["hidden"]]
    for k, u in enumerate(shown_units):
        s = u["s"] - .03; nxt = shown_units[k + 1]["s"] - .03 if k + 1 < len(shown_units) else end + 1
        ui = units.index(u)                                               # a hidden line (giant word) right after: leave as it starts
        if ui + 1 < len(units) and units[ui + 1]["hidden"]: nxt = min(nxt, units[ui + 1]["s"] + .08)
        e = min(u["e"] + .75, nxt - .04, end - .05); e = max(e, min(u["e"] + .10, nxt - .04))
        e = min(e, nxt - .04)
        for h0, h1 in hide:
            if s < h0 < e: e = h0 - .02
            if h0 - .02 <= s < h1: s = h1 + .02
        if e - s < .2: continue
        D = int(round((e - s) * 1000)); out_ = (nxt - e) > .15 and D > 600
        lines = wrap(u["text"], font, CS); breaks = set(); acc = 0
        if len(lines) > 2: raise SystemExit(f"caption phrase needs {len(lines)} lines at {CS}px, split it: {u['text']!r}")
        for ln in lines[:-1]: acc += len(ln.split()); breaks.add(acc)
        txt = []; sh = []
        for j, x in enumerate(u["words"]):
            tw = 0                                                     # whole phrase at once (Dan 2026-11-30)
            col = "\\1c&H0000E3FF&" if x["y"] else "\\1c&H00FFFFFF&"
            sep = "\\N" if j in breaks else (" " if j else "")
            txt.append(f"{sep}{{\\alpha&HFF&{col}\\blur6\\t({tw},{tw + 190},\\alpha&H00&\\blur0)}}{x['w']}")
            sh.append(f"{sep}{{\\alpha&HFF&\\t({tw},{tw + 190},\\alpha&H70&)}}{x['w']}")
        breathe = f"\\t(0,{D},\\fscx102\\fscy102)"
        outx = f"\\t({D - 230},{D},\\alpha&HFF&\\blur9)" if out_ else ""
        ev.append(f"Dialogue: 1,{tass(s)},{tass(e)},S,,0,0,0,,{{\\an2\\pos(540,{1920 - 292 + 6})\\bord0\\shad0\\blur11\\1c&H000000&{breathe}{outx}}}" + "".join(sh))
        ev.append(f"Dialogue: 2,{tass(s)},{tass(e)},C,,0,0,0,,{{\\an2\\pos(540,{1920 - 292})\\bord0\\shad0{breathe}{outx}}}" + "".join(txt))
    for t0, t1, txt in getattr(P, "NOTES", []):
        D = int(round((t1 - t0) * 1000))
        ev.append(f"Dialogue: 3,{tass(t0)},{tass(t1)},S,,0,0,0,,{{\\an2\\pos(540,{NOTE_Y + 6})\\fs84\\b1\\bord0\\shad0\\blur11\\1c&H000000&\\alpha&H70&\\fad(180,220)}}{txt}")
        ev.append(f"Dialogue: 4,{tass(t0)},{tass(t1)},C,,0,0,0,,{{\\an2\\pos(540,{NOTE_Y})\\fs84\\b1\\bord0\\shad0\\1c&H0000E3FF&\\fad(180,220)\\t(0,{D},\\fscx103\\fscy103)}}{txt}")
    hdr = ("[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\nWrapStyle: 2\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\n"
           "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n"
           f"Style: C,Public Sans,{CS},&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,-1,0,0,100,100,0,0,1,0,0,2,192,192,292,1\n"
           f"Style: S,Public Sans,{CS},&H00000000,&H00000000,&H00000000,&H00000000,0,-1,0,0,100,100,0,0,1,0,0,2,192,192,286,1\n\n"
           "[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n")
    open(f"{N}/work/caps.ass", "w").write(hdr + "\n".join(ev) + "\n")
    json.dump(units, open(f"{N}/work/units.json", "w"), indent=0)
    print(f"caps: {len(shown_units)} caption phrases shown, {sum(u['hidden'] for u in units)} hidden, {len(W)} words covered")


# ------------------------------------------------------------------ sound
def dec(path, ss=0.0, dur=None):
    cmd = [FF, "-v", "error", "-ss", f"{ss:.3f}"] + (["-t", f"{dur:.3f}"] if dur else []) + ["-i", path, "-map", "0:a:0", "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"]
    return np.frombuffer(run(cmd).stdout if False else subprocess.run(cmd, capture_output=True).stdout, np.float32).reshape(-1, 2).copy()


def lufs(x):
    p = "/tmp/claude-501/_l.f32"; x.astype(np.float32).tofile(p)
    j = subprocess.run([FF, "-hide_banner", "-nostats", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", p, "-af", "loudnorm=print_format=json", "-f", "null", "-"], capture_output=True, text=True).stderr
    return float(json.loads(j[j.rfind("{"):j.rfind("}") + 1])["input_i"])


def outro_sfx(k):
    import ast
    src = open(BOOK + "/gfx/v_outro.py").read()
    node = [n for n in ast.parse(src).body if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") == "OUTRO_SFX"][0]
    return ast.literal_eval(node.value)[k]


RISER_PEAK = 1.86   # s from the start of swoosh-riser-reverb to its peak


def level_voice(v, win=.45, lo=-7.0, hi=9.0):
    """ride the cut voice to one loudness: 50 ms RMS over voiced frames, a centred ~0.45 s average per moment of speech, gain = median - local
    (clamped), held through pauses and smoothed 0.25 s so nothing pumps. Lines that drop away (a far speaker, a tired phrase end) come back up."""
    k = int(.05 * SR); n = len(v) // k
    r = 20 * np.log10(np.sqrt((v[:n * k].reshape(n, k) ** 2).mean(1)) + 1e-9)
    on = r > max(np.percentile(r, 85) - 24, -55)
    if on.sum() < 10: return v
    w = max(1, int(win / .05)); num = np.convolve(np.where(on, 10 ** (r / 10), 0), np.ones(w), "same"); den = np.convolve(on.astype(float), np.ones(w), "same")
    loc = np.where(den > 0, 10 * np.log10(np.maximum(num, 1e-12) / np.maximum(den, 1e-9)), np.nan)
    tgt = np.nanmedian(loc[on]); g = np.clip(tgt - loc, lo, hi)
    idx = np.where(on)[0]; g = np.interp(np.arange(n), idx, g[idx])      # pauses hold the neighbouring speech's gain
    sm = max(1, int(.25 / .05)); g = np.convolve(np.pad(g, sm, mode="edge"), np.ones(sm) / sm, "same")[sm:-sm]
    G = 10 ** (np.interp(np.arange(len(v)), np.arange(n) * k + k / 2, g) / 20)
    return (v * G).astype(np.float32)


def mix(N, P):
    fresh(N); S = mq.spans(N); v1 = np.load(f"{N}/voice.npy"); body = len(v1); tail = int(OF / FPS * SR)
    qj = json.load(open(f"{N}/work/q.json")) if os.path.exists(f"{N}/work/q.json") and getattr(P, "Q", None) else None
    qs = int(round(qj["frames"] / FPS * SR)) if qj else 0           # question pre-roll: the voice starts after it
    L = qs + body + tail
    # voice: the CLV mic is already clean - only a 70 Hz high-pass and a gentle 2:1 glue, nothing else
    p = f"{N}/work/v.f32"; v1.astype(np.float32).tofile(p)
    v = np.frombuffer(subprocess.run([FF, "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", p, "-af",
                                      "highpass=f=70,acompressor=threshold=-20dB:ratio=2:attack=12:release=180:makeup=1", "-f", "f32le", "-ac", "1", "-"],
                                     capture_output=True).stdout, np.float32)[:body]
    v = np.concatenate([v, np.zeros(body - len(v), np.float32)])
    v = level_voice(v)                                               # every line at the same loudness, start to end (Dan 2026-11-30)
    n0 = int(.02 * SR); v[:n0] *= np.linspace(0, 1, n0)              # never a click on the first sample
    V = np.stack([v, v], 1)
    vl = lufs(V)
    # music: one DAN SOUNDTRAX track from frame 0 through the outro, ~7.5 dB under the voice, 0.35 s in, easing to 10 % over the outro
    m = dec(MUSIC_DIR + P.MUSIC, P.MUSIC_SS, L / SR + .5)[:L]
    if len(m) < L: m = np.concatenate([m, np.zeros((L - len(m), 2), np.float32)])
    m *= 10 ** ((vl - 7.5 - lufs(m[:body])) / 20)
    fi = int(.35 * SR); m[:fi] *= np.linspace(0, 1, fi)[:, None]
    g = .1 + .9 * np.cos(np.linspace(0, np.pi / 2, tail)) ** 2; m[qs + body:] *= g[:, None]; m[-int(.3 * SR):] *= np.linspace(1, 0, int(.3 * SR))[:, None]
    y = m.copy(); y[qs:qs + body] += V
    # SFX: tamed, at their planned times; named anchors resolve from the build
    W = json.load(open(f"{N}/words_out.json")); anchors = {}
    try:
        import re; src = open(f"gfx/n1_chatter.py").read() if N == "n1" else ""
        h0, h1 = P.HIDE[0]; nr = next(w["s"] for w in W if mq.n_(w["w"]) == "not" and h0 + 2 < w["s"] < h1)
        anchors["nr"] = nr
    except (StopIteration, IndexError, AttributeError): pass
    b = list(getattr(P, "BAM_T", [])) or [w["s"] for w in W if mq.n_(w["w"]) == "bam"]; anchors["bam"] = b[0] if b else None
    q0 = qs / SR
    hits = [((anchors.get(t) if isinstance(t, str) else t), f, db) for t, f, db in P.SFX]
    hits = [(None if t is None else q0 + t, f, db) for t, f, db in hits] + [(q0 + body / SR + t, f, db) for t, f, db in outro_sfx(P.OUTRO)]
    # the opening (Dan 2026-11-30: don't overdo it): ONE riser, its peak on the spoken key moment - the giant word's main line if there is
    # one, else the first word of the answer. Every planned SFX before that moment (+0.6 s) is dropped.
    G = getattr(P, "GIANT", None)
    key = q0 + (G["t"][len(G["kicker"].split())] if G and G.get("t") else 0.0)
    hits = [h for h in hits if h[0] is None or h[0] > key + .6 or h[0] >= q0 + body / SR]
    hits += [(max(0.0, key - RISER_PEAK), "swoosh-riser-reverb-390309.mp3", -9)]
    last = None; n = 0
    for t, f, db in sorted([h for h in hits if h[0] is not None]):
        if f == last: print(f"  note: {f} twice in a row at {t:.2f}, skipped"); continue
        x = tame(dec(SFXP[f])) * 10 ** (db / 20); i0 = int(t * SR); x = x[:max(0, L - i0)]; y[i0:i0 + len(x)] += x; last = f; n += 1
    p = f"{N}/work/mix.f32"; y.astype(np.float32).tofile(p)
    j = subprocess.run([FF, "-hide_banner", "-nostats", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", p, "-af", "loudnorm=I=-15:TP=-1.5:LRA=9:print_format=json", "-f", "null", "-"], capture_output=True, text=True).stderr
    j = json.loads(j[j.rfind("{"):j.rfind("}") + 1])
    af = (f"loudnorm=I=-15:TP=-1.5:LRA=9:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}"
          f":offset={j['target_offset']}:linear=true,alimiter=limit=0.80:attack=3:release=60:level=disabled")
    run([FF, "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", p, "-af", af, "-ar", str(SR), "-c:a", "pcm_s24le", f"{N}/work/audio.wav"])
    os.remove(p); print(f"mix: voice {vl:.1f} LUFS before final, music {P.MUSIC}, {n} SFX (incl. outro hits)")


def asm(N, P):
    S = mq.spans(N); NF = round(sum(b - a for a, b in S) * FPS); w = f"{N}/work"
    out = f"{N}/N{N[1:]} - {P.TITLE}.mp4"
    QF = json.load(open(f"{w}/q.json"))["frames"] if os.path.exists(f"{w}/q.json") and getattr(P, "Q", None) else 0
    gi = os.path.exists(f"{w}/giant.mp4") and getattr(P, "GIANT", None)
    # 2026-11-23: a failed caps step left an old caps.ass in place (N1 "in the floor", N5 0.7 s late); never burn captions older than the words
    if os.path.getmtime(f"{w}/caps.ass") < os.path.getmtime(f"{N}/words_out.json"): raise SystemExit(f"{w}/caps.ass is older than words_out.json: fix PHRASES and run caps")
    bm = os.path.exists(f"{w}/bam.mp4") and os.path.exists(f"{w}/bam.json")
    ov = "[0:v]"
    if gi: ov = f"{ov}[3:v]overlay=0:0:eof_action=pass,format=yuv420p[b0];[b0]"
    if bm:
        bj = json.load(open(f"{w}/bam.json")); ib = 4 if gi else 3
        ov = f"[{ib}:v]setpts=PTS-STARTPTS+{bj['f0']}/30/TB[bm];" + ov + f"[bm]overlay=0:0:eof_action=pass,format=yuv420p[b1];[b1]"
    iq = 3 + bool(gi) + bool(bm)
    if QF:   # question pre-roll, then the answer comes out of the same warm light
        fc = (f"{ov}ass={w}/caps.ass:fontsdir=fonts,format=yuv420p[main];"
              f"[{iq}:v]fps=30,format=yuv420p,setsar=1,trim=end_frame={QF},setpts=PTS-STARTPTS[q];"
              f"[1:v]fps=30,scale=1080:1920,format=yuv420p,setsar=1,trim=end_frame={OF},setpts=PTS-STARTPTS[out];[q][main][out]concat=n=3:v=1:a=0[v]")
    else:
        fc = (f"{ov}ass={w}/caps.ass:fontsdir=fonts,format=yuv420p[main];"
              f"[1:v]fps=30,scale=1080:1920,format=yuv420p,setsar=1,trim=end_frame={OF},setpts=PTS-STARTPTS[out];[main][out]concat=n=2:v=1:a=0[v]")
    run([FF, "-v", "error", "-y", "-i", f"{w}/base.mp4", "-i", OUTRO.format(P.OUTRO), "-i", f"{w}/audio.wav"] + (["-i", f"{w}/giant.mp4"] if gi else []) + (["-i", f"{w}/bam.mp4"] if bm else []) + (["-i", f"{w}/q.mp4"] if QF else []) + ["-filter_complex", fc,
         "-map", "[v]", "-map", "2:a", "-frames:v", str(QF + NF + OF), "-r", "30", "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-profile:v", "high",
         "-level:v", "4.2", "-maxrate", "10M", "-bufsize", "6M", "-g", "60"] + TAGS + ["-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-shortest", "-movflags", "+faststart", out])
    got = int(run(["ffprobe", "-v", "error", "-count_packets", "-select_streams", "v:0", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", out]).stdout.strip().strip(",").split(",")[0])
    print(f"asm: {got}/{QF + NF + OF} frames ({(QF + NF + OF) / FPS:.2f} s)", "OK" if got == QF + NF + OF else "MISMATCH", "->", out)


if __name__ == "__main__":
    N = sys.argv[1]; st = sys.argv[2:] or ["pic", "caps", "mix", "asm"]; P = load(N)
    for s in st: globals()[s](N, P)
