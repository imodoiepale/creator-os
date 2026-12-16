"""Signature title card: the song title writes itself in a script hand (stroke order from a geodesic walk through
each letter), then the artist credit fades up in tracked capitals. Shown over the intro and outro instrumentals.
Also the small channel mark, if the channel has one."""
import hashlib
import json
import os
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from .config import find_font
from .util import ease_io, hexrgb


def _order(mask, rows=1):
    from .dsp import geodesic
    n, lab, st, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8), connectivity=8)
    row = lambda i: int((st[i, cv2.CC_STAT_TOP] + st[i, cv2.CC_STAT_HEIGHT] / 2) * rows / mask.shape[0])     # written row by row
    comps = sorted((row(i), st[i, cv2.CC_STAT_LEFT], i) for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 8)
    T = np.full(mask.shape, np.inf, np.float32)
    cur = 0.0
    for _r, _x, i in comps:
        ys, xs = np.nonzero(lab == i)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        sel = lab[y0:y1, x0:x1] == i
        k = int(np.argmin(xs + (ys.max() - ys) * 0.15))
        d = geodesic(sel, (ys[k] - y0, xs[k] - x0))
        d = np.where(np.isfinite(d), d, np.nan).astype(np.float32)
        sub = cur + d
        T[y0:y1, x0:x1][sel] = sub[sel]
        cur = float(np.nanmax(sub)) + 30
    fin = np.isfinite(T)
    T[fin] /= T[fin].max()
    return T


