'use client';
import { useCallback, useEffect, useState } from 'react';
import { useNav } from './nav';
import { useReview } from './review';
import { api, timeAgo, withBrand } from './api';
import { brandName } from '@/lib/brands';
import { IconChevron } from './Icons';
import { UserAvatar } from './UserAvatar';
import type { Piece } from '@/lib/types';

type People = Record<string, { name: string | null; avatar: string | null }>;

/** Editor inbox: pieces an owner rejected. Read the reason, watch the piece, then drop it or write the fix
 *  notes and send it to Claude (refix job); the fixed piece goes back to the owner's Review queue. */
export function EditorInbox() {
  const nav = useNav();
  const { brand, notify } = useReview();
  const [list, setList] = useState<Piece[] | null>(null);
  const [who, setWho] = useState<People>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const focus = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('piece') : null;

  const load = useCallback(() => {
    api.get<{ pieces: Piece[]; people: People }>(withBrand('/api/editor', brand))
      .then((r) => { setList(focus ? [...r.pieces].sort((a) => (a.id === focus ? -1 : 0)) : r.pieces); setWho(r.people); })
      .catch((e) => setErr((e as Error).message));
  }, [brand, focus]);
  useEffect(load, [load]);

  const act = async (p: Piece, action: 'drop' | 'send') => {
    setBusy(p.id);
    try {
      await api.send(`/api/pieces/${p.id}`, 'POST', { action, note: notes[p.id] || '' });
      setList((l) => l?.filter((x) => x.id !== p.id) || null);
      notify(action === 'send' ? 'Sent to Claude · it comes back to the owner when re-rendered' : 'Dropped');
    } catch (e) { notify((e as Error).message, true); }
    finally { setBusy(''); }
  };

  return (
    <div className="page rules inbox">
      <header className="appbar">
        <button className="appbar-btn" aria-label="Back" onClick={nav.pop}><IconChevron dir="left" /></button>
        <div className="appbar-title center"><b>Editor inbox</b><span>{list ? `${list.length} rejected piece${list.length === 1 ? '' : 's'} to decide` : ' '}</span></div>
        <span className="appbar-btn" />
      </header>
      {err && <p className="warn pad">{err}</p>}
      <ul className="rule-list">
        {list === null && !err && <li className="muted">Loading…</li>}
        {list?.length === 0 && <li className="muted">Nothing waiting. When an owner rejects a piece it lands here with their reason.</li>}
        {list?.map((p) => {
          const by = p.reviewed_by ? who[p.reviewed_by] : null;
          return (
            <li key={p.id} id={`inbox-${p.id}`} className={`rule inbox-item ${p.id === focus ? 'post-focus' : ''}`}>
              <div className="rule-head">
                <b>{p.title || p.hook || 'Untitled'}</b>
                <span className="muted">{brandName(p.brand)} · {p.format === '4x5' ? 'Carousel' : p.format === '16x9' ? 'Long-form' : 'Short'} · {timeAgo(p.updated_at)}</span>
              </div>
              <div className="inbox-media">
                {p.video_url ? <video src={p.video_url} poster={p.thumb_url || undefined} controls playsInline preload="none" />
                  : p.thumb_url ? <img src={p.thumb_url} alt="" /> : null}
              </div>
              <div className="inbox-reason">
                <UserAvatar name={by?.name || p.reviewed_by} src={by?.avatar} size={30} />
                <p><b>{by?.name || p.reviewed_by || 'Owner'}</b> rejected it: {p.reject_reason || 'no reason given'}</p>
              </div>
              <textarea rows={3} maxLength={4000} placeholder="What should Claude change? (cut the intro, new hook, fix the captions…)"
                value={notes[p.id] || ''} onChange={(e) => setNotes({ ...notes, [p.id]: e.target.value })} />
              <div className="rule-row">
                <button className="prof-btn primary" disabled={busy === p.id || !(notes[p.id] || '').trim()} onClick={() => act(p, 'send')}>Send to Claude</button>
                <button className="prof-btn" disabled={busy === p.id} onClick={() => act(p, 'drop')}>Drop it</button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
