"""Lyrics -> word-level timing.

1. Demucs (htdemucs) splits the song into vocals / drums / bass / other   (cached in <project>/.lvs/stems)
2. MMS_FA letter posteriors over the 16 kHz vocal stem                   (cached in <project>/.lvs/em.npy)
3. Viterbi forced alignment of every lyric line, in sung order
4. Weak lines (heavy effects) are spread by word length instead of trusting per-word times
5. fixes.toml (the artist's review notes) is applied last, every run, so nudges survive re-alignment

Output: timing.json (the format the renderer reads) and an .lrc file."""
import json
import os
import re
import shutil
import subprocess
import sys
import tomllib
import unicodedata
from pathlib import Path

import numpy as np


# ------------------------------------------------------------------ lyrics.txt
def parse_lyrics(path):
    """Plain text, one sung line per line, in the order they are sung (write every repeat of the hook out in full).
    [Hook] / [Verse 2 - JoJo] headers name sections.  `display text | sung text` when spelling differs from the sound.
    # starts a comment.  Words in (brackets) are ad-libs.
    `sung line || translation` adds an on-screen translation under the line (never aligned to the audio)."""
    out, sec, auto = [], 'INTRO', 0
    for raw in Path(path).read_text(encoding='utf-8-sig').splitlines():
        s = raw.strip()
        if not s or s.startswith('#'):
            if not s and out and out[-1]['section'] == sec and sec.startswith('PART'):
                pass
            continue
        m = re.fullmatch(r'\[(.+)\]', s)
        if m:
            sec = m.group(1).strip()
            continue
        s, _, gloss = s.partition('||')
        disp, _, sung = s.partition('|')
        if not out and sec == 'INTRO':
            sec = 'PART 1'
        out.append(dict(line=disp.strip(), sung=(sung or disp).strip(), section=sec, gloss=gloss.strip()))
    return out


def norm_tokens(t):
    t = unicodedata.normalize('NFKD', t)
    t = ''.join(c for c in t if not unicodedata.combining(c)).lower()
    t = re.sub(r"[^a-z' ]", ' ', t).replace("'", '')
    return t.split()


# ------------------------------------------------------------------ stems + emissions
def _demucs_runtime():
    """Which python + device runs demucs. An Intel GPU venv (~/.lyricstudio/venv-xpu, torch+xpu) separates ~1.8x faster
    than CPU on an Arc 140T; output differs from CPU no more than two CPU runs differ (demucs' random shift).
    LVS_DEMUCS_DEVICE=cpu|xpu|cuda forces a choice."""
    want = os.environ.get('LVS_DEMUCS_DEVICE', '').lower()
    xpu_py = Path.home() / '.lyricstudio' / 'venv-xpu' / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
    if want in ('', 'xpu') and xpu_py.exists():
        return str(xpu_py), 'xpu'
    if want == 'cuda':
        return sys.executable, 'cuda'
    if want == '':                       # VPS with an NVIDIA GPU: use it without being told
        try:
            import torch
            if torch.cuda.is_available():
                return sys.executable, 'cuda'
        except ImportError:
            pass
    return sys.executable, 'cpu'


def separate(cfg):
    stems = Path(cfg['_cache']) / 'stems'
    if (stems / 'vocals.wav').exists():
        return stems
    tmp = Path(cfg['_cache']) / 'sep'
    py, dev = _demucs_runtime()
    print(f'separating stems with demucs on {dev} (a few minutes)...', flush=True)
    cmd = ['-m', 'demucs', '-n', 'htdemucs', '-o', str(tmp), cfg['song']['audio']]
    try:
        subprocess.run([py, *cmd, '-d', dev], check=True)
    except subprocess.CalledProcessError:
        if dev == 'cpu':
            raise
        print(f'demucs on {dev} failed, falling back to cpu', flush=True)
        shutil.rmtree(tmp, ignore_errors=True)
        subprocess.run([sys.executable, *cmd, '-d', 'cpu'], check=True)
    src = next(tmp.glob('htdemucs/*'))
    stems.mkdir(exist_ok=True)
    for f in src.glob('*.wav'):
        shutil.move(str(f), stems / f.name)
    shutil.rmtree(tmp, ignore_errors=True)
    return stems


def emissions(cfg, stems):
    em_p = Path(cfg['_cache']) / 'em.npy'
    if em_p.exists():
        return np.load(em_p), json.loads((Path(cfg['_cache']) / 'em.json').read_text())['fps']
    import librosa
    import torch
    import torchaudio
    y, _ = librosa.load(stems / 'vocals.wav', sr=16000, mono=True)
    model = torchaudio.pipelines.MMS_FA.get_model(with_star=False).eval()
    wv = torch.from_numpy(y)[None]
    WIN, HOP = 16000 * 30, 16000 * 25
    ems = []
    with torch.inference_mode():
        for s in range(0, wv.shape[1], HOP):
            e, _ = model(wv[:, s:s + WIN])
            ems.append((s, e[0]))
            if s + WIN >= wv.shape[1]:
                break
    fps = ems[0][1].shape[0] / (min(WIN, wv.shape[1]) / 16000)
    T = int(wv.shape[1] / 16000 * fps) + 1
    acc = torch.zeros(T, ems[0][1].shape[1])
    cnt = torch.zeros(T)
    for s, e in ems:
        i0 = int(s / 16000 * fps)
        n = min(e.shape[0], T - i0)
        acc[i0:i0 + n] += e[:n]
        cnt[i0:i0 + n] += 1
    em = torch.log_softmax(acc / cnt.clamp(min=1)[:, None], -1).numpy().astype(np.float32)
    np.save(em_p, em)
    (Path(cfg['_cache']) / 'em.json').write_text(json.dumps(dict(fps=fps)))
    return em, fps


