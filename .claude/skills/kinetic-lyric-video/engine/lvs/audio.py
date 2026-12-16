"""Audio analysis -> per-video-frame control curves that make the picture react to the music.

Curves (all 0..1, one value per output frame): energy, energy_slow, bass, mid, high, vocal, onset.
Events: beats, downbeats, kicks (+strength). Structure: sections with an energy level each.
A sound profile (tempo, brightness, punch, dynamics) is used to suggest a look."""
import json
import os
from pathlib import Path

import numpy as np

SR, HOP = 22050, 256


def _norm(x, lo=5, hi=98):
    a, b = np.percentile(x, lo), np.percentile(x, hi)
    return np.clip((x - a) / max(b - a, 1e-9), 0, 1)


def _gauss(x, sigma):
    from .dsp import gaussian_filter1d
    return gaussian_filter1d(x, sigma) if sigma > 0 else x


def stems_dir(cfg):
    d = Path(cfg['_cache']) / 'stems'
    return d if (d / 'vocals.wav').exists() else None


class Features:
    def __init__(self, d):
        self.__dict__.update(d)
        self.n = len(self.energy)

    def at(self, name, t):
        a = getattr(self, name)
        i = int(round(t * self.fps))
        return float(a[min(max(i, 0), self.n - 1)])

    def section_at(self, t):
        i = int(np.searchsorted(self.sec_start, t, side='right')) - 1
        return max(0, min(i, len(self.sec_start) - 1))


