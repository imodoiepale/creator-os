"""The world behind the words: backdrop planes, particles in depth, light leaks, and the reactive finish
(kick flash, bloom, chroma, vignette breathing with the energy, film grain, paper texture)."""
import math
import subprocess

import cv2
import numpy as np

from .dsp import ffmpeg
from .util import hexrgb, resp

FF = ffmpeg()


def plane_matrix(sw, sh, W, H, cam, p, cover, focus=(0.5, 0.5)):
    """Affine for a source plane (sw x sh) that is fit to cover the frame, then moved by the camera with parallax p."""
    x, y, z, r = cam
    fit = max(W / sw, H / sh)
    s = fit * cover * (z ** p)
    fx, fy = focus[0] * sw, focus[1] * sh
    # keep the focus point inside the coverable range
    fx = min(max(fx, W / (2 * fit)), sw - W / (2 * fit))
    fy = min(max(fy, H / (2 * fit)), sh - H / (2 * fit))
    M = cv2.getRotationMatrix2D((fx, fy), r * p, s)
    M[0, 2] += W / 2 - fx - x * p * W
    M[1, 2] += H / 2 - fy - y * p * H
    return M


class VideoSource:
    """Looping backdrop video, read sequentially through ffmpeg (fast) or by seeking (previews)."""

    def __init__(self, path, fps):
        self.path, self.fps = path, fps
        cap = cv2.VideoCapture(path)
        self.w, self.h = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        self.n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        self.src_fps = cap.get(cv2.CAP_PROP_FPS) or fps
        cap.release()
        self.proc, self.next_i = None, None

    def _open(self, i):
        # ffmpeg's -ss on a looped input is not frame-exact, which shows as a jump where parallel chunks meet.
        # So always start at the top of the loop and skip frames by decoding: exact, and at most one loop of work.
        if self.proc:
            self.proc.kill()
        self.proc = subprocess.Popen([FF, '-loglevel', 'error', '-stream_loop', '-1', '-i', self.path,
                                      '-r', str(self.fps), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE, bufsize=10 ** 8)
        n_out = max(1, int(round(self.n / self.src_fps * self.fps)))
        sz = self.w * self.h * 3
        for _ in range(i % n_out):
            self.proc.stdout.read(sz)

    def frame(self, i):
        if self.next_i != i:
            self._open(i)
        buf = self.proc.stdout.read(self.w * self.h * 3)
        self.next_i = i + 1
        return np.frombuffer(buf, np.uint8).reshape(self.h, self.w, 3)

    def close(self):
        if self.proc:
            self.proc.kill()


class Scene:
    def __init__(self, cfg, F, cam):
        self.cfg, self.F, self.cam = cfg, F, cam
        W, H, K = cfg['_W'], cfg['_H'], cfg['_K']
        self.W, self.H, self.K = W, H, K
        b = cfg['backdrop']
        pal = cfg['palette']
        self.focus = tuple(b.get('focus', (0.5, 0.5)))
        self.kind = b.get('type', 'procedural')
        self.layers = []
        if self.kind == 'video':
            f = b.get('file_4k') if (H >= 1440 or W >= 2560) and b.get('file_4k') else b['file']
            self.video = VideoSource(f, cfg['_FPS'])
            self.cover = cam.cover(W, H, 1.0) * float(b.get('overscan', 1.0))
        elif self.kind == 'image':
            specs = b.get('layers') or [dict(file=b['file'], depth=1.0)]
            for L in specs:
                # a single picture needs no alpha: COLOR also turns a phone photo upright and makes grey / 16-bit files 8-bit RGB
                im = cv2.imread(L['file'], cv2.IMREAD_UNCHANGED if b.get('layers') else cv2.IMREAD_COLOR)
                if im is None:
                    raise FileNotFoundError(L['file'])
                im = cv2.cvtColor(im, cv2.COLOR_BGRA2RGBA if im.shape[2] == 4 else cv2.COLOR_BGR2RGB)
                im = grade(im, b, cfg['stage']['box'], W / H)
                p = float(L.get('depth', 1.0))
                cov = cam.cover(W, H, p) * float(b.get('overscan', 1.0))
                # pre-scale once to the largest size it will ever be drawn at (crisp, no aliasing)
                fit = max(W / im.shape[1], H / im.shape[0]) * cov * float(cam.z.max() ** p) * 1.05
                if fit < 1:
                    im = cv2.resize(im, None, fx=fit, fy=fit, interpolation=cv2.INTER_AREA)
                self.layers.append(dict(img=im, rgb=np.ascontiguousarray(im[..., :3]), p=p, cover=cov, alpha=im.shape[2] == 4,
                                        sway=float(L.get('sway', 0))))
        else:
            self.paper = self._procedural(pal)
            self.cover = cam.cover(W, H, 1.0)

        r = cfg['reactive']
        self.R = float(r.get('intensity', 0.7))
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        d = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
        self.vig = np.clip((d - 0.55) / 0.9, 0, 1) ** 1.6
        rng = np.random.default_rng(3)
        gh, gw = H // 2, W // 2
        self.grain = [cv2.GaussianBlur(rng.normal(size=(gh, gw)).astype(np.float32), (0, 0), 0.7) for _ in range(6)]
        # full-res grain planes, already scaled, built once (was a resize + multiply every frame)
        g = float(r.get('grain', 0.06))
        self.grain_full = [cv2.resize(p, (W, H), interpolation=cv2.INTER_LINEAR) * (255 * g * 0.35) for p in self.grain] if g > 0 else None
        # Reused full-frame buffers: a fresh 4K float32 array costs ~100 ms of page faults on Windows, and numpy
        # broadcasting of an (H, W, 1) factor over RGB is ~10x slower than cv2 on matching 3-channel arrays.
        self._u8 = np.empty((H, W, 3), np.uint8)
        self._bg, self._b1, self._b2 = (np.empty((H, W, 3), np.float32) for _ in range(3))
        self._m1, self._c1 = np.empty((H, W), np.float32), np.empty((H, W), np.float32)
        self._leak_cy = {}
        self.leak_col = hexrgb(pal.get('leak', '#FF9A3C'))
        self.tint = hexrgb(r['tint']) if r.get('tint') else None
        self.particles = Particles(cfg, F, cam)
        self.weather = Weather(cfg)
        self.scrim = scrim(cfg)

    def _procedural(self, pal):
        """Paper (or night) ground with soft light pools, for songs without artwork."""
        W, H = self.W, self.H
        h, w = int(H * 1.3), int(W * 1.3)
        base = hexrgb(pal.get('paper', '#F2DDB5'))
        rng = np.random.default_rng(9)
        n = cv2.resize(cv2.GaussianBlur(rng.normal(size=(h // 8, w // 8)).astype(np.float32), (0, 0), 6), (w, h))
        n = n / (np.abs(n).max() + 1e-6)
        fib = cv2.GaussianBlur(rng.normal(size=(h, w)).astype(np.float32), (0, 0), 1.0)
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        glow = np.exp(-(((xx - w * 0.3) / (w * 0.45)) ** 2 + ((yy - h * 0.4) / (h * 0.5)) ** 2))
        img = base[None, None, :] * (0.86 + 0.08 * n[..., None] + 0.12 * glow[..., None]) + 4 * fib[..., None]
        return np.clip(img, 0, 255).astype(np.uint8)

    # ------------------------------------------------------------------ per frame
    def _plate(self, src, M):
        """Warp in uint8 (keeps the integer-rounded result) into a reused buffer, then widen to float32 with cv2
        (multithreaded, ~4x faster than astype). Returns the reused float buffer: the frame owns it until the next one."""
        cv2.warpAffine(src, M, (self.W, self.H), dst=self._u8, flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        return cv2.add(self._u8, (0.0, 0.0, 0.0, 0.0), dst=self._bg, dtype=cv2.CV_32F)

    def background(self, i, t):
        W, H = self.W, self.H
        cam = self.cam.at(t)
        if self.kind == 'video':
            src = self.video.frame(i)
            return self._plate(src, plane_matrix(src.shape[1], src.shape[0], W, H, cam, 1.0, self.cover, self.focus))
        if self.kind == 'image':
            out = None
            for L in self.layers:
                im = L['img']
                c = cam
                if L['sway']:
                    c = (cam[0] + L['sway'] * 0.004 * math.sin(t * 0.7), cam[1], cam[2], cam[3] + L['sway'] * 0.3 * math.sin(t * 0.5))
                M = plane_matrix(im.shape[1], im.shape[0], W, H, c, L['p'], L['cover'], self.focus)
                if out is None or not L['alpha']:
                    out = self._plate(L['rgb'], M)
                else:
                    wv = cv2.warpAffine(im, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT).astype(np.float32)
                    a = wv[..., 3:4] / 255
                    out = out * (1 - a) + wv[..., :3] * a
            return out
        return self._plate(self.paper, plane_matrix(self.paper.shape[1], self.paper.shape[0], W, H, cam, 1.0, self.cover))

    def finish(self, img, i, t):
        """Reactive grade on the composed frame (text included, so the words live in the same light)."""
        F, R, r = self.F, self.R, self.cfg['reactive']
        fi = min(i, F.n - 1)
        e = float(F.energy_slow[fi])
        kick = float(self.cam.kick[min(i, len(self.cam.kick) - 1)])
        # light leak sweeping across at every section change
        if r.get('light_leaks', True):
            for a in self.F.sec_start[1:]:
                tau = t - a + 0.35
                if 0 <= tau < 2.2:
                    img = self._leak(img, tau / 2.2, a)
        # All full-frame work below is in place on img with cv2 on matching 3-channel arrays (multithreaded, no
        # temporaries); per-pixel factors are built at 1 channel and widened with cvtColor into reused buffers.
        W, H, b1, b2 = self.W, self.H, self._b1, self._b2
        # kick flash + bloom
        flash = 0.07 * R * kick * float(r.get('flash', 1.0))
        bl = float(r.get('bloom', 0.3)) * R
        if bl > 0:
            small = cv2.resize(img, (W // 6, H // 6), interpolation=cv2.INTER_AREA)
            hi = np.clip(small - 170, 0, None)
            hi = cv2.GaussianBlur(hi, (0, 0), 6)
            hi *= bl          # scale before upsampling: linear, so the same up to float rounding, at 1/36 the pixels
            hi *= 0.6 + 0.8 * kick
            cv2.add(img, cv2.resize(hi, (W, H), dst=b1, interpolation=cv2.INTER_LINEAR), dst=img)
        fa, fb = (1 + flash, 8 * flash) if flash > 0.002 else (1.0, 0.0)
        if self.tint is not None and fb:      # tint sits between flash and vignette: apply the flash now
            cv2.addWeighted(img, fa, img, 0.0, fb, dst=img)
            fa, fb = 1.0, 0.0
        # (otherwise the flash, a uniform affine, commutes with the chroma shift and folds into the vignette pass)
        ch = float(r.get('chroma', 0.0)) * R * kick
        if ch > 0.05:
            s = ch * 4 * self.K
            M1 = np.float32([[1, 0, s], [0, 1, 0]])
            M2 = np.float32([[1, 0, -s], [0, 1, 0]])
            n = H * W     # contiguous single-channel views into the scratch buffers (no strided channel copies)
            c0, c2 = self._m1, self._c1
            w0, w2 = b1.reshape(-1)[:n].reshape(H, W), b1.reshape(-1)[n:2 * n].reshape(H, W)
            cv2.mixChannels([img], [c0, c2], [0, 0, 2, 1])
            cv2.warpAffine(c0, M1, (W, H), dst=w0, borderMode=cv2.BORDER_REFLECT)
            cv2.warpAffine(c2, M2, (W, H), dst=w2, borderMode=cv2.BORDER_REFLECT)
            cv2.mixChannels([w0, w2], [img], [0, 0, 1, 2])
        if self.tint is not None:
            cv2.addWeighted(img, 1 - 0.08, img, 0.0, 0.0, dst=img)
            cv2.add(img, tuple(float(c) * 0.08 for c in self.tint) + (0.0,), dst=img)
        # vignette breathes: tighter in the quiet parts, opens up when the song lifts
        # img * fa*(1 - v*vig) + fb*(1 - v*vig) + grain, as one multiply and one add
        v = float(r.get('vignette', 0.35)) * (1.25 - 0.5 * e)
        m = cv2.addWeighted(self.vig, -fa * v, self.vig, 0.0, fa, dst=self._m1)
        gr = self.grain_full[i % 6] if self.grain_full is not None else None
        if fb:
            c = cv2.addWeighted(self.vig, -fb * v, gr if gr is not None else self.vig, 1.0 if gr is not None else 0.0, fb, dst=self._c1)
        else:
            c = gr
        cv2.multiply(img, cv2.cvtColor(m, cv2.COLOR_GRAY2RGB, dst=b1), dst=img)
        if c is not None:
            cv2.add(img, cv2.cvtColor(c, cv2.COLOR_GRAY2RGB, dst=b2), dst=img)
        return img

    def _leak(self, img, p, seed):
        h, w = self.H // 8, self.W // 8
        if seed not in self._leak_cy:      # per-section constants, computed once
            self._leak_cy[seed] = np.random.default_rng(int(seed * 10)).uniform(0.2, 0.8) * h
            if not hasattr(self, '_leak_grid'):
                self._leak_grid = np.mgrid[0:h, 0:w].astype(np.float32)
        yy, xx = self._leak_grid
        cx = (-0.3 + 1.6 * p) * w
        cy = self._leak_cy[seed]
        g = np.exp(-(((xx - cx) / (w * 0.32)) ** 2 + ((yy - cy) / (h * 0.9)) ** 2))
        a = math.sin(math.pi * min(max(p, 0), 1)) * 0.55 * self.R
        # leak colour applied at 1/64 res before upsampling (linear), then img += (255 - img) * G in place
        # (cy is a float64 scalar, so g is float64 here; the old code thereby promoted the whole frame to float64 during
        # leaks - float32 is plenty for 8-bit output)
        G = cv2.resize(((g * a)[..., None] * (self.leak_col / 255)[None, None, :]).astype(np.float32), (self.W, self.H), dst=self._b1, interpolation=cv2.INTER_LINEAR)
        T = cv2.addWeighted(img, -1.0, img, 0.0, 255.0, dst=self._b2)
        cv2.add(img, cv2.multiply(T, G, dst=T), dst=img)
        return img

    def close(self):
        if self.kind == 'video':
            self.video.close()


def grade(im, b, box, aspect):
    """Make any photo a safe background: colour grade, then bring the part behind the words down to a known brightness, so
    white type reads on a snow field as well as on a night street. backdrop.grade = {saturation, tint, amount, luma, contrast}."""
    g = b.get('grade')
    if not g:
        return im
    rgb = im[..., :3].astype(np.float32)
    Y = rgb @ np.float32([0.2126, 0.7152, 0.0722])
    s = float(g.get('saturation', 1.0))
    rgb = Y[..., None] + (rgb - Y[..., None]) * s
    c = float(g.get('contrast', 1.0))
    if c != 1.0:
        rgb = (rgb - 110) * c + 110
    if g.get('tint'):
        a = float(g.get('amount', 0.3))
        rgb = rgb * (1 - a) + (Y[..., None] / 255) * hexrgb(g['tint']) * 1.5 * a
    rgb = np.clip(rgb, 0, 255)
    h, w = Y.shape
    cw = min(w, h * aspect)                                   # the part of the photo that fills the frame
    x0, y0, x1, y1 = int((w - cw) / 2 + box[0] * cw), int(box[1] * h), int((w - cw) / 2 + box[2] * cw), int(box[3] * h)
    hi = float(np.percentile(rgb[y0:y1, x0:x1].mean(2), 80))
    k = min(1.0, float(g.get('luma', 110)) / max(hi, 1.0))
    if k < 1:                                                 # darken highlights more than shadows: keeps the photo's depth
        n = rgb / 255
        rgb = 255 * n * (k + (1 - k) * 0.35 * (1 - n))
    out = im.copy()
    out[..., :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    return out


def scrim(cfg):
    """stage.scrim = 0..1: a soft dark bed behind the lyric area. Static, so it is one multiply per frame."""
    a = float(cfg['stage'].get('scrim', 0))
    if a <= 0:
        return None
    W, H = cfg['_W'], cfg['_H']
    _, y0, _, y1 = cfg['stage']['box']
    yy = np.mgrid[0:H // 8, 0:W // 8][0].astype(np.float32)
    u = (yy / (H // 8) - (y0 + y1) / 2) / ((y1 - y0) / 2)          # a band across the whole width: no visible box edge
    m = 1 - a * np.exp(-0.9 * np.abs(u) ** 2.6)
    return cv2.merge([cv2.resize(m.astype(np.float32), (W, H), interpolation=cv2.INTER_LINEAR)] * 3)


class Weather:
    """reactive.weather: moving air over a still photo. fog = two drifting banks of mist; rain = streaks at three depths;
    rays = slow light beams from above; "none". Closed-form in t like everything else."""

    def __init__(self, cfg):
        r = cfg['reactive']
        self.kind, self.a = r.get('weather', 'none'), float(r.get('weather_amount', 0.5))
        self.W, self.H, self.K = cfg['_W'], cfg['_H'], cfg['_K']
        self.col = hexrgb(r.get('weather_color', '#DDE6F0'))
        rng = np.random.default_rng(17)
        if self.kind == 'fog':
            n = 512
            f = np.fft.fftfreq(n)
            k = np.hypot(f[:, None] * 1.9, f[None, :])        # wider than tall: banks, not blobs
            k[0, 0] = 1
            self.tex = []
            for _ in range(2):
                x = np.fft.ifft2(np.fft.fft2(rng.normal(size=(n, n))) / k ** 1.7).real    # periodic: wraps with no seam
                x = (x - x.mean()) / x.std()
                self.tex.append(np.clip(x * 0.35 + 0.35, 0, 1).astype(np.float32))
        elif self.kind == 'rain':
            m = 260
            self.drops = dict(x=rng.uniform(-0.1, 1.15, m), ph=rng.uniform(0, 1, m), z=rng.choice([0.5, 0.8, 1.25], m, p=[.5, .35, .15]), v=rng.uniform(0.9, 1.1, m))

    def draw(self, img, t, energy):
        if self.kind == 'none' or self.a <= 0:
            return img
        W, H, s = self.W, self.H, 4
        w, h = W // s, H // s
        if self.kind == 'fog':
            m = np.zeros((h, w), np.float32)
            for j, (tx, z, vx) in enumerate(zip(self.tex, (2.4, 1.5), (9.0, -15.0))):
                M = np.float32([[z, 0, -(vx * t) % 512 * z - 512 * z], [0, z, 0]])
                m += cv2.warpAffine(tx, M, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP) * (0.6 if j else 0.5)
            m *= np.linspace(0.35, 1.0, h, dtype=np.float32)[:, None]                    # thicker near the ground
            a = cv2.resize(m * self.a * (0.75 + 0.35 * energy), (W, H), interpolation=cv2.INTER_LINEAR)
        elif self.kind == 'rain':
            m = np.zeros((h, w), np.float32)
            d = self.drops
            y = (d['ph'] + t * 1.15 * d['z'] * d['v']) % 1.2 - 0.1
            L = 0.030 + 0.035 * d['z']
            for x, yy, ln, z in zip(d['x'], y, L, d['z']):
                p = (int((x - 0.10 * yy) * w * 8), int(yy * h * 8)), (int((x - 0.10 * (yy + ln)) * w * 8), int((yy + ln) * h * 8))
                cv2.line(m, *p, 0.22 + 0.3 * z, 1, cv2.LINE_AA, 3)
            a = cv2.resize(m * self.a * (0.8 + 0.4 * energy), (W, H), interpolation=cv2.INTER_LINEAR)
        else:                                                  # rays
            yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
            th = np.arctan2(xx - w * 0.82, yy + h * 0.18)
            m = sum(np.maximum(0, np.sin(th * f + t * v + p)) ** 3 for f, v, p in ((17, 0.11, 0), (29, -0.07, 2), (11, 0.05, 4))) / 3
            m = m * np.clip(1.1 - yy / (h * 0.95), 0, 1)
            a = cv2.resize(m.astype(np.float32) * self.a * (0.7 + 0.5 * energy), (W, H), interpolation=cv2.INTER_LINEAR)
        A = cv2.merge([a * np.float32(c / 255) for c in self.col])
        return cv2.add(img, cv2.multiply(cv2.subtract((255.0, 255.0, 255.0, 0.0), img), A), dst=img)      # screen


class Particles:
    """Deterministic particles in depth: a steady drift plus bursts on the kicks. Position is a closed-form function of
    time, so any frame can be drawn on its own. Depth sets parallax, size and blur (near ones are big and soft)."""

    def __init__(self, cfg, F, cam):
        r = cfg['reactive']
        self.kind = r.get('particles', 'flecks')
        self.cam = cam
        self.W, self.H, self.K = cfg['_W'], cfg['_H'], cfg['_K']
        if self.kind == 'none':
            self.P = []
            return
        pal = cfg['palette']
        cols = [hexrgb(c) for c in r.get('particle_colors', [pal['ink'], pal['accent'], pal.get('shadow', pal['accent'])])]
        dens = float(r.get('particle_density', 1.0)) * float(r.get('intensity', 0.7))
        rng = np.random.default_rng(21)
        births = list(np.sort(rng.uniform(-6, F.dur, int(F.dur * 1.6 * dens))))
        for kt, ks in zip(F.kicks, F.kick_s):
            if F.sec_level[F.section_at(kt)] == 'high' and rng.random() < 0.55 * dens:
                births += list(kt + rng.uniform(0, 0.08, rng.integers(1, 4)))
        wind = np.array(r.get('wind', [0.035, -0.012]))
        self.P = []
        for b in births:
            z = rng.uniform(0.45, 1.7)
            self.P.append(dict(t0=b, life=rng.uniform(4, 8), x0=rng.uniform(-0.15, 1.05), y0=rng.uniform(-0.05, 1.0),
                               vx=wind[0] * rng.uniform(0.6, 1.5) * z, vy=wind[1] * rng.uniform(0.3, 1.6) + rng.uniform(-0.01, 0.015),
                               z=z, sz=rng.uniform(0.6, 1.4), rot0=rng.uniform(0, 360), vr=rng.uniform(-90, 90),
                               ph=rng.uniform(0, 6.3), col=cols[rng.integers(len(cols))], a=rng.uniform(0.55, 0.95)))
        self.sprites = {}

    def _sprite(self, z, sz):
        K = self.K
        key = (round(z, 1), round(sz, 1))
        if key in self.sprites:
            return self.sprites[key]
        base = {'flecks': 7, 'leaves': 11, 'dust': 4, 'sparks': 3, 'bokeh': 26}[self.kind] * K * sz * (0.55 + 0.6 * z)
        s = int(base * 4 + 8)
        m = np.zeros((s, s), np.float32)
        c = s / 2
        if self.kind == 'flecks':
            pts = np.array([(c - base * 0.9, c - base * 0.35), (c + base * 0.8, c - base * 0.5), (c + base, c + base * 0.3), (c - base * 0.6, c + base * 0.45)])
            cv2.fillPoly(m, [pts.astype(np.int32)], 1.0, cv2.LINE_AA)
        elif self.kind == 'leaves':
            cv2.ellipse(m, (int(c), int(c)), (max(1, int(base)), max(1, int(base * 0.42))), 0, 0, 360, 1.0, -1, cv2.LINE_AA)
        else:
            cv2.circle(m, (int(c), int(c)), max(1, int(base * (0.5 if self.kind == 'sparks' else 1))), 1.0, -1, cv2.LINE_AA)
        blur = abs(z - 1.0) * 2.2 * K + (base * 0.5 if self.kind in ('dust', 'bokeh') else 0) + (1.5 * K if self.kind == 'sparks' else 0)
        if blur > 0.3:
            m = cv2.GaussianBlur(m, (0, 0), blur)
            m /= max(m.max(), 1e-6)
        self.sprites[key] = m
        return m

    def draw(self, img, t, near=None):
        """near=False: the ones behind the lyrics; near=True: the ones in front of them"""
        if not self.P:
            return img
        W, H = self.W, self.H
        x, y, zc, r = self.cam.at(t)
        add = self.kind in ('sparks', 'bokeh', 'dust')
        for q in self.P:
            tau = t - q['t0']
            if tau < 0 or tau > q['life']:
                continue
            z = q['z']
            if near is not None and (z > 1.2) != near:
                continue
            fade = min(1.0, tau / 0.6, (q['life'] - tau) / 1.0)
            px = q['x0'] + q['vx'] * tau + 0.012 * math.sin(tau * 1.7 + q['ph'])
            py = q['y0'] + q['vy'] * tau + 0.008 * math.sin(tau * 2.3 + q['ph'] * 2)
            sx = W / 2 + ((px - 0.5) - x * z) * W * zc ** z
            sy = H / 2 + ((py - 0.5) - y * z) * H * zc ** z
            m = self._sprite(z, q['sz'])
            s = m.shape[0]
            if sx < -s or sy < -s or sx > W + s or sy > H + s:
                continue
            ang = q['rot0'] + q['vr'] * tau
            flip = abs(math.cos(tau * 2.1 + q['ph'])) if self.kind in ('flecks', 'leaves') else 1.0
            ca, sa = math.cos(math.radians(ang)), math.sin(math.radians(ang))
            A = np.array([[ca, -sa], [sa, ca]]) @ np.diag([1.0, max(0.15, flip)])     # spin + tumble
            M = np.hstack([A, (np.array([s / 2, s / 2]) - A @ np.array([s / 2, s / 2]))[:, None]]).astype(np.float32)
            spr = cv2.warpAffine(m, M, (s, s))
            x0, y0 = int(sx - s / 2), int(sy - s / 2)
            xa, ya, xb, yb = max(0, x0), max(0, y0), min(W, x0 + s), min(H, y0 + s)
            if xb <= xa or yb <= ya:
                continue
            a = spr[ya - y0:yb - y0, xa - x0:xb - x0, None] * (q['a'] * fade)
            roi = img[ya:yb, xa:xb]
            if add:
                roi += a * q['col'] * 0.9
            else:
                roi *= 1 - a
                roi += a * q['col']
        return img
