'use client';
import { DEFAULT_BRAND } from '@/lib/brands';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNav } from './nav';
import { AnimatePresence, m } from 'motion/react';
import useEmblaCarousel from 'embla-carousel-react';
import type { Piece } from '@/lib/types';
import { fmtDur, timeAgo } from './api';
import { useReview, type Hooks } from './review';
import { IconComment, IconHeart, IconReels, IconSend, IconSound, IconX } from './Icons';
import { BrandAvatar } from './BrandAvatar';
import { VideoPlayer, safePlay, useExclusive, useFeedAutoplay, useSound } from './VideoPlayer';
import { BRANDS } from '@/lib/brands';
import { ThumbSheet } from './ThumbSheet';
import { RegenSheet, textOf, type PieceText, type TextField } from './Regenerate';
import { IconSparkle } from './Icons';
import { SONG_TEMPLATES } from '@/lib/songs';
import { CopyPicker } from './CopyPicker';
import { DetailSheet } from './DetailSheet';

// One post in the Home feed, built on Instagram's post anatomy: header row, full-bleed media,
// action row (♥ approve · 💬 fix note · ➤ post now · ✕ reject), status line, caption, time.
// Double-tap the media = quick approve with defaults (platforms per format, next free slot) + Undo.

export function PostCard({ piece: base, hooks }: { piece: Piece; hooks: Hooks }) {
  const review = useReview();
  // text edits (Regenerate with Hermes) apply here at once; the piece object the feed holds stays as loaded
  const [text, setText] = useState<PieceText>(() => textOf(base));
  const [regen, setRegen] = useState<TextField | null>(null);
  const [thumbs, setThumbs] = useState(false);
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [how, setHow] = useState<string | null>(null);   // "How it was made" sheet (piece:<id>, or a job opened from it)
  const piece: Piece = { ...base, thumb_url: thumbUrl || base.thumb_url, title: text.title, caption: text.caption, hashtags: text.hashtags, meta: { ...(base.meta || {}), description: text.description, tags: text.tags } };
  const [burst, setBurst] = useState(0);
  const [slide, setSlide] = useState(0);
  const count = piece.format === '4x5' ? piece.slides?.slides.length || 0 : 0;

  const like = () => {
    setBurst((b) => b + 1);
    setTimeout(() => void review.quickApprove(piece, hooks), 650);
  };
  const label = piece.format === '9x16' ? 'Short' : piece.format === '16x9' ? 'Long-form' : 'Carousel';

  const lyric = piece.meta?.lyric as { template?: string; heard?: number | null; skipped?: number } | undefined;

  return (
    <article className="post">
      <header className="post-head">
        <BrandAvatar brand={piece.brand} size={34} ring />
        <div className="post-who">
          <b>{BRANDS[piece.brand]?.handle.replace('@', '') || BRANDS[DEFAULT_BRAND].handle.replace('@', '')}</b>
          <span>{label} · {piece.source_title}</span>
        </div>
        <button className="post-more" aria-label="Regenerate text with Hermes" title="Regenerate title, caption or hashtags" onClick={() => setRegen('caption')}>
          <IconSparkle size={20} />
        </button>
      </header>
      <AnimatePresence>
        {regen && (
          <RegenSheet key="regen" piece={piece} text={text} initial={regen} onClose={() => setRegen(null)}
            onSaved={(f, v) => setText((t) => ({ ...t, [f]: f === 'hashtags' ? (v as string[]) : (v as string) }))} />
        )}
        {thumbs && <ThumbSheet key="thumbs" piece={piece} onClose={() => setThumbs(false)} onUsed={(u) => u && setThumbUrl(u)} />}
        {how && <DetailSheet key={how} d={how} brand={piece.brand} onOpen={setHow} onClose={() => setHow(null)} />}
      </AnimatePresence>

      <div className="post-media-wrap">
        {piece.format === '4x5' ? (
          <CarouselMedia piece={piece} onIndex={setSlide} onDoubleTap={like} />
        ) : piece.format === '9x16' ? (
          <ShortMedia piece={piece} onDoubleTap={like} />
        ) : (
          <LongMedia piece={piece} onDoubleTap={like} />
        )}
        <AnimatePresence>
          {burst > 0 && (
            <m.div
              key={burst}
              className="burst"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: [0, 1.25, 1], opacity: [0, 1, 1] }}
              exit={{ scale: 1.1, opacity: 0, transition: { duration: 0.25 } }}
              transition={{ duration: 0.45, times: [0, 0.6, 1] }}
              onAnimationComplete={() => setTimeout(() => setBurst(0), 250)}
            >
              <IconHeart filled size={104} />
            </m.div>
          )}
        </AnimatePresence>
      </div>

      <div className="actions">
        <div className="actions-l">
          <ActBtn label="Approve" onClick={() => review.open('approve', piece, hooks)}><IconHeart /></ActBtn>
          <ActBtn label="Fix note" onClick={() => review.open('fix', piece, hooks)}><IconComment /></ActBtn>
          <ActBtn label="Post now" onClick={() => review.open('approve', piece, hooks, { when: 'now' })}><IconSend /></ActBtn>
        </div>
        {count > 1 ? <Dots n={count} i={slide} /> : <span />}
        <ActBtn label="Reject" onClick={() => review.open('reject', piece, hooks)}><IconX /></ActBtn>
      </div>

      <div className="post-text">
        <p className="post-status">
          Ready for review{piece.duration_s ? ` · ${fmtDur(piece.duration_s)}` : ''}{count ? ` · ${count} slides` : ''}
          {piece.slot != null && <span className="slot-chip" title={piece.meta?.device ? `${piece.meta.device} · ${piece.meta.trigger || ''}` : undefined}>Slot {piece.slot}{piece.meta?.guide ? ` · ${String(piece.meta.guide).replace(/-/g, ' ')}` : ''}</span>}
          {lyric && <span className="slot-chip" title={lyric.heard == null ? 'No lyrics were pasted: the words are what the computer heard' : lyric.skipped ? 'Pasted lines that are not sung in this recording were left out' : undefined}>{SONG_TEMPLATES.find((t) => t.id === lyric.template)?.label || 'Lyrics'}{lyric.heard == null ? ' · check the words' : lyric.skipped ? ` · ${lyric.skipped} line${lyric.skipped > 1 ? 's' : ''} not heard` : ''}</span>}
        </p>
        {piece.format === '16x9' && piece.title && <p className="post-title">{piece.title}</p>}
        {piece.format === '16x9' && <button className="post-thumb-btn" onClick={() => setThumbs(true)}>Thumbnail variations</button>}
        {piece.format !== '16x9' && piece.title && <p className="post-title">{piece.title}</p>}
        <Caption hook={piece.hook || piece.title || ''} text={piece.caption} />
        <CopyPicker piece={base} onUse={(f, v, tags) => setText((t) => ({ ...t, [f]: v, ...(tags ? { hashtags: tags } : {}) }))} />
        {piece.hashtags.length > 0 && <p className="tags" onClick={() => setRegen('hashtags')}>{piece.hashtags.map((t) => '#' + t).join(' ')}</p>}
        <p className="post-time">{timeAgo(piece.created_at)} · <button className="post-how" onClick={() => setHow(`piece:${piece.id}`)}>How it was made</button></p>
      </div>
    </article>
  );
}

function ActBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button className="act" aria-label={label} title={label} onClick={onClick}>
      {children}
    </button>
  );
}

function Dots({ n, i }: { n: number; i: number }) {
  // Instagram-style: max 5 visible, the outer ones shrink.
  const start = Math.max(0, Math.min(i - 2, n - 5));
  const vis = Array.from({ length: Math.min(n, 5) }, (_, k) => start + k);
  return (
    <div className="dots" aria-label={`Slide ${i + 1} of ${n}`}>
      {vis.map((k) => {
        const edge = n > 5 && ((k === start && k > 0) || (k === start + 4 && k < n - 1));
        return <span key={k} className={`dot ${k === i ? 'on' : ''} ${edge ? 'small' : ''}`} />;
      })}
    </div>
  );
}

function Caption({ hook, text }: { hook: string; text: string | null }) {
  const [open, setOpen] = useState(false);
  const clean = (s: string) => s.replace(/\*/g, '');
  const h = clean(hook).trim();
  const body = (text || '').trim();
  // Captions open with the hook line (research rule): bold that line instead of repeating the hook.
  const [first, ...rest] = body.split('\n');
  const startsWithHook = !!h && first.trim().toLowerCase() === h.toLowerCase();
  return (
    <p className={`post-cap ${open ? 'open' : ''}`} onClick={() => setOpen(true)}>
      <b>{startsWithHook ? first : h}</b>{' '}
      {startsWithHook ? rest.join('\n').trim() : body}
      {!open && (text || '').length > 90 && <span className="more"> … more</span>}
    </p>
  );
}