def analyze(cfg, force=False, quiet=False):
    cache = Path(cfg['_cache']) / f"features_{cfg['_FPS']}.npz"
    audio = cfg['song']['audio']
    if cache.exists() and not force and cache.stat().st_mtime > os.path.getmtime(audio):
        d = dict(np.load(cache, allow_pickle=True))
        d = {k: (v.item() if v.shape == () else v) for k, v in d.items()}
        return Features(d)

    try:
        import librosa
    except ImportError:
        librosa = None
    fps = cfg['_FPS']
    if librosa is None:
        return _analyze_lite(cfg, cache, fps, audio, quiet)
    y, sr = librosa.load(audio, sr=SR, mono=True)
    dur = len(y) / sr
    S = np.abs(librosa.stft(y, n_fft=2048, hop_length=HOP))
    P = S ** 2
    fr = librosa.fft_frequencies(sr=sr, n_fft=2048)
    ft = librosa.frames_to_time(np.arange(S.shape[1]), sr=sr, hop_length=HOP)
    vt = np.arange(int(round(dur * fps))) / fps

    def band(lo, hi):
        e = np.sqrt(P[(fr >= lo) & (fr < hi)].sum(0))
        return np.log1p(e / (np.median(e) + 1e-9))

    rms = librosa.feature.rms(S=S, frame_length=2048)[0]
    bass, mid, high = band(20, 150), band(150, 2000), band(2000, 11000)
    onset = librosa.onset.onset_strength(S=librosa.amplitude_to_db(S, ref=np.max), sr=sr, hop_length=HOP)
    low_db = librosa.amplitude_to_db(S[fr < 160], ref=np.max)
    bass_on = librosa.onset.onset_strength(S=low_db, sr=sr, hop_length=HOP)

    # drums stem (from `lvs align`) gives far cleaner kicks than the full mix
    sd = stems_dir(cfg)
    if sd and (sd / 'drums.wav').exists():
        yd, _ = librosa.load(sd / 'drums.wav', sr=SR, mono=True)
        Sd = np.abs(librosa.stft(yd[:len(y)], n_fft=2048, hop_length=HOP))
        bass_on = librosa.onset.onset_strength(S=librosa.amplitude_to_db(Sd[fr < 160], ref=np.max), sr=sr, hop_length=HOP)
    if sd:
        yv, _ = librosa.load(sd / 'vocals.wav', sr=SR, mono=True)
        vocal = librosa.feature.rms(y=yv[:len(y)], frame_length=2048, hop_length=HOP)[0]
    else:
        vocal = mid

    tempo, beats = librosa.beat.beat_track(onset_envelope=onset, sr=sr, hop_length=HOP, units='time')
    tempo = float(np.atleast_1d(tempo)[0])
    beats = np.asarray(beats, np.float64)
    bo = bass_on / (np.percentile(bass_on, 99) + 1e-9)
    pk = librosa.util.peak_pick(bo, pre_max=3, post_max=3, pre_avg=8, post_avg=8, delta=0.12, wait=int(0.18 * sr / HOP))
    kicks, kick_s = ft[pk], np.clip(bo[pk], 0, 1.5)
    keep = kick_s > 0.35
    kicks, kick_s = kicks[keep], kick_s[keep]

    # downbeats: the beat phase (of 4) where the low end hits hardest
    if len(beats) >= 8:
        bi = np.clip(librosa.time_to_frames(beats, sr=sr, hop_length=HOP), 0, len(bo) - 1)
        phase = int(np.argmax([bo[bi[p::4]].mean() for p in range(4)]))
        downbeats = beats[phase::4]
    else:
        downbeats = beats

    # sections: agglomerative clustering of beat-synced timbre + harmony, snapped to downbeats
    try:
        mf = librosa.feature.mfcc(S=librosa.power_to_db(librosa.feature.melspectrogram(S=P, sr=sr)), n_mfcc=13)
        ch = librosa.feature.chroma_stft(S=P, sr=sr)
        bfr = librosa.time_to_frames(beats, sr=sr, hop_length=HOP)
        X = np.vstack([librosa.util.normalize(mf, axis=1), ch])
        Xs = librosa.util.sync(X, bfr, aggregate=np.median)
        k = int(max(4, min(14, round(dur / 20))))
        bnd = librosa.segment.agglomerative(Xs, k)
        bt = np.r_[0, beats][np.clip(bnd, 0, len(beats))]
    except Exception:
        bt = np.arange(0, dur, 16.0)
    snapped = sorted(set(float(downbeats[np.argmin(np.abs(downbeats - b))]) if len(downbeats) else float(b) for b in bt))
    starts = [0.0]
    for b in snapped:
        if b - starts[-1] >= 7.5 and dur - b >= 6:
            starts.append(b)
    sec_start = np.array(starts)

    I = lambda a, src_t=ft: np.interp(vt, src_t[:len(a)], a)
    energy = _norm(I(rms))
    out = dict(
        fps=fps, dur=dur, tempo=tempo,
        energy=energy.astype(np.float32),
        energy_slow=_norm(_gauss(I(rms), 1.2 * fps)).astype(np.float32),
        bass=_norm(I(bass)).astype(np.float32), mid=_norm(I(mid)).astype(np.float32),
        high=_norm(I(high)).astype(np.float32), vocal=_norm(_gauss(I(vocal), 0.04 * fps)).astype(np.float32),
        onset=_norm(I(onset)).astype(np.float32),
        beats=beats, downbeats=np.asarray(downbeats, np.float64), kicks=kicks, kick_s=kick_s,
        sec_start=sec_start,
    )
    se = np.array([energy[int(a * fps):max(int(a * fps) + 1, int(b * fps))].mean()
                   for a, b in zip(sec_start, np.r_[sec_start[1:], dur])])
    out['sec_energy'] = se
    out['sec_level'] = np.array(['high' if e >= np.percentile(se, 66) else 'low' if e <= np.percentile(se, 25) else 'mid' for e in se])

    cent = float(np.mean(librosa.feature.spectral_centroid(S=S, sr=sr)))
    H_, P_ = librosa.decompose.hpss(S)
    punch = float((P_ ** 2).sum() / ((H_ ** 2).sum() + (P_ ** 2).sum()))
    dyn = float(np.percentile(rms, 95) / (np.percentile(rms, 30) + 1e-9))
    prof = dict(tempo=round(tempo, 1), brightness_hz=round(cent), punch=round(punch, 3), dynamics=round(dyn, 2),
                bass_weight=round(float(np.mean(np.sqrt(P[fr < 150].sum(0))) / np.mean(np.sqrt(P.sum(0)))), 3))
    prof['suggested_look'] = suggest_look(prof)
    out['profile'] = json.dumps(prof)
    np.savez(cache, **out)
    if not quiet:
        print('sound profile:', prof)
        print('sections:', ' | '.join(f'{a:.1f}s {l}' for a, l in zip(sec_start, out['sec_level'])))
    return Features(out)


