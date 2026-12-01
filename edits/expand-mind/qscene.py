"""qscene.py nN : the night-Q&A question opening scene (Dan 2026-11-23: "follow the same question opening cinematic graphical scene,
then jump to the video cleanly"), rendered as its own pre-roll -> nN/work/q.mp4 + q.json; asm puts it before the answer, mix shifts the
voice by its length and plays the question SFX over it.

plan.Q = dict(kicker="was the buddha", big=["right?"], at=1012.2, dur=2.8)
  kicker : small lowercase BodoniH bold italic words (like his night Shorts: "what has meditation"), typed on word by word
  big    : the giant Archivo Expanded Black yellow line(s) under a thin yellow rule, slamming in (ink, glow, white-to-yellow wipe)
  at     : CLV time of a moment where Dan is LISTENING to the interviewer (close camera, ireA), dur seconds of it
Look: the close shot of him listening, world darkened + cooled with a vignette and a slow push, Dan cut out (BiRefNet) and kept lit,
the question block tucked just behind his crown, a light streak on the slam, and a warm light-leak bloom on the last 0.35 s that the
answer comes out of (asm fades the answer in from the same warm white)."""
import importlib.util, json, math, os, re, subprocess, sys, glob
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
ROOT = os.path.dirname(os.path.abspath(__file__)); os.chdir(ROOT); sys.path.insert(0, ROOT)
import mq
N = sys.argv[1]; FPS = 30; W, H = 1080, 1920; CX = 540
spec = importlib.util.spec_from_file_location("plan", f"{N}/plan.py"); P = importlib.util.module_from_spec(spec); spec.loader.exec_module(P)
Q = P.Q; QD = Q.get("dur", 2.8); NF = round(QD * FPS); t_at = Q["at"]
FONTS = "/Users/aktorking/Downloads/danmejia-engine/library/fonts"
os.makedirs(f"{N}/work", exist_ok=True)

# ---- face of the close camera at that moment (any Short's faces.json that covers it), one fixed crop like build.py (ire scale 2.1, face y .37)
# Expand-mind: one locked 4K camera. The question scene uses a FULL-HEIGHT 9:16 crop (1215x2160) of the listener (Q["cam"], default
# Luang Pi Peem) so the stupa sky above his crown holds the question; tone-mapped and sun-ghost removed like build.py.
import build as B
cam = Q.get("cam", "lp"); cx = B.CAM[cam]["cx"]   # base camera (dan / lp); the crop below is always full height
src = os.path.abspath(f"{N}/work/q_src.mp4")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{t_at:.3f}", "-i", mq.RAW, "-an", "-vf",
                f"fps=30,{B.TONE},{B.deflare(t_at + QD / 2)},crop=1216:2160:{cx - 608}:0,scale=1080:1920:flags=lanczos,eq=contrast=1.04:saturation=1.06,unsharp=5:5:0.45:5:5:0,format=yuv420p",
                "-frames:v", str(NF), "-c:v", "libx264", "-preset", "veryfast", "-crf", "8", src], check=True)
os.chdir("/Users/aktorking/Downloads/danmejia-engine/edits/lumpi-river"); sys.path.insert(0, "/Users/aktorking/Downloads/danmejia-engine/tools/cinematic")
import matte_tools as MT
MT.W, MT.H = W, H
sys.path.insert(0, ROOT); import mq as _mq
al = _mq.clean_alphas(MT, src, NF, f"expmind_{N}_q_{cam}_{t_at:.1f}"); os.chdir(ROOT)
ALP = [np.clip(a, 0, 1).astype(np.float32) if a is not None else np.zeros((H, W), np.float32) for a in al]
if B.MIR: ALP = [np.ascontiguousarray(a[:, ::-1]) for a in ALP]   # matte cache is of the unflipped source; flip it with the frames
LUT = (np.clip(255 * (np.arange(256) / 255) ** (1 / 1.2) + 0.03 * 255, 0, 255)).astype(np.float32) if B.MIR else None
tops = [int(np.argmax((a[:, 300:780] > .5).any(1))) for a in ALP if (a[:, 300:780] > .5).any()]
head = int(np.median(tops)) if tops else 520

# ---- layout: kicker row, yellow rule, giant line(s); block bottom tucked 50 px behind his crown, top never above the 300 px safe line
def fa(s):
    f = ImageFont.truetype(f"{FONTS}/Archivo.ttf", s); f.set_variation_by_axes([900, 125]); return f
