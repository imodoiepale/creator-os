"""Numpy-only stand-ins for the three things the engine used scipy, scikit-image and librosa for, so it runs on a machine
that has just numpy, opencv, pillow and ffmpeg (the RunPod render worker). librosa is still used when it is installed."""
import heapq
import shutil
import subprocess

import numpy as np


def ffmpeg():
    """System ffmpeg first (the worker's has NVENC and libass), else the imageio-ffmpeg binary."""
    p = shutil.which('ffmpeg')
    if p:
        return p
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def gaussian_filter1d(x, sigma, mode='nearest'):
    x = np.asarray(x)
    r = int(4.0 * sigma + 0.5)
    if r < 1:
        return x.copy()
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    pad = np.pad(x.astype(np.float64), r, mode='edge' if mode == 'nearest' else 'symmetric')
    n = len(pad) + len(k) - 1                                # FFT convolution: sigma can be seconds long at 30 fps
    y = np.fft.irfft(np.fft.rfft(pad, n) * np.fft.rfft(k / k.sum(), n), n)
    return y[2 * r:2 * r + len(x)].astype(x.dtype if x.dtype.kind == 'f' else np.float64)


def geodesic(mask, start):
    """Distance from start to every pixel of a boolean mask, walking inside the mask (8-connected). inf elsewhere."""
    h, w = mask.shape
    ok = mask.ravel().tolist()
    d = [float('inf')] * (h * w)
    s = int(start[0]) * w + int(start[1])
    d[s] = 0.0
    q = [(0.0, s)]
    step = [(-1, 1.0), (1, 1.0), (-w, 1.0), (w, 1.0), (-w - 1, 1.41421), (-w + 1, 1.41421), (w - 1, 1.41421), (w + 1, 1.41421)]
    while q:
        c, i = heapq.heappop(q)
        if c > d[i]:
            continue
        x = i % w
        for o, l in step:
            j = i + o
            if 0 <= j < h * w and ok[j] and abs(j % w - x) <= 1 and c + l < d[j]:
                d[j] = c + l
                heapq.heappush(q, (c + l, j))
    return np.array(d, np.float32).reshape(h, w)


