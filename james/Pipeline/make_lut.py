#!/usr/bin/env python3
"""Write a 3D colour look (.cube) for ffmpeg lut3d. Original, built from colour maths.
Usage: Pipeline/.venv/bin/python -I Pipeline/make_lut.py <gotham|warm|clean> [out.cube]
gotham: dark, steel-teal, desaturated, deep sky, skin kept warm and lifted (motivational).
warm:   soft golden lifestyle look (vlogs, travel).
clean:  neutral contrast, for tutorials and explainers."""
import os
import sys
import numpy as np

LOOKS = {
    "gotham": dict(polar=0.60, base=0.74, skin=1.0, gamma=1.16, sat=0.40, sat_skin=0.74, shadow=(0.0, 0.014, 0.05), high=(0.02, 0.011, -0.006)),
    "warm": dict(polar=0.25, base=0.96, skin=1.06, gamma=1.0, sat=0.92, sat_skin=1.0, shadow=(0.018, 0.006, -0.012), high=(0.03, 0.016, -0.018)),
    "clean": dict(polar=0.12, base=0.98, skin=1.03, gamma=1.0, sat=1.0, sat_skin=1.0, shadow=(0.0, 0.0, 0.006), high=(0.0, 0.0, 0.0)),
}
name = sys.argv[1]
L = LOOKS[name]
out = sys.argv[2] if len(sys.argv) > 2 else f"Assets/luts/{name}.cube"
N = 33


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


v = np.linspace(0, 1, N)
b, g, r = np.meshgrid(v, v, v, indexing="ij")  # .cube order: red changes fastest
mx, mn = np.maximum(np.maximum(r, g), b), np.minimum(np.minimum(r, g), b)
c = mx - mn
hue = np.zeros_like(r)
with np.errstate(divide="ignore", invalid="ignore"):
    m = (mx == r) & (c > 0)
    hue[m] = (60 * ((g - b)[m] / c[m])) % 360
    m = (mx == g) & (c > 0)
    hue[m] = 60 * ((b - r)[m] / c[m]) + 120
    m = (mx == b) & (c > 0)
    hue[m] = 60 * ((r - g)[m] / c[m]) + 240
    s = np.where(mx > 0, c / mx, 0)
# Wide, soft mask: narrow ones turn the blockiness of phone video into visible patches on faces
skin = smooth(-10, 22, hue) * (1 - smooth(34, 72, hue)) * smooth(0.04, 0.34, s) * (1 - smooth(0.78, 1.0, s)) * smooth(0.02, 0.2, mx)

# Deepen blue sky like a polarising filter, then set exposure, with skin held up
blue = smooth(0.02, 0.24, b - r)
k = (1 - L["polar"] * blue) * (L["base"] + (L["skin"] - L["base"]) * skin)
rr, gg, bb = r * k, g * k, b * k


# Filmic response: toe and soft highlight roll-off
def film(x):
    x = np.clip(x, 0, 1.4) ** L["gamma"]
    return np.clip((x * (1.81 * x + 0.03)) / (x * (1.75 * x + 0.59) + 0.14), 0, 1)


rr, gg, bb = film(rr), film(gg), film(bb)
Y = 0.2126 * rr + 0.7152 * gg + 0.0722 * bb
sat = L["sat"] + (L["sat_skin"] - L["sat"]) * skin
rr, gg, bb = Y + (rr - Y) * sat, Y + (gg - Y) * sat, Y + (bb - Y) * sat
sh, hi = (1 - Y) ** 2, Y**2 * (1 - 0.5 * skin)
for i, ch in enumerate((rr, gg, bb)):
    ch += sh * L["shadow"][i] + hi * L["high"][i]
os.makedirs(os.path.dirname(out), exist_ok=True)
with open(out, "w") as f:
    f.write(f'TITLE "EPALE {name}"\nLUT_3D_SIZE {N}\nDOMAIN_MIN 0 0 0\nDOMAIN_MAX 1 1 1\n')
    for i in range(N):
        for j in range(N):
            for k2 in range(N):
                f.write(f"{np.clip(rr[i,j,k2],0,1):.5f} {np.clip(gg[i,j,k2],0,1):.5f} {np.clip(bb[i,j,k2],0,1):.5f}\n")
print("wrote", out)
