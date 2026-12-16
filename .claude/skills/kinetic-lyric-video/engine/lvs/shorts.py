"""One song in, finished 9:16 lyric videos out. No model decides anything here: a template plus fixed rules place every word.

  python -m lvs.shorts spec.json [--template NAME] [--still T ...] [--res 1080] [--span T0 T1]

spec.json   {"title", "artist", "audio", "lines": [timing lines], "template": "golden-hour",
             "image": "in/bg.jpg" or null, "length": "full" | "hook", "shift": 0.0}
            instead of "lines": "lyrics": "lyrics.txt" (optional) and "transcript": whisper JSON (optional, else it listens).
            Paths are relative to the spec.
Writes out/video.mp4, out/thumb.jpg and out/qa.json next to the spec.

The rules, the same for every template:
  - the video starts up to 8 s before the first word (song title writes on, then the artist), so nobody waits out an intro
  - a shorter intro puts the title card above the lyrics while they already play; then a small song / artist tag stays up
  - it ends on a line end, never over 175 s (Reels, TikTok and Shorts all take 3 minutes)"""
import argparse
import json
import os
import re
import subprocess
import sys
import tomllib
import unicodedata
from fractions import Fraction
from pathlib import Path

from . import config, wordtime
from .align import parse_lyrics
from .dsp import ffmpeg

MAX_S, HOOK_S, INTRO_S, TAIL_S = 175.0, 45.0, 8.0, 3.5
LUFS, PEAK = -14.0, -3.0      # -3: AAC adds up to 1.3 dB on its own, and the limit in qa() is -1
SAFE_X = 888                # the like / share buttons of TikTok, Reels and Shorts start here
HOOK = re.compile(r'(?<!pre)(?<!pre[- ])(hook|chorus|refrain|drop|coro)', re.I)
SPARE, SPARE_SCRIPT = 'Lalezar.ttf', 'GreatVibes-Regular.ttf'        # the bundled faces with the most letters
EXTRA = 'æœøßłđðþıŋħŧ'                                                # letters that are not a-z plus an accent


def names():
    d = {p.stem: tomllib.loads(p.read_text(encoding='utf8')) for p in config.TEMPLATES.glob('*.toml')}
    return dict(sorted(d.items(), key=lambda kv: kv[1].get('order', 99)))


# ------------------------------------------------------------------ text
def clean(s):
    """Typographic quotes, dashes and spaces to the plain ones every bundled face has; emoji and control characters out.
    Words are set letter by letter, so an accent that has no letter of its own (the tone on ẹ́) is dropped; the letter stays."""
    s = s.translate({0x2018: "'", 0x2019: "'", 0x201c: '"', 0x201d: '"', 0x2013: '-', 0x2014: '-', 0x2026: '...', 0xa0: ' '})
    s = unicodedata.normalize('NFC', s)
    return ' '.join(''.join(c for c in s if unicodedata.category(c)[0] in 'LNPZ' or c in "+=$|<>").split())


def unsupported(text):
    """Letters the bundled faces cannot set (they are Latin faces; Arabic and Indic scripts also need shaping). No font needed:
    the orchestrator asks this too. make() then picks a face that has the rest."""
    return sorted({c for c in text if c.isalpha() and not (_base(c).isascii() or c.lower() in EXTRA)})


def _base(c):
    return unicodedata.normalize('NFD', c)[0]


def lacks(font, text):
    """The characters of `text` that `font` draws as an empty box."""
    from PIL import ImageFont
    f = ImageFont.truetype(config.find_font(font), 40)
    look = lambda c: (f.getmask(c).size, bytes(f.getmask(c)))
    box = look('\U000e0fff')
    return {c for c in set(text) if not c.isspace() and look(c) == box}


def face(font, spare, text):
    """(font, text) that go together: the template's own face, the spare one when a letter is missing, then the plain letter."""
    both = text + text.upper()
    if lacks(font, both):
        font = spare
        bad = {c for c in lacks(font, both)}
        text = ''.join(_base(c) if c in bad or c.upper() in bad else c for c in text)
    return font, text


