#!/usr/bin/env python3
"""Prove pair.py on synthetic pairs with known offsets.

    python3 test_pair.py CAMERA SCREEN_VIDEO [--work DIR] [--decoy OTHER_TAKE]

CAMERA is a real camera take with sound. SCREEN_VIDEO is any screen recording; its own sound is replaced.
Each case puts the camera's voice into the screen file the way a second recorder would hear it (band-limited,
louder, room noise, re-encoded at 44.1 kHz) and checks the lag pair.py finds:

  A  screen starts 7.25 s after the camera            -> audio, lag +7.250 (tolerance 20 ms)
  B  screen starts 3.00 s before the camera            -> audio, lag -3.000
  C  screen has no sound, start times in file names    -> timestamp, lag 7 +- 1.5 s, flagged verify_offset
  D  screen has another take's sound (--decoy)         -> no match
  E  screen has his own voice reversed (same voice)    -> no match
  F  no sound, no times, names "lesson3-cam/-screen"   -> name, flagged lag_unknown
Exit code 0 only if every case passes.
"""
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).parent
MIC = "highpass=f=180,lowpass=f=3600,volume=4dB,aresample=44100"
NOISE = "anoisesrc=c=pink:a=0.0008:r=44100"


def ff(*a):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)


def dur(p):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)],
                                capture_output=True, text=True).stdout)


def run_pair(cam, scr):
    r = subprocess.run([sys.executable, str(HERE / "pair.py"), str(cam), str(scr)], capture_output=True, text=True)
    return json.loads(r.stdout)


def main():
    a = sys.argv[1:]
    if len(a) < 2:
        sys.exit(__doc__)
    cam, scr = Path(a[0]).resolve(), Path(a[1]).resolve()
    work = Path(a[a.index("--work") + 1] if "--work" in a else "pair_test").resolve()
    decoy = Path(a[a.index("--decoy") + 1]).resolve() if "--decoy" in a else None
    work.mkdir(parents=True, exist_ok=True)
    D = min(dur(scr), dur(cam) - 8)
    cases = []

    # A: +7.25
    A = work / "A_screen.mp4"
    ff("-i", str(scr), "-ss", "7.25", "-t", f"{D}", "-i", str(cam), "-f", "lavfi", "-t", f"{D}", "-i", NOISE, "-filter_complex",
       f"[1:a]{MIC}[v];[2:a]aformat=channel_layouts=mono[n];[v][n]amix=inputs=2:normalize=0[a]",
       "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-t", f"{D}", "-map_metadata", "-1", str(A))
    cases.append(("A +7.25 s", cam, A, lambda r: r["method"] == "audio" and abs(r["lag_s"] - 7.25) <= 0.02))
    # B: -3.00
    B = work / "B_screen.mp4"
    ff("-i", str(scr), "-t", f"{D - 3}", "-i", str(cam), "-f", "lavfi", "-t", f"{D}", "-i", NOISE, "-filter_complex",
       f"[1:a]{MIC},adelay=3000,apad=whole_dur={D}[v];[2:a]aformat=channel_layouts=mono[n];[v][n]amix=inputs=2:normalize=0:duration=first[a]",
       "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-t", f"{D}", "-map_metadata", "-1", str(B))
    cases.append(("B -3.00 s", cam, B, lambda r: r["method"] == "audio" and abs(r["lag_s"] + 3.0) <= 0.02))
    # C: no sound, times in names
    Cc, Cs = work / "WIN_20260110_13_47_58.mp4", work / "Screen_Recording_20260110-134805_C.mp4"
    if Cc.exists() or Cc.is_symlink():
        Cc.unlink()
    Cc.symlink_to(cam)
    ff("-i", str(scr), "-c", "copy", "-an", "-map_metadata", "-1", str(Cs))
    cases.append(("C names, no sound", Cc, Cs, lambda r: r["method"] == "timestamp" and abs(r["lag_s"] - 7.0) <= 1.5
                  and any("verify_offset" in f for f in r["flags"])))
    # D: another take's sound
    if decoy:
        Dd = work / "D_screen.mp4"
        ff("-i", str(scr), "-i", str(decoy), "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-shortest", "-map_metadata", "-1", str(Dd))
        cases.append(("D other take", cam, Dd, lambda r: not r["ok"]))
    # E: his voice reversed
    E = work / "E_screen.mp4"
    ff("-i", str(scr), "-ss", "5", "-t", f"{D}", "-i", str(cam), "-filter_complex", f"[1:a]areverse,{MIC}[a]",
       "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-t", f"{D}", "-map_metadata", "-1", str(E))
    cases.append(("E own voice reversed", cam, E, lambda r: not r["ok"]))
    # F: names only
    Fc, Fs = work / "lesson3-cam.mp4", work / "lesson3-screen.mp4"
    if Fc.exists() or Fc.is_symlink():
        Fc.unlink()
    Fc.symlink_to(cam)
    ff("-i", str(scr), "-c", "copy", "-an", "-map_metadata", "-1", str(Fs))
    cases.append(("F names only", Fc, Fs, lambda r: r["method"] == "name" and any("lag_unknown" in f for f in r["flags"])))

    fails = 0
    rows = []
    for name, c, s, check in cases:
        r = run_pair(c, s)
        ok = bool(check(r))
        fails += not ok
        au = r.get("audio") or {}
        rows.append({"case": name, "pass": ok, "ok": r["ok"], "method": r["method"], "lag_s": r["lag_s"],
                     "z": au.get("z"), "corr": au.get("corr"), "windows_agree": au.get("windows_agree"),
                     "drift_ms": au.get("drift_ms"), "flags": r["flags"]})
        print(f"{'PASS' if ok else 'FAIL'}  {name:22s} ok={r['ok']!s:5s} method={r['method']!s:9s} lag={r['lag_s']}"
              f"  z={au.get('z')} corr={au.get('corr')} agree={au.get('windows_agree')}")
    (work / "results.json").write_text(json.dumps(rows, indent=2))
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