KS = 84
while KS > 48 and ImageFont.truetype(f"{FONTS}/BodoniHBoldItalic.ttf", KS).getlength(Q["kicker"]) > 680: KS -= 2   # kicker stays inside the 192 px side margins
fk = ImageFont.truetype(f"{FONTS}/BodoniHBoldItalic.ttf", KS)
kw = Q["kicker"].split(); big = [b.upper() for b in Q["big"]]
sizes = [min(int(100 * 690 / fa(100).getlength(b)), 230) for b in big]
caps = [fa(s).getbbox(b) for b, s in zip(big, sizes)]; gap = 12
bh = sum(c[3] - c[1] for c in caps) + gap * (len(big) - 1)
kh = KS + 26                                  # kicker line + rule space
bottom = min(head + 6, 1100)            # the whole block sits above his crown (the push-in must never hide a letter)
if bottom - bh - kh < 270:
    k_ = (bottom - kh - 270) / bh; sizes = [int(s * k_) for s in sizes]; caps = [fa(s).getbbox(b) for b, s in zip(big, sizes)]
    bh = sum(c[3] - c[1] for c in caps) + gap * (len(big) - 1)
ytop = bottom - bh - kh
t0k = .16; dk = .085; t_rule = t0k + .05; t_big = t0k + dk * len(kw) + .22
KW = []; sp = fk.getlength(" "); ws = [fk.getlength(w) for w in kw]; x = CX - (sum(ws) + sp * (len(ws) - 1)) / 2
for i, (w, w_) in enumerate(zip(kw, ws)):
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ImageDraw.Draw(im).text((x, ytop - 8), w, font=fk, fill=(255, 255, 255, 255)); x += w_ + sp
    a = np.asarray(im).astype(np.float32) / 255; KW.append(dict(img=a, sh=cv2.GaussianBlur(a[..., 3], (0, 0), 10), t=t0k + dk * i))
rule_y = ytop + KS + 6; rule_w = max(sum(ws) + sp * (len(ws) - 1), max(fa(s).getlength(b) for b, s in zip(big, sizes))) + 40
LINE = []; y = ytop + kh
for j, (b, s, c) in enumerate(zip(big, sizes, caps)):
    f_ = fa(s); lw = f_.getlength(b); h_ = c[3] - c[1]
    def img(col, b=b, f_=f_, lw=lw, y=y, c=c):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ImageDraw.Draw(im).text((CX - lw / 2, y - c[1]), b, font=f_, fill=col + (255,))
        return np.asarray(im).astype(np.float32) / 255
    wy = img((255, 227, 0)); LINE.append(dict(wy=wy, ww=img((255, 255, 255)), gl=cv2.GaussianBlur(wy[..., 3], (0, 0), 24), top=y, bot=y + h_, cy=y + h_ / 2, t=t_big + .26 * j))
    y += h_ + gap
ink = cv2.resize(cv2.imread("/Users/aktorking/Downloads/danmejia-engine/edits/lumpi-river/mg/tex/ink.png", cv2.IMREAD_GRAYSCALE), (W, H)).astype(np.float32) / 255
inkm = np.clip(.55 + .45 * ink, 0, 1)
ys_ = np.arange(H, dtype=np.float32)[:, None]; xs_ = np.arange(W, dtype=np.float32)[None, :]
vig = np.clip(1 - .6 * (((xs_ - CX) / (W * .75)) ** 2 + ((ys_ - H * .42) / (H * .7)) ** 2), .3, 1)[..., None]
ease = lambda u: 1 - (1 - min(max(u, 0), 1)) ** 3
leak = np.exp(-(((xs_ - W * .78) / (W * .55)) ** 2 + ((ys_ - H * .30) / (H * .45)) ** 2))[..., None] * np.array([.80, .93, 1.0], np.float32)   # BGR warm

rd = subprocess.Popen(["ffmpeg", "-v", "error", "-i", src, "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], stdout=subprocess.PIPE)
enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", "30", "-i", "-", "-c:v", "libx264",
                        "-preset", "medium", "-crf", "12", "-pix_fmt", "yuv420p", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709",
                        "-color_trc", "bt709", f"{N}/work/q.mp4"], stdin=subprocess.PIPE)
