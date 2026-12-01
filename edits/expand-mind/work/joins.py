"""joins.py sN [t0 t1] : every join of the Short's cut, on the FINAL timeline (opener included):
source words removed at the join, the words either side, the cut voice's energy at both edges (dB, 10 ms),
and the source gap length. Use it to find a join that drops information or lands inside a word."""
import sys, os, json, importlib.util
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(ROOT)
N = sys.argv[1]; lo = float(sys.argv[2]) if len(sys.argv) > 2 else -1; hi = float(sys.argv[3]) if len(sys.argv) > 3 else 1e9
S = json.load(open(f"{N}/spans.json")); WS = json.load(open(f"{N}/words_src.json"))
spec = importlib.util.spec_from_file_location("plan", f"{N}/plan.py"); P = importlib.util.module_from_spec(spec); spec.loader.exec_module(P)
QD = json.load(open(f"{N}/work/q.json"))["dur"] if P.Q else 0.0
v = np.load(f"{N}/voice.npy").astype(np.float64); K = 480
en = 20 * np.log10(np.sqrt((v[:len(v) // K * K].reshape(-1, K) ** 2).mean(1)) + 1e-9)
t = 0.0
for k in range(len(S) - 1):
    t += S[k][1] - S[k][0]; a, b = S[k][1], S[k + 1][0]
    fin = t + QD
    if not (lo <= fin <= hi): continue
    gone = [w["w"] for w in WS if a - .02 <= w["s"] < b - .02]
    before = [w["w"] for w in WS if S[k][0] <= w["s"] < a][-4:]
    after = [w["w"] for w in WS if b - .05 <= w["s"] < S[k + 1][1]][:4]
    i = int(t * 100); e0 = en[max(0, i - 3):i].max(); e1 = en[i:i + 3].max()
    flag = "  <-- edge in voice" if max(e0, e1) > -38 else ""
    print(f"{fin:6.2f}s  src {a:8.3f}->{b:8.3f} gap {b - a:5.2f}s  edges {e0:5.1f}/{e1:5.1f} dB  | {' '.join(before)} || {' '.join(after)}"
          f"{'  | REMOVED: ' + ' '.join(gone) if gone else ''}{flag}")
