'use client';
import { useNav } from './nav';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import useEmblaCarousel from 'embla-carousel-react';
import type { StudioPiece } from '@/lib/studio';
import type { Slide, SlideLayout, Slides } from '@/lib/types';
import { normTags } from '@/lib/types';
import { api } from './api';
import { useReview } from './review';
import { Sheet } from './Sheets';
import { IconChevron, IconDown, IconImage, IconSparkle, IconTrash, IconUp } from './Icons';

const LAYOUTS: { id: SlideLayout; label: string }[] = [
  { id: 'cover', label: 'Cover' }, { id: 'point', label: 'Point' }, { id: 'story', label: 'Story' },
  { id: 'quote', label: 'Quote' }, { id: 'list', label: 'List' }, { id: 'split', label: 'Instead/Try' }, { id: 'cta', label: 'CTA' },
  { id: 'mood', label: 'Mood' },
];

/** Carousel editor: live 1080x1350 previews (same renderer as the final post), slide list, text, image picker. */
export function StudioEditor({ id }: { id: string }) {
  const nav = useNav();
  const { notify, refreshStats } = useReview();
  const [p, setP] = useState<StudioPiece | null>(null);
  const [slides, setSlides] = useState<Slides | null>(null);
  const [meta, setMeta] = useState({ title: '', hook: '', caption: '', hashtags: '' });
  const [sel, setSel] = useState(1);
  const [rev, setRev] = useState(0);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const dirty = useRef(false);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [emblaRef, embla] = useEmblaCarousel({ loop: false, containScroll: 'trimSnaps' });

  const adopt = (d: StudioPiece) => {
    setP(d);
    setSlides(d.slides);
    setMeta({ title: d.title || '', hook: d.hook || '', caption: d.caption || '', hashtags: (d.hashtags || []).map((x) => '#' + x).join(' ') });
    setRev((r) => r + 1);
  };
  useEffect(() => {
    api.get<StudioPiece>(`/api/studio/${id}`).then(adopt).catch((e) => notify(e.message, true));
  }, [id, notify]);

  useEffect(() => {
    if (!embla) return;
    const on = () => setSel(embla.selectedScrollSnap() + 1);
    embla.on('select', on);
    return () => void embla.off('select', on);
  }, [embla]);
  useEffect(() => { embla?.reInit(); }, [embla, slides?.slides.length]);

  const save = useCallback(async (s: Slides | null, m: typeof meta) => {
    setSaving(true);
    try {
      await api.send(`/api/studio/${id}`, 'PATCH', { slides: s, title: m.title, hook: m.hook, caption: m.caption, hashtags: normTags(m.hashtags) });
      dirty.current = false;
      setRev((r) => r + 1);
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setSaving(false);
    }
  }, [id, notify]);

  const schedule = (s: Slides | null, m: typeof meta) => {
    dirty.current = true;
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => void save(s, m), 900);
  };
  const editSlides = (fn: (list: Slide[]) => Slide[]) => {
    if (!slides) return;
    const list = fn(slides.slides.map((x) => ({ ...x }))).map((x, i) => ({ ...x, n: i + 1 }));
    const next = { ...slides, slides: list };
    setSlides(next);
    schedule(next, meta);
  };
  const editMeta = (k: keyof typeof meta, v: string) => {
    const m = { ...meta, [k]: v };
    setMeta(m);
    schedule(slides, m);
  };
  const cur = slides?.slides.find((x) => x.n === sel);
  const setCur = (patch: Partial<Slide>) => editSlides((list) => list.map((x) => (x.n === sel ? { ...x, ...patch } : x)));
  const go = (n: number) => { setSel(n); embla?.scrollTo(n - 1); };

  const action = async (a: 'images' | 'review' | 'delete' | 'rewrite') => {
    if (dirty.current) await save(slides, meta);
    setBusy(a);
    try {
      if (a === 'images') {
        const r = await api.send<{ filled: number; piece: StudioPiece }>(`/api/studio/${id}`, 'POST', { action: 'images' });
        adopt(r.piece);
        notify(r.filled ? `Picked ${r.filled} Storyblocks images` : 'Every slide already has an image');
      } else if (a === 'rewrite') {
        adopt(await api.send<StudioPiece>(`/api/studio/${id}`, 'POST', { action: 'rewrite' }));
      } else if (a === 'review') {
        await api.send(`/api/studio/${id}`, 'POST', { action: 'review' });
        notify('Sent to review: it appears in Home once rendered');
        refreshStats();
        nav.pop();
      } else {
        await api.send(`/api/studio/${id}`, 'POST', { action: 'delete' });
        nav.pop();
      }
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setBusy(null);
    }
  };

  if (!p || !slides) return <div className="empty">Loading…</div>;
  const v = `${rev}`;

  return (
    <div className="page editor">
      <header className="appbar">
        <button className="appbar-btn" aria-label="Back" onClick={nav.pop}><IconChevron dir="left" /></button>
        <div className="appbar-title">
          <b>{meta.title || 'Carousel'}</b>
          <span>{saving ? 'Saving…' : dirty.current ? 'Edited' : 'Saved'} · {slides.slides.length} slides</span>
        </div>
        <button className="pill-btn" disabled={!!busy} onClick={() => action('review')}>{busy === 'review' ? '…' : 'Send to review'}</button>
      </header>

      <div className="ed-look">
        <div className="seg sm" role="group" aria-label="Look">
          {(['dan', 'depthme', 'james'] as const).map((th) => (
            <button key={th} className={(slides.theme || (p.brand === 'depthme' || p.brand === 'james' ? p.brand : 'dan')) === th ? 'on' : ''} onClick={() => { const next = { ...slides, theme: th }; setSlides(next); schedule(next, meta); }}>{th === 'dan' ? 'Dan look' : th === 'depthme' ? 'DepthMe look' : 'EPALE look'}</button>
          ))}
        </div>
        <div className="seg sm" role="group" aria-label="Size">
          {(['4x5', '3x4'] as const).map((a) => (
            <button key={a} className={(slides.aspect || '4x5') === a ? 'on' : ''} onClick={() => { const next = { ...slides, aspect: a }; setSlides(next); schedule(next, meta); }}>{a === '4x5' ? '4:5' : '3:4 TikTok'}</button>
          ))}
        </div>
      </div>
      <div className={`ed-preview ${slides.aspect === '3x4' ? 'a34' : ''}`}>
        <div className="embla" ref={emblaRef}>
          <div className="embla-track">
            {slides.slides.map((s) => (
              <div className="embla-slide" key={s.n}>
                {Math.abs(s.n - sel) <= 1 ? <img src={`/api/carousel/${id}/slide/${s.n}?live=1&v=${v}`} alt={`Slide ${s.n}`} draggable={false} /> : null}
              </div>
            ))}
          </div>
        </div>
      </div>

      {p.status === 'qa_failed' && p.qa_issues?.length ? (
        <div className="qa-banner" role="alert">
          <b>QA failed: fix these, then Send to review</b>
          {p.qa_issues.slice(0, 6).map((i) => <span key={i}>{i}</span>)}
        </div>
      ) : null}
      <div className="strip" role="tablist">
        {slides.slides.map((s) => (
          <button key={s.n} role="tab" aria-selected={s.n === sel} className={`strip-item ${s.n === sel ? 'on' : ''} ${p.qa_slides?.find((x) => x.n === s.n && !x.ok) ? 'bad' : ''}`} onClick={() => go(s.n)}>
            <span>{s.n}</span>
            <i>{LAYOUTS.find((l) => l.id === s.layout)?.label}</i>
          </button>
        ))}
        {slides.slides.length < 10 && (
          <button className="strip-item add" onClick={() => { editSlides((l) => [...l.slice(0, -1), { n: 0, layout: 'point', text: 'New point', sub: '' }, ...l.slice(-1)]); }}>+</button>
        )}
      </div>

      {cur && (
        <section className="card">
          <div className="seg scroll">
            {LAYOUTS.map((l) => (
              <button key={l.id} className={cur.layout === l.id ? 'on' : ''} onClick={() => setCur({ layout: l.id })}>{l.label}</button>
            ))}
          </div>
          <label className="lbl">{cur.layout === 'split' ? 'Instead of' : 'Text'} <span className="hint">*word* = {(slides.theme || p.brand) === 'depthme' ? 'gold' : (slides.theme || p.brand) === 'james' ? 'cobalt' : 'yellow'}</span></label>
          <textarea rows={3} value={cur.text} onChange={(e) => setCur({ text: e.target.value })} />
          <label className="lbl">{cur.layout === 'split' ? 'Try' : cur.layout === 'list' ? 'Items (one per line)' : cur.layout === 'quote' ? 'Attribution' : 'Supporting line'}</label>
          <textarea rows={cur.layout === 'list' ? 5 : 2} value={cur.sub || ''} onChange={(e) => setCur({ sub: e.target.value })} />
          {cur.layout !== 'cta' && (
            <div className="img-row">
              <div className="img-prev">{cur.preview_url ? <img src={cur.preview_url} alt="" /> : <IconImage />}</div>
              <div className="img-meta">
                <b>{cur.storyblocks_id ? `Storyblocks #${cur.storyblocks_id}` : 'No image'}</b>
                <span>{cur.image_query || 'Pick a background'}</span>
              </div>
              <button className="btn-secondary sm" onClick={() => setPicker(true)}>Change</button>
            </div>
          )}
          <div className="row3">
            <button className="icon-btn" aria-label="Move up" disabled={sel <= 1} onClick={() => { editSlides((l) => { const i = sel - 1; [l[i - 1], l[i]] = [l[i], l[i - 1]]; return l; }); go(sel - 1); }}><IconUp /></button>
            <button className="icon-btn" aria-label="Move down" disabled={sel >= slides.slides.length} onClick={() => { editSlides((l) => { const i = sel - 1; [l[i + 1], l[i]] = [l[i], l[i + 1]]; return l; }); go(sel + 1); }}><IconDown /></button>
            <button className="icon-btn" aria-label="Delete slide" disabled={slides.slides.length <= 2} onClick={() => { editSlides((l) => l.filter((x) => x.n !== sel)); go(Math.max(1, sel - 1)); }}><IconTrash /></button>
          </div>
        </section>
      )}

      <section className="card">
        <h3 className="card-h">Post text</h3>
        <label className="lbl">Title (internal)</label>
        <input value={meta.title} onChange={(e) => editMeta('title', e.target.value)} />
        <label className="lbl">Hook / TikTok title <span className="hint">{meta.hook.length}/90</span></label>
        <input value={meta.hook} maxLength={90} onChange={(e) => editMeta('hook', e.target.value)} />
        <label className="lbl">Caption <span className="hint">first line = hook + search keyword</span></label>
        <textarea rows={5} value={meta.caption} onChange={(e) => editMeta('caption', e.target.value)} />
        <label className="lbl">Hashtags <span className={`hint ${normTags(meta.hashtags).length > 5 ? 'bad' : ''}`}>{normTags(meta.hashtags).length}/5</span></label>
        <input value={meta.hashtags} onChange={(e) => editMeta('hashtags', e.target.value)} autoCapitalize="off" />
      </section>

      <div className="row2 pad">
        <button className="btn-secondary" disabled={!!busy} onClick={() => action('images')}><IconImage size={20} /> {busy === 'images' ? 'Searching…' : 'Auto-pick images'}</button>
        <button className="btn-secondary" disabled={!!busy} onClick={() => action('rewrite')}><IconSparkle size={20} /> {busy === 'rewrite' ? 'Writing…' : 'Rewrite with Claude'}</button>
      </div>
      <button className="link-danger" disabled={!!busy} onClick={() => action('delete')}>Delete draft</button>

      <AnimatePresence>
        {picker && cur && (
          <ImagePicker
            key="picker"
            initial={cur.image_query || meta.hook}
            onClose={() => setPicker(false)}
            onPick={(img, q) => { setCur({ storyblocks_id: img.id, preview_url: img.preview, image_key: null, image_query: q }); setPicker(false); }}
            onClear={() => { setCur({ storyblocks_id: null, preview_url: null, image_key: null }); setPicker(false); }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export type Img = { id: number; title: string; thumb: string; preview: string };

export function ImagePicker({ initial, onClose, onPick, onClear, note, none }: { note?: string; none?: string; initial: string; onClose: () => void; onPick: (i: Img, q: string) => void; onClear: () => void }) {
  const [q, setQ] = useState(initial);
  const [res, setRes] = useState<Img[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const search = useCallback(async (kw: string) => {
    if (!kw.trim()) return;
    setRes(null);
    setErr(null);
    const r = await api.get<{ results: Img[]; error?: string }>(`/api/storyblocks/search?q=${encodeURIComponent(kw)}`);
    setRes(r.results);
    if (r.error) setErr(r.error);
  }, []);
  useEffect(() => { void search(initial); }, [initial, search]);
  return (
    <Sheet title="Storyblocks image" onClose={onClose}>
      <form className="search" onSubmit={(e) => { e.preventDefault(); void search(q); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="monk temple sunrise" />
        <button className="btn-primary sm">Search</button>
      </form>
      <p className="muted tiny">{note || 'Previews are watermarked. The clean image is licensed only when the carousel is rendered for posting.'}</p>
      {err && <p className="warn">{err}</p>}
      {!res ? <p className="muted">Searching…</p> : (
        <div className="img-grid">
          {res.map((r) => (
            <button key={r.id} className="img-cell" onClick={() => onPick(r, q)} title={r.title}>
              <img src={r.thumb} alt={r.title} loading="lazy" />
            </button>
          ))}
        </div>
      )}
      <button className="link-danger" onClick={onClear}>{none || 'No image (plain black)'}</button>
    </Sheet>
  );
}
