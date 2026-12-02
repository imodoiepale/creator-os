"""DAN_VENC encoder switch (deploy/CONTRACTS.md "Encoder switch").

DAN_VENC=libx264 (default, the Mac: every arg list comes back exactly as written)
DAN_VENC=h264_nvenc (RunPod RTX 5090: libx264 options are mapped to NVENC ones)

Python:
    from venc import venc_args, x264
    venc_args("final", fps=30)        # new code: a named quality (final | master | inter | draft)
    x264("-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p")
                                      # existing call sites: pass today's libx264 args unchanged
    x264(..., short_final=True)       # the Short's delivered file: NVENC adds level 4.2 + maxrate 10M / bufsize 5M (1-s peaks stay under QA's 15 Mb/s)
Shell:
    $(python3 tools/venc.py args final [--fps 30])
    python3 tools/venc.py map -c:v libx264 -crf 16 ...      # prints the mapped args
    python3 tools/venc.py map --nul -- "$@"                 # whole ffmpeg argv, NUL-separated (bash shims)
    python3 tools/venc.py which                              # prints the active encoder

NVENC mapping: -preset p5 -tune hq, -rc vbr -cq <crf + DAN_NVENC_CQ_OFFSET> -b:v 0, spatial and
temporal AQ, lookahead 20, high profile, yuv420p kept; -maxrate/-bufsize/-level/-g pass through. Default offset -1 (NVENC has no psy-rd/mbtree,
so one step finer lands near x264's look); deploy/runpod/bench.sh prints VMAF to re-tune it.
"""
import os
import shlex
import sys

X264, NVENC = "libx264", "h264_nvenc"
ENCODERS = (X264, NVENC)

# Named qualities for new code (bundles written by the VPS). libx264 values follow today's tools.
QUALITY = {
    "final":  {"preset": "slow",     "crf": 18, "short_final": True},   # Shorts deliverable: the approved spec
                                                                        # (dan-shorts-chop: high@4.2, 14M/28M, g 60)
    "master": {"preset": "medium",   "crf": 18, "short_final": False},  # long-form 1080p/4K deliverable
    "inter":  {"preset": "veryfast", "crf": 14, "short_final": False},  # intermediates between stages
    "draft":  {"preset": "veryfast", "crf": 23, "short_final": False},  # previews, proxies
}
SHORT_CAP = ["-profile:v", "high", "-level:v", "4.2", "-maxrate", "10M", "-bufsize", "5M", "-g", "60"]
X264_ONLY = {"-x264-params": 1, "-x264opts": 1, "-tune": 1, "-psy-rd": 1, "-aq-mode": 1, "-deblock": 1}


def encoder():
    v = os.environ.get("DAN_VENC", "").strip() or X264
    if v not in ENCODERS:
        raise ValueError(f"DAN_VENC={v!r}: expected one of {ENCODERS}")
    return v


def cq_offset():
    return int(os.environ.get("DAN_NVENC_CQ_OFFSET", "-1"))


def to_nvenc(args, short_final=False):
    """Map a libx264 ffmpeg arg list to h264_nvenc. Options it does not know pass through."""
    a = [str(x) for x in args]
    out, i, crf, has_preset, has_profile, has_level = [], 0, None, False, False, False
    while i < len(a):
        t = a[i]
        nxt = a[i + 1] if i + 1 < len(a) else None
        if t in ("-c:v", "-vcodec", "-codec:v") and nxt == X264:
            out += [t, NVENC]; i += 2; continue
        if t == "-crf":
            crf = float(nxt); i += 2; continue
        if t == "-preset":
            has_preset = True; i += 2; continue
        if t in X264_ONLY:
            i += 1 + X264_ONLY[t]; continue
        if t == "-profile:v":
            has_profile = True
        if t in ("-level", "-level:v"):
            has_level = True
        out.append(t); i += 1
    if NVENC not in out:
        return out  # not a libx264 encode (copy, prores, ...): leave it alone
    k = out.index(NVENC) + 1
    q = max(0, min(51, round((crf if crf is not None else 20) + cq_offset())))
    add = ["-preset", "p5", "-tune", "hq", "-rc", "vbr", "-cq", str(q), "-b:v", "0",
           "-spatial-aq", "1", "-temporal-aq", "1", "-rc-lookahead", "20"]
    if not has_profile:
        add += ["-profile:v", "high"]
    if short_final and not has_level:
        add += ["-level:v", "4.2", "-maxrate", "10M", "-bufsize", "5M"]
    return out[:k] + add + out[k:]


def x264(*args, short_final=False):
    """Today's libx264 args, unchanged under libx264; mapped under DAN_VENC=h264_nvenc."""
    if encoder() == X264:
        return list(args)
    return to_nvenc(args, short_final=short_final)


def venc_args(quality="final", fps=None):
    q = QUALITY[quality]
    a = ["-c:v", X264, "-preset", q["preset"], "-crf", str(q["crf"])]
    if q["short_final"]:
        a += SHORT_CAP
    a += ["-pix_fmt", "yuv420p"]
    if fps:
        a += ["-r", str(fps)]
    return x264(*a, short_final=q["short_final"])


def _main(argv):
    if not argv or argv[0] in ("-h", "--help"):
        print(__doc__.strip()); return 0
    cmd, rest = argv[0], argv[1:]
    if cmd == "which":
        print(encoder()); return 0
    if cmd == "args":
        quality, fps = (rest[0] if rest and not rest[0].startswith("-") else "final"), None
        if "--fps" in rest:
            fps = rest[rest.index("--fps") + 1]
        print(shlex.join(venc_args(quality, fps))); return 0
    if cmd == "map":  # map [--short-final] [--nul] -- <args>; --nul prints NUL-separated (for whole ffmpeg argv in bash)
        flags = ("--short-final", "--nul")
        if "--" in rest:
            opts, rest = rest[:rest.index("--")], rest[rest.index("--") + 1:]
        else:
            opts, rest = [r for r in rest if r in flags], [r for r in rest if r not in flags]
        sf, nul = "--short-final" in opts, "--nul" in opts
        out = x264(*rest, short_final=sf)
        if nul:
            sys.stdout.write("".join(a + "\0" for a in out))
        else:
            print(shlex.join(out))
        return 0
    print(f"unknown command {cmd!r}; try: which | args <quality> [--fps N] | map <args>", file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(_main(sys.argv[1:]))
