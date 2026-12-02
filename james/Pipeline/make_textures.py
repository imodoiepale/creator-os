#!/usr/bin/env python3
"""Procedural print and film textures for EPALE type and backgrounds. Original, so no licence limits.
Usage: Pipeline/.venv/bin/python -I Pipeline/make_textures.py
Writes to Assets/textures/."""
import os
import cv2
import numpy as np

OUT = "Assets/textures"
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)
S = 1400


def noise(octaves, size=S, persistence=0.55):
    """Layered smooth noise in 0..1."""
    out = np.zeros((size, size), "float32")
    amp, total = 1.0, 0.0
    for cells in octaves:
        g = rng.random((cells + 2, cells + 2)).astype("float32")
        n = cv2.resize(g, (size, size), interpolation=cv2.INTER_CUBIC)
        out += n * amp
        total += amp
        amp *= persistence
    out /= total
    return (out - out.min()) / (out.max() - out.min())


def fibres(n=2600, size=S, lmin=30, lmax=170):
    """Thin random strands, like paper fibre."""
    img = np.zeros((size, size), "float32")
    for _ in range(n):
        x, y = rng.integers(0, size, 2)
        a = rng.random() * np.pi
        l = rng.integers(lmin, lmax)
        pts = [(x, y)]
        for _ in range(5):
            a += (rng.random() - 0.5) * 0.7
            x, y = int(x + np.cos(a) * l / 5), int(y + np.sin(a) * l / 5)
            pts.append((x, y))
        cv2.polylines(img, [np.array(pts, "int32")], False, float(rng.random() * 0.8 + 0.2), 1, cv2.LINE_AA)
    return cv2.GaussianBlur(img, (0, 0), 0.6)


def speck(density=0.0016, size=S, rmax=3):
    img = np.zeros((size, size), "float32")
    for _ in range(int(size * size * density)):
        cv2.circle(img, tuple(int(v) for v in rng.integers(0, size, 2)), int(rng.integers(1, rmax + 1)), 1.0, -1, cv2.LINE_AA)
    return img


def tint(gray, dark, light):
    """Map 0..1 gray to a BGR ramp."""
    d, l = np.array(dark, "float32"), np.array(light, "float32")
    return (d + (l - d) * gray[..., None]).clip(0, 255).astype("uint8")


def save(name, img, q=92):
    path = os.path.join(OUT, name)
    if name.endswith(".jpg"):
        cv2.imwrite(path, img, [cv2.IMWRITE_JPEG_QUALITY, q])
    else:
        cv2.imwrite(path, img)
    print("wrote", path, img.shape)


# Cobalt printed ink: mottled, with fibres showing through and worn specks
base = noise([3, 9, 30, 120, 400])
g = np.clip(0.48 + (base - 0.5) * 0.75 + fibres() * 0.2 - speck() * 0.55, 0, 1)
save("cobalt_print.jpg", tint(g, (120, 36, 8), (255, 120, 42)))

# Off-white letterpress: warm-cool paper with ink dropout
base = noise([4, 12, 50, 220])
g = np.clip(0.84 + (base - 0.5) * 0.28 + fibres(1800) * 0.06 - speck(0.0024, rmax=4) * 0.6, 0, 1)
save("paper_print.jpg", tint(g, (58, 44, 36), (250, 244, 238)))

# Knit / ribbed fibre, from the torn-paper word in the references
yy, xx = np.mgrid[0:S, 0:S].astype("float32")
rib = 0.5 + 0.5 * np.sin(xx / 5.2 + noise([6, 20]) * 7)
loop = 0.5 + 0.5 * np.sin(yy / 3.1 + rib * 2.2)
g = np.clip(0.28 + rib * 0.34 + loop * 0.26 + (noise([30, 200]) - 0.5) * 0.28, 0, 1)
save("knit_cobalt.jpg", tint(g, (92, 22, 4), (255, 128, 50)))

# Brushed metal for the end-screen wordmark: horizontal streaks with a banded reflection
streak = cv2.GaussianBlur((rng.random((S, S)).astype("float32")), (0, 0), sigmaX=90, sigmaY=0.7)
streak = (streak - streak.min()) / (streak.max() - streak.min())
band = 0.5 + 0.5 * np.cos(yy / S * np.pi * 3.0 + noise([3, 7]) * 1.8)
g = np.clip(0.2 + band * 0.62 + (streak - 0.5) * 0.5, 0, 1)
save("brushed_steel.jpg", tint(g, (48, 34, 26), (250, 240, 232)))

# Dark plaster wall for end cards: cold, scraped, lit from one side
base = noise([2, 6, 18, 70, 260], persistence=0.62)
scrape = cv2.GaussianBlur(rng.random((S, S)).astype("float32"), (0, 0), sigmaX=2, sigmaY=60)
scrape = (scrape - scrape.min()) / (scrape.max() - scrape.min())
light = np.clip(1.15 - np.hypot((xx - S * 0.32) / S, (yy - S * 0.3) / S) * 1.5, 0.08, 1)
g = np.clip((0.2 + (base - 0.5) * 0.5 + (scrape - 0.5) * 0.16) * light + fibres(900) * 0.05, 0, 1)
save("plaster_dark.jpg", tint(g, (14, 7, 3), (168, 112, 74)))

# Film scratches and dust, white on transparent, for a screen-style overlay
a = np.zeros((S, S), "float32")
for _ in range(34):
    x = int(rng.integers(0, S))
    cv2.line(a, (x, 0), (x + int(rng.integers(-24, 24)), S), float(rng.random() * 0.5 + 0.2), 1, cv2.LINE_AA)
a = np.maximum(a * (noise([8, 40]) > 0.42), np.maximum(speck(0.0009, rmax=2), fibres(160) * 0.9))
save("film_dust.png", np.dstack([np.full((S, S), 255, "uint8")] * 3 + [(a * 255).clip(0, 255).astype("uint8")]))

# Distress mask: white keeps the letter, gaps wear it away at the edges and in patches
n = noise([10, 40, 160, 480])
m = np.where(n > 0.31, 1.0, 0.0).astype("float32") * (1 - speck(0.0035, rmax=4))
save("ink_mask.png", np.dstack([np.full((S, S), 255, "uint8")] * 3 + [(cv2.GaussianBlur(m, (0, 0), 0.7) * 255).astype("uint8")]))

# Film grain, tileable enough for a slow-moving overlay
save("grain.png", np.dstack([np.full((640, 640), 128, "uint8")] * 3 + [(rng.random((640, 640)) * 70).astype("uint8")]))