last = None
for k in range(NF):
    raw = rd.stdout.read(W * H * 3)
    if len(raw) == W * H * 3:
        fr_ = np.frombuffer(raw, np.uint8).reshape(H, W, 3)
        last = LUT[fr_[:, ::-1]] if B.MIR else fr_.astype(np.float32)   # MIRROR: flipped + lifted like build.py's footage
    b = last; t = k / FPS; a = ALP[min(k, len(ALP) - 1)]
    live = 1.0
    bg = b * np.array([1.10, .97, .82], np.float32) * .36 * (vig ** 1.6)
    u = (t - (t_big - .25)) / .6                                   # light streak behind him on the slam
    if 0 <= u <= 1:
        sx = -300 + u * (W + 600); st = np.exp(-((ys_ - LINE[0]["cy"]) / 7) ** 2) * np.exp(-((xs_ - sx) / 280) ** 2) * math.sin(u * math.pi)
        bg = bg + (st * 255 * .9)[..., None] * np.array([.55, .93, 1.0], np.float32)
    out = bg
    for kwd in KW:                                                 # kicker words: blur-rise one by one
        kt = ease((t - kwd["t"]) / .22)
        if kt <= 0: continue
        dy = int(18 * (1 - kt)); ki = np.roll(kwd["img"], dy, 0); ks = np.roll(kwd["sh"], dy, 0)
        if kt < .95: ki = cv2.GaussianBlur(ki, (0, 0), 7 * (1 - kt) + .01)
        out = out * (1 - (.6 * ks * kt)[..., None]); out = out * (1 - (ki[..., 3] * kt)[..., None]) + ki[..., :3][..., ::-1] * 255 * (ki[..., 3] * kt)[..., None]
    rw = rule_w * ease((t - t_rule) / .45)                         # thin yellow rule grows from the centre
    if rw > 2:
        x0r, x1r = int(CX - rw / 2), int(CX + rw / 2); out[rule_y:rule_y + 3, x0r:x1r] = out[rule_y:rule_y + 3, x0r:x1r] * .1 + np.array([0, 227, 255], np.float32) * .9
    zmax = 0.0
    for L in LINE:
        tw = t - L["t"] + .04
        if tw <= 0: continue
        uu = min(1.0, tw / .30); s_ = 1.4 - .4 * (1 - (1 - uu) ** 3); blur = 13 * (1 - uu)
        fade = min(1.0, tw / .10)
        wp = min(1.0, max(0.0, (tw - .06) / .34)); edge = L["bot"] - wp * (L["bot"] - L["top"] + 30)
        M = np.float32([[s_, 0, (1 - s_) * CX], [0, s_, (1 - s_) * L["cy"]]])
        wy = cv2.warpAffine(L["wy"], M, (W, H)); ww = cv2.warpAffine(L["ww"], M, (W, H)); gl = cv2.warpAffine(L["gl"], M, (W, H))
        if blur > .5: wy = cv2.GaussianBlur(wy, (0, 0), blur); ww = cv2.GaussianBlur(ww, (0, 0), blur)
        mix = np.clip((ys_ - edge) / 18 + .5, 0, 1)[..., None]; col = wy[..., :3] * mix + ww[..., :3] * (1 - mix)
        aw = np.maximum(wy[..., 3], ww[..., 3]) * inkm * fade
        out = out * (1 - (.4 * gl * fade)[..., None]) + np.array([0, 227, 255], np.float32) * (.4 * gl * fade)[..., None]
        out = out * (1 - aw[..., None]) + col[..., ::-1] * 255 * aw[..., None]
        zmax = max(zmax, .055 * math.exp(-tw / .35))
    dan = b * (.92 + .08 * (1 - live))
    out = out * (1 - a[..., None]) + dan * a[..., None]           # Dan in front, lit
    lk = ease((t - (QD - .40)) / .40)                              # warm light leak blooms into the answer
    pass                                                          # 2026-11-30 Dan: no bloom / weird fade into the answer, a clean cut
    z = 1 + .03 * t / QD + .4 * zmax                                    # slow push + punch on the slam
    Mz = np.float32([[z, 0, (1 - z) * W / 2], [0, z, (1 - z) * H * .4]]); out = cv2.warpAffine(out, Mz, (W, H), borderMode=cv2.BORDER_REFLECT)
                                                                  # 2026-11-30 Dan: no black first frame, no fade-in: starts clean
    enc.stdin.write(np.clip(out + .5, 0, 255).astype(np.uint8).tobytes())
enc.stdin.close(); enc.wait(); rd.kill()
json.dump(dict(frames=NF, dur=NF / FPS, t_big=t_big, head=head, sizes=sizes, at=t_at), open(f"{N}/work/q.json", "w"))
print(f"qscene: {NF} frames, kicker {kw}, big {big} {sizes}px, slam at {t_big:.2f}s, head top {head}")