# ------------------------------------------------------------------ Viterbi over CTC letters
def viterbi(em, fps, lines, t0, t1, floor=-0.35):
    import torchaudio
    D = torchaudio.pipelines.MMS_FA.get_dict(star=None)
    BL = D['-']
    R = em - em.max(1, keepdims=True)
    f0, f1 = int(t0 * fps), min(int(t1 * fps), len(R))
    R = R[f0:f1]
    toks, line_of, word_of, last_of_line, words = [], [], [], [], []
    for li, L in enumerate(lines):
        disp = L['line'].split()
        sung = norm_tokens(L['sung'])
        wmap = disp if len(disp) == len(sung) else None
        for wi, w in enumerate(sung):
            words.append(dict(line=li, text=wmap[wi] if wmap else w))
            for c in w:
                if c in D:
                    toks.append(D[c]); line_of.append(li); word_of.append(len(words) - 1)
        last_of_line.append(len(toks) - 1)
    J = len(toks)
    tk = np.array(toks)
    gap = np.zeros(J, bool)
    gap[[i for i in last_of_line if i >= 0]] = True
    N = R.shape[0]
    sc = np.full(J + 1, -1e9)
    sc[0] = 0
    back = np.zeros((N, J + 1), np.uint8)
    for t in range(N):
        r = R[t]
        stay_r = np.r_[max(r[BL], floor), np.where(gap, np.maximum(np.maximum(r[tk], r[BL]), floor), np.maximum(r[tk], r[BL]))]
        stay = sc + stay_r
        adv = np.r_[-1e9, sc[:-1] + r[tk]]
        pick = adv > stay
        back[t] = pick
        sc = np.where(pick, adv, stay)
    j = J
    path = np.zeros(N, int)
    for t in range(N - 1, -1, -1):
        path[t] = j
        if back[t, j]:
            j -= 1
    first = np.full(J, -1)
    last = np.full(J, -1)
    sr = np.zeros(J)
    prev = 0
    for t in range(N):
        st = path[t]
        if st != prev:
            first[st - 1] = t
            sr[st - 1] = R[t, tk[st - 1]]
        if st > 0 and R[t].argmax() == tk[st - 1]:
            last[st - 1] = t
        prev = st
    last = np.maximum(last, first)
    out = []
    for li, L in enumerate(lines):
        idx = [k for k in range(J) if line_of[k] == li]
        disp = L['line'].split()
        ws = []
        for wid in sorted(set(word_of[k] for k in idx)):
            ii = [k for k in idx if word_of[k] == wid]
            ws.append(dict(w=words[wid]['text'], start=(f0 + first[ii[0]]) / fps, end=(f0 + last[ii[-1]] + 1) / fps))
        if len(ws) != len(disp):         # display and sung word counts differ: spread display words over the sung span
            a, b = ws[0]['start'], ws[-1]['end']
            ws = spread(disp, a, b)
        out.append(dict(line=L['line'], section=L['section'], words=ws, start=ws[0]['start'], end=ws[-1]['end'],
                        confidence=float(sr[idx].mean()) if idx else -9.0, gloss=L.get('gloss', '')))
    return out


def spread(words, t0, t1):
    n = [max(2, len(w)) for w in words]
    c = np.r_[0, np.cumsum(n)] / sum(n)
    return [dict(w=w, start=t0 + c[i] * (t1 - t0), end=t0 + c[i + 1] * (t1 - t0)) for i, w in enumerate(words)]


