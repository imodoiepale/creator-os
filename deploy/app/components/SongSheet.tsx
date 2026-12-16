'use client';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { BRANDS, DEFAULT_BRAND, isBrand, type Brand } from '@/lib/brands';
import { SONG_EXT, SONG_LANGS, SONG_TEMPLATES } from '@/lib/songs';
import { useMyBrands } from './me';
import { useReview } from './review';
import { Sheet } from './Sheets';
import { ImagePicker, type Img } from './StudioEditor';
import { uploadFile } from './uploadFile';
import { IconSparkle, IconUpload } from './Icons';

const START = { 'golden-hour': 'sunset sea', 'midnight-neon': 'city night neon', 'street-poster': 'graffiti wall', spotlight: 'foggy mountains', 'now-playing': 'blurred lights' } as const;

/** "01 Artist - Title.mp3" -> both fields. A track number is 01, 1. or 1 -, so "7 rings" and "50 Cent" stay whole. */
function namesOf(file: string): { title: string; artist: string } {
  const parts = file.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/^(\d{1,3}\s*[.-]+\s*|0\d\s+)/, '').split(/\s+-\s+/);
  return parts.length > 1 ? { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() } : { artist: '', title: parts[0].trim() };
}

/** Studio -> Song: one audio file becomes one lyric video per template. No AI plans it: the templates are fixed. */
export function SongSheet({ onClose }: { onClose: () => void }) {
  const { notify, brand: current } = useReview();
  const mine = useMyBrands();
  const [brand, setBrand] = useState<Brand>(isBrand(current) ? current : DEFAULT_BRAND);
  useEffect(() => { if (mine.length && !mine.includes(brand)) setBrand(mine[0]); }, [mine, brand]);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [lyrics, setLyrics] = useState('');
  const [on, setOn] = useState<string[]>(SONG_TEMPLATES.map((t) => t.id));
  const [length, setLength] = useState<'full' | 'hook'>('full');
  const [lang, setLang] = useState('');
  const [photo, setPhoto] = useState<Img | null>(null);
  const [own, setOwn] = useState<{ key: string; url: string } | null>(null);
  const [picking, setPicking] = useState(false);
  const [sendingPic, setSendingPic] = useState(false);
  const auto = useRef({ title: '', artist: '' }); // what the file name filled in: the next file may replace it
  const [rights, setRights] = useState(false);
  const [pct, setPct] = useState<number | null>(null);
  const abort = useRef(false);
  useEffect(() => () => { abort.current = true; }, []);
  useEffect(() => () => { if (own) URL.revokeObjectURL(own.url); }, [own]);

  const pickOwn = async (f?: File) => {
    if (!f) return;
    const fd = new FormData();
    fd.append('file', f);
    setSendingPic(true);
    const r = await fetch('/api/ugc', { method: 'POST', body: fd }).catch(() => null);
    const d = ((await r?.json().catch(() => null)) || {}) as { image_key?: string; error?: string };
    setSendingPic(false);
    if (!r?.ok || !d.image_key) { notify(d.error || 'The picture did not upload.', true); return; }
    setPhoto(null);
    setOwn({ key: d.image_key, url: URL.createObjectURL(f) });
  };
  const send = async () => {
    if (!file) return;
    abort.current = false;
    setPct(0);
    let sent = 0;
    try {
      await uploadFile(file, {
        kind: 'song', brand, title: title.trim(), artist: artist.trim(), lyrics, templates: on, length, lang, rights,
        ...(own ? { image_key: own.key } : photo ? { image_id: String(photo.id) } : {}),
      }, (n) => { sent += n; setPct(Math.min(100, Math.round((sent / file.size) * 100))); }, () => abort.current);
      notify(`${on.length} lyric video${on.length > 1 ? 's' : ''} on the way. They land in the feed for your swipe.`);
      onClose();
    } catch (e) {
      if (!abort.current) notify((e as Error).message, true);
      setPct(null);
    }
  };
  const busy = pct !== null;
  const missing = !file ? 'Choose the song' : !title.trim() || !artist.trim() ? 'Add title and artist' : !on.length ? 'Pick a template' : sendingPic ? 'Sending the picture…' : !rights ? 'Confirm the rights' : null;
  const first = (SONG_TEMPLATES.find((t) => on.includes(t.id)) || SONG_TEMPLATES[0]).id;

  return (
    <>
      <Sheet title="New lyric videos" onClose={() => { if (!busy || confirm('Stop this upload?')) onClose(); }}>
        <label className="btn-secondary song-file">
          <IconUpload size={20} /> <span>{file ? file.name : 'Choose the song'}</span>
          <input type="file" accept={`audio/*,${SONG_EXT.join(',')}`} hidden disabled={busy} onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setFile(f);
            const n = namesOf(f.name);
            const was = auto.current;
            setTitle((t) => (!t || t === was.title ? n.title : t));
            setArtist((a) => (!a || a === was.artist ? n.artist : a));
            auto.current = n;
          }} />
        </label>
        <div className="row2">
          <span><label className="lbl" htmlFor="sg-t">Song title</label><input id="sg-t" className="field" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></span>
          <span><label className="lbl" htmlFor="sg-a">Artist</label><input id="sg-a" className="field" value={artist} maxLength={120} onChange={(e) => setArtist(e.target.value)} /></span>
        </div>
        {mine.length > 1 && (
          <>
            <label className="lbl" htmlFor="sg-b">For</label>
            <select id="sg-b" value={brand} onChange={(e) => setBrand(e.target.value as Brand)}>{mine.map((b) => <option key={b} value={b}>{BRANDS[b].name}</option>)}</select>
          </>
        )}
        <label className="lbl" htmlFor="sg-l">Lyrics</label>
        <textarea id="sg-l" className="field" rows={6} value={lyrics} maxLength={12_000} onChange={(e) => setLyrics(e.target.value)} placeholder={'[Verse]\nPaste the lyrics, one line per line\n\n[Chorus]\n…'} />
        <p className="muted tiny">Paste them and every word is spelled right. Leave it empty and the words are written from what is heard: check the names before you approve.</p>

        <label className="lbl">Templates ({on.length})</label>
        <div className="storylines">
          {SONG_TEMPLATES.map((t) => (
            <button key={t.id} type="button" className={`sl ${on.includes(t.id) ? 'on' : ''}`} aria-pressed={on.includes(t.id)} onClick={() => setOn((o) => (o.includes(t.id) ? o.filter((x) => x !== t.id) : [...o, t.id]))}>
              <b>{t.label}</b><span>{t.about}</span><i>{t.fits}</i>
            </button>
          ))}
        </div>

        <label className="lbl">Picture behind the words</label>
        {(own || photo) && <img className="song-photo" src={own?.url || photo!.thumb} alt={photo?.title || 'Your picture'} />}
        <div className="row2">
          <button type="button" className={`btn-secondary sm ${photo ? 'on' : ''}`} onClick={() => setPicking(true)}>Storyblocks</button>
          <label className={`btn-secondary sm ${own ? 'on' : ''}`}>My own<input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={sendingPic || busy} onChange={(e) => { void pickOwn(e.target.files?.[0]); e.target.value = ''; }} /></label>
        </div>
        <p className="muted tiny">{own || photo ? <>Used in every template. <button type="button" className="linkish" onClick={() => { setOwn(null); setPhoto(null); }}>Let each template pick its own</button></> : 'Nothing chosen: each template finds its own photo on Storyblocks.'}</p>

        <div className="row2">
          <span><label className="lbl" htmlFor="sg-n">Length</label><select id="sg-n" value={length} onChange={(e) => setLength(e.target.value as 'full')}><option value="full">Full song (max 2:55)</option><option value="hook">The hook (45 s)</option></select></span>
          <span><label className="lbl" htmlFor="sg-g">Language</label><select id="sg-g" value={lang} onChange={(e) => setLang(e.target.value)}>{SONG_LANGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></span>
        </div>
        <label className="chk"><input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} /> This is our song, or we have permission to post it and its lyrics</label>
        {busy && <div className="up-prog"><div className="up-bar"><i style={{ width: `${pct}%` }} /></div></div>}
        <button className="btn-primary" disabled={!!missing || busy} onClick={() => void send()}><IconSparkle size={20} /> {busy ? `Uploading ${pct}%` : missing || `Make ${on.length} lyric video${on.length > 1 ? 's' : ''}`}</button>
      </Sheet>
      <AnimatePresence>
        {picking && (
          <ImagePicker key="pick" initial={START[first]} note="Previews are watermarked. The clean photo is licensed when the videos are made." none="Let each template pick its own"
            onClose={() => setPicking(false)} onPick={(i) => { setPhoto(i); setOwn(null); setPicking(false); }} onClear={() => { setPhoto(null); setPicking(false); }} />
        )}
      </AnimatePresence>
    </>
  );
}
