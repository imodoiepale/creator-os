"""snap.py sN t [t ...] : for each wanted shot switch t (cut time), the frame boundary within +-0.35 s where the cut voice is quietest
(mean 10 ms energy over the 2 frames around it). Dan 2026-12-01: switches sit cleanly in the pause between speakers."""
import sys, numpy as np
N = sys.argv[1]; v = np.load(f"{N}/voice.npy").astype(np.float64); K = 480
en = 20 * np.log10(np.sqrt((v[:len(v) // K * K].reshape(-1, K) ** 2).mean(1)) + 1e-9)
for t in map(float, sys.argv[2:]):
    best = None
    for f in range(round((t - .35) * 30), round((t + .35) * 30) + 1):
        i = round(f / 30 * 100); e = en[max(0, i - 4):i + 4].max()
        if best is None or e < best[1] - .5 or (abs(e - best[1]) <= .5 and abs(f / 30 - t) < abs(best[0] / 30 - t)): best = (f, e)
    print(f"{t:.3f} -> {best[0] / 30:.3f}  ({best[1]:.0f} dB)")
