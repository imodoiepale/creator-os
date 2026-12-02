'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Piece } from '@/lib/types';
import { api } from './api';
import { useReview, type Hooks } from './review';
import { IconComment, IconHeart, IconSound, IconX } from './Icons';
import { Scrubber, safePlay, useSound } from './VideoPlayer';

// One story = every ready piece of one creator (UGC folder) or one source, Instagram-style:
// progress bars, tap right/left = next/previous, swipe down or ✕ = close, ♥ / 💬 / ✕ act on the shown piece.

export function StoryViewer({ story, title, brand, onClose }: { story: string; title: string; brand: Parameters<typeof api.feed>[2]; onClose: () => void }) {
  const review = useReview();
  const [items, setItems] = useState<Piece[] | null>(null);
  const [i, setI] = useState(0);
  const [prog, setProg] = useState(0);
  const [soundOn, setSoundOn] = useSound();
  const v = useRef<HTMLVideoElement>(null);
  const y0 = useRef<number | null>(null);

  useEffect(() => {
    api.feed(null, story, brand).then((r) => setItems(r.pieces)).catch(() => setItems([]));
  }, [story, brand]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  });
  const p = items?.[i];
  useEffect(() => {
    setProg(0);
    const el = v.current;
    if (el) { el.currentTime = 0; void safePlay(el); }
  }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (v.current) v.current.muted = !soundOn; }, [soundOn]);

  const next = () => setI((x) => (items && x < items.length - 1 ? x + 1 : x));
  const hooks: Hooks = useMemo(() => ({
    removed: () => setItems((cur) => {
      const out = (cur || []).filter((x) => x.id !== p?.id);
      if (!out.length) setTimeout(onClose, 300);
      setI((x) => Math.min(x, Math.max(0, out.length - 1)));
      return out;
    }),
    restored: (back) => setItems((cur) => [back, ...(cur || []).filter((x) => x.id !== back.id)]),
  }), [p?.id, onClose]);

  return (
    <div className="story-view" role="dialog" aria-label={`${title} story`}
      onTouchStart={(e) => { y0.current = e.touches[0].clientY; }}
      onTouchEnd={(e) => { if (y0.current != null && e.changedTouches[0].clientY - y0.current > 90) onClose(); y0.current = null; }}>
      <div className="sv-bars">
        {(items || []).map((x, k) => (
          <span key={x.id} className="sv-bar"><i style={{ width: k < i ? '100%' : k === i ? `${prog * 100}%` : '0%' }} /></span>
        ))}
      </div>
      <header className="sv-head">
        <b>{title}</b>
        <span>{items ? `${Math.min(i + 1, items.length)} / ${items.length}` : '…'}</span>
        <button className="sv-icon" aria-label={soundOn ? 'Mute' : 'Sound on'} onClick={() => setSoundOn(!soundOn)}><IconSound size={20} on={soundOn} /></button>
        <button className="sv-icon" aria-label="Close" onClick={onClose}><IconX size={22} /></button>
      </header>
      <div className="sv-media">
        {!items ? <div className="sv-empty">Loading…</div> : !p ? <div className="sv-empty">All caught up.</div> : p.video_url ? (
          <video key={p.id} ref={v} src={p.video_url} poster={p.thumb_url || undefined} playsInline muted={!soundOn} autoPlay
            onTimeUpdate={(e) => setProg(e.currentTarget.duration ? e.currentTarget.currentTime / e.currentTarget.duration : 0)}
            onEnded={next} />
        ) : p.thumb_url ? <img src={p.thumb_url} alt="" /> : <div className="sv-empty">No preview</div>}
        {p?.video_url ? <Scrubber video={v} className="scrub sv-scrub" /> : null}
        <button className="sv-tap left" aria-label="Previous" onClick={() => setI((x) => Math.max(0, x - 1))} />
        <button className="sv-tap right" aria-label="Next" onClick={next} />
      </div>
      {p && (
        <footer className="sv-foot">
          <p className="sv-cap"><b>{p.title || p.source_title}</b>{p.caption ? ` ${p.caption.slice(0, 140)}${p.caption.length > 140 ? '…' : ''}` : ''}</p>
          <div className="sv-acts">
            <button className="sv-act approve" onClick={() => review.open('approve', p, hooks)}><IconHeart filled size={20} /> Approve</button>
            <button className="sv-act" onClick={() => review.open('fix', p, hooks)}><IconComment size={20} /> Fix</button>
            <button className="sv-act" onClick={() => review.open('reject', p, hooks)}><IconX size={20} /> Bin</button>
          </div>
        </footer>
      )}
    </div>
  );
}