class Title:
    def __init__(self, cfg, lyr_lines, dur):
        ti = cfg['title']
        self.on = ti.get('enabled', True)
        W, H, K = cfg['_W'], cfg['_H'], cfg['_K']
        self.K = K
        pal = cfg['palette']
        tc = ti.get('color', 'ink')
        self.col = hexrgb(tc if tc.startswith('#') else pal[tc])
        cc = ti.get('credit_color', 'accent')
        self.ccol = hexrgb(cc if cc.startswith('#') else pal[cc])
        st = cfg['stage']
        bx = st['box']
        self.center = ti.get('center') or st.get('center', [(bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2])
        s = cfg['song']
        cards = ti.get('cards', 'auto')
        if cards == 'auto':
            cards = []
            first = lyr_lines[0]['start'] if lyr_lines else dur
            if first >= 6.5:
                a = min(2.0, first * 0.15)
                cards.append((a, a + min(4.5, (first - a) * 0.45), first - 2.4, first - 0.5))
            last = lyr_lines[-1]['end'] if lyr_lines else 0
            if dur - last >= 7:
                a = last + 1.6
                cards.append((a, a + 4.0, 999, 1000))
        self.cards = [tuple(c) for c in cards]
        if not self.on or not self.cards:
            self.on = False
            return
        SS = 2
        key = hashlib.md5(json.dumps([ti.get('title_display') or s.get('title_display', s['title']), ti.get('font'), ti.get('variation'), ti.get('case'), ti.get('line_gap'), W, H, ti.get('width'), ti.get('max_height')]).encode()).hexdigest()[:10]
        cache = Path(cfg['_cache']) / f'title_{key}.npz'
        if cache.exists():
            d = np.load(cache)
            self.tau, self.mask = d['tau'], d['mask']
        else:
            tf = ImageFont.truetype(find_font(ti.get('font', 'Zapfino.ttf')), 230)
            if ti.get('variation'):
                tf.set_variation_by_name(ti['variation'])
            text = ti.get('title_display') or s.get('title_display', s['title'])
            text = text.upper() if ti.get('case') == 'upper' else text
            kw = dict(font=tf, align='center', spacing=float(ti.get('line_gap', 0.0)) * 230)
            bb = [int(v) for v in ImageDraw.Draw(Image.new('L', (8, 8))).multiline_textbbox((0, 0), text, **kw)]
            im = Image.new('L', (bb[2] - bb[0] + 60, bb[3] - bb[1] + 60), 0)
            ImageDraw.Draw(im).multiline_text((30 - bb[0], 30 - bb[1]), text, fill=255, **kw)
            tm = np.array(im)
            tw = float(ti.get('width', 0.4)) * min(W, H * 16 / 9)
            sc = min(tw * SS / tm.shape[1], float(ti.get('max_height', 330)) * K * SS / tm.shape[0])
            tm = cv2.resize(tm, None, fx=sc, fy=sc, interpolation=cv2.INTER_AREA)
            tm = cv2.dilate(tm, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
            mask = tm.astype(np.float32) / 255 > 0.5
            self.tau = _order(mask, text.count('\n') + 1)
            self.mask = mask
            part = cache.with_name(f'{cache.stem}.{os.getpid()}.npz')      # render workers build it at the same time
            np.savez_compressed(part, tau=self.tau, mask=mask)
            os.replace(part, cache)
        self.SS = SS
        self.th, self.tw = self.tau.shape[0] // SS, self.tau.shape[1] // SS
        cs = float(ti.get('credit_size', 34)) / 34          # credit_size: px at 1080 (default 34)
        nf = ImageFont.truetype(find_font(ti.get('credit_font', cfg['type']['font'])), int(34 * cs * K))
        try:
            nf.set_variation_by_name(cfg['type'].get('variation', 'Bold'))
        except Exception:
            pass
        cs_max = float(ti.get('credit_max_width', 0.9)) * W
        credit = ti.get('credit') or (s['artist'].upper() + (f" FEAT. {s['feat'].upper()}" if s.get('feat') else ''))
        track = float(ti.get('credit_tracking', 10)) * cs * K
        pad = int(12 * cs * K) if ti.get('credit_shadow') else 4
        w = sum(nf.getlength(c) + track for c in credit) - track
        if w > cs_max:                                     # a long artist line shrinks instead of leaving the frame
            cs *= cs_max / w
            track *= cs_max / w
            nf = ImageFont.truetype(find_font(ti.get('credit_font', cfg['type']['font'])), max(8, int(34 * cs * K)))
            w = sum(nf.getlength(c) + track for c in credit) - track
        img = Image.new('L', (int(w) + 2 * pad, int(56 * cs * K) + 2 * pad), 0)
        d = ImageDraw.Draw(img)
        x = float(pad)
        for c in credit:
            d.text((x, pad), c, font=nf, fill=255)
            x += nf.getlength(c) + track
        self.credit = np.asarray(img, np.float32) / 255
        # credit_shadow = alpha: a soft dark outline under the credit (palette.shadow) so it reads on busy backdrops
        self.cshadow = None
        if ti.get('credit_shadow'):
            r = max(1, int(4 * cs * K))
            sh = cv2.dilate(self.credit, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1)))
            sh = cv2.GaussianBlur(sh, (0, 0), r)
            self.cshadow = np.clip(sh * 1.6, 0, 1) * float(ti['credit_shadow'])
            self.scol = hexrgb(pal.get('shadow', '#000000'))
        self.W, self.H = W, H
        self.ti_shadow, self.shadow_hex = float(ti.get('shadow', 0)), ti.get('shadow_color', '#000000')

    def draw(self, img, t, cam, tp, grit_fn=None):
        if not self.on:
            return img
        W, H, K = self.W, self.H, self.K
        for (a, b, c, d) in self.cards:
            if t < a or t > d:
                continue
            s_in = ease_io((t - a) / (b - a))
            s_out = ease_io((t - c) / (d - c)) if t > c else 0.0
            fin = np.isfinite(self.tau)
            r = np.zeros(self.tau.shape, np.float32)
            r[fin] = np.clip((s_in * 1.015 - self.tau[fin]) / 0.015, 0, 1)
            if s_out > 0:
                r[fin] *= 1 - np.clip((s_out * 1.015 - self.tau[fin]) / 0.015, 0, 1)
            small = cv2.resize(r, (self.tw, self.th), interpolation=cv2.INTER_AREA)
            x, y, z, _ = cam
            cx = W / 2 + (self.center[0] * W - W / 2) * z ** tp - x * tp * W
            cy = H / 2 + (self.center[1] * H - H / 2) * z ** tp - y * tp * H
            oy, ox = int(cy - self.th / 2 - 24 * K), int(cx - self.tw / 2)
            if self.ti_shadow:        # a soft dark bed, so the title reads on any photo
                p = int(40 * K)
                sh = cv2.GaussianBlur(cv2.dilate(np.pad(small, p), np.ones((5, 5), np.uint8)), (0, 0), 11 * K)
                self._blend(img, np.clip(sh * 1.8, 0, 1) * self.ti_shadow, ox - p, oy - p, hexrgb(self.shadow_hex))
            self._blend(img, small, ox, oy, self.col)
            v = ease_io((t - (b - 0.6)) / 0.8) * (1 - (ease_io((t - c) / (d - c) * 2) if t > c else 0.0))
            if v > 0:
                ny, nx = oy + self.th + int(10 * K), int(cx - self.credit.shape[1] / 2)
                if self.cshadow is not None:
                    self._blend(img, self.cshadow * v, nx, ny, self.scol)
                self._blend(img, self.credit * v, nx, ny, self.ccol)
        return img

    @staticmethod
    def _blend(img, a, x, y, col):
        H, W = img.shape[:2]
        h, w = a.shape
        xa, ya, xb, yb = max(0, x), max(0, y), min(W, x + w), min(H, y + h)
        if xb <= xa or yb <= ya:
            return
        al = a[ya - y:yb - y, xa - x:xb - x, None]
        roi = img[ya:yb, xa:xb]
        roi *= 1 - al
        roi += col[None, None, :] * al


