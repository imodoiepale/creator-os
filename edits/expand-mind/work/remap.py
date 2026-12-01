"""remap.py sN old_spans.json : after a re-cut, carry every plan time through SOURCE time from the old cut to the new one
(SHOTS / SFX starts, GFXS t0/t1, HIDE ranges, GIANT end and t=[...], [x@t] caption pins). A time whose source moment was
removed lands on the join where the removal now is. Prints each change. Run once, right after cut.py."""
import re, sys, json
N, old = sys.argv[1], sys.argv[2]
O = json.load(open(old)); S = json.load(open(f"{N}/spans.json"))
def to_src(t, sp):
    acc = 0.0
    for a, b in sp:
        if t <= acc + (b - a) + 1e-6: return a + (t - acc)
        acc += b - a
    return sp[-1][1] + (t - acc)
def to_cut(s, sp):
    acc = 0.0
    for a, b in sp:
        if s < a - 1e-6: return acc                       # removed moment: the join
        if s <= b + 1e-6: return acc + (s - a)
        acc += b - a
    return acc + (s - sp[-1][1])
f = lambda t: round(to_cut(to_src(t, O), S), 3)
p = f"{N}/plan.py"; s = open(p).read(); ch = []
def num(m, g=2):
    a = float(m.group(g)); b = f(a)
    if abs(b - a) > 1e-3: ch.append(f"{a} -> {b}")
    return b
out = []; sec = False
for ln in s.split("\n"):
    if re.match(r"^(SHOTS|SFX) = \[", ln): sec = True
    if sec or re.match(r"^(SHOTS|SFX) = \[\(", ln):
        ln = re.sub(r"(\(\s*)(\d+\.\d+)(\s*,)", lambda m: f"{m.group(1)}{num(m):.3f}{m.group(3)}", ln)
    if ln.startswith("]"): sec = False
    if ln.startswith("GFXS"): ln = re.sub(r"(t[01]=)(\d+\.\d+)", lambda m: f"{m.group(1)}{num(m):.3f}", ln)
    if ln.startswith("HIDE"): ln = re.sub(r"\((\d+\.\d+),\s*(\d+\.\d+)\)", lambda m: f"({num(m, 1):.3f}, {num(m, 2):.3f})", ln)
    if ln.startswith("GIANT"):
        ln = re.sub(r"(end=)(\d+\.\d+)", lambda m: f"{m.group(1)}{num(m):.3f}", ln)
        ln = re.sub(r"t=\[([^\]]*)\]", lambda m: "t=[" + ", ".join(f"{f(float(x)):.3f}" for x in m.group(1).split(",")) + "]", ln)
    ln = re.sub(r"(\[[^\]@\[]+@)(\d+\.\d+)(\])", lambda m: f"{m.group(1)}{num(m):.3f}{m.group(3)}", ln)
    out.append(ln)
open(p, "w").write("\n".join(out))
print(f"{N}: {len(ch)} times moved:", "; ".join(ch))
