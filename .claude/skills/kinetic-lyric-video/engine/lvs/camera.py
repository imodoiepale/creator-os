"""The 2.5D camera: one continuous, deterministic path for the whole song (so any frame can be rendered alone).

  shots      each musical section gets a framing (wide / push to the lyrics / push to the subject / drift / low angle);
             the moves between them are Gaussian-smoothed, so the path never has a corner -> seamless
  push       a slow dolly-in across every section
  drift      a slow Lissajous float that grows with the song's energy
  kicks      a zoom punch on each kick drum in the mid/high sections
  shake      a short decaying shake when a 'slam' word lands
  roll       a slight sway, plus a nudge at every section change

Units: x, y = camera offset as a fraction of the frame size; zoom = multiplier; roll = degrees.
A layer with parallax p moves by offset * p and scales by zoom ** p (p = 0 is infinitely far, p = 1 is the backdrop plane)."""
import math

import numpy as np
from .dsp import gaussian_filter1d
from .util import resp

SHOTS = {
    # name: (dx, dy, zoom, roll)  'T' = toward the lyric stage, 'S' = toward the subject (the other side)
    'wide': (0.0, 0.0, 1.00, 0.0),
    'push-text': ('T', 0.0, 1.07, 0.0),
    'push-subject': ('S', -0.01, 1.10, 0.0),
    'drift-left': (-0.035, 0.0, 1.04, -0.4),
    'drift-right': (0.035, 0.0, 1.04, 0.4),
    'low-angle': (0.0, 0.03, 1.06, -0.6),
    'high-angle': (0.0, -0.03, 1.06, 0.5),
    'close': ('S', -0.02, 1.16, 0.0),
}