class Tags:
    """Timed name tags (who is on the mic): [[tags]] text, t0, t1, optional kicker (small line above).
    Style in [tag_style]: font, size, kicker_size, color, kicker_color, pos = [x, y] (0-1, anchor = left edge / baseline
    of the name; x > 0.5 anchors the right edge), shadow (alpha), tracking. Screen-fixed (not on the camera), slides in."""

    def __init__(self, cfg):
        tags = cfg.get('tags', [])
        self.on = bool(tags)
        if not self.on:
            return
        st = cfg.get('tag_style', {})
        K, W, H = cfg['_K'], cfg['_W'], cfg['_H']
        pal = cfg['palette']
        col = lambda c: hexrgb(c if c.startswith('#') else pal[c])
        self.col = col(st.get('color', 'ink'))
        self.kcol = col(st.get('kicker_color', 'accent'))
        self.scol = hexrgb(pal.get('shadow', '#000000'))
        f_name = ImageFont.truetype(find_font(st.get('font', 'BebasNeue.ttf')), int(float(st.get('size', 64)) * K))
        f_kick = ImageFont.truetype(find_font(st.get('kicker_font', st.get('font', 'BebasNeue.ttf'))),
                                    int(float(st.get('kicker_size', 26)) * K))
        trk = float(st.get('tracking', 4)) * K
        shadow = float(st.get('shadow', 0.85))
        self.K, self.W, self.H = K, W, H
        px, py = st.get('pos', [0.05, 0.86])
        self.items = []
        for tg in tags:
            name, kick = str(tg['text']).upper(), str(tg.get('kicker', '')).upper()
            fit = lambda s, f, tr: min(1.0, float(st.get('max_width', 0.9)) * W / max(1.0, sum(f.getlength(c) + tr for c in s)))
            a, b = fit(name, f_name, trk), fit(kick, f_kick, trk * 0.8)             # long names get smaller, never cut off
            ln = self._line(name, f_name.font_variant(size=max(8, int(f_name.size * a))), trk * a)
            lk = self._line(kick, f_kick.font_variant(size=max(8, int(f_kick.size * b))), trk * 0.8 * b) if kick else None
            gap = int(6 * K)
            w = max(ln.shape[1], lk.shape[1] if lk is not None else 0)
            h = ln.shape[0] + (lk.shape[0] + gap if lk is not None else 0)
            pad = int(14 * K)
            name_m = np.zeros((h + 2 * pad, w + 2 * pad), np.float32)
            kick_m = np.zeros_like(name_m)
            right = px > 0.5
            yk = pad
            if lk is not None:
                xk = pad + (w - lk.shape[1] if right else 0)
                kick_m[yk:yk + lk.shape[0], xk:xk + lk.shape[1]] = lk
                yk += lk.shape[0] + gap
            xn = pad + (w - ln.shape[1] if right else 0)
            name_m[yk:yk + ln.shape[0], xn:xn + ln.shape[1]] = ln
            both = np.maximum(name_m, kick_m)
            r = max(1, int(3 * K))
            sh = cv2.GaussianBlur(cv2.dilate(both, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))), (0, 0), r)
            sh = np.clip(sh * 1.7, 0, 1) * shadow
            x0 = int(px * W - (both.shape[1] - pad if right else pad))
            y0 = int(py * H - both.shape[0] + pad)
            self.items.append(dict(t0=float(tg['t0']), t1=float(tg['t1']), name=name_m, kick=kick_m, sh=sh, x=x0, y=y0,
                                   dirx=1 if right else -1))

    @staticmethod
    def _line(txt, f, trk):
        w = sum(f.getlength(c) + trk for c in txt) - trk
        asc, desc = f.getmetrics()
        im = Image.new('L', (int(w) + 4, asc + desc + 4), 0)
        d = ImageDraw.Draw(im)
        x = 2.0
        for c in txt:
            d.text((x, 2), c, font=f, fill=255)
            x += f.getlength(c) + trk
        return np.asarray(im, np.float32) / 255

    def draw(self, img, t):
        if not self.on:
            return img
        for it in self.items:
            if t < it['t0'] or t > it['t1']:
                continue
            p_in = min(1.0, (t - it['t0']) / 0.55)
            p_out = min(1.0, max(0.0, (t - (it['t1'] - 0.45)) / 0.45))
            e = 1 - (1 - p_in) ** 3
            a = e * (1 - p_out)
            dx = int(it['dirx'] * 60 * self.K * (1 - e) + it['dirx'] * 40 * self.K * p_out)
            # the kicker leads, the name follows a beat later
            pk = min(1.0, max(0.0, (t - it['t0'] - 0.12) / 0.5))
            ek = 1 - (1 - pk) ** 3
            Title._blend(img, it['sh'] * a, it['x'] + dx, it['y'], self.scol)
            Title._blend(img, it['kick'] * a, it['x'] + dx, it['y'], self.kcol)
            Title._blend(img, it['name'] * (ek * (1 - p_out)), it['x'] + dx + int(it['dirx'] * 30 * self.K * (1 - ek)), it['y'], self.col)
        return img


