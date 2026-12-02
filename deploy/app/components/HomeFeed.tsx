'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNav } from './nav';
import type { Piece } from '@/lib/types';
import { api, withBrand } from './api';
import { useReview, type Hooks } from './review';
import { PostCard } from './PostCard';
import { AppHeader } from './AppHeader';
import { DailySlates } from './DailySlate';
import { StoryViewer } from './StoryViewer';
import { brandsWith, useMe } from './me';

type F = 'all' | '9x16' | '16x9' | '4x5';
const SRC_KEY = 'dan.source';

/** Home: Instagram-style review feed of everything ready (Shorts, long-form, carousels). */
export function HomeFeed() {
  const nav = useNav();
  const review = useReview();
  const { stats, brand } = review;
  const me = useMe();
  const [f, setF] = useState<F>(((nav.homeFilter as F) || 'all'));
  const [source, setSource] = useState<string | null>(null);
  const [pieces, setPieces] = useState<Piece[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [viewing, setViewing] = useState<{ id: string; title: string } | null>(null);
  // editor banner only when rejected pieces actually wait for this editor (it used to show always, then open empty)
  const isEditor = brandsWith(me, 'editor', brand).length > 0;
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    if (!isEditor) { setWaiting(0); return; }
    api.get<{ pieces: Piece[] }>(withBrand('/api/editor', brand)).then((r) => setWaiting(r.pieces.length)).catch(() => setWaiting(0));
  }, [isEditor, brand]);

  useEffect(() => {
    try { setSource(localStorage.getItem(SRC_KEY)); } catch {}
  }, []);
  // a remembered source filter that no longer has ready pieces (or no longer exists) is dropped
  useEffect(() => {
    if (source && stats && !stats.sources.some((s) => s.id === source)) {
      setSource(null);
      try { localStorage.removeItem(SRC_KEY); } catch {}
    }
  }, [source, stats]);
  // deep link from a WhatsApp / push alert: /home?piece=<id> puts that piece first (whatever the filters) and scrolls to it
  const [focus] = useState<string | null>(() => (typeof window === 'undefined' ? null : new URLSearchParams(location.search).get('piece')));
  const load = useCallback(() => {
    setErr(null);
    const want = focus && /^[0-9a-f-]{36}$/i.test(focus) ? focus : null;
    Promise.all([api.feed(f === 'all' ? null : f, source, brand), want ? api.feed(null, null, 'all') : null])
      .then(([r, all]) => {
        const hit = all?.pieces.find((x) => x.id === want);
        setPieces(hit ? [hit, ...r.pieces.filter((x) => x.id !== want)] : r.pieces);
      })
      .catch((e) => setErr(e.message));
  }, [f, source, brand, focus]);
  useEffect(() => {
    if (!focus || !pieces?.length || pieces[0].id !== focus) return;
    requestAnimationFrame(() => document.getElementById(`post-${focus}`)?.scrollIntoView({ block: 'start' }));
  }, [focus, pieces]);
  useEffect(() => { load(); }, [load]);

  const pick = (id: string | null) => {
    setSource(id);
    try { id ? localStorage.setItem(SRC_KEY, id) : localStorage.removeItem(SRC_KEY); } catch {}
  };

  const hooksFor = useCallback((p: Piece): Hooks => {
    let index = -1;
    return {
      removed: () => setPieces((cur) => {
        if (!cur) return cur;
        index = cur.findIndex((x) => x.id === p.id);
        return cur.filter((x) => x.id !== p.id);
      }),
      restored: (back) => setPieces((cur) => {
        if (!cur) return cur;
        const out = cur.filter((x) => x.id !== back.id);
        out.splice(Math.max(0, Math.min(index < 0 ? 0 : index, out.length)), 0, back);
        return out;
      }),
    };
  }, []);
  const hooks = useMemo(() => new Map<string, Hooks>(), []);
  const h = (p: Piece) => {
    if (!hooks.has(p.id)) hooks.set(p.id, hooksFor(p));
    return hooks.get(p.id)!;
  };

  const chips: { id: F; label: string; n?: number }[] = [
    { id: 'all', label: 'All', n: stats?.ready },
    { id: '9x16', label: 'Shorts', n: stats?.ready_9x16 },
    { id: '16x9', label: 'Long-form', n: stats?.ready_16x9 },
    { id: '4x5', label: 'Carousels', n: stats?.ready_4x5 },
  ];

  return (
    <div className="page home">
      <AppHeader />

      <div className="stories" role="list" aria-label="Sources">
        <button role="listitem" className={`story ${!source ? 'on' : ''}`} onClick={() => pick(null)}>
          <span className="story-ring"><span className="story-av all">ALL</span></span>
          <span className="story-name">Everything</span>
        </button>
        {stats?.sources.map((s) => (
          <button role="listitem" key={s.id} className={`story ${source === s.id ? 'on' : ''}`} title={s.title}
            onClick={() => setViewing({ id: s.id, title: s.title.split(/[-–|]/)[0].trim() })}
            onContextMenu={(e) => { e.preventDefault(); pick(source === s.id ? null : s.id); }}>
            <span className={`story-ring ${s.ready ? 'fresh' : ''}`}><span className="story-av">{s.title.trim()[0]}</span></span>
            <span className="story-name">{s.title.split(/[-–|]/)[0].trim()}</span>
            <span className="story-n">{s.ready}</span>
          </button>
        ))}
      </div>

      {viewing && <StoryViewer story={viewing.id} title={viewing.title} brand={brand} onClose={() => { setViewing(null); load(); }} />}

      {waiting > 0 && (
        <button className="editor-banner" onClick={() => nav.push({ kind: 'inbox' })}>
          {`Editor inbox: ${waiting} rejected piece${waiting === 1 ? '' : 's'} waiting for your fix notes →`}
        </button>
      )}
      <DailySlates daily={stats?.daily} />

      <div className="chips-row" role="tablist">
        {chips.map((c) => (
          <button key={c.id} role="tab" aria-selected={f === c.id} className={`fchip ${f === c.id ? 'on' : ''}`} onClick={() => setF(c.id)}>
            {c.label}{c.n !== undefined ? <i>{c.n}</i> : null}
          </button>
        ))}
      </div>

      {err ? (
        <div className="empty small">Could not load: {err} <button className="btn-secondary" onClick={load}>Try again</button></div>
      ) : !pieces ? (
        <FeedSkeleton />
      ) : pieces.length === 0 ? (
        <div className="empty small">
          <p className="big-empty">All caught up.</p>
          <p>New pieces land here as soon as they are rendered.</p>
          <button className="btn-primary" onClick={() => nav.push({ kind: 'studio' })}>Make a carousel</button>
          <button className="btn-secondary" onClick={() => nav.push({ kind: 'record' })}>Record a video</button>
        </div>
      ) : (
        <div className="posts">
          {pieces.map((p) => <div key={p.id} id={`post-${p.id}`} className={p.id === focus ? 'post-focus' : undefined}><PostCard piece={p} hooks={h(p)} /></div>)}
          <p className="feed-end">You&apos;re all caught up · double-tap a post to approve it</p>
        </div>
      )}
    </div>
  );
}

function FeedSkeleton() {
  return (
    <div className="posts" aria-busy="true">
      {[0, 1].map((k) => (
        <div className="post skel" key={k}>
          <div className="post-head"><div className="avatar skel-b" /><div className="skel-line w40" /></div>
          <div className="media m45 skel-b" />
          <div className="post-text"><div className="skel-line w70" /><div className="skel-line w50" /></div>
        </div>
      ))}
    </div>
  );
}
