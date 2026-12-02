'use client';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { NavProvider, TABS, useNav, type Tab } from './nav';
import { useReview } from './review';
import { HomeFeed } from './HomeFeed';
import { ReelsPage } from './ReelsPage';
import { YouTubeTab } from './YouTubeTab';
import { QueuePage } from './QueuePage';
import { CalendarView } from './CalendarView';
import { Profile } from './Profile';
import { StudioHome } from './Studio';
import { StudioEditor } from './StudioEditor';
import { Recorder } from './Recorder';
import { Assistant } from './Assistant';
import { Rules } from './Rules';
import { Characters } from './Characters';
import { Team } from './Team';
import { EditorInbox } from './EditorInbox';
import { AccountSheet } from './AppHeader';
import { recheckAutoplay } from './VideoPlayer';
import { BrandAvatar } from './BrandAvatar';
import { IconCalendar, IconHome, IconPlay, IconQueue, IconReels } from './Icons';

/** The whole app on one screen: every visited tab stays mounted (instant), sub-screens slide over it. */
export function AppRoot({ initial }: { initial: string }) {
  return (
    <NavProvider initial={initial}>
      <Root />
    </NavProvider>
  );
}

const PANES: Record<Tab, () => React.ReactNode> = {
  home: () => <HomeFeed />,
  reels: () => <ReelsPage />,
  youtube: () => <YouTubeTab />,
  queue: () => <QueuePage />,
  calendar: () => <CalendarView />,
  profile: () => <Profile />,
};

function Root() {
  const nav = useNav();
  const { brand, setBrand } = useReview();
  const [seen, setSeen] = useState<Set<Tab>>(() => new Set([nav.tab]));

  useEffect(() => {
    setSeen((s) => (s.has(nav.tab) ? s : new Set([...s, nav.tab])));
    // leaving a tab pauses whatever plays in it
    document.querySelectorAll<HTMLVideoElement>('.tabpane:not(.on) video').forEach((v) => v.pause());
    setTimeout(recheckAutoplay, 80); // the visible tab's best video starts
  }, [nav.tab]);
  useEffect(() => {
    if (nav.stack.length) document.querySelectorAll<HTMLVideoElement>('.tabpane video').forEach((v) => v.pause());
    else setTimeout(recheckAutoplay, 450); // after the screen slides away
  }, [nav.stack.length]);

  return (
    <>
      {TABS.map((t) => (
        <section key={t} className={`tabpane tp-${t} ${nav.tab === t ? 'on' : ''}`} aria-hidden={nav.tab !== t}>
          {seen.has(t) ? PANES[t]() : null}
        </section>
      ))}

      <AnimatePresence>
        {nav.stack.map((s, i) => (
          <m.div
            key={`${s.kind}-${i}-${s.kind === 'editor' ? s.id : ''}`}
            className={`screen sc-${s.kind}`}
            initial={s.kind === 'record' ? { y: '100%' } : { x: '100%' }}
            animate={{ x: 0, y: 0 }}
            exit={s.kind === 'record' ? { y: '100%' } : { x: '100%' }}
            transition={{ duration: 0.42, ease: [0.32, 0.72, 0, 1] }}
            style={{ zIndex: 60 + i }}
          >
            {s.kind === 'studio' && <StudioHome />}
            {s.kind === 'editor' && <StudioEditor id={s.id} />}
            {s.kind === 'record' && <Recorder from={s.from} />}
            {s.kind === 'assistant' && <Assistant />}
            {s.kind === 'rules' && <Rules />}
            {s.kind === 'characters' && <Characters />}
            {s.kind === 'team' && <Team />}
            {s.kind === 'inbox' && <EditorInbox />}
          </m.div>
        ))}
      </AnimatePresence>

      {!nav.stack.some((s) => s.kind === 'record') && <TabBar />}

      <AnimatePresence>
        {nav.accounts && <AccountSheet key="acc" current={brand} onPick={(b) => { setBrand(b); nav.setAccounts(false); }} onClose={() => nav.setAccounts(false)} />}
      </AnimatePresence>
    </>
  );
}

function TabBar() {
  const nav = useNav();
  const { stats, brand } = useReview();
  const lastTap = useRef(0);
  const press = useRef<ReturnType<typeof setTimeout> | null>(null);
  const items: { t: Tab; label: string; icon: (on: boolean) => React.ReactNode; badge?: number; alert?: boolean }[] = [
    { t: 'home', label: 'Home', icon: (on) => <IconHome filled={on} />, badge: stats?.ready },
    { t: 'reels', label: 'Shorts', icon: (on) => <IconReels filled={on} />, badge: stats?.ready_9x16 || undefined },
    { t: 'youtube', label: 'YouTube', icon: (on) => <IconPlay filled={on} />, badge: stats?.ready_16x9 || undefined },
    { t: 'queue', label: 'Factory', icon: (on) => <IconQueue filled={on} />, badge: (stats?.failed || 0) + (stats?.qa_failed || 0) || undefined, alert: true },
    { t: 'calendar', label: 'Calendar', icon: (on) => <IconCalendar filled={on} /> },
    { t: 'profile', label: 'Profile', icon: (on) => <span className={`tab-av ${on ? 'on' : ''}`}><BrandAvatar brand={brand} size={26} /></span> },
  ];
  const tap = (t: Tab) => {
    if (t === 'profile') {
      const now = Date.now();
      if (now - lastTap.current < 320) { lastTap.current = 0; nav.setAccounts(true); return; } // double-tap = switch account
      lastTap.current = now;
    }
    if (nav.tab === t && !nav.stack.length) {
      document.querySelector(`.tp-${t}`)?.scrollTo({ top: 0, behavior: 'smooth' }); // tap again = back to top
      document.querySelector(`.tp-${t} .shorts`)?.scrollTo({ top: 0, behavior: 'smooth' });
    }
    nav.setTab(t);
  };
  return (
    <nav className={`tabbar icons ${nav.tab === 'reels' && !nav.stack.length ? 'on-video' : ''}`} aria-label="Main">
      {items.map(({ t, label, icon, badge, alert }) => {
        const on = nav.tab === t;
        return (
          <button
            key={t}
            className={`tab ${on ? 'on' : ''}`}
            aria-label={label}
            aria-current={on ? 'page' : undefined}
            onClick={() => tap(t)}
            onPointerDown={() => { if (t === 'profile') press.current = setTimeout(() => nav.setAccounts(true), 520); }}
            onPointerUp={() => press.current && clearTimeout(press.current)}
            onPointerLeave={() => press.current && clearTimeout(press.current)}
          >
            <span className="tab-ic">
              {icon(on)}
              {badge ? <span className={`tab-badge ${alert ? 'alert' : ''}`}>{badge > 99 ? '99+' : badge}</span> : null}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