def wrap(title, n=12, rows=3):
    """The title in 1-3 balanced rows: a long one on a single row would be too small to read."""
    w = title.split()
    best = title
    for k in range(1, min(rows, len(w)) + 1):
        want = len(title) / k
        out, cur = [], ''
        for x in w:
            if cur and len(out) < k - 1 and len(cur) + len(x) / 2 + 1 > want:
                out.append(cur)
                cur = x
            else:
                cur = f'{cur} {x}'.strip()
        best = '\n'.join(out + [cur])
        if max(map(len, best.split('\n'))) <= n:
            break
    return best


def _sub(L, ws):
    return dict(line=' '.join(w['w'] for w in ws), section=L.get('section', ''), words=ws, start=ws[0]['start'], end=ws[-1]['end'],
                confidence=L.get('confidence', 0.0))


def split(lines, max_words=8, max_chars=38):
    """Lines a phone can show at a readable size. Cut at the longest breath near the middle."""
    out = []
    for L in lines:
        ws = L['words']
        if len(ws) > 1 and (len(ws) > max_words or len(L['line']) > max_chars):
            n = len(ws)
            cost = lambda k: abs(k - n / 2) / n - 0.8 * min(0.6, ws[k]['start'] - ws[k - 1]['end']) - 0.12 * (ws[k - 1]['w'][-1:] in ',.;:?!')
            k = min(range(max(1, n // 4), max(2, n - n // 4 + 1)), key=lambda k: cost(min(k, n - 1)))
            k = min(k, n - 1)
            out += split([_sub(L, ws[:k]), _sub(L, ws[k:])], max_words, max_chars)
        else:
            out.append(L)
    return out


def chunk(lines, n=3, max_chars=13):
    """1-n words at a time for the spotlight template, each chunk held until the next one starts."""
    out = []
    for L in lines:
        cur = []
        for w in L['words']:
            if cur and (len(cur) >= n or sum(len(x['w']) + 1 for x in cur) + len(w['w']) > max_chars or w['start'] - cur[-1]['end'] > 0.45):
                out.append(_sub(L, cur))
                cur = []
            cur.append(dict(w))
        if cur:
            out.append(_sub(L, cur))
    for a, b in zip(out, out[1:]):
        if 0 < b['start'] - a['end'] < 0.6:
            a['end'] = b['start'] - 0.02
    return out


# ------------------------------------------------------------------ what part of the song, and where the title goes
def hook_start(lines):
    """Index of the line a short cut should open on: the first named hook, else the first line of the most repeated text."""
    named = next((i for i, L in enumerate(lines) if HOOK.search(L.get('section', ''))), None)
    if named is not None:
        return named
    key = lambda L: wordtime.norm(L['line'])
    count = {}
    for L in lines:
        count[key(L)] = count.get(key(L), 0) + 1
    i = max(range(len(lines)), key=lambda i: (count[key(lines[i])], -i))
    return i if count[key(lines[i])] > 1 else 0


def window(lines, dur, length):
    """(t0, t1, lines in it)"""
    first = hook_start(lines) if length == 'hook' else 0
    lead = min(INTRO_S, 3.0 if length == 'hook' else INTRO_S)
    prev = lines[first - 1]['end'] + 0.05 if first else 0.0       # never open in the middle of another line
    t0 = max(0.0, prev, lines[first]['start'] - lead)
    cap = t0 + (HOOK_S if length == 'hook' else MAX_S)
    use = [L for L in lines[first:] if L['end'] <= cap - 0.6]
    if not use:                                                    # a single line longer than the cut
        use = [lines[first]]
    last = lines.index(use[-1])
    nxt = lines[last + 1]['start'] - 0.1 if last + 1 < len(lines) else dur
    t1 = min(dur, cap, use[-1]['end'] + TAIL_S, max(nxt, use[-1]['end'] + 0.3))
    return round(t0, 3), round(t1, 3), use


def title_card(first, t0, t1):
    """(cards, above): centred over the intro when there is room for it, else above the lyrics while they play"""
    gap = first - t0
    if gap >= 4.0:
        return [[t0 + 0.4, t0 + min(2.4, gap * 0.4), first - 1.15, first - 0.25]], False
    end = min(t1 - 1.0, t0 + 6.5)
    return [[t0 + 0.15, t0 + 1.7, end - 0.7, end]], True


# ------------------------------------------------------------------ project
def duration(p):
    r = subprocess.run([ffmpeg(), '-hide_banner', '-i', str(p), '-map', '0:a:0', '-f', 'null', '-'], capture_output=True, text=True, encoding='utf8', errors='replace')
    m = re.findall(r'time=(\d+):(\d+):([\d.]+)', r.stderr)
    if r.returncode or not m:
        raise ValueError('the song could not be decoded: ' + r.stderr.strip().splitlines()[-1][:200])
    h, mi, s = m[-1]
    return int(h) * 3600 + int(mi) * 60 + float(s)


def timing(spec, base):
    """spec -> timing lines (the orchestrator sends them ready-made; from the command line they are worked out here)"""
    if spec.get('lines'):
        return spec['lines'], None
    tr = base / 'transcript.json'
    if spec.get('transcript'):
        segs = json.loads((base / spec['transcript']).read_text(encoding='utf8'))
    elif tr.exists():
        segs = json.loads(tr.read_text(encoding='utf8'))
    else:
        segs = wordtime.transcribe(base / spec['audio'], spec.get('lang'))
        tr.write_text(json.dumps(segs, ensure_ascii=False), encoding='utf8')
    if spec.get('lyrics'):
        return wordtime.align(parse_lyrics(base / spec['lyrics']), segs)
    return wordtime.draft(segs), None


def toml(d, prefix=''):
    """Enough TOML for a song.toml: JSON strings, numbers, booleans and lists are valid TOML as they are."""
    flat = {k: v for k, v in d.items() if not isinstance(v, dict) and not (isinstance(v, list) and v and isinstance(v[0], dict))}
    s = (f'[{prefix}]\n' if prefix else '') + ''.join(f'{k} = {json.dumps(v, ensure_ascii=False)}\n' for k, v in flat.items())
    for k, v in d.items():
        p = f'{prefix}.{k}' if prefix else k
        if isinstance(v, dict):
            s += toml(v, p)
        elif k not in flat:
            s += ''.join(f'[[{p}]]\n' + ''.join(f'{a} = {json.dumps(b, ensure_ascii=False)}\n' for a, b in x.items()) for x in v)
    return s


def build(spec, base, work):
    """Writes the engine project for one template. Returns dict(project, t0, t1, first, card, lines)."""
    tpl = names().get(spec['template'])
    if not tpl:
        raise ValueError(f"unknown template {spec['template']!r}; there are: {', '.join(names())}")
    audio = (base / spec['audio']).resolve()
    dur = duration(audio)
    lines, heard = timing(spec, base)
    d = float(spec.get('shift') or 0)
    lines = [_sub(L, [dict(w=clean(w['w']), start=max(0.0, w['start'] + d), end=max(0.05, w['end'] + d)) for w in L['words'] if clean(w['w'])])
             for L in lines if any(clean(w['w']) for w in L['words'])]
    lines = [L for L in lines if L['start'] < dur - 0.2]
    if not lines:
        raise ValueError('no lyric lines to show')
    title, artist = clean(spec['title']) or 'Untitled', clean(spec['artist'])
    bad = unsupported(' '.join(L['line'] for L in lines) + title + artist)
    if bad:
        raise ValueError(f"these letters are not in the template fonts (Latin alphabet only): {' '.join(bad[:12])}")
    t0, t1, use = window(lines, dur, spec.get('length', 'full'))
    cards, above = title_card(use[0]['start'], t0, t1)
    use = split(use)
    if tpl.get('chunk'):
        use = chunk(use, int(tpl['chunk']))
    stack = tpl.get('type', {}).get('layout') == 'stack'
    shown = cards[0][3] + 0.1
    img = spec.get('image') and (base / spec['image']).resolve()
    if img:
        import cv2
        if cv2.imread(str(img), cv2.IMREAD_REDUCED_COLOR_8) is None:
            print('the picture cannot be read: using the drawn sky')
            img = None
    sh = tpl['formats']['shorts']
    own, own_title, own_tag = tpl['type']['font'], tpl['title']['font'], sh.get('tag_style', {}).get('font', tpl['type']['font'])
    f_type, _ = face(own, SPARE, ''.join(L['line'] for L in use) + artist + (title if own_title == own else ''))
    fold = lambda s: face(f_type, f_type, s)[1]
    for L in use:
        L.update(line=fold(L['line']), words=[dict(w, w=fold(w['w'])) for w in L['words']])
    artist = fold(artist)
    f_title, _ = face(own_title, SPARE_SCRIPT if own_title != own else SPARE, title)
    f_tag, _ = face(own_tag, SPARE, title + artist)
    title = face(f_title, f_title, title)[1]
    ti = dict(cards=cards, title_display=wrap(title), credit_max_width=0.74)
    if above:                                                 # the card sits above the words, so it gets a smaller box
        ti.update(center=[0.45, 0.235], max_height=230, width=0.5, credit_size=30)
    song = dict(
        song=dict(title=title, artist=artist, audio=audio.as_posix(), look='templates/' + spec['template'], timing='timing.json'),
        output=dict(res='1080', fps=30, fade=[t0, t1]),
        backdrop=dict(type='image', file=img.as_posix()) if img else dict(type='procedural'),
        formats=dict(shorts=dict(title=ti)),
    )
    if f_type != own:
        song['type'] = dict(font=f_type, variation='')
    if f_title != own_title:
        song['title'] = dict(font=f_title, variation='')
    if stack:
        head = dict(tpl['formats']['shorts']['type']['header'], span=[t0, t1])
        head['from'] = shown if above or cards[0][0] > t0 else t0
        song['formats']['shorts']['type'] = dict(header=head)
        if above:                                             # the player header names the song from the first frame
            ti['enabled'] = False
            head['from'] = t0
    else:
        song['tags'] = [dict(text=title, kicker=artist, t0=shown, t1=t1 - 0.5)]
        song['formats']['shorts']['tag_style'] = dict(dict(pos=[0.07, 0.222], max_width=0.74, size=56, kicker_size=36, kicker_color='accent', shadow=0.7),
                                                      **dict(sh.get('tag_style', {}), font=f_tag))
    work.mkdir(parents=True, exist_ok=True)
    (work / 'song.toml').write_text(toml(song), encoding='utf8')
    (work / 'timing.json').write_text(json.dumps(dict(song=title, artist=artist, lines=use), ensure_ascii=False), encoding='utf8')
    return dict(project=work, t0=t0, t1=t1, dur=dur, lines=use, heard=heard,
                card=(cards[0][1] + cards[0][2]) / 2 if not (stack and above) else min(t1 - 0.5, use[0]['end']))


# ------------------------------------------------------------------ render + checks
def cores():
    n = os.cpu_count() or 4
    try:
        n = min(n, len(os.sched_getaffinity(0)))
    except AttributeError:
        pass
    try:                                                      # a container sees the host's cores; its quota is here
        q, p = Path('/sys/fs/cgroup/cpu.max').read_text().split()
        n = min(n, max(1, round(int(q) / int(p))))
    except (OSError, ValueError):
        pass
    return n


def loudness(audio, t0, t1):
    """Two-pass loudnorm for exactly this stretch, with the fades the cut needs."""
    fades = (f'afade=t=in:st=0:d={0.6 if t0 > 0.05 else 0.02},' f'afade=t=out:st={max(0, t1 - t0 - 1.4):.3f}:d=1.4')
    ln = f'loudnorm=I={LUFS}:TP={PEAK}:LRA=11'
    r = subprocess.run([ffmpeg(), '-hide_banner', '-nostats', '-ss', f'{t0:.4f}', '-t', f'{t1 - t0:.4f}', '-i', str(audio), '-map', '0:a:0',
                        '-af', f'{fades},{ln}:print_format=json', '-f', 'null', '-'], capture_output=True, text=True, encoding='utf8', errors='replace', check=True).stderr
    m = json.loads(r[r.rindex('{'):r.rindex('}') + 1])
    if m['input_i'] == '-inf':
        raise ValueError('this stretch of the song is silent')
    return (f"{fades},{ln}:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:"
            f"measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")


def qa(video, P):
    """out/qa.json, in the form the Creator OS orchestrator reads (deploy/CONTRACTS.md)."""
    C, fail = {}, []

    def ok(name, cond, val):
        C[name] = dict(ok=bool(cond), value=val)
        if not cond:
            fail.append(name)
    probe = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(video)], capture_output=True, text=True, check=True).stdout)
    v = next(s for s in probe['streams'] if s['codec_type'] == 'video')
    a = next((s for s in probe['streams'] if s['codec_type'] == 'audio'), {})
    dur, want = float(probe['format']['duration']), P['t1'] - P['t0']
    ok('size', (v['width'], v['height']) == (1080, 1920), f"{v['width']}x{v['height']}")
    ok('fps', abs(float(Fraction(v['avg_frame_rate'])) - 30) < 0.05, v['avg_frame_rate'])
    ok('codec', v['codec_name'] == 'h264' and v.get('pix_fmt') == 'yuv420p' and int(v.get('level', 0)) <= 42, f"{v['codec_name']} {v.get('pix_fmt')} level {v.get('level')}")
    ok('audio', a.get('sample_rate') == '48000', a.get('sample_rate'))
    ok('duration', abs(dur - want) < 0.35 and dur <= 180, round(dur, 2))
    ok('sync', abs(float(v.get('duration', dur)) - float(a.get('duration', dur))) < 0.25, f"video {v.get('duration')} audio {a.get('duration')}")
    per = {}
    for ln in subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=pts_time,size', '-of', 'csv=p=0', str(video)], capture_output=True, text=True).stdout.splitlines():
        f = ln.split(',')
        if len(f) >= 2 and f[0] not in ('', 'N/A'):
            per[int(float(f[0]))] = per.get(int(float(f[0])), 0) + int(f[1])
    peak = max(per.values()) * 8 / 1e6 if per else 0
    ok('bitrate_peak_mbps', peak <= 15.0, round(peak, 2))
    st = subprocess.run([ffmpeg(), '-hide_banner', '-nostats', '-i', str(video), '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True, encoding='utf8', errors='replace').stderr
    I, TP = re.findall(r'I:\s+(-?[\d.]+) LUFS', st), re.findall(r'Peak:\s+(-?[\d.]+) dBFS', st)
    li, tp = float(I[-1]) if I else -99.0, float(TP[-1]) if TP else -99.0
    ok('loudness_lufs', abs(li - LUFS) <= 1.5, li)
    ok('true_peak_dbtp', tp <= -1.0, tp)
    ok('text_in_safe_zone', P['extent'] <= P['room'] and P.get('right', 0) <= SAFE_X, f"widest line {P['extent']} px of {P['room']}, right edge {P.get('right', 'fixed')} of {SAFE_X}")
    ok('text_contrast', P['contrast'] >= 3.0, P['contrast'])
    ok('lines', len(P['lines']) > 0, len(P['lines']))
    why = [f"{k}: {C[k]['value']}" for k in fail]
    return dict({'pass': not fail}, duration_s=round(dur, 3), fail=fail, failures=why, reasons=why, checks=C,
                lyric=dict(t0=P['t0'], t1=P['t1'], lines=len(P['lines'])))


def legibility(R, P):
    """Contrast (WCAG ratio) of the settled text colour against the brightest fifth of the picture behind the lyrics, at the
    worst of nine moments, measured with the words switched off."""
    import numpy as np
    from .util import hexrgb
    cfg = R.cfg
    lin = lambda c: np.where(c / 255 <= 0.03928, c / 255 / 12.92, ((c / 255 + 0.055) / 1.055) ** 2.4) @ np.array([0.2126, 0.7152, 0.0722])
    x0, y0, x1, y1 = cfg['stage']['box']
    W, H = cfg['_W'], cfg['_H']
    draw, R.lyr.draw = R.lyr.draw, lambda img, *a: img
    worst = 99.0
    n = len(P['lines'])
    for k in sorted({int(i * (n - 1) / 8) for i in range(9)}):
        f = R.frame(int(P['lines'][k]['end'] * R.fps)).astype(np.float32)[int(y0 * H):int(y1 * H):6, int(x0 * W):int(x1 * W):6]
        bg = float(np.percentile(lin(f), 80))
        worst = min(worst, (float(lin(hexrgb(cfg['palette']['ink']))) + 0.05) / (bg + 0.05))
    R.lyr.draw = draw
    return round(worst, 2)


def venc():
    """The worker's own encoder settings ($DAN_TOOLS/venc.py: NVENC, level 4.2, capped); x264 with the same cap elsewhere."""
    tool = Path(os.environ.get('DAN_TOOLS', '/nonexistent')) / 'venc.py'
    if tool.exists():
        return subprocess.run([sys.executable, str(tool), 'args', 'final'], capture_output=True, text=True, check=True).stdout.strip()
    return '-c:v libx264 -preset veryfast -crf 20 -profile:v high -level:v 4.2 -maxrate 10M -bufsize 10M -pix_fmt yuv420p'


def make(spec_path, template=None, stills=(), res='1080', span=None):
    import numpy as np
    from PIL import Image
    from .render import Renderer, render
    spec_path = Path(spec_path).resolve()
    base = spec_path.parent
    spec = json.loads(spec_path.read_text(encoding='utf8'))
    spec['template'] = template or spec['template']
    P = build(spec, base, base / 'work' / spec['template'])
    print(f"{spec['template']}: {P['t0']:.1f}-{P['t1']:.1f} s of {P['dur']:.1f}, {len(P['lines'])} lines" + (f", {P['heard']:.0%} of the lyrics heard" if P['heard'] else ''), flush=True)
    out = base / 'out' / (spec['template'] if template else '')
    out.mkdir(parents=True, exist_ok=True)
    R = Renderer(config.load(P['project'], 'shorts', res))
    if stills:
        for t in stills:
            Image.fromarray(R.frame(int(round(t * R.fps)))).save(out / f'still_{t:06.2f}.jpg', quality=90)
        return P, out
    Image.fromarray(R.frame(int(P['card'] * R.fps))).save(out / 'thumb.jpg', quality=92)
    W = R.cfg['_W']
    P['extent'] = int(max([L.width for L in R.lyr.lines] if hasattr(R.lyr.lines[0], 'width') else [L['m'].shape[1] - 2 * L['pad'] for L in R.lyr.lines]))
    P['room'] = int((R.cfg['stage']['box'][2] - R.cfg['stage']['box'][0]) * W)
    if hasattr(R.lyr.lines[0], 'width'):                      # the camera zooms and drifts the words a little: the widest they get on screen
        c, tp, cx = R.cam, R.lyr.tp, R.lyr.cx[0] - 0.5
        z = c.z ** tp * (1 + float(R.cfg['motion'].get('beat_pulse', 0.022)))
        reach = lambda L, s: float(np.max(s * ((cx * W + L.jx) * z - c.x * tp * W) + L.width / 2 * z))
        P['right'] = int(max(W / 2 + reach(L, 1) for L in R.lyr.lines))
    P['contrast'] = legibility(R, P)
    R.close()
    os.environ['LVS_VENC'] = venc()
    n = cores()
    jobs = max(1, min(int(os.environ.get('LVS_JOBS', 0)) or n, 8))      # 8: NVENC session limit on consumer cards
    if span:
        P['t0'], P['t1'] = span
    render(P['project'], str(out / 'video.mp4'), 'shorts', res, P['t0'], P['t1'], jobs, loudness(base / spec['audio'], P['t0'], P['t1']), max(1, n // jobs))
    Q = qa(out / 'video.mp4', P)
    (out / 'qa.json').write_text(json.dumps(Q, indent=1), encoding='utf8')
    print('qa', 'pass' if Q['pass'] else Q['failures'], flush=True)
    return P, out


def selfcheck():
    W = lambda s, a, d=0.3: [dict(w=w, start=a + i * d, end=a + i * d + d * 0.9) for i, w in enumerate(s.split())]
    mk = lambda s, a, sec='V': _sub(dict(section=sec), W(s, a))
    L = [mk('one two three', 20), mk('four five six', 24), mk('my desire', 30), mk('seven eight', 34), mk('my desire', 40), mk('last line here', 200)]
    t0, t1, use = window(L, 260.0, 'full')
    assert t0 == 12.0 and t1 - t0 <= MAX_S and use[-1]['line'] == 'my desire', (t0, t1)                     # long intro trimmed, ends on a line
    assert title_card(use[0]['start'], t0, t1)[1] is False
    t0, t1, use = window(L, 260.0, 'hook')
    assert use[0]['line'] == 'my desire' and t0 == 27.0 and t1 <= t0 + HOOK_S
    t0, t1, use = window([mk('straight in', 0.2)], 30.0, 'full')
    assert t0 == 0 and title_card(use[0]['start'], t0, t1)[1] is True                                       # no intro: card above
    S = split([mk('a very long line that nobody could ever read on one phone screen at all', 1)])
    assert len(S) >= 2 and ' '.join(x['line'] for x in S).startswith('a very long line that') and all(len(x['words']) <= 8 for x in S)
    C = chunk([mk('I know you will love me', 1)])
    assert [x['line'] for x in C] == ['I know you', 'will love me'], [x['line'] for x in C]
    assert wrap('Desire') == 'Desire' and wrap('What A Wonderful World').count('\n') >= 1
    assert clean('E\u0323\u0301ko\u0301') == '\u1eb8k\u00f3' and not unsupported('\u1eb9 \u1ecd \u1e63 \u0129 \u0142') and unsupported('\u025b') == ['\u025b']
    for f in (SPARE, SPARE_SCRIPT):
        assert not lacks(f, '\u1eb9\u1ecd\u1e63\u1eb8\u1ecc\u1e62\u0129\u0169\u0105\u0119\u017c\u1ebf' + EXTRA + EXTRA.upper().replace('SS', '')), f
    assert face('BebasNeue.ttf', SPARE, 'hello')[0] == 'BebasNeue.ttf' and face('BebasNeue.ttf', SPARE, '\u1ecdm\u1ecd \u01f9') == (SPARE, '\u1ecdm\u1ecd n')
    assert HOOK.search('Chorus 2') and HOOK.search('Hook') and not HOOK.search('Pre-Chorus') and not HOOK.search('[pre chorus]')
    assert clean('don\u2019t \U0001F525 stop\u2026') == "don't stop..." and unsupported('hé Привет') and not unsupported('Señor été')
    x = tomllib.loads(toml(dict(song=dict(title='He said "hi" \\ bye', artist="O'Neil"), formats=dict(shorts=dict(title=dict(cards=[[1.0, 2.0, 3.0, 4.0]]))), tags=[dict(text='a', t0=1.5)])))
    assert x['song']['title'] == 'He said "hi" \\ bye' and x['formats']['shorts']['title']['cards'][0][3] == 4.0 and x['tags'][0]['t0'] == 1.5
    N = names()
    assert len(N) == 5 and all(t['label'] and t['queries'] and t['formats']['shorts']['stage']['box'][2] <= 0.83 for t in N.values())
    for n in N:                                                                                            # every key resolves through all the layers
        d = Path(os.environ.get('TEMP', '/tmp')) / 'lvs-selfcheck' / n
        d.mkdir(parents=True, exist_ok=True)
        (d / 'song.toml').write_text(toml(dict(song=dict(title='T', artist='A', audio='a.wav', look='templates/' + n))), encoding='utf8')
        c = config.load(d, 'shorts', '1080')
        assert (c['_W'], c['_H']) == (1080, 1920) and Path(config.find_font(c['type']['font'])).exists() and Path(config.find_font(c['title']['font'])).exists()
    print('shorts ok:', ', '.join(N))


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('spec', nargs='?')
    ap.add_argument('--template')
    ap.add_argument('--still', nargs='*', type=float, default=[])
    ap.add_argument('--res', default='1080')
    ap.add_argument('--span', nargs=2, type=float)
    a = ap.parse_args()
    if a.spec:
        make(a.spec, a.template, a.still, a.res, a.span)
    else:
        selfcheck()
