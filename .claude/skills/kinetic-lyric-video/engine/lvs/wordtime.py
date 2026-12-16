"""Word timestamps for a song without stems or forced alignment: whisper hears the words, the pasted lyrics give the text.

  transcribe(audio)         faster-whisper with the voice filter OFF. On DESIRE the filter kept 125 words of ~230 and lost every
                            chorus, because singing over a beat does not look like speech to it.
  align(lyric lines, words) sequence-aligns the pasted lyrics to what whisper heard, so a misheard word still gives its time to
                            the right one, and words it missed are placed between their neighbours.
  draft(words)              no lyrics pasted: lines are cut at pauses and at a readable length. A draft: names need a check.

Output is the engine's timing.json line format. Needs faster-whisper only for transcribe(); the rest is stdlib."""
import difflib
import re
import subprocess
import unicodedata
from functools import lru_cache

from .dsp import ffmpeg

MAX_WORD_S = 1.6          # whisper stretches the last word before an instrumental break over the whole break
WORD_S = 0.34             # typical sung word, for words whisper missed


def norm(t):
    t = unicodedata.normalize('NFKD', t.lower())
    return ''.join(c for c in t if c.isalnum())


def sung_len(w):
    """The longest a word plausibly takes when it opens a phrase."""
    return min(0.8, 0.14 + 0.07 * len(norm(w)))


