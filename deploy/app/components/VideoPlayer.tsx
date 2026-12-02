'use client';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { fmtDur } from './api';
import { IconSound } from './Icons';

// ---- one video at a time, everywhere: any <video> that starts playing pauses the others
const EVT = 'dan:playing';
export function useExclusive(ref: RefObject<HTMLVideoElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onPlay = () => document.dispatchEvent(new CustomEvent(EVT, { detail: el }));
    const onOther = (e: Event) => {
      if ((e as CustomEvent).detail !== el && !el.paused) el.pause();
    };
    el.addEventListener('play', onPlay);
    document.addEventListener(EVT, onOther);
    return () => {
      el.removeEventListener('play', onPlay);
      document.removeEventListener(EVT, onOther);
    };
  }, [ref]);
}

// ---- one sound switch for the whole app (like Instagram). Sound is ON by default and the choice is
// remembered (localStorage). Browsers block unmuted autoplay without a user gesture: then the video plays
// muted ("blocked") and the first tap / key anywhere unmutes every video that wants sound.
const KEY = 'dan:sound';
const sound = { on: true, blocked: false, loaded: false, subs: new Set<() => void>() };
const notify = () => sound.subs.forEach((f) => f());
function load() {
  if (sound.loaded || typeof window === 'undefined') return;
  sound.loaded = true;
  try { sound.on = localStorage.getItem(KEY) !== '0'; } catch {}
}
/** user choice (always called from a gesture, so it also lifts an autoplay block) */
export function setSound(on: boolean) {
  load();
  sound.on = on;
  sound.blocked = false;
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch {}
  notify();
}
let armed = false;
function markBlocked() {
  if (sound.blocked) return;
  sound.blocked = true;
  notify();
  if (armed) return;
  armed = true;
  const lift = () => {
    armed = false;
    ['pointerdown', 'keydown', 'touchend'].forEach((e) => document.removeEventListener(e, lift, true));
    if (sound.blocked) { sound.blocked = false; notify(); }
  };
  ['pointerdown', 'keydown', 'touchend'].forEach((e) => document.addEventListener(e, lift, true));
}
/** effective sound state: wanted and not blocked by the browser */
export function useSound(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(
    (f) => { sound.subs.add(f); return () => sound.subs.delete(f); },
    () => { load(); return sound.on && !sound.blocked; },
    () => false,
  );
  return [on, setSound];
}
/** true when sound is wanted (the remembered choice), even while an autoplay block holds it muted */
export const soundWanted = () => { load(); return sound.on; };

/** play() with sound when wanted; falls back to muted (and unmutes on the first interaction) when blocked */
export async function safePlay(el: HTMLVideoElement, wantSound: boolean = soundWanted()) {
  el.muted = !wantSound;
  try {
    await el.play();
  } catch {
    if (!el.muted) {
      el.muted = true;
      markBlocked();
      await el.play().catch(() => {});
    }
  }
}

// ---- feed autoplay coordinator: of all videos on screen, only the MOST visible one plays
// (ties: the higher one). Re-decided on every visibility change, so the video you scroll to takes over.
type Slot = { ratio: number; el: () => HTMLElement | null; eligible: () => boolean; start: () => void; stop: () => void };
const slots = new Set<Slot>();
let raf = 0;
function decide() {
  raf = 0;
  let best: Slot | null = null;
  let bestTop = Infinity;
  for (const s of slots) {
    if (s.ratio < 0.6 || !s.eligible()) continue;
    const top = s.el()?.getBoundingClientRect().top ?? Infinity;
    if (!best || s.ratio > best.ratio + 0.08 || (Math.abs(s.ratio - best.ratio) <= 0.08 && top < bestTop)) { best = s; bestTop = top; }
  }
  for (const s of slots) (s === best ? s.start : s.stop)();
}
const schedule = () => { if (!raf) raf = requestAnimationFrame(decide); };
export function useFeedAutoplay(wrap: RefObject<HTMLElement | null>, eligible: () => boolean, start: () => void, stop: () => void) {
  const cb = useRef({ eligible, start, stop });
  cb.current = { eligible, start, stop };
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const slot: Slot = { ratio: 0, el: () => wrap.current, eligible: () => cb.current.eligible(), start: () => cb.current.start(), stop: () => cb.current.stop() };
    slots.add(slot);
    const io = new IntersectionObserver(([e]) => { slot.ratio = e.isIntersecting ? e.intersectionRatio : 0; schedule(); }, { threshold: [0, 0.2, 0.4, 0.6, 0.7, 0.8, 0.9, 1] });
    io.observe(el);
    return () => { io.disconnect(); slots.delete(slot); schedule(); };
  }, [wrap]);
}
export const recheckAutoplay = schedule;