/** Single tap vs double tap on media, without double-tap zoom (touch-action: manipulation in CSS). */
function useTaps(onSingle: () => void, onDouble: () => void) {
  const last = useRef(0);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  return () => {
    const now = Date.now();
    if (now - last.current < 280) {
      if (t.current) clearTimeout(t.current);
      last.current = 0;
      onDouble();
    } else {
      last.current = now;
      t.current = setTimeout(onSingle, 280);
    }
  };
}

function useInView<T extends HTMLElement>(threshold = 0.6) {
  const ref = useRef<T>(null);
  const [inView, set] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => set(e.isIntersecting), { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return [ref, inView] as const;
}

function ShortMedia({ piece, onDoubleTap }: { piece: Piece; onDoubleTap: () => void }) {
  const nav = useNav();
  const ref = useRef<HTMLDivElement>(null);
  const v = useRef<HTMLVideoElement>(null);
  const [soundOn, setSoundOn] = useSound();
  const [live, setLive] = useState(false);
  useExclusive(v);
  useEffect(() => { if (v.current) v.current.muted = !soundOn; }, [soundOn]);
  useFeedAutoplay(
    ref,
    () => !document.querySelector('.screen'),
    () => { setLive(true); const el = v.current; if (el && el.paused) void safePlay(el); },
    () => { const el = v.current; if (el && !el.paused) el.pause(); },
  );
  const tap = useTaps(() => nav.setTab('reels', { reelStart: piece.id }), onDoubleTap);
  return (
    <div ref={ref} className="media m45" onClick={tap}>
      <video ref={v} src={piece.video_url || undefined} poster={piece.thumb_url || undefined} muted playsInline loop preload={live ? 'auto' : 'none'} />
      <span className="media-badge"><IconReels size={18} /> {fmtDur(piece.duration_s)}</span>
      <button className={`vp-snd ${soundOn ? 'on' : ''}`} onClick={(e) => { e.stopPropagation(); setSoundOn(!soundOn); }} aria-label={soundOn ? 'Mute' : 'Sound on'}>
        <IconSound size={18} on={soundOn} />
      </button>
    </div>
  );
}

function LongMedia({ piece }: { piece: Piece; onDoubleTap: () => void }) {
  return <VideoPlayer src={piece.video_url} poster={piece.thumb_url} duration={piece.duration_s} />;
}

function CarouselMedia({ piece, onIndex, onDoubleTap }: { piece: Piece; onIndex: (i: number) => void; onDoubleTap: () => void }) {
  const slides = piece.slides?.slides || [];
  const [emblaRef, embla] = useEmblaCarousel({ loop: false, containScroll: 'trimSnaps', dragFree: false });
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!embla) return;
    const on = () => {
      const k = embla.selectedScrollSnap();
      setI(k);
      onIndex(k);
    };
    embla.on('select', on);
    return () => void embla.off('select', on);
  }, [embla, onIndex]);
  useEffect(() => { embla?.reInit(); }, [embla, slides.length]);
  const tap = useTaps(() => {}, onDoubleTap);
  const v = encodeURIComponent(piece.slides?.rendered_at || piece.updated_at);
  const go = (d: number) => (e: React.MouseEvent) => { e.stopPropagation(); if (d < 0) embla?.scrollPrev(); else embla?.scrollNext(); };
  return (
    <div className={`media ${piece.slides?.aspect === '3x4' ? 'm34' : 'm45'} carousel`} onClick={tap}
      tabIndex={0} aria-roledescription="carousel" aria-label={`Carousel, slide ${i + 1} of ${slides.length}`}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') embla?.scrollPrev(); if (e.key === 'ArrowRight') embla?.scrollNext(); }}>
      <div className="embla" ref={emblaRef}>
        <div className="embla-track">
          {/* the slide route renumbers slides 1..N (normalizeSlides), so the index is the slide number */}
          {slides.map((_, k) => (
            <div className="embla-slide" key={k}>
              {Math.abs(k - i) <= 1 ? <img src={`/api/carousel/${piece.id}/slide/${k + 1}?v=${v}`} alt={`Slide ${k + 1}`} draggable={false} /> : null}
            </div>
          ))}
        </div>
      </div>
      {i > 0 && <button className="car-nav prev" aria-label="Previous slide" onClick={go(-1)}>‹</button>}
      {i < slides.length - 1 && <button className="car-nav next" aria-label="Next slide" onClick={go(1)}>›</button>}
      {slides.length > 1 && <span className="media-badge">{i + 1}/{slides.length}</span>}
    </div>
  );
}
