#!/usr/bin/env python3
"""Find where the action is in a screen recording: taps, cursor moves, typing, page changes.

    python3 screen_focus.py SCREEN [--out focus.json] [--fps 10]

Decodes small grey frames, differences neighbours and reports, in screen pixels and screen seconds:
  events: [{"t", "x", "y", "area", "kind": "local" | "page"}]   local = a small change (tap dot, cursor,
          typed text, a toggle); page = most of the screen changed (navigation, scroll, dialog)
  typing: [[t0, t1], ...]  runs of small changes in one spot (text being typed)
The planner zooms the stage on the latest local event before the words that name it.
Needs ffmpeg and numpy.
"""
import json
import subprocess
import sys

import numpy as np


def main():
    a = sys.argv[1:]
    if not a:
        sys.exit(__doc__)
    src = a[0]
    out = a[a.index("--out") + 1] if "--out" in a else None
    fps = float(a[a.index("--fps") + 1]) if "--fps" in a else 10.0
    j = json.loads(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
                                   "-of", "json", src], capture_output=True, text=True, check=True).stdout)["streams"][0]
    W0, H0 = j["width"], j["height"]
    w = 240
    h = int(round(H0 * w / W0 / 2)) * 2
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", src, "-vf", f"fps={fps},scale={w}:{h},format=gray", "-f", "rawvideo", "-"],
                         capture_output=True, check=True).stdout
    fr = np.frombuffer(raw, np.uint8).reshape(-1, h, w).astype(np.int16)
    sx, sy = W0 / w, H0 / h
    events = []
    for i in range(1, len(fr)):
        d = np.abs(fr[i] - fr[i - 1]) > 14
        area = float(d.mean())
        if area < 0.0004:
            continue
        t = round(i / fps, 2)
        if area > 0.2:
            events.append({"t": t, "x": W0 / 2, "y": H0 / 2, "area": round(area, 4), "kind": "page"})
            continue
        ys, xs = np.nonzero(d)
        # the densest cluster: median is robust to a second small change elsewhere
        events.append({"t": t, "x": round(float(np.median(xs)) * sx, 1), "y": round(float(np.median(ys)) * sy, 1),
                       "area": round(area, 4), "kind": "local"})
    # typing: 4+ local events within 2 s whose centres sit within 12% of the width of each other in y
    typing, run = [], []
    loc = [e for e in events if e["kind"] == "local"]
    for e in loc:
        if run and (e["t"] - run[-1]["t"] > 0.6 or abs(e["y"] - run[0]["y"]) > 0.06 * H0):
            if len(run) >= 4:
                typing.append([run[0]["t"], run[-1]["t"]])
            run = []
        run.append(e)
    if len(run) >= 4:
        typing.append([run[0]["t"], run[-1]["t"]])
    res = {"screen": src, "width": W0, "height": H0, "fps": fps, "events": events, "typing": typing}
    txt = json.dumps(res, indent=1)
    if out:
        open(out, "w").write(txt)
    print(f"{len(events)} events ({sum(e['kind'] == 'page' for e in events)} page changes), typing runs {typing}", file=sys.stderr)


if __name__ == "__main__":
    main()
