import sys, json
N = sys.argv[1]; S = json.load(open(f"{N}/spans.json")); W = json.load(open(f"{N}/words_out.json")); T = json.load(open("work/spk.json"))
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
print(" ".join(f"{w['w']}{'^' if who(w['s']+.05)=='dan' else ''}@{w['s']:.2f}" for w in W))
