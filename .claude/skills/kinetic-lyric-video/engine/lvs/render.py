"""Frame assembly and encoding. Every frame is a pure function of its index, so long renders are split into
chunks that run in parallel processes and are joined losslessly at the end."""
import json
import multiprocessing as mp
import os
import shlex
import subprocess
import tempfile
import time
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from . import config
from .audio import analyze
from .camera import Camera
from .dsp import ffmpeg
from .scene import Scene
from .stack import Stack
from .text import Lyrics
from .title import ChannelMark, Tags, Title

FF = ffmpeg()


class Renderer:
    def __init__(self, cfg):
        self.cfg = cfg
        self.F = analyze(cfg, quiet=True)
        self.lyr = (Stack if cfg['type'].get('layout') == 'stack' else Lyrics)(cfg, self.F)
        self.cam = Camera(cfg, self.F, self.lyr.slam_times)
        self.scene = Scene(cfg, self.F, self.cam)
        lines = json.load(open(cfg['song']['timing'], encoding='utf8'))['lines']
        self.title = Title(cfg, lines, self.F.dur)
        self.mark = ChannelMark(cfg)
        self.tags = Tags(cfg)
        self.fps = cfg['_FPS']
        self.fade = cfg['output'].get('fade')            # [t0, t1]: up from black at t0, down to black at t1

    def frame(self, i):
        t = i / self.fps
        img = self.scene.background(i, t)
        img = self.scene.weather.draw(img, t, float(self.F.energy_slow[min(i, self.F.n - 1)]))
        if self.scene.scrim is not None:
            cv2.multiply(img, self.scene.scrim, dst=img)
        img = self.scene.particles.draw(img, t, near=False)
        cam = self.cam.at(t)
        kick = float(self.cam.kick[min(i, len(self.cam.kick) - 1)])
        self.title.draw(img, t, cam, self.lyr.tp)
        self.lyr.draw(img, t, i, cam, kick)
        img = self.scene.particles.draw(img, t, near=True)
        self.tags.draw(img, t)
        self.mark.draw_under(img)
        img = self.scene.finish(img, i, t)
        self.mark.draw(img)
        if self.fade:
            g = min(1.0, (t - self.fade[0] + 0.1) / 0.5, max(0.0, (self.fade[1] - t) / 0.9))
            if g < 1:
                img = cv2.multiply(img, (g, g, g, 0.0))
        # saturating round to uint8 in one multithreaded cv2 pass (was +0.5, clip, astype: three numpy passes);
        # round-half-even vs half-up differs only on exact .5 ties. A fresh array: callers may keep frames.
        return cv2.add(img, (0.0, 0.0, 0.0, 0.0), dtype=cv2.CV_8U)

    def close(self):
        self.scene.close()


def _enc_cmd(W, H, fps, out, crf=16):
    venc = os.environ.get('LVS_VENC')            # full ffmpeg video args, e.g. the GPU worker's NVENC settings
    return [FF, '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(fps), '-i', '-',
            '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
            *(shlex.split(venc) if venc else ['-c:v', 'libx264', '-preset', os.environ.get('LVS_X264_PRESET', 'medium'), '-crf', str(crf), '-profile:v', 'high']),
            '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
            '-g', str(fps * 2), out]


def _worker(args):
    project, fmt, res, i0, i1, out, wid, threads = args
    if threads:
        cv2.setNumThreads(threads)
    cfg = config.load(project, fmt, res)
    R = Renderer(cfg)
    enc = subprocess.Popen(_enc_cmd(cfg['_W'], cfg['_H'], cfg['_FPS'], out), stdin=subprocess.PIPE)
    t0 = time.time()
    for k, i in enumerate(range(i0, i1)):
        enc.stdin.write(R.frame(i).tobytes())
        if wid == 0 and k % 150 == 0 and k:
            rate = k / (time.time() - t0)
            print(f'  worker 0: {k}/{i1 - i0} frames, {rate:.1f} fps, ~{(i1 - i0 - k) / rate / 60:.1f} min left', flush=True)
    enc.stdin.close()
    R.close()
    if enc.wait():
        raise RuntimeError(f'ffmpeg failed on part {wid} (exit {enc.returncode})')
    return out


def render(project, out, fmt='landscape', res=None, t0=0.0, t1=None, jobs=None, af=None, threads=None):
    cfg = config.load(project, fmt, res)
    F = analyze(cfg)
    fps = cfg['_FPS']
    t1 = min(t1 or F.dur, F.dur)
    i0, i1 = int(round(t0 * fps)), int(round(t1 * fps))
    n = i1 - i0
    if jobs is None:
        jobs = max(1, min((os.cpu_count() or 4) - 2, 4 if cfg['_H'] * cfg['_W'] > 4e6 else 8))
    jobs = max(1, min(jobs, n // (fps * 2) or 1))
    tmp = Path(tempfile.mkdtemp(prefix='lvs_', dir=cfg['_cache']))
    bounds = np.linspace(i0, i1, jobs + 1).astype(int)
    parts = [(cfg['_project'], fmt, res, int(a), int(b), str(tmp / f'part{k:02d}.mp4'), k, threads) for k, (a, b) in enumerate(zip(bounds[:-1], bounds[1:]))]
    print(f"rendering {cfg['_W']}x{cfg['_H']} @{fps}  {t0:.2f}-{t1:.2f}s  ({n} frames) on {jobs} processes", flush=True)
    st = time.time()
    if jobs == 1:
        files = [_worker(parts[0])]
    else:
        with mp.get_context('spawn').Pool(jobs) as pool:
            files = pool.map(_worker, parts)
    lst = tmp / 'list.txt'
    # concat-demuxer quoting: a ' inside the path (e.g. "I'll Be Okay") must be written '\''
    q = lambda f: Path(f).as_posix().replace("'", "'\\''")
    lst.write_text(''.join(f"file '{q(f)}'\n" for f in files), encoding='utf-8')
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    subprocess.run([FF, '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', str(lst), '-ss', f'{t0:.4f}', '-i', cfg['song']['audio'],
                    '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', *(['-af', af, '-ar', '48000', '-ac', '2'] if af else []), '-c:a', 'aac', '-b:a', '192k' if af else '320k', '-t', f'{t1 - t0:.4f}',
                    '-movflags', '+faststart', out], check=True)
    for f in files:
        os.remove(f)
    lst.unlink()
    tmp.rmdir()
    print(f'done in {(time.time() - st) / 60:.1f} min -> {out}')
    return out


def preview(project, times, fmt='landscape', res='720', out_dir=None):
    cfg = config.load(project, fmt, res)
    R = Renderer(cfg)
    out_dir = Path(out_dir or Path(cfg['_project']) / 'previews')
    out_dir.mkdir(exist_ok=True)
    ims = []
    tw = 640 if fmt != 'shorts' else 300
    for t in times:
        f = R.frame(int(round(t * cfg['_FPS'])))
        Image.fromarray(f).save(out_dir / f'frame_{t:07.2f}.png')
        im = cv2.resize(f, (tw, int(tw * f.shape[0] / f.shape[1])), interpolation=cv2.INTER_AREA)
        cv2.putText(im, f'{t:.2f}s', (8, 22), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2, cv2.LINE_AA)
        ims.append(im)
    R.close()
    cols = 3 if fmt != 'shorts' else 5
    while len(ims) % cols:
        ims.append(np.zeros_like(ims[0]))
    sheet = np.vstack([np.hstack(ims[i:i + cols]) for i in range(0, len(ims), cols)])
    p = out_dir / 'sheet.jpg'
    Image.fromarray(sheet).save(p, quality=90)
    print('sheet ->', p)
    return p
