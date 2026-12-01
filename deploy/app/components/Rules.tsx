'use client';
import { useCallback, useEffect, useState } from 'react';
import { useNav } from './nav';
import { useReview } from './review';
import { api, timeAgo, withBrand } from './api';
import { BRANDS, DEFAULT_BRAND, brandName } from '@/lib/brands';
import { useMyBrands } from './me';
import { IconChevron } from './Icons';
import type { LessonProposal } from '@/app/api/lessons/route';

/** Rules: lesson proposals (library/lessons/README.md) for the current brand. Propose, approve, reject;
 *  the orchestrator writes and commits approved ones. Same commands work on WhatsApp ("hermes lesson: ..."). */
export function Rules() {
  const nav = useNav();
  const { brand } = useReview();
  const [list, setList] = useState<LessonProposal[] | null>(null);
  const [text, setText] = useState('');
  const mine = useMyBrands();
  const [to, setTo] = useState(brand === 'all' ? DEFAULT_BRAND : brand);
  useEffect(() => { if (mine.length && !mine.includes(to)) setTo(mine[0]); }, [mine, to]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.get<{ lessons: LessonProposal[] }>(withBrand('/api/lessons', brand)).then((r) => setList(r.lessons)).catch((e) => setErr((e as Error).message));
  }, [brand]);
  useEffect(() => { load(); if (brand !== 'all') setTo(brand); }, [load, brand]);

  const send = async (body: object) => {
    setBusy(true);
    setErr('');
    try {
      await api.send('/api/lessons', 'POST', body);
      load();
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page rules">
      <header className="appbar">
        <button className="appbar-btn" aria-label="Back" onClick={nav.pop}><IconChevron dir="left" /></button>
        <div className="appbar-title center">
          <b>Rules</b>
          <span>{brand === 'all' ? 'all brands' : BRANDS[brand]?.name}</span>
        </div>
        <span className="appbar-btn" />
      </header>

      <form className="rule-new" onSubmit={async (e) => { e.preventDefault(); if (await send({ action: 'propose', brand: to, text })) setText(''); }}>
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="A rule every edit should follow…" rows={3} maxLength={1000} />
        <div className="rule-row">
          <select value={to} onChange={(e) => setTo(e.target.value)} aria-label="Brand">
            {mine.map((b) => <option key={b} value={b}>{BRANDS[b].name}</option>)}
          </select>
          <button className="prof-btn" disabled={busy || !text.trim()}>Propose</button>
        </div>
        {err && <p className="warn">{err}</p>}
      </form>

      <ul className="rule-list">
        {list === null && <li className="muted">Loading…</li>}
        {list?.length === 0 && <li className="muted">No lessons yet. Propose one here or send “hermes lesson: …” on WhatsApp.</li>}
        {list?.map((l) => (
          <li key={l.id} className={`rule st-${l.status}`}>
            <div className="rule-head">
              <b>#{l.id}</b> <span className="muted">{brandName(l.brand)} · {l.source} · {timeAgo(l.created_at)}</span>
              <span className={`rule-st st-${l.status}`}>{l.status}</span>
            </div>
            <p>{l.text}</p>
            {l.status === 'committed' && <p className="muted">{l.lesson_file} @ <code>{l.commit_sha?.slice(0, 8)}</code></p>}
            {l.status === 'failed' && l.error && <p className="warn">{l.error}</p>}
            {l.decided_by && l.status !== 'proposed' && <p className="muted">decided by {l.decided_by}</p>}
            {l.status === 'proposed' && (
              <div className="rule-row">
                <button className="prof-btn" disabled={busy} onClick={() => send({ action: 'approve', id: l.id })}>Approve</button>
                <button className="prof-btn" disabled={busy} onClick={() => send({ action: 'reject', id: l.id })}>Reject</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
