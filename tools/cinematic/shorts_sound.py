"""Sound for one Short: cleaned voice, one track from DAN SOUNDTRAX under it, about a dozen varied dark effects, never the same one twice in a row."""
import json, re, subprocess
from pathlib import Path
import numpy as np
import shorts_slate as SL
from sfx_tame import tame
FF = "/Users/aktorking/.local/bin/ffmpeg"; SR = 48000; MUS = "/Users/aktorking/Documents/DAN FREE MIND HUB/DAN SOUNDTRAX"
VCH = "acompressor=threshold=-33dB:ratio=1.9:attack=14:release=170:knee=6:makeup=1,volume=14dB,alimiter=limit=0.89:attack=5:release=90:level=disabled"
PATHS = json.load(open("sfx_paths.json")); LV_F = Path("sfx_levels.json"); LV = json.load(open(LV_F)) if LV_F.exists() else {}
def P(prefix): return next(v for k, v in PATHS.items() if k.startswith(prefix))
def level(p):
    if p in LV: return LV[p]
    r = subprocess.run([FF, "-hide_banner", "-nostats", "-t", "6", "-i", p, "-af", "volumedetect", "-f", "null", "-"], capture_output=True, text=True).stderr; m = re.search(r"mean_volume: (-?[\d.]+) dB", r); LV[p] = float(m.group(1)) if m else -30.0; return LV[p]
_PK = {}
def peak_of(p):
    if p not in _PK:
        y = np.frombuffer(subprocess.run([FF, "-v", "error", "-t", "8", "-i", p, "-ac", "1", "-ar", "22050", "-f", "f32le", "-"], capture_output=True).stdout, np.float32); _PK[p] = float(np.argmax(np.convolve(np.abs(y), np.ones(600) / 600, "same")) / 22050)
    return _PK[p]
SEED = dict(s1=0, s2=1, s3=2, s4=3, s5=4, s6=5)
def build(sid, P_, T, TOT, D, track):
    bus = np.zeros((int(TOT * SR) + SR * 2, 2), np.float32); count = [0]
    def hit(path, at, target, before=.9, after=.8, fin=.04, fout=.14):
        pk = peak_of(path); st = max(0, pk - before); g = 10 ** ((target - level(path)) / 20)
        raw = subprocess.run([FF, "-v", "error", "-ss", f"{st:.3f}", "-t", f"{pk - st + after:.3f}", "-i", path, "-ar", str(SR), "-ac", "2", "-f", "f32le", "-"], capture_output=True).stdout; y = np.frombuffer(raw, np.float32).reshape(-1, 2).copy() * g
        k = min(int(fin * SR), len(y) // 3); y[:k] *= np.linspace(0, 1, k)[:, None]; k2 = min(int(fout * SR), len(y) // 3); y[-k2:] *= np.linspace(1, 0, k2)[:, None]
        y = tame(y, SR); i0 = int(round((at - (pk - st)) * SR))
        if i0 < 0: y = y[-i0:]; i0 = 0
        bus[i0:i0 + len(y)] += y[:max(0, len(bus) - i0)]; count[0] += 1
    s0 = SEED[sid]; rot = lambda L: L[s0 % len(L):] + L[:s0 % len(L)]
    LOW = rot(["Whoosh low slow", "5_Classical_Whoosh", "whoosh 4 Low", "Soft Glitchy Hiss", "Reverse riser 01"]); GL = rot(["CINEMATIC GLITCH (37)", "sound_garage-glitch-fx-transitions-5", "glitch 05", "CINEMATIC GLITCH (29)", "sound_garage-glitch-fx-transitions-9"]); SUB = rot([f"Cinematic Sub Drop - 0{i}" for i in (1, 3, 2, 5, 4)]); RS = rot(["Deep riser two", "Riser Dark", "Wind riser", "Deep riser"])
    i_l = [0]; i_g = [0]; i_s = [0]
    def low(at):
        hit(P(LOW[i_l[0] % len(LOW)]), at, -36, .25, .55); i_l[0] += 1
    def word(at):
        hit(P(SUB[i_s[0] % len(SUB)]), at + .03, -30, .02, 1.6, .005, .5); i_s[0] += 1; hit(P(GL[i_g[0] % len(GL)]), at + .02, -36, .25, .55); i_g[0] += 1
    hit(P("HUD Screen - 01"), .3, -35, .02, 1.0)                                    # once, under the hook
    W = P_["words"]
    pk = P(RS[0]); hit(pk, W[0]["at"], -36, 1.6, .05, .4, .04)                       # one riser leads into the first big word
    for w in W: word(w["at"])
    for s in P_["shots"]:
        if s["view"] in ("two", "broll"): low(s["f0"] / 30)
    if P_["cta"]: hit(P("HUD Screen - 02"), P_["cta"] + .05, -37, .02, .9)
    low(T - .1)                                                                       # into the Shorts outro
    y = SL.voice(sid)
    import wave
    def wav(path, x):
        x = np.clip(x, -1, 1); w = wave.open(str(path), "wb"); w.setnchannels(1 if x.ndim == 1 else 2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype(np.int16).tobytes()); w.close()
    wav(D / "voice_raw.wav", y); wav(D / "sfx.wav", bus[:int(TOT * SR)])
    subprocess.run([FF, "-v", "error", "-y", "-i", str(D / "voice_raw.wav"), "-af", f"{VCH},loudnorm=I=-16.5:TP=-1.5:LRA=7,apad", "-ar", str(SR), "-ac", "2", "-t", f"{TOT:.3f}", str(D / "voice.wav")], check=True)
    subprocess.run([FF, "-v", "error", "-y", "-stream_loop", "-1", "-ss", "6", "-i", f"{MUS}/{track}", "-t", f"{TOT:.3f}", "-af", f"aresample={SR},aformat=channel_layouts=stereo,loudnorm=I=-25.5:TP=-3:LRA=7,afade=t=in:st=0:d=0.4,afade=t=out:st={TOT-2:.2f}:d=2", "-ar", str(SR), str(D / "music.wav")], check=True)
    subprocess.run([FF, "-v", "error", "-y", "-i", str(D / "voice.wav"), "-i", str(D / "music.wav"), "-i", str(D / "sfx.wav"), "-filter_complex", "[2:a]aformat=channel_layouts=stereo[s];[0:a][1:a][s]amix=inputs=3:normalize=0:duration=first,alimiter=limit=0.89:attack=5:release=60:level=disabled,loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", str(SR), "-ac", "2", str(D / "mix.wav")], check=True)
    LV_F.write_text(json.dumps(LV)); print(sid, "sfx events", count[0], flush=True)
