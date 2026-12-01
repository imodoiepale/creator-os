'use client';
import { useEffect, useState } from 'react';
import { AppHeader } from './AppHeader';
import { QueueView } from './QueueView';
import { JobsView } from './JobsView';
import { CommandCenter } from './CommandCenter';
import { Reports } from './Reports';
import { useReview } from './review';
import { useNav } from './nav';

type Sub = 'live' | 'generating' | 'publishing' | 'reports';
const SUBS: { id: Sub; label: string; sub: string }[] = [
  { id: 'live', label: 'Live', sub: 'The whole pipeline, live: where each step runs, what is in it, how long it takes.' },
  { id: 'generating', label: 'Generating', sub: 'What the autopilot is making now: stages, ETAs, GPU spend.' },
  { id: 'publishing', label: 'Publishing', sub: 'Approved → Postiz → live. Errors and QA problems first.' },
  { id: 'reports', label: 'Reports', sub: 'How long each step takes, what it costs, and what came out.' },
];
const isSub = (v: string | null): v is Sub => SUBS.some((s) => s.id === v);

/** Factory tab (id 'queue'): Live conveyor, Generating (per source), Publishing (approved -> Postiz), Reports. */
export function QueuePage() {
  const { refreshStats, brand } = useReview();
  const nav = useNav();
  const [sub, setSub] = useState<Sub>('live');
  useEffect(() => {
    // a deep link to an entity (?d=station:render) always opens Live
    if (new URLSearchParams(location.search).get('d')) { setSub('live'); return; }
    try { const s = localStorage.getItem('dan.queue.sub'); if (isSub(s)) setSub(s); } catch {}
  }, []);
  const pick = (s: Sub) => { setSub(s); try { localStorage.setItem('dan.queue.sub', s); } catch {} };
  const on = nav.tab === 'queue'; // the live polls only run while this tab is on screen
  return (
    <div className={`page ${sub === 'live' || sub === 'reports' ? 'page-wide' : ''}`}>
      <AppHeader title="Factory" sub={SUBS.find((s) => s.id === sub)!.sub} />
      <div className="seg queue-seg" role="tablist">
        {SUBS.map((s) => (
          <button key={s.id} role="tab" aria-selected={sub === s.id} className={sub === s.id ? 'on' : ''} onClick={() => pick(s.id)}>{s.label}</button>
        ))}
      </div>
      {sub === 'live' && <CommandCenter key={brand} active={on} />}
      {sub === 'generating' && (on ? <JobsView key={brand} /> : null)}
      {sub === 'publishing' && <QueueView key={brand} onChanged={refreshStats} />}
      {sub === 'reports' && (on ? <Reports key={brand} /> : null)}
    </div>
  );
}
