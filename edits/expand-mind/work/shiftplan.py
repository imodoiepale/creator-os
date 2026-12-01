"""shiftplan.py sN cut d : after removing d seconds at output time `cut`, move every plan time > cut back by d
(SHOTS / SFX starts, GFXS t0/t1, HIDE ranges, GIANT end, [x@t] pins). Prints each change."""
import re, sys
N, cut, d = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
p = f"{N}/plan.py"; s = open(p).read(); out = []
f = lambda x: x if x <= cut + 1e-6 else round(x - d, 3)
def sub(rx, txt):
    def rep(m):
        a = float(m.group(2)); b = f(a)
        if b != a: print(f"  {m.group(0)!r} -> {b}")
        return f"{m.group(1)}{b:.3f}{m.group(3)}" if b != a else m.group(0)
    return re.sub(rx, rep, txt)
lines = s.split("\n"); sec = None
for i, ln in enumerate(lines):
    if re.match(r"^(SHOTS|SFX) = \[", ln): sec = "list"
    elif ln.startswith("]"): sec = None
    if sec == "list" or re.match(r"^(SHOTS|SFX) = \[\(", ln): ln = sub(r"(\(\s*)(\d+\.\d+)(\s*,)", ln)
    if ln.startswith("GFXS"): ln = sub(r"(t[01]=)(\d+\.\d+)(\b)", ln)
    if ln.startswith("HIDE"): ln = re.sub(r"\((\d+\.\d+),\s*(\d+\.\d+)\)", lambda m: f"({f(float(m.group(1)))}, {f(float(m.group(2)))})", ln)
    if ln.startswith("GIANT"): ln = sub(r"(end=)(\d+\.\d+)(\b)", ln)
    ln = sub(r"(\[[^\]@]+@)(\d+\.\d+)(\])", ln)
    lines[i] = ln
open(p, "w").write("\n".join(lines))
