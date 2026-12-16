"""Unattended lyric-video pipeline for a headless agent (Hermes on a VPS). One song folder in, renders + a post
manifest out, with every stage resumable: a re-run skips what is already done.

    autopilot <song_dir> [--stages analyze,align,preview,short,master] [--look L] [--draft]
    autopilot --inbox <dir>          # every subfolder of <dir> that has no autopilot.json marked done

A song folder holds:  audio (.wav/.mp3/.flac)  +  lyrics.txt (optional)  +  meta.toml  +  backdrop (optional)
    meta.toml:  title = "…"   artist = "…"   feat = "…"   look = "…"   caption = "…"
No lyrics.txt -> lyrics are transcribed from the vocal stem with faster-whisper and the song is marked
needs_review: those lyrics are a draft, never post them unchecked (names and slang come out wrong).

Speed knobs: LVS_X264_PRESET=veryfast for preview clips, LVS_DEMUCS_DEVICE=cuda|cpu, --draft renders the
master at 1080p instead of 4K (about 4x faster).
Writes <song_dir>/autopilot.json (status per stage) and <song_dir>/outbox.json (what to post, for the agent)."""
import argparse
import json
import sys
import time
import tomllib
from pathlib import Path

from lvs import __main__ as cli
from lvs import config

AUDIO = ('.wav', '.flac', '.mp3', '.m4a')
ART = ('.png', '.jpg', '.jpeg', '.webp', '.mp4', '.mov', '.webm')
ALL = ['analyze', 'align', 'preview', 'short', 'master']


def find(d, exts, skip=()):
    return next((p for p in sorted(d.iterdir()) if p.suffix.lower() in exts and p.stem not in skip), None)


def draft_lyrics(cfg, out):
    """Whisper on the demucs vocal stem -> lyrics.txt, one line per segment."""
    from faster_whisper import WhisperModel
    from lvs.align import separate
    voc = separate(cfg) / 'vocals.wav'
    m = WhisperModel('small', device='auto', compute_type='int8')
    segs, _ = m.transcribe(str(voc), vad_filter=True, condition_on_previous_text=False)
    lines = [s.text.strip() for s in segs if s.text.strip()]
    out.write_text('# DRAFT from whisper - check spelling of names/slang before posting\n' + '\n'.join(lines) + '\n',
                   encoding='utf8')
    return len(lines)


def shorts_range(proj, length=30.0):
    """Start the Short on the first hook/chorus line; else the loudest-looking middle of the song."""
    lines = json.loads((proj / 'timing.json').read_text(encoding='utf8'))['lines']
    hook = next((L for L in lines if any(k in L.get('section', '').lower() for k in ('hook', 'chorus'))), None)
    t0 = max(0.0, (hook or lines[len(lines) // 3])['start'] - 0.5)
    return [round(t0, 2), round(t0 + length, 2)]


def run(song, stages, look=None, draft=False):
    song = Path(song).resolve()
    st_p = song / 'autopilot.json'
    st = json.loads(st_p.read_text()) if st_p.exists() else {}
    save = lambda: st_p.write_text(json.dumps(st, indent=1))
    meta = tomllib.loads((song / 'meta.toml').read_text(encoding='utf-8-sig')) if (song / 'meta.toml').exists() else {}
    proj = song / 'project'

    def stage(name, fn):
        if name not in stages or st.get(name, {}).get('ok'):
            return
        t = time.time()
        print(f'== {song.name}: {name}', flush=True)
        try:
            extra = fn() or {}
            st[name] = dict(ok=True, sec=round(time.time() - t), **extra)
        except Exception as e:                       # record and stop this song; the next song still runs
            st[name] = dict(ok=False, error=f'{type(e).__name__}: {e}')
            save()
            raise
        save()

    if not (proj / 'song.toml').exists():
        audio = find(song, AUDIO)
        if not audio:
            raise SystemExit(f'{song}: no audio file')
        art = find(song, ART, skip={'cover-thumb'})
        cli.main(['new', str(proj), '--audio', str(audio), '--title', meta.get('title', audio.stem),
                  '--artist', meta.get('artist', 'Unknown'), '--look', look or meta.get('look', 'zambezi-print')]
                 + (['--feat', meta['feat']] if meta.get('feat') else [])
                 + (['--backdrop', str(art)] if art else [])
                 + (['--lyrics', str(song / 'lyrics.txt')] if (song / 'lyrics.txt').exists() else []))
    if not (proj / 'lyrics.txt').exists():
        n = draft_lyrics(config.load(proj), proj / 'lyrics.txt')
        st['needs_review'] = f'lyrics were transcribed ({n} lines), not supplied'
        save()

    stage('analyze', lambda: cli.main(['analyze', str(proj)]))
    stage('align', lambda: cli.main(['align', str(proj)]))
    stage('preview', lambda: cli.main(['preview', str(proj)]) or dict(sheet=str(proj / 'previews' / 'sheet.jpg')))

    def short():
        t0, t1 = shorts_range(proj)
        cli.main(['render', str(proj), '--format', 'shorts', '--res', '1080', '--t0', str(t0), '--t1', str(t1)])
        return dict(range=[t0, t1])
    stage('short', short)
    stage('master', lambda: cli.main(['render', str(proj)] + (['--res', '1080'] if draft else [])))

    renders = sorted(str(p) for p in (proj / 'renders').glob('*.mp4')) if (proj / 'renders').exists() else []
    title = f"{meta.get('artist', '')} - {meta.get('title', song.name)}".strip(' -')
    (song / 'outbox.json').write_text(json.dumps(dict(
        title=title, caption=meta.get('caption', title), videos=renders,
        approved=not st.get('needs_review'), note=st.get('needs_review', '')), indent=1))
    st['done'] = all(st.get(s, {}).get('ok') for s in stages)
    save()
    return st


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('song', nargs='?')
    ap.add_argument('--inbox')
    ap.add_argument('--stages', default=','.join(ALL))
    ap.add_argument('--look')
    ap.add_argument('--draft', action='store_true', help='master at 1080p instead of 4K')
    a = ap.parse_args()
    stages = [s.strip() for s in a.stages.split(',')]
    songs = [Path(a.song)] if a.song else [d for d in sorted(Path(a.inbox).iterdir()) if d.is_dir()
                                           and not json.loads((d / 'autopilot.json').read_text() if (d / 'autopilot.json').exists() else '{}').get('done')]
    failed = 0
    for d in songs:
        try:
            run(d, stages, a.look, a.draft)
        except Exception as e:
            failed += 1
            print(f'!! {d.name} failed: {e}', file=sys.stderr, flush=True)
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