def transcribe(audio, language=None, model=None):
    import os
    import numpy as np
    from faster_whisper import WhisperModel
    cuda = False
    try:
        import ctranslate2
        cuda = ctranslate2.get_cuda_device_count() > 0
    except Exception:
        pass
    name = model or os.environ.get('LVS_WHISPER') or ('large-v3' if cuda else 'small')
    local = os.environ.get('DAN_WHISPER_DIR', '/models/faster-whisper-large-v3')      # the worker's network volume
    m = WhisperModel(local if name == 'large-v3' and os.path.isdir(local) else name,
                     device='cuda' if cuda else 'cpu', compute_type='float16' if cuda else 'int8')
    pcm = subprocess.run([ffmpeg(), '-v', 'error', '-i', str(audio), '-map', '0:a:0', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    segs, info = m.transcribe(np.frombuffer(pcm, np.float32), word_timestamps=True, vad_filter=False, language=language or None,
                              language_detection_segments=1 if language else 8,       # an instrumental intro says nothing about the language
                              beam_size=5, condition_on_previous_text=False)
    return [dict(s=s.start, e=s.end, t=s.text.strip(), w=[[w.start, w.end, w.word, w.probability] for w in s.words or []]) for s in segs]


def words_of(segs):
    """[(start, end, text, segment)] in time order, with stretched words cut back."""
    out = []
    for i, s in enumerate(segs):
        for a, b, w, *_ in s['w']:
            if norm(w):
                out.append([float(a), float(b), w.strip(), i])
    out.sort(key=lambda w: w[0])
    for k, w in enumerate(out):
        nxt = out[k + 1][0] if k + 1 < len(out) else w[1]
        # the first word of a phrase is stretched backwards over the gap before it; its end is right (on DESIRE the start
        # was 0.30 s early and the end 0.04 s), so place the start from the end
        if k == 0 or out[k - 1][3] != w[3]:
            w[0] = max(w[0], w[1] - sung_len(w[2]))
        elif w[1] - w[0] > MAX_WORD_S:
            w[1] = w[0] + MAX_WORD_S
        w[1] = max(w[0] + 0.06, min(w[1], max(nxt, w[0] + 0.06)))
    return out


@lru_cache(200_000)
def _sim(a, b):
    """-1 (nothing alike) .. 2 (same word)"""
    if a == b:
        return 2.0
    r = difflib.SequenceMatcher(None, a, b, autojunk=False).ratio()
    return 2.6 * r - 0.9


def match(A, B, gap=-0.55):
    """Needleman-Wunsch over two word lists. Returns B index (or None) for every word of A."""
    n, m = len(A), len(B)
    S = [[j * gap for j in range(m + 1)]]
    T = [[2] * (m + 1)]
    for i in range(1, n + 1):
        row, tr, up = [i * gap], [1], S[-1]
        for j in range(1, m + 1):
            d, u, l = up[j - 1] + _sim(A[i - 1], B[j - 1]), up[j] + gap, row[-1] + gap
            best = max(d, u, l)
            row.append(best)
            tr.append(0 if best == d else 1 if best == u else 2)
        S.append(row)
        T.append(tr)
    out, i, j = [None] * n, n, m
    while i and j:
        if T[i][j] == 0:
            out[i - 1] = j - 1
            i, j = i - 1, j - 1
        elif T[i][j] == 1:
            i -= 1
        else:
            j -= 1
    return out


def _need(x):
    return max(0.16, WORD_S * len(norm(x)) / 4.5)


def _place(k, t0, t1, texts):
    """k missed words between two known times: at singing speed, pushed up against whichever side has no long gap."""
    need = [_need(x) for x in texts]
    tot = sum(need)
    if t1 is None:
        t1 = t0 + tot
    span = max(0.05 * k, t1 - t0)
    f = min(1.0, span / tot)
    a = t0 + 0.02 if f < 1 else t1 - tot               # room to spare: sing straight into the next known word
    out = []
    for d in need:
        out.append((a, a + d * f))
        a += d * f
    return out


def align(lines, segs):
    """lines: align.parse_lyrics() output. Returns (timing lines, share of lyric words whisper really heard)."""
    W = words_of(segs)
    flat = [(li, w, s) for li, L in enumerate(lines) for w, s in zip(L['line'].split(), _sung(L))]
    A = [norm(s) or '-' for _, _, s in flat]
    B = [norm(w[2]) for w in W]
    if not A or not B:
        raise ValueError('no words heard in the song' if A else 'the lyrics are empty')
    hit = match(A, B)
    heard = sum(1 for i, j in enumerate(hit) if j is not None and _sim(A[i], B[j]) > 0.9) / len(A)
    # a lone weak match a long way from its line-mates is a wrong match, not a held note
    t = [(W[j][0], W[j][1]) if j is not None else None for j in hit]
    for i, (li, _, _) in enumerate(flat):
        if t[i] is None or _sim(A[i], B[hit[i]]) > 0.9:
            continue
        mates = [t[k] for k in (i - 1, i + 1) if 0 <= k < len(flat) and flat[k][0] == li and t[k]]
        if mates and all(abs(t[i][0] - m[0]) > 2.5 for m in mates):
            t[i] = None
    i, gone = 0, set()
    while i < len(t):
        if t[i] is not None:
            i += 1
            continue
        j = i
        while j < len(t) and t[j] is None:
            j += 1
        a = t[i - 1][1] if i else max(0.0, (t[j][0] if j < len(t) else 0) - WORD_S * 1.4 * (j - i))
        run = range(i, j)
        if i and j < len(t) and t[j][0] - a < 0.4 * sum(_need(x) for x in A[i:j]):     # no room to sing this: lines nobody heard are
            whole = {flat[k][0] for k in run} - {flat[i - 1][0], flat[j][0]}            # not in this recording, so they are not shown
            run = [k for k in run if flat[k][0] not in whole]
        for k, v in zip(run, run and _place(len(run), a, t[j][0] if j < len(t) else None, [A[k] for k in run])):
            t[k] = v
        for k in set(range(i, j)) - set(run):
            t[k] = (a, a)                                  # a place holder: its line is dropped below
            gone.add(flat[k][0])
        i = j
    for k, (li, _, s) in enumerate(flat):                  # the same stretch, at the start of every lyric line
        if k and flat[k - 1][0] != li:
            t[k] = (max(t[k][0], t[k][1] - sung_len(s)), t[k][1])
    out = []
    for li, L in enumerate(lines):
        ws = [dict(w=flat[k][1], start=t[k][0], end=t[k][1]) for k in range(len(flat)) if flat[k][0] == li]
        if ws and li not in gone:
            out.append(dict(line=L['line'], section=L['section'], words=ws, gloss=L.get('gloss', ''), confidence=0.0))
    return tidy(out), heard


def _sung(L):
    d, s = L['line'].split(), L['sung'].split()
    return s if len(s) == len(d) else d


def draft(segs, max_words=7, max_chars=34):
    """Lines from whisper alone: cut at its segments, at pauses over 0.7 s, and at a length that fits a phone."""
    out, cur, seg = [], [], None
    W = words_of(segs)
    for k, (a, b, w, s) in enumerate(W):
        full = cur and (len(cur) >= max_words or sum(len(x['w']) + 1 for x in cur) + len(w) > max_chars)
        if cur and (s != seg or a - cur[-1]['end'] > 0.7 or full):
            out.append(cur)
            cur = []
        cur.append(dict(w=w, start=a, end=b))
        seg = s
    if cur:
        out.append(cur)
    return tidy([dict(line=' '.join(x['w'] for x in ws), section='SONG', words=ws, gloss='', confidence=0.0) for ws in out])


def tidy(lines):
    """Monotonic words, lines that never overlap."""
    last = 0.0
    for L in lines:
        for w in L['words']:
            w['start'] = max(w['start'], last)
            w['end'] = max(w['end'], w['start'] + 0.06)
            last = w['start'] + 0.04
        for a, b in zip(L['words'], L['words'][1:]):
            a['end'] = min(a['end'], max(b['start'], a['start'] + 0.06))
        L['start'], L['end'] = L['words'][0]['start'], L['words'][-1]['end']
    for a, b in zip(lines, lines[1:]):
        if a['end'] > b['start'] - 0.02:
            a['end'] = a['words'][-1]['end'] = max(a['words'][-1]['start'] + 0.04, b['start'] - 0.02)
    return lines


if __name__ == '__main__' and len(__import__('sys').argv) > 2:      # python -m lvs.wordtime song.mp3 transcript.json [language]
    import json, os, sys
    segs = transcribe(sys.argv[1], (sys.argv + [''])[3])
    os.makedirs(os.path.dirname(os.path.abspath(sys.argv[2])), exist_ok=True)
    json.dump(segs, open(sys.argv[2], 'w', encoding='utf8'), ensure_ascii=False)
    print(len(segs), 'segments,', sum(len(s['w']) for s in segs), 'words')
elif __name__ == '__main__':        # self-check: misheard, missed and stretched words
    from .align import parse_lyrics
    import tempfile, os
    p = os.path.join(tempfile.mkdtemp(), 'l.txt')
    open(p, 'w', encoding='utf8').write('[Verse]\nCall me collector\nLaid back on the maybach\n[Hook]\nMy desire\nMy desire\n')
    segs = [dict(s=0, e=4, t='', w=[[0.0, 5.2, ' Call', 1], [5.3, 5.5, ' me', 1], [5.6, 6.0, ' collect', 1], [6.1, 6.4, ' the', 1],
                                  [6.5, 6.8, ' laid', 1], [6.9, 7.2, ' back', 1], [7.9, 8.4, ' maybach', 1]]),
            dict(s=10, e=12, t='', w=[[10.0, 10.3, ' My', 1], [10.4, 18.0, ' desire.', 1], [20.0, 20.2, ' My', 1], [20.3, 21.0, ' desire', 1]])]
    L, heard = align(parse_lyrics(p), segs)
    assert [x['line'] for x in L] == ['Call me collector', 'Laid back on the maybach', 'My desire', 'My desire']
    assert 4.6 < L[0]['start'] < 5.0, L[0]['start']                     # stretched first word: trust its end
    assert L[0]['words'][2]['start'] == 5.6                                   # misheard 'collect' still times 'collector'
    on, the = L[1]['words'][2], L[1]['words'][3]
    assert 7.2 <= on['start'] < the['start'] < 7.9                            # missed words land between their neighbours
    assert abs(L[2]['start'] - 10.0) < 0.05 and L[2]['end'] < 12.1 and abs(L[3]['start'] - 20.0) < 0.05 and heard > 0.7, (L[2], heard)
    assert len(draft(segs)) >= 3
    open(p, 'w', encoding='utf8').write('One two three four\nNobody sings this long bridge at all\nOr this other line either\nFive six seven eight\n')
    ws = [[0.0, .3, 'one', 1], [.4, .7, 'two', 1], [.8, 1.1, 'three', 1], [1.2, 1.5, 'four', 1], [2.0, 2.3, 'five', 1], [2.4, 2.7, 'six', 1], [2.8, 3.1, 'seven', 1], [3.2, 3.5, 'eight', 1]]
    L, _ = align(parse_lyrics(p), [dict(s=0, e=4, t='', w=ws)])
    assert [x['line'] for x in L] == ['One two three four', 'Five six seven eight'] and L[1]['start'] == 2.0, L     # not in this recording
    for w in ws[4:]:
        w[0] += 8; w[1] += 8
    assert len(align(parse_lyrics(p), [dict(s=0, e=12, t='', w=ws)])[0]) == 4                                       # room to sing it: missed, kept
    print('wordtime ok')
