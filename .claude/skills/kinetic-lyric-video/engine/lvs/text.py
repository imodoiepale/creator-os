"""Kinetic typography. Every letter is its own sprite, so words can pop, slam, cascade, type on or echo,
ride the vocal, jump on the kick, and scatter on exit. Lines live in the camera's world with a small parallax,
so they float in front of the backdrop instead of being stuck to the glass.

Modes (picked per line from the song's structure and energy, overridable in song.toml):
  pop      the house signature: each word pops from 1.55x with an overshoot, lands lit in the accent colour, cools to ink
  slam     hooks / peaks: words crash in from 2.5x with a motion trail; the camera shakes on the hits
  cascade  melodic lines: letters drop in one after another with a little spin
  type     quiet, intimate lines: letters type on in time with the word, almost no motion
  echo     ad-libs in (brackets): smaller, off to the side, with two ghost repeats behind them"""
import json
import math
import random
import re

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from .config import find_font
from .util import back_out, clean_word, fs, hexrgb, sstep


def bounce_out(p):
    """0 -> 1 with two shrinking bounces (the classic easeOutBounce)."""
    n, d = 7.5625, 2.75
    if p < 1 / d:
        return n * p * p
    if p < 2 / d:
        p -= 1.5 / d
        return n * p * p + 0.75
    if p < 2.5 / d:
        p -= 2.25 / d
        return n * p * p + 0.9375
    p -= 2.625 / d
    return n * p * p + 0.984375

HOOK_RE = re.compile(r'(?<!pre)(?<!pre[- ])(hook|chorus|refrain|^h\d|^out|drop)', re.I)


class Fonts:
    def __init__(self, path, variation=None):
        self.path, self.var, self.c = path, variation, {}

    def __call__(self, px):
        px = max(4, int(px))
        if px not in self.c:
            f = ImageFont.truetype(self.path, px)
            if self.var:
                try:
                    f.set_variation_by_name(self.var)
                except Exception:
                    pass
            self.c[px] = f
        return self.c[px]


class Typesetter:
    SUP = 1.5

    def __init__(self, cfg):
        ty = cfg['type']
        self.K = cfg['_K']
        self.fonts = Fonts(find_font(ty['font']), ty.get('variation'))
        self.base = ty['size'] * self.K
        self.track = float(ty.get('tracking', 0.0))
        self.case = ty.get('case', 'as-is')
        self.gcache = {}

    def fix_case(self, w):
        return w.upper() if self.case == 'upper' else w.lower() if self.case == 'lower' else w

    def glyph(self, ch, px):
        key = (ch, int(px))
        if key not in self.gcache:
            f = self.fonts(px * self.SUP)
            bb = f.getbbox(ch)
            pad = int(6 * self.SUP * self.K) + 2
            w, h = max(1, bb[2] - bb[0]) + 2 * pad, max(1, bb[3] - bb[1]) + 2 * pad
            im = Image.new('L', (w, h), 0)
            ImageDraw.Draw(im).text((pad - bb[0], pad - bb[1]), ch, font=f, fill=255)
            m = np.asarray(im, np.float32) / 255
            # centre of the mask relative to the pen (top-left anchor), in output px
            cx = (bb[0] - pad + w / 2) / self.SUP
            cy = (bb[1] - pad + h / 2) / self.SUP
            self.gcache[key] = (m, cx, cy)
        return self.gcache[key]

    def word(self, w, px):
        f = self.fonts(px * self.SUP)
        chars = []
        for i, ch in enumerate(w):
            if ch == ' ':
                continue
            pen = f.getlength(w[:i]) / self.SUP + self.track * px * i
            m, cx, cy = self.glyph(ch, px)
            chars.append(dict(ch=ch, m=m, x=pen + cx, y=cy))
        width = f.getlength(w) / self.SUP + self.track * px * max(0, len(w) - 1)
        asc = self.fonts(px).getbbox('Hx')
        return chars, width, (asc[1] + asc[3]) / 2