# ------------------------------------------------------------------ fixes.toml
def apply_fixes(lines, path):
    if not Path(path).exists():
        return lines
    fx = tomllib.loads(Path(path).read_text(encoding='utf-8-sig'))

    def targets(f):
        if 'index' in f:
            return [lines[f['index']]]
        hits = [L for L in lines if L['line'].lower() == f['line'].lower()]
        if not hits:
            print(f'  ! fixes.toml: no line "{f["line"]}"')
        occ = f.get('occurrence')
        return [hits[occ - 1]] if occ and len(hits) >= occ else hits

    for f in fx.get('replace', []):
        for L in lines:
            if L['line'] == f['from']:
                new = f['to'].split()
                L['line'] = f['to']
                if len(new) == len(L['words']):
                    for w, n in zip(L['words'], new):
                        w['w'] = n
                else:
                    L['words'] = spread(new, L['start'], L['end'])
    for f in fx.get('repeat', []):          # a repeated hook/outro sung on the same take: copy an earlier section's timing
        src = [L for L in lines if L['section'] == f['like']]
        for L in lines:
            if L['section'] != f['section']:
                continue
            m = next((x for x in src if x['line'].lower() == L['line'].lower()), None)
            if m is None:
                continue
            d = float(f['offset'])
            L['words'] = [dict(w=w2['w'], start=w1['start'] + d, end=w1['end'] + d) for w1, w2 in zip(m['words'], L['words'])]
            L['start'], L['end'], L['confidence'] = m['start'] + d, m['end'] + d, m['confidence']
    for f in fx.get('set', []):
        for L in targets(f):
            L['start'], L['end'] = f['start'], f['end']
            L['words'] = spread([w['w'] for w in L['words']], f['start'], f['end'])
            for w, t in zip(L['words'], f.get('words', [])):
                w['start'] = t
            for a, b in zip(L['words'], L['words'][1:]):
                a['end'] = min(a['end'], b['start'])
            L['confidence'] = 0.0
    for f in fx.get('nudge', []):
        for L in targets(f):
            d = float(f['shift'])
            if 'word' in f:
                for i, w in enumerate(L['words']):
                    if w['w'].lower() == f['word'].lower():
                        w['start'] += d
                        if f.get('stretch', False) or i == len(L['words']) - 1:
                            w['end'] += d
            else:
                for w in L['words']:
                    w['start'] += d
                    w['end'] += d
            L['start'] = L['words'][0]['start']
            L['end'] = max(L['end'] + (0 if 'word' in f else d), L['words'][-1]['end'])
    for f in fx.get('hold', []):            # keep a line on screen longer (held notes)
        for L in targets(f):
            L['end'] = f['until']
            L['words'][-1]['end'] = f['until']
    lines.sort(key=lambda L: L['start'])
    return lines


def finish(lines):
    for L in lines:
        if L['confidence'] < -3.0:
            L['words'] = spread([w['w'] for w in L['words']], L['start'], L['end'])
    for a, b in zip(lines, lines[1:]):
        if a['end'] > b['start'] - 0.02 and not is_adlib(b['line']):
            a['end'] = b['start'] - 0.02
            a['words'][-1]['end'] = min(a['words'][-1]['end'], a['end'])
    return lines


def is_adlib(text):
    t = text.strip()
    return t.startswith('(') and t.endswith(')')


def write(cfg, lines):
    s = cfg['song']
    out = [dict(line=L['line'], section=L['section'], start=round(L['start'], 3), end=round(L['end'], 3),
                confidence=round(L['confidence'], 2),
                words=[dict(w=w['w'], start=round(w['start'], 3), end=round(w['end'], 3)) for w in L['words']],
                **({'gloss': L['gloss']} if L.get('gloss') else {})) for L in lines]
    Path(s['timing']).write_text(json.dumps(dict(song=s['title'], artist=s['artist'], lines=out), ensure_ascii=False, indent=1))
    fmt = lambda t: '[%02d:%05.2f]' % (int(t // 60), t % 60)
    lrc = Path(s['timing']).with_suffix('.lrc')
    with open(lrc, 'w', encoding='utf8') as f:
        f.write(f"[ti:{s['title']}]\n[ar:{s['artist']}]\n")
        for L in out:
            f.write(fmt(L['start']) + L['line'] + '\n')
    return out


def run(cfg, window=None):
    lyr = parse_lyrics(cfg['song']['lyrics'])
    stems = separate(cfg)
    em, fps = emissions(cfg, stems)
    dur = len(em) / fps
    t0, t1 = window or (0, dur)
    # whole-song pass, then each section re-aligned inside its own window (more robust on long songs)
    lines = viterbi(em, fps, lyr, t0, t1)
    secs = {}
    for i, L in enumerate(lines):
        secs.setdefault((L['section'], _run_id(lyr, i)), []).append(i)
    for (_, _), idx in secs.items():
        a = max(t0, lines[idx[0]]['start'] - 2.0)
        b = min(t1, lines[idx[-1]]['end'] + 2.0)
        sub = viterbi(em, fps, [lyr[i] for i in idx], a, b)
        for i, r in zip(idx, sub):
            if r['confidence'] > lines[i]['confidence']:
                lines[i] = r
    lines = finish(lines)
    lines = apply_fixes(lines, Path(cfg['_project']) / 'fixes.toml')
    out = write(cfg, lines)
    print(f"{len(out)} lines -> {cfg['song']['timing']}")
    for L in out:
        long_ = (L['end'] - L['start']) > 2.0 + 0.9 * len(L['words'])
        flag = '  <- check' if L['confidence'] < -2.5 or long_ else ''
        print(f"{L['start']:7.2f}-{L['end']:7.2f} {L['confidence']:6.2f}  {L['line']}{flag}")
    return out


def _run_id(lyr, i):
    """consecutive lines with the same section header form one run"""
    r = 0
    for k in range(1, i + 1):
        if lyr[k]['section'] != lyr[k - 1]['section']:
            r += 1
    return r


def refix(cfg):
    """Re-apply fixes.toml on top of the raw alignment without re-running anything heavy."""
    return run(cfg)