def _analyze_lite(cfg, cache, fps, audio, quiet):
    """The same features from numpy alone (dsp.front). No stems: the vocal curve is the voice band of the mix."""
    from . import dsp
    D = dsp.front(audio, SR, HOP)
    ft, dur, beats = D['ft'], D['dur'], np.asarray(D['beats'], np.float64)
    vt = np.arange(int(round(dur * fps))) / fps
    pk = D['pk']
    kicks, kick_s = ft[pk] if len(pk) else np.array([]), np.clip(D['bo'][pk], 0, 1.5) if len(pk) else np.array([])
    keep = kick_s > 0.35
    kicks, kick_s = kicks[keep], kick_s[keep]
    downbeats = beats
    if len(beats) >= 8:
        bi = np.clip(np.round(beats * SR / HOP).astype(int), 0, len(D['bo']) - 1)
        downbeats = beats[int(np.argmax([D['bo'][bi[p::4]].mean() for p in range(4)]))::4]
    bt = D['cut'](int(max(4, min(14, round(dur / 20))))) if len(beats) > 40 else np.arange(0, dur, 16.0)
    starts = [0.0]
    for b in sorted(float(downbeats[np.argmin(np.abs(downbeats - b))]) if len(downbeats) else float(b) for b in bt):
        if b - starts[-1] >= 7.5 and dur - b >= 6:
            starts.append(b)
    sec_start = np.array(starts)
    I = lambda a: np.interp(vt, ft, a)
    energy = _norm(I(D['rms']))
    f32 = lambda a: a.astype(np.float32)
    se = np.array([energy[int(a * fps):max(int(a * fps) + 1, int(b * fps))].mean() for a, b in zip(sec_start, np.r_[sec_start[1:], dur])])
    prof = dict(tempo=round(D['tempo'], 1), dynamics=round(float(np.percentile(D['rms'], 95) / (np.percentile(D['rms'], 30) + 1e-9)), 2), **D['prof'])
    prof['suggested_look'] = suggest_look(prof)
    out = dict(fps=fps, dur=dur, tempo=D['tempo'], energy=f32(energy), energy_slow=f32(_norm(_gauss(I(D['rms']), 1.2 * fps))),
               bass=f32(_norm(I(D['bass']))), mid=f32(_norm(I(D['mid']))), high=f32(_norm(I(D['high']))),
               vocal=f32(_norm(_gauss(I(D['vocal']), 0.04 * fps))), onset=f32(_norm(I(D['onset']))),
               beats=beats, downbeats=np.asarray(downbeats, np.float64), kicks=kicks, kick_s=kick_s, sec_start=sec_start, sec_energy=se,
               sec_level=np.array(['high' if e >= np.percentile(se, 66) else 'low' if e <= np.percentile(se, 25) else 'mid' for e in se]),
               profile=json.dumps(prof))
    tmp = cache.with_name(f'{cache.stem}.{os.getpid()}.npz')          # render workers may analyse at the same time
    np.savez(tmp, **out)
    os.replace(tmp, cache)
    if not quiet:
        print('sound profile:', prof)
    return Features(out)


def suggest_look(p):
    """A starting point only: the look should follow the song's world (artwork, lyrics, artist), not just its numbers."""
    if p['tempo'] >= 112 and p['punch'] >= 0.3 and p['brightness_hz'] >= 2200:
        return 'street-poster'
    if p['bass_weight'] >= 0.55 and p['brightness_hz'] < 2300:
        return 'midnight-neon'
    if p['punch'] < 0.24 and p['tempo'] < 105:
        return 'golden-hour-soul'
    return 'zambezi-print'
