'use client';
import { useEffect, useState } from 'react';
import { AppHeader } from './AppHeader';
import { QueueView } from './QueueView';
import { JobsView } from './JobsView';
import { useReview } from './review';
import { useNav } from './nav';

/** Queue tab: what is approved, sending, scheduled, live, failed, and anything that needs attention. */
export function QueuePage() {
  const { refreshStats, brand } = useReview();
  const nav = useNav();
  const [sub, setSub] = useState<'generating' | 'publishing'>('generating');
  useEffect(() => {
    try { const s = localStorage.getItem('dan.queue.sub'); if (s === 'generating' || s === 'publishing') setSub(s); } catch {}
  }, []);
  const pick = (s: typeof sub) => { setSub(s); try { localStorage.setItem('dan.queue.sub', s); } catch {} };
  return (
    <div className="page">
      <AppHeader title="Queue" sub={sub === 'generating' ? 'What the autopilot is making now: stages, ETAs, GPU spend.' : 'Approved → Postiz → live. Errors and QA problems first.'} />
      <div className="seg queue-seg" role="tablist">
        <button role="tab" aria-selected={sub === 'generating'} className={sub === 'generating' ? 'on' : ''} onClick={() => pick('generating')}>Generating</button>
        <button role="tab" aria-selected={sub === 'publishing'} className={sub === 'publishing' ? 'on' : ''} onClick={() => pick('publishing')}>Publishing</button>
      </div>
      {/* the live poll only runs while the Queue tab is on screen */}
      {sub === 'generating' ? (nav.tab === 'queue' ? <JobsView key={brand} /> : null) : <QueueView key={brand} onChanged={refreshStats} />}
    </div>
  );
}
