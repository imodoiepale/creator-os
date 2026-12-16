"""Config: house style  <-  look preset  <-  song.toml  <-  format override (e.g. shorts).

Every layer is a TOML file with the same keys, so a song can tweak anything the look sets."""
import copy
import os
import tomllib
from pathlib import Path

SKILL = Path(__file__).resolve().parents[2]
LOOKS = SKILL / 'looks'
FONTS = SKILL / 'fonts'
TEMPLATES = SKILL / 'templates'          # ready-made 9:16 looks (lvs.shorts)
HOME = Path.home() / '.lyricstudio'
SYS_FONT_DIRS = [FONTS, Path('/System/Library/Fonts/Supplemental'), Path('/System/Library/Fonts'),
                 Path('/Library/Fonts'), Path.home() / 'Library/Fonts',
                 Path(os.environ.get('WINDIR', 'C:/Windows')) / 'Fonts',
                 Path(os.environ.get('LOCALAPPDATA', '')) / 'Microsoft/Windows/Fonts']

# Parisienne, not Great Vibes: Great Vibes' capital I reads as a J ("Jll Be Okay")
FONT_FALLBACK = {'Zapfino.ttf': 'Parisienne-Regular.ttf'}

RES = {'720': 720, '1080': 1080, '1440': 1440, '2160': 2160, '4k': 2160, '4K': 2160}


def deep_merge(a, b):
    out = copy.deepcopy(a)
    for k, v in (b or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = deep_merge(out[k], v)
        else:
            out[k] = copy.deepcopy(v)
    return out


def find_font(name):
    if not name:
        return None
    p = Path(os.path.expanduser(name))
    if p.is_absolute() and p.exists():
        return str(p)
    for d in SYS_FONT_DIRS:
        q = d / name
        if q.exists():
            return str(q)
    if name in FONT_FALLBACK:          # macOS-only faces -> a bundled OFL stand-in (Windows/Linux)
        return find_font(FONT_FALLBACK[name])
    raise FileNotFoundError(f'font not found: {name} (looked in the skill fonts folder and the system font folders)')


def list_looks():
    return sorted(p.stem for p in LOOKS.glob('*.toml') if not p.stem.startswith('_'))


def load_look(name):
    p = SKILL / f'{name}.toml' if name.startswith('templates/') else LOOKS / f'{name}.toml'
    if not p.exists():
        raise FileNotFoundError(f'unknown look "{name}". Available: {", ".join(list_looks())}')
    return tomllib.loads(p.read_text(encoding='utf-8-sig'))


def load(project, fmt='landscape', res=None):
    project = Path(project).expanduser().resolve()
    # utf-8-sig: Windows editors (Notepad, PowerShell 5 Set-Content/Out-File) write a BOM that tomllib rejects
    song = tomllib.loads((project / 'song.toml').read_text(encoding='utf-8-sig'))
    house = tomllib.loads((LOOKS / '_house.toml').read_text(encoding='utf-8-sig'))
    look_name = song.get('song', {}).get('look', 'zambezi-print')
    cfg = deep_merge(house, load_look(look_name))
    base = {k: v for k, v in song.items() if k != 'formats'}
    cfg = deep_merge(cfg, base)
    if fmt and fmt != 'landscape':
        cfg = deep_merge(cfg, house.get('formats', {}).get(fmt, {}))
        cfg = deep_merge(cfg, load_look(look_name).get('formats', {}).get(fmt, {}))
        cfg = deep_merge(cfg, song.get('formats', {}).get(fmt, {}))
    cfg.pop('formats', None)

    def path(v):
        if not v:
            return v
        p = Path(os.path.expanduser(v))
        return str(p if p.is_absolute() else project / p)

    s = cfg['song']
    s['audio'] = path(s['audio'])
    s['timing'] = path(s.get('timing', 'timing.json'))
    s['lyrics'] = path(s.get('lyrics', 'lyrics.txt'))
    b = cfg.setdefault('backdrop', {})
    for k in ('file', 'file_4k'):
        if b.get(k):
            b[k] = path(b[k])
    for L in b.get('layers', []):
        L['file'] = path(L['file'])

    o = cfg['output']
    h = RES.get(str(res or o.get('res', '2160')), None) or int(res)
    if fmt == 'shorts':            # vertical 9:16; res names the short side (1080 -> 1080x1920)
        W, H = h, (h * 16 // 9) // 2 * 2
    else:
        W, H = (h * 16 // 9) // 2 * 2, h
    cfg['_W'], cfg['_H'] = W, H
    cfg['_K'] = min(W, H) / 1080.0
    cfg['_FPS'] = int(o.get('fps', 30))
    cfg['_project'] = str(project)
    cfg['_fmt'] = fmt
    cfg['_cache'] = str(project / '.lvs')
    os.makedirs(cfg['_cache'], exist_ok=True)
    return cfg