# ------------------------------------------------------------------ audio
def load_mono(path, sr):
    raw = subprocess.run([ffmpeg(), '-v', 'error', '-i', str(path), '-map', '0:a:0', '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)


def spectra(y, sr, hop, n_fft=2048):
    """Power in 48 log-spaced bands per hop, plus the same band centres (Hz)."""
    y = np.pad(y, n_fft // 2)
    n = 1 + (len(y) - n_fft) // hop
    fr = np.fft.rfftfreq(n_fft, 1 / sr)
    edges = np.geomspace(30, sr / 2, 49)
    lo, hi = np.searchsorted(fr, edges[:-1]), np.searchsorted(fr, edges[1:])
    hi = np.maximum(hi, lo + 1)
    win = np.hanning(n_fft).astype(np.float32)
    P, rms = np.empty((48, n), np.float32), np.empty(n, np.float32)
    for a in range(0, n, 1024):                              # in blocks: a 4-minute STFT does not need to sit in memory
        idx = np.arange(a, min(n, a + 1024))[:, None] * hop + np.arange(n_fft)
        fx = y[idx]
        rms[a:a + len(idx)] = np.sqrt((fx ** 2).mean(1))
        S = np.abs(np.fft.rfft(fx * win, axis=1)) ** 2
        c = np.concatenate([np.zeros((len(S), 1)), np.cumsum(S, 1)], 1)
        P[:, a:a + len(idx)] = (c[:, hi] - c[:, lo]).T
    return P, rms, np.sqrt(edges[:-1] * edges[1:])


def flux(P):
    """Onset strength: mean rise in dB across bands, frame to frame."""
    db = 10 * np.log10(np.maximum(P, P.max() * 1e-8))
    return np.r_[0, np.maximum(0, np.diff(db, axis=1)).mean(0)]


def beat_track(on, frame_rate):
    """Tempo (autocorrelation with a prior around 115 bpm) and beat frames (dynamic programming, after Ellis 2007)."""
    o = (on - on.mean()) / (on.std() + 1e-9)
    n = len(o)
    ac = np.fft.irfft(np.abs(np.fft.rfft(o, 2 * n)) ** 2)[:n]
    lags = np.arange(int(frame_rate * 60 / 200), min(n - 1, int(frame_rate * 60 / 55)))
    if len(lags) < 3:
        return 100.0, np.array([], int)
    prior = np.exp(-0.5 * (np.log2(60 * frame_rate / lags / 115) / 0.9) ** 2)
    L = int(lags[np.argmax(ac[lags] * prior)])
    back = np.arange(-2 * L, -L // 2 + 1)
    cost = -100 * np.log(-back / L) ** 2
    env = gaussian_filter1d(o, L / 32)
    score, prev = env.copy(), np.full(n, -1)
    for t in range(n):
        j = t + back
        v = np.where(j >= 0, score[np.maximum(j, 0)] + cost, -np.inf)
        k = int(np.argmax(v))
        if v[k] > 0:
            score[t], prev[t] = env[t] + v[k], j[k]
    t = n - 2 * L + int(np.argmax(score[n - 2 * L:])) if n > 2 * L else int(np.argmax(score))
    beats = []
    while t >= 0:
        beats.append(t)
        t = prev[t]
    return 60 * frame_rate / L, np.array(beats[::-1])


def peaks(x, w, gap, delta):
    """Local maxima (+-w frames) at least delta above the local mean and gap frames apart."""
    out, last = [], -gap
    mean = np.convolve(x, np.ones(17) / 17, 'same')
    for i in range(w, len(x) - w):
        if i - last >= gap and x[i] == x[i - w:i + w + 1].max() and x[i] >= mean[i] + delta:
            out.append(i)
            last = i
    return np.array(out, int)


def boundaries(X, k):
    """k section starts (column indexes) from a checkerboard-kernel novelty curve over a feature matrix (features x beats)."""
    X = (X - X.mean(1, keepdims=True)) / (X.std(1, keepdims=True) + 1e-9)
    X = X / (np.linalg.norm(X, axis=0, keepdims=True) + 1e-9)
    S, n, w = X.T @ X, X.shape[1], 16
    g = np.exp(-0.5 * (np.arange(-w + .5, w) / (w / 2)) ** 2)
    K = np.outer(g, g) * np.outer(np.sign(np.arange(-w + .5, w)), np.sign(np.arange(-w + .5, w)))
    Sp = np.pad(S, w, mode='edge')
    nov = np.array([(Sp[i:i + 2 * w, i:i + 2 * w] * K).sum() for i in range(n)])
    out = []
    for i in np.argsort(-nov):
        if all(abs(i - j) >= 8 for j in out):
            out.append(int(i))
        if len(out) >= k:
            break
    return sorted(out)


def front(path, sr, hop):
    """What audio.analyze needs from the song, without librosa."""
    y = load_mono(path, sr)
    P, rms, fc = spectra(y, sr, hop)
    ft = np.arange(P.shape[1]) * hop / sr
    rate = sr / hop
    onset = flux(P)
    bass_on = flux(P[fc < 160])
    tempo, b = beat_track(onset, rate)

    def band(lo, hi):
        e = np.sqrt(P[(fc >= lo) & (fc < hi)].sum(0))
        return np.log1p(e / (np.median(e) + 1e-9))

    def cut(k):
        seg = [10 * np.log10(np.median(P[:, i:max(j, i + 1)], 1) + 1e-9) for i, j in zip(b[:-1], b[1:])]
        return ft[b[boundaries(np.array(seg).T, k)]]
    bo = bass_on / (np.percentile(bass_on, 99) + 1e-9)
    tot = P.sum()
    return dict(dur=len(y) / sr, ft=ft, rms=rms, bass=band(20, 150), mid=band(150, 2000), high=band(2000, 11000), vocal=band(250, 3500),
                onset=onset, bo=bo, tempo=tempo, beats=ft[b] if len(b) else np.array([]), pk=peaks(bo, 3, int(0.18 * rate), 0.12), cut=cut,
                prof=dict(brightness_hz=round(float((P.sum(1) * fc).sum() / tot)), punch=round(float(np.percentile(onset, 98) / 20), 3),
                          bass_weight=round(float(np.sqrt(P[fc < 150].sum() / tot)), 3)))
