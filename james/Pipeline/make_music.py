#!/usr/bin/env python3
"""Original arpeggiated-synth cinematic bed (no third-party samples, so no licence restrictions).
Usage: Pipeline/.venv/bin/python -I Pipeline/make_music.py <out.wav> [seconds]
"""
import sys, wave
import numpy as np

SR = 44100
BPM = 100.0
BEAT = 60.0 / BPM
STEP = BEAT / 4
out = sys.argv[1]
SEC = float(sys.argv[2]) if len(sys.argv) > 2 else 72.0
N = int(SR * SEC) + SR * 4
L, R = np.zeros(N), np.zeros(N)

midi = lambda n: 440.0 * 2 ** ((n - 69) / 12)
CHORDS = [[45, 57, 60, 64, 67], [41, 53, 57, 60, 64], [38, 50, 57, 60, 65], [40, 52, 55, 59, 62]]   # Am7, Fmaj7, Dm9-ish, Em7
PATTERN = [1, 2, 3, 4, 3, 2, 4, 3, 1, 3, 2, 4, 3, 4, 2, 3]


def saw(f, t, harm, detune=0.0):
    f2 = f * 2 ** (detune / 1200)
    x = np.zeros_like(t)
    for k in range(1, harm + 1):
        if f2 * k > SR * 0.45:
            break
        x += np.sin(2 * np.pi * f2 * k * t + k * 0.7) / k
    return x


def lp(x, fc):
    a = 1 - np.exp(-2 * np.pi * fc / SR)
    y = np.zeros_like(x)
    p = 0.0
    for i, v in enumerate(x):
        p += a * (v - p)
        y[i] = p
    return y


def mix(arr, start, sig, gain=1.0):
    e = min(len(arr), start + len(sig))
    if start < e:
        arr[start:e] += sig[: e - start] * gain


step_total = int(SEC / STEP) + 16
for i in range(step_total):
    bar = i // 16
    chord = CHORDS[(bar // 2) % len(CHORDS)]
    n = chord[PATTERN[i % 16]] + (12 if (i % 8) in (3, 6) else 0)
    start = int(i * STEP * SR)
    d = 0.42
    t = np.arange(int(SR * d)) / SR
    open_ = 0.5 + 0.5 * np.sin(2 * np.pi * i / (16 * 8) - 1.2)
    cutoff = 700 + 3300 * open_
    osc_l = saw(midi(n), t, 14, -7) + 0.6 * saw(midi(n), t, 8, 5)
    osc_r = saw(midi(n), t, 14, 7) + 0.6 * saw(midi(n), t, 8, -5)
    env = np.minimum(t / 0.004, 1.0) * np.exp(-t / 0.13)
    sl = lp(osc_l * env, cutoff)
    sr_ = lp(osc_r * env, cutoff)
    pan = 0.5 + 0.3 * np.sin(i * 0.9)
    vel = 0.72 + 0.28 * ((i % 4) == 0)
    mix(L, start, sl, (1 - pan) * vel * 0.34)
    mix(R, start, sr_, pan * vel * 0.34)

# ping-pong delay on the arp
d1 = int(BEAT * 0.75 * SR)
dl, dr = np.zeros(N), np.zeros(N)
for k in range(1, 6):
    g = 0.38 ** k
    if k % 2:
        dr[d1 * k:] += L[: N - d1 * k] * g
    else:
        dl[d1 * k:] += R[: N - d1 * k] * g
L, R = L + lp(dl, 3000), R + lp(dr, 3000)

# pad and sub, per two-bar chord
bar_len = BEAT * 4
for b in range(int(SEC / bar_len / 2) + 2):
    chord = CHORDS[b % len(CHORDS)]
    start = int(b * 2 * bar_len * SR)
    length = int(2 * bar_len * SR * 1.1)
    t = np.arange(length) / SR
    env = np.minimum(t / 1.2, 1.0) * np.minimum((t[-1] - t) / 0.8, 1.0)
    pl, pr = np.zeros(length), np.zeros(length)
    for n in chord[1:4]:
        pl += saw(midi(n), t, 6, -5)
        pr += saw(midi(n), t, 6, 5)
    mix(L, start, lp(pl * env, 900), 0.11)
    mix(R, start, lp(pr * env, 900), 0.11)
    # sub bass pulse on beats 1 and 3
    for q in range(4):
        if q % 2:
            continue
        s2 = start + int(q * 2 * BEAT * SR)
        dur = int(BEAT * 1.7 * SR)
        tt = np.arange(dur) / SR
        f = midi(chord[0] - 12 if chord[0] > 40 else chord[0])
        sub = np.sin(2 * np.pi * f * tt) * np.minimum(tt / 0.012, 1.0) * np.exp(-tt / 0.75)
        mix(L, s2, sub, 0.42)
        mix(R, s2, sub, 0.42)

# soft low kick + sidechain pump from bar 3
pump = np.ones(N)
for b in range(8, int(SEC / BEAT) + 2):
    s = int(b * BEAT * SR)
    dur = int(0.34 * SR)
    t = np.arange(dur) / SR
    if s + dur < N:
        pump[s:s + dur] *= 1 - 0.42 * np.exp(-t / 0.09)
    f = 42 + 58 * np.exp(-t / 0.035)
    kick = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.11)
    mix(L, s, kick, 0.34 * pump[s] + 0.1)
    mix(R, s, kick, 0.34 * pump[s] + 0.1)
L, R = L * pump, R * pump

# fade, trim, soft clip, normalise
total = int(SR * SEC)
L, R = L[:total], R[:total]
fade = np.minimum(np.arange(total) / (SR * 1.2), 1.0) * np.minimum((total - np.arange(total)) / (SR * 1.5), 1.0)
L, R = np.tanh(L * fade * 1.4), np.tanh(R * fade * 1.4)
pk = max(np.max(np.abs(L)), np.max(np.abs(R)))
L, R = L / pk * 0.82, R / pk * 0.82
pcm = (np.stack([L, R], axis=1) * 32767).astype(np.int16)
with wave.open(out, "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print("wrote", out, round(SEC, 1), "s")