class Camera:
    def __init__(self, cfg, F, slam_times=()):
        c = cfg['camera']
        I = float(c.get('intensity', 0.6))
        fps = F.fps
        n = F.n
        t = np.arange(n) / fps
        st = cfg['stage']['box']
        stage_cx = (st[0] + st[2]) / 2
        tdir = 1 if stage_cx >= 0.5 else -1          # camera moves toward the stage -> stage slides to centre

        x = np.zeros(n); y = np.zeros(n); z = np.ones(n); r = np.zeros(n)
        shots = c.get('shots', ['wide', 'push-text', 'drift-left', 'push-subject'])
        edges = np.r_[F.sec_start, F.dur]
        for i, (a, b) in enumerate(zip(edges[:-1], edges[1:])):
            name = 'wide' if (i == 0 or i == len(edges) - 2) and c.get('bookend_wide', True) else shots[(i - 1) % len(shots)]
            if F.sec_level[i] == 'high' and c.get('close_on_high', True) and name == 'wide':
                name = 'push-text'
            dx, dy, zz, rr = SHOTS[name]
            dx = {'T': 0.04 * tdir, 'S': -0.045 * tdir}.get(dx, dx)
            dy = {'T': 0.0, 'S': 0.0}.get(dy, dy)
            sl = slice(int(a * fps), int(b * fps))
            x[sl], y[sl], z[sl], r[sl] = dx * I, dy * I, 1 + (zz - 1) * I, rr * I
            # slow dolly-in through the section
            k = np.linspace(0, 1, max(1, sl.stop - sl.start))
            z[sl] *= 1 + float(c.get('push', 0.035)) * I * k
        # keyed shots: [[camera.keys]] t0, t1, at = [u, v] (a point on the backdrop, 0-1), zoom, roll.
        # Overrides the section framing in [t0, t1) and aims at that point, as close to centre as the zoom allows without
        # the frame leaving the backdrop (|offset| <= (zoom - 1) / 2, minus a margin for drift and roll).
        for key in c.get('keys', []):
            sl = slice(int(float(key['t0']) * fps), min(n, int(float(key['t1']) * fps)))
            if sl.stop <= sl.start:
                continue
            zz = float(key.get('zoom', 1.3))
            lim = max(0.0, (zz - 1) / 2 - 0.012 - 0.6 * float(c.get('drift', 0.012)))
            u, v = key.get('at', [0.5, 0.5])
            x[sl] = np.clip((u - 0.5) * zz, -lim, lim)
            y[sl] = np.clip((v - 0.5) * zz, -lim, lim)
            k = np.linspace(0, 1, sl.stop - sl.start)
            z[sl] = zz * (1 + float(key.get('push', c.get('push', 0.035))) * k)
            r[sl] = float(key.get('roll', 0.0))
        beat = 60.0 / max(F.tempo, 60)
        sig = max(0.25, float(c.get('transition_beats', 2)) * beat / 2.2) * fps
        x, y, r = (gaussian_filter1d(v, sig, mode='nearest') for v in (x, y, r))
        z = np.exp(gaussian_filter1d(np.log(z), sig, mode='nearest'))

        # drift: grows with energy; three incommensurate sines per axis so it never visibly repeats
        e = gaussian_filter1d(F.energy_slow.astype(np.float64), fps)
        amp = float(c.get('drift', 0.012)) * I * (0.5 + e)
        x += amp * (np.sin(2 * math.pi * t / 17.3) + 0.5 * np.sin(2 * math.pi * t / 7.9 + 1.3)) / 1.5
        y += amp * 0.7 * (np.sin(2 * math.pi * t / 13.1 + 0.4) + 0.5 * np.sin(2 * math.pi * t / 5.7 + 2.1)) / 1.5
        r += float(c.get('roll', 0.5)) * I * 0.5 * np.sin(2 * math.pi * t / 11.7 + 0.8)

        # kick punches in the energetic sections
        kick = np.zeros(n)
        kz = float(c.get('kick', 0.6)) * I
        for kt, ks in zip(F.kicks, F.kick_s):
            si = F.section_at(kt)
            if F.sec_level[si] == 'low':
                continue
            i0 = int(kt * fps)
            i1 = min(n, i0 + int(0.9 * fps))
            kick[i0:i1] += min(ks, 1.2) * resp(t[i0:i1] - kt, 0.02, 0.2)
        kick = np.minimum(kick, 1.4)
        z *= 1 + 0.022 * kz * kick
        self.kick = kick.astype(np.float32)          # also drives flashes / chroma in the scene

        # section change: a little roll nudge, alternating direction
        for i, a in enumerate(F.sec_start[1:]):
            i0 = int(a * fps)
            i1 = min(n, i0 + int(1.6 * fps))
            r[i0:i1] += (1 if i % 2 else -1) * 0.9 * float(c.get('roll', 0.5)) * I * resp(t[i0:i1] - a, 0.08, 0.5)

        # slam shake
        sx = np.zeros(n); sy = np.zeros(n)
        sh = float(c.get('shake', 0.5)) * I
        rng = np.random.default_rng(11)
        for st_ in slam_times:
            i0 = int(st_ * fps)
            i1 = min(n, i0 + int(0.5 * fps))
            if i0 >= n:
                continue
            tau = t[i0:i1] - st_
            env = np.exp(-tau / 0.12) * (tau >= 0)
            f1, f2, p1, p2 = rng.uniform(17, 23), rng.uniform(19, 26), rng.uniform(0, 6.3), rng.uniform(0, 6.3)
            sx[i0:i1] += 0.0045 * sh * env * np.sin(2 * math.pi * f1 * tau + p1)
            sy[i0:i1] += 0.0045 * sh * env * np.sin(2 * math.pi * f2 * tau + p2)
        x += sx; y += sy
        self.x, self.y, self.z, self.r = (v.astype(np.float64) for v in (x, y, z, r))
        self.fps = fps
        self.n = n

    def at(self, t):
        i = min(max(int(round(t * self.fps)), 0), self.n - 1)
        return self.x[i], self.y[i], self.z[i], self.r[i]

    def cover(self, W, H, p=1.0):
        """Smallest constant overscan so a full-bleed plane at parallax p never shows an edge."""
        th = np.radians(np.abs(self.r) * p)
        a = max(W, H) / min(W, H)
        need = (np.cos(th) + a * np.sin(th)) + 2 * np.maximum(np.abs(self.x), np.abs(self.y)) * p
        zz = self.z ** p
        return float(max(1.0, np.max(need / zz)) + 0.004)