class Line:
    def __init__(self, d, idx, ts, cfg, mode, role, rnd, fit=1.0):
        K = ts.K
        mo = cfg['motion']
        self.idx, self.mode, self.role = idx, mode, role
        self.t0, self.t1, self.text = d['start'], d['end'], d['line']
        self.slot = 'aux' if mode == 'echo' else 'main'
        emph = set(clean_word(w) for w in cfg['type'].get('emphasis', []))
        size = ts.base * {'slam': float(mo.get('slam_scale', 1.22)), 'echo': 0.62, 'type': 0.92}.get(mode, 1.0) * fit
        raw = d['line'].split(' ')
        times = [(w['start'], w['end']) for w in d['words']]
        while len(times) < len(raw):
            times.append(times[-1])
        self.words = []
        paren = False
        for w, (ws, we) in zip(raw, times):
            if w.startswith('('):
                paren = True
            p_here = paren and mode != 'echo'
            e = clean_word(w) in emph
            px = size * (float(cfg['type'].get('emphasis_scale', 1.2)) if e else 1.0) * (0.72 if p_here else 1.0)
            disp = ts.fix_case(w)
            chars, width, mid = ts.word(disp, px)
            self.words.append(dict(w=disp, ws=ws, we=we, emph=e, paren=p_here, px=px, chars=chars, wd=width, mid=mid,
                                   rot0=rnd.uniform(-9, 9)))
            if w.endswith(')'):
                paren = False
        # translation (lyrics.txt `line || translation`): smaller, unlit words on their own rows under the sung ones,
        # shown for the whole line (they are read, not sung)
        self.n_main = len(self.words)
        gl = (d.get('gloss') or '').split()
        if gl:
            gpx = size * float(cfg['type'].get('gloss_scale', 0.6))
            g0 = d['start'] + 0.12
            for w in gl:
                chars, width, mid = ts.word(w, gpx)
                self.words.append(dict(w=w, ws=g0, we=d['end'], emph=False, paren=True, gloss=True, px=gpx, chars=chars,
                                       wd=width, mid=mid, rot0=0.0))
        # rows: as few as fit, balanced
        maxw = cfg['_maxw'] * (1.0 if mode != 'echo' else 0.8)
        sp = [ts.fonts(max(a['px'], b['px'])).getlength(' ') * 1.02 for a, b in zip(self.words, self.words[1:])]
        wd = [w['wd'] for w in self.words]

        def rw(a, b):
            return sum(wd[a:b]) + sum(sp[a:b - 1])

        def breaks(lo, n):
            """balanced row breaks for words lo..n-1 (1-3 rows, as few as fit)"""
            tot = rw(lo, n)
            nrows = min(1 if tot <= maxw else 2 if tot <= 2 * maxw * 0.98 else 3, n - lo)
            best, bestv = [n], 1e18
            if nrows == 2:
                for k in range(lo + 1, n):
                    v = max(rw(lo, k), rw(k, n))
                    if v < bestv:
                        best, bestv = [k, n], v
            elif nrows >= 3:
                for k1 in range(lo + 1, n - 1):
                    for k2 in range(k1 + 1, n):
                        v = max(rw(lo, k1), rw(k1, k2), rw(k2, n))
                        if v < bestv:
                            best, bestv = [k1, k2, n], v
            return best
        n = len(self.words)
        best = breaks(0, self.n_main)
        nmain_rows = len(best)
        if n > self.n_main:
            best += breaks(self.n_main, n)
        rowh = float(cfg['type'].get('row_height', 1.3)) * size
        growh = rowh * float(cfg['type'].get('gloss_scale', 0.6)) * 1.05
        ys, yy = [], 0.0
        for r in range(len(best)):
            ys.append(yy)
            yy += (rowh if r + 1 < nmain_rows else growh * (1.25 if r + 1 == nmain_rows else 1.0))
        mid_y = (ys[0] + ys[-1]) / 2
        a = 0
        self.width = 0
        nr = len(best)
        gi = 0
        for r, b in enumerate(best):
            w_ = rw(a, b)
            self.width = max(self.width, w_)
            x = -w_ / 2
            y = ys[r] - mid_y
            for k in range(a, b):
                W_ = self.words[k]
                W_['x0'], W_['y0'] = x, y - W_['mid']
                for ci, c in enumerate(W_['chars']):
                    c['lx'], c['ly'] = x + c['x'], y - W_['mid'] + c['y']
                    c['ci'], c['gi'] = ci, gi
                    gi += 1
                    c['dir'] = rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)
                W_['cx'] = x + W_['wd'] / 2
                x += W_['wd'] + (sp[k] if k < len(sp) else 0)
            a = b
        if cfg['type'].get('fit') and self.width > maxw * 1.01 and fit > 0.35:      # one long word, or a line too long for 3 rows
            return self.__init__(d, idx, ts, cfg, mode, role, rnd, fit * max(0.5, maxw / self.width * 0.99))
        self.nrows = nr
        self.half_h = (ys[-1] - ys[0]) / 2 + size * 0.55
        tilt = mo.get('tilt', [1.0, 2.6])
        self.rot = (1 if idx % 2 else -1) * rnd.uniform(*tilt) * (0.5 if mode == 'slam' else 1.0)
        jit = mo.get('jitter', [34, 12])
        self.jx, self.jy = rnd.uniform(-jit[0], jit[0]) * K, rnd.uniform(-jit[1], jit[1]) * K
        if mode == 'echo':
            self.rot = -2.5 * (1 if idx % 2 else -1)
        m = self.width * 0.32 + 200 * K
        self.cw, self.ch = int(self.width + 2 * m), int(2 * self.half_h + 2 * (110 + 70) * K + 2 * 90 * K)
        self.ox, self.oy = self.cw / 2, self.ch / 2
        self._ornament(cfg, K, size)
        self.vis0 = self.words[0]['ws'] - 0.08

    def _ornament(self, cfg, K, size):
        kind = cfg['type'].get('ornament', 'kanga') if self.mode not in ('echo', 'type') else 'none'
        self.orn = None
        if kind == 'none':
            return
        ow = self.width + 40 * K
        y = int(self.oy + self.half_h + 18 * K * size / (92 * K))
        o = np.zeros((self.ch, self.cw), np.float32)
        S8 = 8
        k = 0
        step = 19.0 * K
        if kind == 'rule':
            cv2.line(o, (int(self.ox - ow / 2) * S8, y * S8), (int(self.ox + ow / 2) * S8, y * S8), 1.0, max(1, int(2.2 * K)) * S8 // 4, cv2.LINE_AA, 3)
        else:
            for x in np.arange(-ow / 2, ow / 2 + 1, step if kind == 'kanga' else step * 0.8):
                cx = int(self.ox + x)
                if kind == 'dots' or k % 3 == 1:
                    cv2.circle(o, (cx * S8, y * S8), int(2 * S8 * K), 1.0, -1, cv2.LINE_AA, 3)
                else:
                    pts = np.array([(cx, y - 6 * K), (cx + 5 * K, y), (cx, y + 6 * K), (cx - 5 * K, y)], np.float32) * S8
                    cv2.fillPoly(o, [pts.astype(np.int32)], 1.0, cv2.LINE_AA, 3)
                k += 1
        self.orn, self.orn_x0, self.orn_w = o, self.ox - ow / 2, ow
        ys = np.nonzero(o.any(1))[0]
        self.orn_ys = (int(ys[0]), int(ys[-1]) + 1) if len(ys) else None

    # ------------------------------------------------------------------ per-letter motion
    def char_state(self, W_, c, t, ex, F, K, cfg):
        """-> list of copies (dx, dy, scale, rot, alpha) for this letter, and how lit it is (accent 0..1)"""
        ws, we = W_['ws'], W_['we']
        ci, nc = c['ci'], len(W_['chars'])
        m = self.mode
        copies = []

        def entrance(tt):
            if W_.get('gloss'):                           # translation: a quiet rise-and-fade under the line
                p = (tt - ws) / 0.4
                if p <= 0:
                    return None
                q = fs(0, 1, p)
                return (0, 10 * K * (1 - q), 1.0, 0, q * 0.9)
            if m == 'bounce':
                # every letter drops in on its own beat and lands with a squash, like a game piece hitting the board
                p = (tt - (ws - 0.14 + ci * 0.035)) / 0.5
                if p <= 0:
                    return None
                p = min(p, 1.0)
                h = bounce_out(p)
                sq = 1 + 0.22 * math.exp(-((p - 0.36) / 0.07) ** 2)     # squash at first contact
                return (0, -70 * K * (1 - h), sq, W_['rot0'] * 0.6 * (1 - h), fs(0, 0.18, p))
            if m == 'slam':
                p = (tt - (ws - 0.05)) / 0.15
                if p <= 0:
                    return None
                e = back_out(min(p, 1.0), 1.2)
                return (0, 0, 2.5 - 1.5 * e, W_['rot0'] * 0.5 * (1 - e), fs(0, 0.25, p))
            if m == 'cascade':
                d = ci / max(1, nc - 1) * min(0.3, (we - ws) * 0.6)
                p = (tt - (ws - 0.04 + d)) / 0.3
                if p <= 0:
                    return None
                e = back_out(min(p, 1.0))
                return (0, 42 * K * (1 - e), 1 + 0.25 * (1 - e), (14 if ci % 2 else -14) * (1 - e), fs(0, 0.35, p))
            if m == 'type':
                tc = ws - 0.03 + ci / max(1, nc) * max(0.05, (we - ws) * 0.85)
                p = (tt - tc) / 0.07
                if p <= 0:
                    return None
                q = fs(0, 1, p)
                return (0, 0, 1.12 - 0.12 * q, 0, q)
            # pop + echo
            big = 1.55 if m == 'pop' else 1.25
            p = (tt - (ws - 0.06 + ci * 0.012)) / 0.26
            if p <= 0:
                return None
            e = back_out(min(p, 1.0))
            return (0, 26 * K * (1 - e), big - (big - 1) * e, W_['rot0'] * (1 - e), fs(0, 0.3, p))

        s = entrance(t)
        if s is None:
            return [], 0.0
        dx, dy, sc, rot, a = s
        # alive: letters ride the vocal, the word being sung jumps on the kick
        wave = float(cfg['motion'].get('letter_wave', 0.6))
        if wave:
            dy += wave * 4.0 * K * F['vocal'] * math.sin(2 * math.pi * 1.1 * t + c['gi'] * 0.6)
        if ws <= t <= we + 0.1 and not W_.get('gloss'):
            sc *= 1 + 0.06 * F['kick']
            if m == 'bounce':                             # the sung word hops letter by letter as the voice crosses it
                tc = ws + (we - ws) * (ci + 0.5) / max(nc, 1)
                dy -= 16 * K * math.exp(-((t - tc) / 0.075) ** 2)
        if W_['paren']:
            a *= 0.8
        # exit
        if ex > 0 and self.exit == 'scatter':
            d0, d1, d2 = c['dir']
            q = ex ** 1.4
            vx = (c['lx'] / max(self.width / 2, 1)) * 0.7 + d0 * 0.6
            dx += vx * 150 * K * q
            dy += (d1 * 0.8 - 0.5) * 110 * K * q
            sc *= 1 + 0.6 * q
            rot += d2 * 55 * q
            a *= (1 - ex) ** 1.2
        copies.append((dx, dy, sc, rot, a))
        if m == 'slam':
            for lag, ga in ((0.045, 0.32), (0.09, 0.15)):
                g = entrance(t - lag)
                if g is not None and (t - ws) < 0.3:
                    copies.append((g[0] + dx, g[1] + dy, g[2] * (sc / max(s[2], 1e-6)), g[3], g[4] * ga * (1 - ex)))
        if m == 'echo':
            for (ox, oy, ga, lag) in ((7, 5, 0.35, 0.09), (14, 10, 0.18, 0.18)):
                g = entrance(t - lag)
                if g is not None:
                    copies.append((g[0] + dx + ox * K, g[1] + dy + oy * K, g[2], g[3], g[4] * ga * (1 - ex)))
        # lit: the word being sung burns in the accent colour, then cools to ink; emphasis words stay lit
        if W_.get('gloss'):
            k = 0.0
        elif m == 'type':
            k = 1.0 if W_['emph'] else 0.0
        elif W_['emph'] or m == 'echo':
            k = 1.0
        else:
            k = 1 - fs(we + 0.08, we + 0.42, t)
        return copies, k

    def render(self, t, F, K, cfg, ex):
        """Line canvas with 4 alpha channels: shadow-under-ink, shadow-under-accent, ink, accent.
        Letters are placed first and only their bounding box is allocated (the full canvas is mostly empty margin)."""
        stamps = []
        SUP = Typesetter.SUP
        SO = cfg['type'].get('shadow_offset', 5) * K
        sha = float(cfg['type'].get('shadow_alpha', 0.42))
        x0b, y0b, x1b, y1b = self.cw, self.ch, 0, 0
        for W_ in self.words:
            if t < W_['ws'] - 0.12:
                continue
            for c in W_['chars']:
                copies, k = self.char_state(W_, c, t, ex, F, K, cfg)
                m = c['m']
                mh, mw = m.shape
                for j, (dx, dy, sc, rot, a) in enumerate(copies):
                    if a <= 0.004:
                        continue
                    dest = (self.ox + c['lx'] + dx, self.oy + c['ly'] + dy)
                    s = sc / SUP
                    bw = int(max(mw, mh) * s * 1.5) + 6
                    bx, by = int(dest[0] - bw / 2), int(dest[1] - bw / 2)
                    M = cv2.getRotationMatrix2D((mw / 2, mh / 2), rot, s)
                    M[0, 2] += dest[0] - mw / 2 - bx
                    M[1, 2] += dest[1] - mh / 2 - by
                    w = cv2.warpAffine(m, M, (bw, bw), flags=cv2.INTER_LINEAR) * a
                    chans = ((0, w * (1 - k) * sha, SO), (1, w * k * sha * 0.72, SO), (2, w * (1 - k), 0), (3, w * k, 0)) if j == 0 \
                        else ((2, w * (1 - k), 0), (3, w * k, 0))
                    for ch, val, off in chans:
                        yy0, xx0 = by + int(off), bx + int(off)
                        ya, xa = max(0, yy0), max(0, xx0)
                        yb, xb = min(self.ch, yy0 + bw), min(self.cw, xx0 + bw)
                        if yb > ya and xb > xa:
                            stamps.append((ch, ya, yb, xa, xb, val[ya - yy0:yb - yy0, xa - xx0:xb - xx0]))
                            x0b, y0b, x1b, y1b = min(x0b, xa), min(y0b, ya), max(x1b, xb), max(y1b, yb)
        q = 0
        if self.orn is not None:
            q = fs(0, 1, (t - self.t0) / max(0.6, self.t1 - self.t0))
            if q > 0 and self.orn_ys is not None:
                ys0, ys1 = self.orn_ys
                x0b, y0b, x1b, y1b = min(x0b, int(self.orn_x0)), min(y0b, ys0), max(x1b, int(self.orn_x0 + self.orn_w) + 1), max(y1b, ys1)
        if x1b <= x0b:
            return None, (0, 0)
        C = np.zeros((y1b - y0b, x1b - x0b, 4), np.float32)
        for ch, ya, yb, xa, xb, v in stamps:
            c_ = C[ya - y0b:yb - y0b, xa - x0b:xb - x0b, ch]
            np.maximum(c_, v, out=c_)
        if q > 0 and self.orn_ys is not None:
            # the ornament only has ink on rows ys0..ys1; elsewhere max(C, 0) changes nothing
            edge = self.orn_x0 + q * self.orn_w
            rev = np.clip((edge - np.arange(x0b, x1b, dtype=np.float32)) / (10.0 * K), 0, 1)[None, :]
            fade = 1 - ex if self.exit == 'scatter' else 1.0
            r0, r1 = max(ys0, y0b), min(ys1, y1b)
            c_ = C[r0 - y0b:r1 - y0b, :, 3]
            np.maximum(c_, self.orn[r0:r1, x0b:x1b] * rev * 0.85 * fade, out=c_)
        return C, (x0b, y0b)


class Lyrics:
    def __init__(self, cfg, F, timing_path=None):
        self.cfg = cfg
        W, H, K = cfg['_W'], cfg['_H'], cfg['_K']
        self.K = K
        st = cfg['stage']
        bx = st['box']
        self.cx = st.get('center', [(bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2])
        cfg['_maxw'] = min(float(cfg['type'].get('max_width', 0.51)) * W, (bx[2] - bx[0]) * W * 0.96)
        mrg = 0.12
        self.roi = (max(0, int((bx[0] - mrg) * W)), max(0, int((bx[1] - mrg) * H)),
                    min(W, int((bx[2] + mrg) * W)), min(H, int((bx[3] + mrg) * H)))
        x0, y0, x1, y1 = self.roi
        rng = np.random.default_rng(5)
        g = cv2.GaussianBlur(rng.normal(size=(y1 - y0, x1 - x0)).astype(np.float32), (0, 0), 1.2 * K)
        grit = float(cfg['type'].get('grit', 0.55))
        self.grit = np.clip(1.0 - grit * sstep(1.3, 2.3, g / g.std()), 0, 1).astype(np.float32)[:, :, None]
        pal = cfg['palette']
        self.cols = [hexrgb(pal.get('shadow', pal['accent'])), hexrgb(pal.get('shadow2', pal['ink'])), hexrgb(pal['ink']), hexrgb(pal['accent'])]
        self.colm = np.stack(self.cols, 1).astype(np.float32)     # 3x4: layer weights -> rgb, for cv2.transform
        self.material = cfg['type'].get('material', 'print')
        self.halo_col = hexrgb(pal.get('halo', pal.get('paper', '#F2DDB5')))
        self.glow_col = hexrgb(pal.get('glow', pal['accent']))
        self.F = F
        tj = json.load(open(timing_path or cfg['song']['timing'], encoding='utf8'))
        ts = Typesetter(cfg)
        rnd = random.Random(7)
        modes = assign_modes(tj['lines'], F, cfg)
        self.lines = [Line(d, i, ts, cfg, m, r, rnd) for i, (d, (m, r)) in enumerate(zip(tj['lines'], modes))]
        for slot in ('main', 'aux'):
            Ls = [L for L in self.lines if L.slot == slot]
            for i, L in enumerate(Ls):
                nxt = Ls[i + 1].vis0 + 0.08 if i + 1 < len(Ls) else 1e9
                natural = L.t1 + (0.85 if slot == 'main' else 0.5)
                L.exit = cfg['motion'].get('exit_' + L.mode, 'scatter' if L.mode == 'slam' else 'drift')
                if nxt - 0.12 < natural:
                    L.ex0, L.exd = nxt - 0.13, 0.24
                else:
                    L.ex0, L.exd = natural, (0.4 if L.exit == 'scatter' else 0.5)
        self.slam_times = sorted(w['ws'] + 0.1 for L in self.lines if L.mode == 'slam'
                                 for k, w in enumerate(L.words) if k == 0 or w['emph'])
        tp = cfg['camera'].get('text_parallax', 0.3)
        self.tp = float(tp)

    def summary(self):
        from collections import Counter
        return dict(Counter(L.mode for L in self.lines))

    def draw(self, img, t, i, cam, kick):
        F = dict(vocal=float(self.F.vocal[min(i, self.F.n - 1)]), kick=kick)
        x0, y0, x1, y1 = self.roi
        roi = img[y0:y1, x0:x1]
        W, H, K = self.cfg['_W'], self.cfg['_H'], self.K
        cxw, cyw, cz, cr = cam
        tp = self.tp
        beat = self.F.beats
        bi = np.searchsorted(beat, t) - 1
        pulse = 1 + float(self.cfg['motion'].get('beat_pulse', 0.022)) * (math.exp(-(t - beat[bi]) / 0.11) if bi >= 0 else 0)
        for L in self.lines:
            if t < L.vis0 or t > L.ex0 + L.exd:
                continue
            ex = fs(L.ex0, L.ex0 + L.exd, t)
            C, (ox, oy) = L.render(t, F, K, self.cfg, ex)
            if C is None:
                continue
            drift = L.exit == 'drift'
            sc = (1 - 0.12 * ex * drift) * (pulse if t <= L.t1 + 0.3 else 1.0) * cz ** tp
            rot = L.rot + 3 * ex * drift + cr * tp
            # where the line sits in the frame, then the camera's (reduced) move applied around the frame centre
            px = self.cx[0] * W + L.jx
            py = self.cx[1] * H + L.jy - 88 * K * ex ** 0.85 * drift
            if L.slot == 'aux':
                # ad-libs hang under whatever main line is up (or under the stage centre), off to the right
                host = [M_ for M_ in self.lines if M_.slot == 'main' and M_.vis0 <= t <= M_.ex0 + M_.exd]
                below = max([M_.half_h for M_ in host], default=0.0)
                px += 0.07 * W
                py += below + L.half_h + 64 * K
            px = W / 2 + (px - W / 2) * cz ** tp - cxw * tp * W
            py = H / 2 + (py - H / 2) * cz ** tp - cyw * tp * H
            M = cv2.getRotationMatrix2D((L.ox - ox, L.oy - oy), rot, sc)
            M[0, 2] += px - x0 - (L.ox - ox)
            M[1, 2] += py - y0 - (L.oy - oy)
            # warp only onto the window the canvas can reach (its corners grown by a bilinear tap), not the whole stage:
            # outside it the warp is exactly 0 and compositing 0 is a no-op
            hc, wc = C.shape[:2]
            q = M @ np.array([[-1, wc, -1, wc], [-1, -1, hc, hc], [1, 1, 1, 1]], np.float64)
            ax0, ay0 = max(0, int(math.floor(q[0].min())) - 2), max(0, int(math.floor(q[1].min())) - 2)
            ax1, ay1 = min(x1 - x0, int(math.ceil(q[0].max())) + 3), min(y1 - y0, int(math.ceil(q[1].max())) + 3)
            if ax1 <= ax0 or ay1 <= ay0:
                continue
            M[0, 2] -= ax0
            M[1, 2] -= ay0
            A = cv2.warpAffine(C, M, (ax1 - ax0, ay1 - ay0), flags=cv2.INTER_LINEAR)
            if L.exit == 'drift':
                A *= (1 - ex)
            self.composite(roi, A, ax0, ay0)
        return img

    @staticmethod
    def _spread(sm, shape):
        """Upsample a soft quarter-res field to the stage and return it with the stage window where it is non-zero
        (bilinear taps reach one small pixel either side), so the full-res blend can skip the rest."""
        rows, cols = np.flatnonzero(sm.any(1)), np.flatnonzero(sm.any(0))
        if not len(rows):
            return None, None
        up = cv2.resize(sm, (shape[1], shape[0]), interpolation=cv2.INTER_LINEAR)
        fy, fx = shape[0] / sm.shape[0], shape[1] / sm.shape[1]
        win = (slice(max(0, int((rows[0] - 0.5) * fy) - 2), min(shape[0], int((rows[-1] + 1.5) * fy) + 2)),
               slice(max(0, int((cols[0] - 0.5) * fx) - 2), min(shape[1], int((cols[-1] + 1.5) * fx) + 2)))
        return up[win], win

    def composite(self, roi, A, ox, oy):
        """A is the warped line on roi[oy:oy+h, ox:ox+w] (zero elsewhere). Glow and halo spread past it, so they are
        built on the whole stage grid (same /4 grid and blur borders as always) but blended only where they are non-zero."""
        h, w = A.shape[:2]
        if self.material == 'glow':
            s = 4
            a = np.zeros(roi.shape[:2], np.float32)
            np.add(A[:, :, 2], A[:, :, 3], out=a[oy:oy + h, ox:ox + w])
            sm = cv2.resize(a, (a.shape[1] // s, a.shape[0] // s), interpolation=cv2.INTER_AREA)
            g = cv2.GaussianBlur(sm, (0, 0), 3.5 * self.K) * 1.6 + cv2.GaussianBlur(sm, (0, 0), 10 * self.K) * 1.2
            g, win = self._spread(g, a.shape)
            if win is not None:     # r += (255 - r) * glow colour * g, with the 3-channel maths in place in cv2
                r = roi[win]
                g = np.clip(g, 0, 1)
                gm = cv2.merge([g * np.float32(c) for c in self.glow_col / 255 * float(self.cfg['type'].get('glow', 0.8))])
                d = 255 - r
                cv2.multiply(d, gm, dst=d)
                cv2.add(r, d, dst=r)
        halo = float(self.cfg['type'].get('halo', 0.0))
        if halo > 0:      # a soft wash of the paper colour behind the words, for busy backdrops
            a = np.zeros(roi.shape[:2], np.float32)
            a[oy:oy + h, ox:ox + w] = A.max(2)
            sm = cv2.resize(a, (a.shape[1] // 4, a.shape[0] // 4), interpolation=cv2.INTER_AREA)
            sm = cv2.GaussianBlur(cv2.dilate(sm, np.ones((3, 3), np.uint8)), (0, 0), 6 * self.K)
            sm, win = self._spread(sm, a.shape)
            if win is not None:
                hh = np.clip(sm * 2.2, 0, 1)[..., None] * halo
                r = roi[win]
                r *= 1 - hh
                r += self.halo_col[None, None, :] * hh
        # the four layers go over the backdrop in order (shadows, ink, accent); folded into one pass:
        # roi * prod(1 - a_i) + sum_i col_i * a_i * prod_{j>i}(1 - a_j), with the plane maths on single channels in cv2
        roi = roi[oy:oy + h, ox:ox + w]
        a = list(cv2.split(A))
        if self.material == 'print':
            gr = np.ascontiguousarray(self.grit[oy:oy + h, ox:ox + w, 0])
            a = [cv2.multiply(p, gr) for p in a]
        keep = np.ones((h, w), np.float32)
        for i in (3, 2, 1, 0):
            nk = cv2.subtract(1.0, a[i])
            a[i] = cv2.multiply(a[i], keep)
            keep = cv2.multiply(keep, nk)
        P = cv2.transform(cv2.merge(a), self.colm)
        roi *= keep[..., None]
        roi += P


def assign_modes(lines, F, cfg):
    mo = cfg['motion']
    table = {'verse': 'pop', 'verse_b': 'cascade', 'hook': 'slam', 'hook_long': 'pop', 'soft': 'type', 'adlib': 'echo', **mo.get('modes', {})}
    overrides = {o['index']: o['mode'] for o in cfg.get('line', []) if 'index' in o}
    by_text = {o['text'].lower(): o['mode'] for o in cfg.get('line', []) if 'text' in o}
    named = any(HOOK_RE.search(d.get('section', '') or '') for d in lines)
    counts = {}
    for d in lines:
        counts[d['line'].lower()] = counts.get(d['line'].lower(), 0) + 1
    out = []
    run, last_sec = 0, None
    for i, d in enumerate(lines):
        sec = d.get('section', '')
        if sec != last_sec:
            run += 1
            last_sec = sec
        txt = d['line'].strip()
        level = F.sec_level[F.section_at(d['start'] + 0.05)]
        if re.fullmatch(r'\([^()]*\)', txt):
            role = 'adlib'
        elif HOOK_RE.search(sec or '') or (not named and counts[txt.lower()] >= 2 and level != 'low'):
            role = 'hook' if len(d['words']) <= int(mo.get('slam_max_words', 5)) else 'hook_long'
        elif level == 'low':
            role = 'soft'
        else:
            role = 'verse_b' if (mo.get('alternate_verses', True) and run % 2 == 0) else 'verse'
        mode = table.get(role, table.get('verse', 'pop'))
        if not mo.get('auto_modes', True) and role != 'adlib':
            mode = table.get('verse', 'pop')
        mode = overrides.get(i, by_text.get(txt.lower(), mode))
        out.append((mode, role))
    return out
