'use client';
import { useEffect, useRef, useState } from 'react';
import type { Piece } from '@/lib/types';
import { fmtDur } from './api';
import { PullUp, SwipeCard } from './SwipeCard';
import { AnimatePresence, m } from 'motion/react';
import { IconComment, IconHeart, IconSend, IconSound, IconX } from './Icons';
import { Scrubber, safePlay, useExclusive, useSound } from './VideoPlayer';
import { useReview } from './review';
import { BrandAvatar } from './BrandAvatar';
import { BRANDS } from '@/lib/brands';
import { useMyBrands } from './me';

type Act = (kind: 'approve' | 'reject' | 'fix', p: Piece) => void;

/** 9:16 full-screen vertical snap feed. Active video autoplays muted; tap toggles sound; next one preloads. */
export function ShortsFeed({ pieces, onAct, onLike, onNow, focusId }: { pieces: Piece[]; onAct: Act; onLike: (p: Piece) => void; onNow?: (p: Piece) => void; focusId: string | null }) {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [soundOn, setSoundOn] = useSound();
  const muted = !soundOn;
  const [flash, setFlash] = useState<string | null>(null);
  const [burst, setBurst] = useState<string | null>(null);
  const lastTap = useRef(0);
  const tapT = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.idx));
      },
      { root: el, threshold: 0.6 },
    );
    el.querySelectorAll('[data-idx]').forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [pieces]);

  // Keep the active index valid after a card is removed, and scroll back to an undone card.
  useEffect(() => {
    if (focusId) {
      const i = pieces.findIndex((p) => p.id === focusId);
      if (i >= 0) {
        root.current?.querySelector(`[data-idx="${i}"]`)?.scrollIntoView({ behavior: 'instant' as ScrollBehavior });
        setActive(i);
      }
    } else if (active > pieces.length - 1) setActive(Math.max(0, pieces.length - 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pieces, focusId]);

  const toggleSound = () => {
    setSoundOn(!soundOn);
    setFlash(muted ? 'on' : 'off');
    setTimeout(() => setFlash(null), 600);
  };
  // tap = sound on/off, double-tap = like (quick approve, with Undo)
  const tap = (p: Piece) => {
    const now = Date.now();
    if (now - lastTap.current < 280) {
      if (tapT.current) clearTimeout(tapT.current);
      lastTap.current = 0;
      setBurst(p.id);
      setTimeout(() => { setBurst(null); onLike(p); }, 650);
    } else {
      lastTap.current = now;
      tapT.current = setTimeout(toggleSound, 280);
    }
  };

  return (
    <div className="shorts" ref={root}>
      <ReelsTop n={pieces.length} />
      {pieces.map((p, i) => (
        <section key={p.id} className="slide" data-idx={i}>
          <SwipeCard className="slide-swipe" onRight={() => onAct('approve', p)} onLeft={() => onAct('reject', p)}>
            <ShortVideo piece={p} active={i === active} near={Math.abs(i - active) <= 1} preload={i === active + 1} muted={muted} onTap={() => tap(p)} />
            <div className="rail" data-noswipe>
              <RailBtn label="Approve" cls="yes" onClick={() => onAct('approve', p)}><IconHeart size={30} /></RailBtn>
              <RailBtn label="Fix" cls="fix" onClick={() => onAct('fix', p)}><IconComment size={30} /></RailBtn>
              <RailBtn label="Reject" cls="no" onClick={() => onAct('reject', p)}><IconX size={30} /></RailBtn>
              <RailBtn label="Now" cls="snd" onClick={() => (onNow ? onNow(p) : onAct('approve', p))}><IconSend size={28} /></RailBtn>
            </div>
            <div className="info">
              <PullUp className="pull" onUp={() => onAct('fix', p)}>
                <div className="grabber" aria-hidden />
              </PullUp>
              <div className="reel-who">
                <BrandAvatar brand={p.brand} size={30} ring />
                <b>{BRANDS[p.brand]?.handle.replace('@', '')}</b>
                <span className="reel-dur">{fmtDur(p.duration_s)}</span>
              </div>
              {p.hook && <p className="reel-hook">{p.hook.replace(/\*/g, '')}</p>}
              <Caption text={p.caption} />
              {p.hashtags.length > 0 && <p className="tags one">{p.hashtags.map((t) => '#' + t).join(' ')}</p>}
              <div className="reel-src"><span>♪</span><span className="marq">{p.source_title} · {p.recipe}</span></div>
            </div>
          </SwipeCard>
          {i === active && flash && <div className="flash"><IconSound size={64} on={flash === 'on'} /></div>}
          {i === active && (
            <button className={`reel-snd ${muted ? '' : 'on'}`} onClick={toggleSound} aria-label={muted ? 'Turn sound on' : 'Mute'}>
              <IconSound size={20} on={!muted} />{muted ? <span>Tap for sound</span> : null}
            </button>
          )}
          <AnimatePresence>
            {burst === p.id && (
              <m.div className="burst" initial={{ scale: 0, opacity: 0 }} animate={{ scale: [0, 1.25, 1], opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45 }}>
                <IconHeart filled size={120} />
              </m.div>
            )}
          </AnimatePresence>
        </section>
      ))}
    </div>
  );
}

function RailBtn({ label, cls, onClick, children }: { label: string; cls: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button className={`rail-btn ${cls}`} onClick={onClick} aria-label={label}>
      <span className="rail-ic">{children}</span>
      <span className="rail-lb">{label}</span>
    </button>
  );
}

function Caption({ text }: { text: string | null }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  return (
    <p className={`caption ${open ? 'open' : ''}`} data-noswipe onClick={() => setOpen((o) => !o)}>
      {text}
    </p>
  );
}

function ShortVideo({ piece, active, near, preload, muted, onTap }: { piece: Piece; active: boolean; near: boolean; preload: boolean; muted: boolean; onTap: () => void }) {
  const v = useRef<HTMLVideoElement>(null);
  useExclusive(v);
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = v.current;
    if (!el) return;
    if (active) void safePlay(el);
    else { el.muted = true; el.pause(); }
  }, [active, muted, near]);

  useEffect(() => {
    const el = v.current;
    if (!el || !active) return;
    let raf = 0;
    const loop = () => {
      if (bar.current && el.duration) bar.current.style.transform = `scaleX(${el.currentTime / el.duration})`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  return (
    <div className="vid-wrap" onClick={onTap}>
      {near || preload ? (
        <video
          ref={v}
          className="vid"
          src={piece.video_url || undefined}
          poster={piece.thumb_url || undefined}
          playsInline
          muted
          loop
          preload={active || preload ? 'auto' : 'metadata'}
        />
      ) : (
        piece.thumb_url && <img className="vid" src={piece.thumb_url} alt="" />
      )}
      <div className="progress" hidden><div ref={bar} className="progress-bar" /></div>
      {near ? <Scrubber video={v} /> : null}
    </div>
  );
}

function ReelsTop({ n }: { n: number }) {
  const { brand, setBrand } = useReview();
  const mine = useMyBrands();
  const next = brand === 'all' ? mine[0] || 'all' : mine[mine.indexOf(brand) + 1] || 'all';
  return (
    <div className="reels-top">
      <b>Shorts</b>
      <button className="reels-brand" onClick={() => setBrand(next)} aria-label="Switch account">
        {brand === 'all' ? 'All accounts' : BRANDS[brand].name} ▾
      </button>
      <span>{n} to review · double-tap = approve</span>
    </div>
  );
}
