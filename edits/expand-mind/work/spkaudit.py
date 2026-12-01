"""spkaudit.py sN : every shot of the Short with the words spoken under it, each word tagged by speaker (work/spk.json, lav level).
Dan 2026-12-01: while someone talks show ONLY them (dan/danw while Dan talks, lp/lpw while Luang Pi Peem talks); reactions only in the
rounded two-shot card (wide). Flags a single of the listener over speech."""
import sys, json, importlib.util
N = sys.argv[1]
S = json.load(open(f"{N}/spans.json")); W = json.load(open(f"{N}/words_out.json")); T = json.load(open("work/spk.json"))
spec = importlib.util.spec_from_file_location("plan", f"{N}/plan.py"); P = importlib.util.module_from_spec(spec); spec.loader.exec_module(P)
end = sum(b - a for a, b in S)
def src(t):
    acc = 0.0
    for a, b in S:
        if t <= acc + (b - a) + 1e-6: return a + (t - acc)
        acc += b - a
    return S[-1][1]
def who(t):
    s = src(t)
    for a, b, l in T:
        if a - .05 <= s <= b + .05: return l
    return "?"
SH = [(t, k, a) for t, k, a in P.SHOTS]
for i, (t, k, a) in enumerate(SH):
    t1 = SH[i + 1][0] if i + 1 < len(SH) else end
    ws = [w for w in W if t <= w["s"] < t1]
    txt = " ".join(f"{w['w']}{'' if who(w['s']+.05) == 'lp' else '^'}" for w in ws)
    sp = {who(w["s"] + .05) for w in ws}
    bad = (k in ("lp", "lpw") and "dan" in sp) or (k in ("dan", "danw") and "lp" in sp)
    print(f"{'!!' if bad else '  '} {t:7.3f}-{t1:7.3f} {k:6s} | {txt}")