const SPEEDS = [1, 1.25, 1.5, 2];
type FsVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };
type Full = 'off' | 'native' | 'pseudo';

const IcoPlay = ({ s = 30 }: { s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z" fill="currentColor" /></svg>;
const IcoPause = ({ s = 30 }: { s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24"><rect x="5.5" y="4" width="4.5" height="16" rx="1.3" fill="currentColor" /><rect x="14" y="4" width="4.5" height="16" rx="1.3" fill="currentColor" /></svg>;
const IcoSkip = ({ back }: { back?: boolean }) => (
  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={back ? { transform: 'scaleX(-1)' } : undefined}>
    <path d="M12 5a7.5 7.5 0 1 1-6.6 3.9" /><path d="M12 2v4.2h-4" transform="translate(0 0)" />
    <text x="12" y="15.6" textAnchor="middle" fontSize="6.5" fontWeight="800" fill="currentColor" stroke="none" style={back ? { transform: 'scaleX(-1)', transformOrigin: '12px 12px' } : undefined}>10</text>
  </svg>
);
const IcoFull = ({ on }: { on: boolean }) => on
  ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /></svg>
  : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>;

/**
 * YouTube-app style feed player. Autoplays muted when 60% visible and pauses when scrolled away; one
 * video plays at a time. While playing nothing covers the picture except a thin progress line and a
 * small sound button. Tap = controls fade in (play/pause, ±10 s, scrubber, time, speed, fullscreen)
 * and hide again after 2.5 s. Double-tap left/right = 10 s back/forward. Fullscreen: system (landscape
 * lock), iOS native player, or in-app.
 */
export function VideoPlayer({ src, poster, duration, aspect = '16 / 9', autoplay = true }: { src: string | null; poster: string | null; duration?: number | null; aspect?: string; autoplay?: boolean }) {
  const v = useRef<FsVideo>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const userPaused = useRef(false);
  const fullRef = useRef<Full>('off');
  const hideT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTap = useRef<{ t: number; x: number }>({ t: 0, x: 0 });
  const [soundOn, setSoundOn] = useSound();
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(duration || 0);
  const [buf, setBuf] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [scrub, setScrub] = useState<number | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [ui, setUi] = useState(false);
  const [seekFx, setSeekFx] = useState<{ side: 'l' | 'r'; k: number } | null>(null);
  const [full, setFull] = useState<Full>('off');
  useExclusive(v);
  useEffect(() => { fullRef.current = full; }, [full]);

  const play = useCallback(async () => {
    const el = v.current;
    if (!el) return;
    el.muted = !soundWanted();
    try {
      await el.play();
      setBlocked(false);
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return; // interrupted by a pause: not a block
      if (!el.muted) { el.muted = true; markBlocked(); try { await el.play(); setBlocked(false); return; } catch {} }
      setBlocked(true); // e.g. iOS Low Power Mode blocks autoplay: show the play button
    }
  }, []);

  useEffect(() => {
    const el = v.current;
    if (!el) return;
    const on: Record<string, () => void> = {
      play: () => setPlaying(true),
      pause: () => setPlaying(false),
      timeupdate: () => setT(el.currentTime),
      loadedmetadata: () => setDur(el.duration || duration || 0),
      progress: () => { if (el.buffered.length) setBuf(el.buffered.end(el.buffered.length - 1)); },
      waiting: () => setWaiting(true),
      playing: () => setWaiting(false),
      canplay: () => setWaiting(false),
      ended: () => { setPlaying(false); setUi(true); },
    };
    for (const [k, f] of Object.entries(on)) el.addEventListener(k, f);
    return () => { for (const [k, f] of Object.entries(on)) el.removeEventListener(k, f); };
  }, [duration]);

  useEffect(() => { if (v.current) v.current.muted = !soundOn; }, [soundOn]);

  // autoplay: the coordinator plays the most visible video and pauses the rest
  useFeedAutoplay(
    wrap,
    () => autoplay && !userPaused.current && fullRef.current === 'off' && !document.querySelector('.screen'),
    () => { const el = v.current; if (el && el.paused) void play(); },
    () => { const el = v.current; if (el && !el.paused && fullRef.current === 'off') el.pause(); },
  );

  useEffect(() => {
    const onFs = () => { if (!document.fullscreenElement) setFull((f) => (f === 'native' ? 'off' : f)); };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);
  useEffect(() => {
    if (full !== 'pseudo') return;
    document.body.classList.add('vp-pseudo');
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setFull('off');
    window.addEventListener('keydown', k);
    return () => { window.removeEventListener('keydown', k); document.body.classList.remove('vp-pseudo'); };
  }, [full]);

  // controls auto-hide while playing
  const poke = useCallback(() => {
    setUi(true);
    if (hideT.current) clearTimeout(hideT.current);
    hideT.current = setTimeout(() => { if (!v.current?.paused) setUi(false); }, 2500);
  }, []);
  useEffect(() => () => { if (hideT.current) clearTimeout(hideT.current); }, []);

  const togglePlay = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const el = v.current;
    if (!el) return;
    if (el.paused) { userPaused.current = false; void play(); poke(); }
    else { userPaused.current = true; el.pause(); setUi(true); if (hideT.current) clearTimeout(hideT.current); }
  };
  const skip = (sec: number) => {
    const el = v.current;
    if (!el) return;
    el.currentTime = Math.max(0, Math.min((el.duration || dur) - 0.2, el.currentTime + sec));
    setT(el.currentTime);
  };
  const toggleSound = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const next = !soundOn;
    setSoundOn(next);
    const el = v.current;
    if (el) { el.muted = !next; if (el.paused && !userPaused.current) void play(); }
  };
  // single tap = show/hide controls; double tap on the left/right third = 10 s back/forward
  const onScreen = (e: React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const now = Date.now();
    if (now - lastTap.current.t < 300 && (x < 0.35 || x > 0.65)) {
      if (tapT.current) clearTimeout(tapT.current);
      lastTap.current = { t: 0, x };
      const side = x < 0.5 ? 'l' : 'r';
      skip(side === 'l' ? -10 : 10);
      setSeekFx({ side, k: now });
      return;
    }
    lastTap.current = { t: now, x };
    if (tapT.current) clearTimeout(tapT.current);
    tapT.current = setTimeout(() => {
      if (blocked || (v.current?.paused && userPaused.current)) { togglePlay(); return; }
      if (ui) setUi(false); else poke();
    }, 220);
  };
  const seekAt = (clientX: number) => {
    const r = track.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * (dur || 0);
  };
  const enterFull = useCallback(async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const w = wrap.current;
    const el = v.current;
    if (!w || !el) return;
    if (fullRef.current !== 'off') {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      setFull('off');
      return;
    }
    const was = !el.paused;
    if (w.requestFullscreen && document.fullscreenEnabled) {
      try {
        await w.requestFullscreen();
        await new Promise((ok) => setTimeout(ok, 250));
        if (document.fullscreenElement === w) {
          fullRef.current = 'native';
          setFull('native');
          (screen.orientation as unknown as { lock?: (o: string) => Promise<void> })?.lock?.('landscape').catch(() => {});
          if (was && el.paused) void play();
          return;
        }
      } catch {}
    }
    if (el.webkitEnterFullscreen && /iPhone|iPad|iPod/.test(navigator.userAgent)) { el.webkitEnterFullscreen(); return; }
    fullRef.current = 'pseudo';
    setFull('pseudo');
    if (was) setTimeout(() => void play(), 60);
  }, [play]);

  const shown = scrub ?? t;
  const pct = dur ? (shown / dur) * 100 : 0;
  const showUi = ui || (!playing && userPaused.current) || scrub !== null;

  return (
    <div className={`vp ${full !== 'off' ? 'is-full' : ''} ${full === 'pseudo' ? 'pseudo' : ''} ${showUi ? 'ui' : ''}`} ref={wrap}>
      <div className="vp-screen" style={full === 'off' ? { aspectRatio: aspect } : undefined} onClick={onScreen}>
        <video ref={v} src={src || undefined} poster={poster || undefined} playsInline preload="metadata" muted />

        {/* always: thin progress + sound button (nothing else covers the picture while it plays) */}
        <i className="vp-line" style={{ transform: `scaleX(${dur ? shown / dur : 0})` }} aria-hidden />
        {!showUi && (
          <button className={`vp-snd ${soundOn ? 'on' : ''}`} onClick={toggleSound} aria-label={soundOn ? 'Mute' : 'Sound on'}>
            <IconSound size={18} on={soundOn} />
          </button>
        )}
        {blocked && !playing ? <button className="vp-big" onClick={togglePlay} aria-label="Play"><IcoPlay s={28} /></button> : null}
        {waiting && playing ? <span className="vp-spin" aria-hidden /> : null}
        {seekFx ? <span key={seekFx.k} className={`vp-seekfx ${seekFx.side}`}>{seekFx.side === 'l' ? '« 10s' : '10s »'}</span> : null}

        {/* tap-to-show controls */}
        <div className="vp-ui" aria-hidden={!showUi}>
          <div className="vp-top">
            <button className="vp-chip" onClick={(e) => { e.stopPropagation(); poke(); const i = (SPEEDS.indexOf(speed) + 1) % SPEEDS.length; setSpeed(SPEEDS[i]); if (v.current) v.current.playbackRate = SPEEDS[i]; }} aria-label="Playback speed">{speed}×</button>
            <button className="vp-chip icon" onClick={(e) => { poke(); toggleSound(e); }} aria-label={soundOn ? 'Mute' : 'Unmute'}><IconSound size={18} on={soundOn} /></button>
          </div>
          <div className="vp-mid">
            <button className="vp-ctl" onClick={(e) => { e.stopPropagation(); skip(-10); poke(); }} aria-label="Back 10 seconds"><IcoSkip back /></button>
            <button className="vp-ctl main" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <IcoPause /> : <IcoPlay />}</button>
            <button className="vp-ctl" onClick={(e) => { e.stopPropagation(); skip(10); poke(); }} aria-label="Forward 10 seconds"><IcoSkip /></button>
          </div>
          <div className="vp-bottom" onClick={(e) => e.stopPropagation()}>
            <span className="vp-time">{fmtDur(shown)} <em>/ {fmtDur(dur)}</em></span>
            <button className="vp-chip icon" onClick={(e) => void enterFull(e)} aria-label={full !== 'off' ? 'Exit full screen' : 'Full screen'}><IcoFull on={full !== 'off'} /></button>
            <div
              className="vp-track"
              ref={track}
              role="slider"
              aria-label="Seek"
              aria-valuemin={0}
              aria-valuemax={Math.round(dur)}
              aria-valuenow={Math.round(shown)}
              onPointerDown={(e) => { e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); setScrub(seekAt(e.clientX)); if (hideT.current) clearTimeout(hideT.current); }}
              onPointerMove={(e) => { if (scrub !== null) setScrub(seekAt(e.clientX)); }}
              onPointerUp={(e) => {
                const to = seekAt(e.clientX);
                setScrub(null);
                if (v.current) v.current.currentTime = to;
                setT(to);
                poke();
              }}
            >
              <i className="vp-buf" style={{ width: `${dur ? (buf / dur) * 100 : 0}%` }} />
              <i className="vp-fill" style={{ width: `${pct}%` }} />
              <i className="vp-knob" style={{ left: `${pct}%` }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Drag (or tap) anywhere on the bar to seek the video; pauses while dragging like Instagram/TikTok. */
export function Scrubber({ video, className = 'scrub' }: { video: RefObject<HTMLVideoElement | null>; className?: string }) {
  const [p, setP] = useState(0);
  const [drag, setDrag] = useState(false);
  const was = useRef(false);
  useEffect(() => {
    let raf = 0;
    const loop = () => { const el = video.current; if (el?.duration && !drag) setP(el.currentTime / el.duration); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [video, drag]);
  const seek = (e: { currentTarget: HTMLDivElement; clientX: number }) => {
    const el = video.current; const r = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    setP(x);
    if (el?.duration) el.currentTime = x * el.duration;
  };
  return (
    <div className={`${className} ${drag ? 'on' : ''}`} role="slider" aria-label="Seek" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); setDrag(true); was.current = !!video.current && !video.current.paused; video.current?.pause(); seek(e); }}
      onPointerMove={(e) => { if (drag) { e.stopPropagation(); seek(e); } }}
      onPointerUp={(e) => { e.stopPropagation(); setDrag(false); if (was.current) void video.current?.play().catch(() => {}); }}>
      <i style={{ width: `${p * 100}%` }} />
    </div>
  );
}