class ChannelMark:
    """Small tracked-caps channel name in a corner; the one thing that is on every video of the channel."""

    def __init__(self, cfg):
        ch = cfg.get('channel', {})
        self.on = bool(ch.get('name'))
        if not self.on:
            return
        K = cfg['_K']
        f = ImageFont.truetype(find_font(ch.get('font', 'BebasNeue.ttf')), int(ch.get('size', 26) * K))
        txt = ch['name'].upper()
        track = 6 * K
        w = sum(f.getlength(c) + track for c in txt)
        im = Image.new('L', (int(w) + 8, int(ch.get('size', 26) * K * 1.6)), 0)
        d = ImageDraw.Draw(im)
        x = 4.0
        for c in txt:
            d.text((x, 2), c, font=f, fill=255)
            x += f.getlength(c) + track
        self.m = np.asarray(im, np.float32) / 255 * float(ch.get('opacity', 0.55))
        pal = cfg['palette']
        cc = ch.get('color', 'ink')
        self.col = hexrgb(cc if cc.startswith('#') else pal[cc])
        W, H = cfg['_W'], cfg['_H']
        m = int(float(ch.get('margin', 46)) * K)
        pos = ch.get('corner', 'bottom-right')       # top-/bottom- + left/right/center
        self.x = W - self.m.shape[1] - m if 'right' in pos else (W - self.m.shape[1]) // 2 if 'center' in pos else m
        self.y = H - self.m.shape[0] - m if 'bottom' in pos else m
        # shadow = alpha: soft dark outline (palette.shadow), drawn under the frame's grade (draw_under) so both the CPU
        # and GPU finish paths stay untouched
        self.sh = None
        if ch.get('shadow'):
            a = np.asarray(im, np.float32) / 255
            r = max(1, int(3 * K))
            p = 3 * r
            a = np.pad(a, p)
            s = cv2.GaussianBlur(cv2.dilate(a, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))), (0, 0), r)
            self.sh = (np.clip(s * 1.6, 0, 1) * float(ch['shadow']), self.x - p, self.y - p)
            self.scol = hexrgb(pal.get('shadow', '#000000'))

    def draw_under(self, img):
        if self.on and self.sh is not None:
            Title._blend(img, self.sh[0], self.sh[1], self.sh[2], self.scol)
        return img

    def draw(self, img):
        if self.on:
            Title._blend(img, self.m, self.x, self.y, self.col)
        return img
