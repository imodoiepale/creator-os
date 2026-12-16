"""type.layout = "stack": the music-player layout. The whole lyric is one left-aligned column that scrolls so the line being
sung sits still in the middle; each word fills as it is sung, the lines around it wait dimmed and slightly out of focus.
On top: song, artist and a progress bar. Same interface as text.Lyrics, so the renderer does not care which one it has."""
import json

import cv2
import numpy as np
from PIL import Image, ImageDraw

from .text import Fonts
from .config import find_font
from .title import Title
from .util import fs, hexrgb

LEAD, MOVE = 0.30, 0.55          # the column starts moving this long before a line, and takes this long


class Stack:
    tp, slam_times = 0.12, []

    def __init__(self, cfg, F):
        self.F, W, H, K = F, cfg['_W'], cfg['_H'], cfg['_K']
        self.W, self.H, self.K = W, H, K
        ty, pal = cfg['type'], cfg['palette']
        x0, y0, x1, y1 = cfg['stage']['box']
        self.x0, self.ya, self.yb = int(x0 * W), y0 * H, y1 * H
        self.ink, self.accent, self.sh = hexrgb(pal['ink']), hexrgb(pal['accent']), hexrgb(pal.get('shadow', '#000000'))
        maxw = min(float(ty.get('max_width', 0.7)), x1 - x0) * W
        font = Fonts(find_font(ty['font']), ty.get('variation'))
        px = ty['size'] * K
        up = ty.get('case') == 'upper'
        self.lines, y = [], 0.0
        for d in json.load(open(cfg['song']['timing'], encoding='utf8'))['lines']:
            ws = [((w['w'].upper() if up else w['w']), w['start'], w['end']) for w in d['words']]
            L = self._set(ws, font, px, maxw, float(ty.get('row_height', 1.18)))
            L.update(t0=ws[0][1], t1=d['end'], y=y + L['h'] / 2)
            y += L['h'] + float(ty.get('line_gap', 0.5)) * px
            self.lines.append(L)
        self.starts = np.array([L['t0'] for L in self.lines]) - LEAD
        self.head = self._header(cfg, font)

    def _set(self, ws, font, px, maxw, rh):
        widest = max(font(px).getlength(w) for w, _, _ in ws)
        if widest > maxw:
            px *= maxw / widest
        f, pad = font(px), int(px * 0.5)
        sp, rows, x = max(f.getlength(' '), px * 0.27), 0, 0.0
        boxes = []
        for w, a, b in ws:
            wd = f.getlength(w)
            if x and x + wd > maxw:
                rows, x = rows + 1, 0.0
            boxes.append((x, rows, wd, a, b))
            x += wd + sp
        h = (rows + 1) * px * rh
        im = Image.new('L', (int(max(x + w for x, _, w, _, _ in boxes)) + 2 * pad, int(h) + 2 * pad), 0)
        dr = ImageDraw.Draw(im)
        for (w, _, _), (x, r, *_rest) in zip(ws, boxes):
            dr.text((pad + x, pad + r * px * rh), w, font=f, fill=255)
        m = np.asarray(im, np.float32) / 255
        soft = cv2.GaussianBlur(cv2.dilate(m, np.ones((3, 3), np.uint8)), (0, 0), px * 0.12)
        return dict(m=m, soft=soft, far=cv2.GaussianBlur(m, (0, 0), 1.6 * self.K), boxes=boxes, pad=pad, h=h, row=px * rh, px=px, base=f.getmetrics()[0])

    def _header(self, cfg, font):
        h, s = cfg['type'].get('header'), cfg['song']
        if not h:
            return None
        K, out = self.K, []
        y = float(h.get('y', 0.155)) * self.H
        maxw = float(cfg['type'].get('max_width', 0.7)) * self.W
        for txt, size, a in ((s['title'], h.get('size', 52), 1.0), (s['artist'], h.get('artist_size', 34), 0.72)):
            px = size * K * min(1.0, maxw / max(1, font(size * K).getlength(txt)))
            f = font(px)
            im = Image.new('L', (int(f.getlength(txt)) + 8, int(px * 1.5)), 0)
            ImageDraw.Draw(im).text((2, 0), txt, font=f, fill=255)
            m = np.asarray(im, np.float32) / 255
            out.append((m, cv2.GaussianBlur(m, (0, 0), 4 * K), int(y), a))
            y += px * 1.3
        self.bar = (int(y + 16 * K), int(maxw), max(3, int(5 * K)))
        self.span = h.get('span', [0.0, self.F.dur])
        self.head_t = float(h.get('from', 0.0))
        return out

    def summary(self):
        return dict(stack=len(self.lines))

    def _fill(self, L, t):
        """Per pixel: how much of the text has been sung (0 waiting, 1 sung), and the word being sung now."""
        h, w = L['m'].shape
        lit, now = np.zeros((h, w), np.float32), np.zeros((h, w), np.float32)
        xs = np.arange(w, dtype=np.float32)
        for x, r, wd, a, b in L['boxes']:
            p = (t - a + 0.04) / max(0.08, min(b - a, 0.9))
            if p <= 0:
                continue
            y1 = int(L['pad'] + r * L['row'] + L['base'] + L['px'] * 0.27)       # one row: from the tallest letter to the tails
            y0 = max(0, int(y1 - L['row']))
            xa, xb = int(L['pad'] + x - L['px'] * 0.06), int(L['pad'] + x + wd + L['px'] * 0.06)
            edge = np.clip((L['pad'] + x + wd * min(p, 1.2) * 1.06 - xs[xa:xb]) / (L['px'] * 0.35) + 0.3, 0, 1)
            lit[y0:y1, xa:xb] = edge
            now[y0:y1, xa:xb] = edge * (1 - fs(b + 0.05, b + 0.45, t))
        return lit, now

    def draw(self, img, t, i, cam, kick):
        n = len(self.lines)
        show = fs(self.head_t - 0.5, self.head_t + 0.15, t) if self.head else 1.0       # the column waits for the title card to leave
        k = int(np.searchsorted(self.starts, t, side='right')) - 1
        ys = [L['y'] for L in self.lines]
        if k < 0:
            pos, s = ys[0], 0.0
        else:
            s = 1 - (1 - min(1.0, (t - self.starts[k]) / MOVE)) ** 3
            prev = ys[k - 1] if k else ys[0]
            pos = prev + (ys[k] - prev) * s
        mid, half = (self.ya + self.yb) / 2, (self.yb - self.ya) / 2
        dx, dy = -cam[0] * self.tp * self.W, -cam[1] * self.tp * self.H
        for j in range(max(0, k - 4), min(n, max(k, 0) + 6)):
            L = self.lines[j]
            y = mid + L['y'] - pos
            edge = show * fs(half * 1.0, half * 0.62, abs(y - mid))          # the column fades out at both ends of the stage
            on = s if j == k else (1 - s if j == k - 1 else 0.0)     # 0..1: is this the line in focus
            if edge <= 0.01:
                continue
            sc = 0.90 + 0.10 * on + (0.012 * kick if j == k else 0)
            h, w = L['m'].shape
            M = np.float32([[sc, 0, L['pad'] * (1 - sc)], [0, sc, h / 2 * (1 - sc) + (y - int(y))]])
            m = cv2.warpAffine(L['m'] if on > 0.5 else L['far'], M, (w, h))
            ox, oy = int(self.x0 - L['pad'] + dx), int(int(y) - h / 2 + dy)
            soft = cv2.warpAffine(L['soft'], M, (w, h))
            Title._blend(img, np.clip(soft * (0.25 + 0.4 * on), 0, 1) * edge, ox, oy + int(3 * self.K), self.sh)
            base = 0.34 if j > k else 0.30
            if on > 0.01:
                lit, now = (cv2.warpAffine(v, M, (w, h)) for v in self._fill(L, t))
                a = m * (base + (0.50 - base) * on) * (1 - lit) + m * lit * (base + (1 - base) * on)
                Title._blend(img, a * edge, ox, oy, self.ink)
                Title._blend(img, m * now * on * edge, ox, oy, self.accent)
            else:
                Title._blend(img, m * base * edge, ox, oy, self.ink)
        if self.head and t >= self.head_t:
            a = fs(0, 0.6, t - self.head_t)
            for m, sh, yy, o in self.head:
                Title._blend(img, sh * 0.6 * a, self.x0, yy + int(2 * self.K), self.sh)
                Title._blend(img, m * o * a, self.x0, yy, self.ink)
            yb, wb, hb = self.bar
            p = min(1.0, max(0.0, (t - self.span[0]) / max(0.1, self.span[1] - self.span[0])))
            line = np.full((hb, wb), 0.28 * a, np.float32)
            Title._blend(img, line, self.x0, yb, self.ink)
            Title._blend(img, np.full((hb, max(1, int(wb * p))), a, np.float32), self.x0, yb, self.accent)
        return img
