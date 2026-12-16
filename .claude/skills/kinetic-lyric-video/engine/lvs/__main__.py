"""lvs - Kinetic Lyric Video engine.

  lvs looks                                     list the look presets
  lvs new <project> --audio A --lyrics L --title T --artist N [--feat F] [--look L] [--backdrop FILE]
  lvs analyze <project>                         sound profile, sections, suggested look
  lvs align <project>                           stems + word timing -> timing.json / .lrc (re-applies fixes.toml)
  lvs modes <project>                           which motion mode each line gets (check before rendering)
  lvs preview <project> [t ...] [--res 720]     still frames + contact sheet in <project>/previews
  lvs clip <project> T0 T1 [--res 1080]         a quick MP4 of one stretch, for review
  lvs render <project> [--res 4k]               the full master in <project>/renders
  lvs render <project> --format shorts --t0 A --t1 B     a 9:16 Short of one stretch"""
import argparse
import json
import shutil
import sys
from pathlib import Path

from . import config


def main(argv=None):
    ap = argparse.ArgumentParser(prog='lvs', description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    sub.add_parser('looks')
    p = sub.add_parser('new'); p.add_argument('project'); p.add_argument('--audio', required=True); p.add_argument('--lyrics')
    p.add_argument('--title', required=True); p.add_argument('--artist', required=True); p.add_argument('--feat')
    p.add_argument('--look', default='zambezi-print'); p.add_argument('--backdrop')
    for name in ('analyze', 'align', 'modes'):
        p = sub.add_parser(name); p.add_argument('project'); p.add_argument('--format', default='landscape')
    p = sub.add_parser('preview'); p.add_argument('project'); p.add_argument('times', nargs='*', type=float)
    p.add_argument('--res', default='720'); p.add_argument('--format', default='landscape')
    p = sub.add_parser('clip'); p.add_argument('project'); p.add_argument('t0', type=float); p.add_argument('t1', type=float)
    p.add_argument('--res', default='1080'); p.add_argument('--format', default='landscape'); p.add_argument('--jobs', type=int)
    p.add_argument('--out')
    p = sub.add_parser('render'); p.add_argument('project'); p.add_argument('--res'); p.add_argument('--format', default='landscape')
    p.add_argument('--t0', type=float, default=0.0); p.add_argument('--t1', type=float); p.add_argument('--jobs', type=int); p.add_argument('--out')
    a = ap.parse_args(argv)

    if a.cmd == 'looks':
        for n in config.list_looks():
            d = config.load_look(n)
            print(f"{n:18s} {d.get('about', '')}")
        return
    if a.cmd == 'new':
        return new_project(a)
    cfg = config.load(a.project, a.format, getattr(a, 'res', None))
    if a.cmd == 'analyze':
        from .audio import analyze
        F = analyze(cfg, force=True)
        print('suggested look:', json.loads(F.profile)['suggested_look'], '(a starting point; match the artwork and the song\'s world)')
    elif a.cmd == 'align':
        from .align import run
        run(cfg)
    elif a.cmd == 'modes':
        from .audio import analyze
        from .text import assign_modes
        F = analyze(cfg, quiet=True)
        lines = json.load(open(cfg['song']['timing'], encoding='utf8'))['lines']
        for i, (d, (m, r)) in enumerate(zip(lines, assign_modes(lines, F, cfg))):
            print(f"{i:3d} {d['start']:7.2f}  {m:8s} {r:8s} {d.get('section', ''):10s} {d['line']}")
    elif a.cmd == 'preview':
        from .render import preview
        times = a.times
        if not times:
            lines = json.load(open(cfg['song']['timing'], encoding='utf8'))['lines']
            pick = [lines[k] for k in sorted(set(int(x) for x in [i * (len(lines) - 1) / 8 for i in range(9)]))]
            times = [round(L['words'][min(1, len(L['words']) - 1)]['end'] + 0.05, 2) for L in pick]
        preview(a.project, times, a.format, a.res)
    elif a.cmd in ('clip', 'render'):
        from .render import render
        s = cfg['song']
        tag = {'landscape': '', 'shorts': ' - SHORT'}.get(a.format, ' - ' + a.format)
        if a.cmd == 'clip':
            out = a.out or str(Path(cfg['_project']) / 'previews' / f"{s['title']}{tag} - {a.t0:.0f}-{a.t1:.0f}s.mp4")
            render(a.project, out, a.format, a.res, a.t0, a.t1, a.jobs)
        else:
            res = a.res or cfg['output'].get('res', '2160')
            rlab = '4K' if str(res).lower() in ('4k', '2160') else f'{res}p'
            out = a.out or str(Path(cfg['_project']) / 'renders' / f"{s['artist']} - {s['title']} - Lyric Video{tag} {rlab}.mp4")
            t1 = a.t1
            t0 = a.t0
            if a.format == 'shorts' and t1 is None:
                t0, t1 = cfg['song'].get('shorts_range', [0, 45])
            render(a.project, out, a.format, res, t0, t1, a.jobs)


def new_project(a):
    d = Path(a.project).expanduser()
    d.mkdir(parents=True, exist_ok=True)
    tpl = (config.SKILL / 'examples' / 'song.template.toml').read_text(encoding='utf8')
    audio = Path(a.audio).expanduser().resolve().as_posix()   # forward slashes: a Windows backslash path breaks TOML strings
    tpl = tpl.replace('{TITLE}', a.title).replace('{ARTIST}', a.artist).replace('{AUDIO}', audio).replace('{LOOK}', a.look)
    tpl = tpl.replace('{FEAT}', f'feat = "{a.feat}"' if a.feat else '# feat = ""')
    if a.backdrop:
        b = Path(a.backdrop).expanduser().resolve().as_posix()
        kind = 'video' if b.lower().endswith(('.mp4', '.mov', '.webm', '.mkv')) else 'image'
        tpl = tpl.replace('type = "procedural"', f'type = "{kind}"\nfile = "{b}"')
    if (d / 'song.toml').exists():
        print('song.toml already exists, left as it is')
    else:
        (d / 'song.toml').write_text(tpl, encoding='utf8')
    if a.lyrics and not (d / 'lyrics.txt').exists():
        shutil.copy(Path(a.lyrics).expanduser(), d / 'lyrics.txt')
    if not (d / 'fixes.toml').exists():
        shutil.copy(config.SKILL / 'examples' / 'fixes.template.toml', d / 'fixes.toml')
    print('project ready:', d)


if __name__ == '__main__':
    sys.exit(main())
