"""Small shared helpers: easing curves, impulse responses, colours."""
import math
import numpy as np


def sstep(a, b, x):
    t = np.clip((np.asarray(x, dtype=np.float64) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def fs(a, b, x):
    """smoothstep as a python float"""
    return float(sstep(a, b, x))


def ease_io(x):
    x = min(max(float(x), 0.0), 1.0)
    return 0.5 - 0.5 * math.cos(math.pi * x)


def back_out(p, c1=1.9):
    c3 = c1 + 1
    return 1 + c3 * (p - 1) ** 3 + c1 * (p - 1) ** 2


def expo_out(p):
    return 1.0 if p >= 1 else 1 - 2 ** (-10 * p)


def resp(tau, rise=0.025, decay=0.22):
    """Kick response: quick rise, exponential settle. Works on arrays; zero for tau < 0."""
    tau = np.asarray(tau, dtype=np.float64)
    out = (1 - np.exp(-np.maximum(tau, 0) / rise)) * np.exp(-np.maximum(tau, 0) / decay)
    return np.where(tau >= 0, out, 0.0)


def hexrgb(s):
    s = s.strip().lstrip('#')
    return np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)], np.float32)


def slug(s):
    return ''.join(c if c.isalnum() else '-' for c in s.lower()).strip('-')


def clean_word(w):
    return ''.join(c for c in w.lower() if c.isalpha())
