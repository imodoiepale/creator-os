'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { JobSource, JobsView as Data, Stage } from '@/lib/jobsview';
import { useReview } from './review';
import { BrandAvatar } from './BrandAvatar';
import { PushToggle } from './PushToggle';
import { IconChevron } from './Icons';

const STAGES: { id: Stage; label: string }[] = [
  { id: 'queued', label: 'Queued' }, { id: 'transcribing', label: 'Transcribing' }, { id: 'planning', label: 'Planning' },
  { id: 'rendering', label: 'Rendering' }, { id: 'qa', label: 'QA' }, { id: 'ready', label: 'Ready' },
];
const LABEL: Record<Stage, string> = {
  queued: 'Queued', transcribing: 'Transcribing', planning: 'Planning', rendering: 'Rendering', qa: 'QA', ready: 'Ready',
  qa_failed: 'QA failed', refix: 'Re-editing', failed: 'Failed',
};
const FMT: Record<string, string> = { '9x16': 'Short', '16x9': 'Long-form', '4x5': 'Carousel' };

export const dur = (s: number) => {
  if (!Number.isFinite(s) || s < 0) return '–';
  if (s < 60) return `${Math.round(s)}s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60 ? `${m % 60} min` : ''}`.trim();
};
const clock = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');
const dayClock = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? clock(iso) : `${d.toLocaleDateString([], { weekday: 'short' })} ${clock(iso)}`;
};
const since = (iso: string | null, now: number) => (iso ? dur((now - new Date(iso).getTime()) / 1000) : '');
const etaIn = (iso: string | null, now: number) => {
  if (!iso) return '';
  const s = (new Date(iso).getTime() - now) / 1000;
  return s <= 60 ? 'any moment' : `in ${dur(s)}`;
};

/** "Generating": what the autopilot is making right now, per source and brand, with stages, ETAs and GPU spend. */
export function JobsView() {
  const { brand, refreshStats } = useReview();
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const readyRef = useRef<number | null>(null);
  const busyRef = useRef(false);

  const load = useCallback(async () => {
    if (busyRef.current) return; // a slow /api/jobs must not stack polls (they starve the db pool)
    busyRef.current = true;
    try {
      const r = await fetch(`/api/jobs${brand === 'all' ? '' : `?brand=${brand}`}`, { cache: 'no-store' });
      if (r.status === 401) { location.href = '/login'; return; }
      const d = (await r.json()) as Data;
      if (!r.ok) throw new Error((d as unknown as { error?: string }).error || `HTTP ${r.status}`);
      setData(d);
      setErr(null);
      if (readyRef.current !== null && d.totals.ready !== readyRef.current) refreshStats(); // new pieces in the feed
      readyRef.current = d.totals.ready;
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      busyRef.current = false;
    }
  }, [brand, refreshStats]);

  // live: every 5 s while this view is on screen and the app is visible; the clocks tick every second
  useEffect(() => {
    void load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 5000);
    const c = setInterval(() => setNow(Date.now()), 1000);
    const v = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', v);
    return () => { clearInterval(t); clearInterval(c); document.removeEventListener('visibilitychange', v); };
  }, [load]);

  if (err && !data) return <div className="empty">Could not load: {err}</div>;
  if (!data) return <div className="empty">Loading…</div>;
  const active = data.sources.filter((s) => !['ready', 'failed', 'qa_failed'].includes(s.stage));
  const recent = data.sources.filter((s) => ['ready', 'failed', 'qa_failed'].includes(s.stage));
  const g = data.gpu;
  const pct = g.budget_usd ? Math.min(100, (g.today_usd / g.budget_usd) * 100) : 0;

  return (
    <div className="jobs">
      <div className="jobs-top">
        <div className="gpu-card">
          <span className="gpu-l">GPU today</span>
          <b>${g.today_usd.toFixed(2)}{g.budget_usd ? <small> / ${g.budget_usd.toFixed(0)}</small> : null}</b>
          {g.budget_usd ? <div className="gpu-bar"><i style={{ width: `${pct}%` }} className={pct > 85 ? 'hot' : ''} /></div> : null}
          <span className="gpu-sub">{g.running} rendering · {g.queued} queued · {g.jobs_today} jobs today</span>
        </div>
        <div className="gen-card">
          <span className="gpu-l">In the works</span>
          <b>{data.totals.generating}</b>
          <span className="gpu-sub">
            {Object.entries(data.totals.by_brand).map(([b, v]) => (
              <span key={b} className="gen-brand"><BrandAvatar brand={b} size={14} /> {v.generating} · {v.ready} ready</span>
            ))}
            {!Object.keys(data.totals.by_brand).length && 'Nothing right now'}
          </span>
        </div>
      </div>

      <PushToggle compact />

      {active.length === 0 && (
        <div className="empty small">
          <p className="big-empty">Nothing generating.</p>
          <p>Drop a video in the Drive inbox or record one in the app; it shows up here within a minute.</p>
        </div>
      )}
      {active.map((s) => <SourceCard key={s.id} s={s} now={now} open={!!open[s.id]} toggle={() => setOpen((o) => ({ ...o, [s.id]: !o[s.id] }))} />)}

      {recent.length > 0 && <h3 className="sec-h flush">Finished in the last 24 h</h3>}
      {recent.map((s) => <SourceCard key={s.id} s={s} now={now} open={!!open[s.id]} toggle={() => setOpen((o) => ({ ...o, [s.id]: !o[s.id] }))} />)}
      <p className="jobs-foot">Live · updates every 5 s · typical render {dur(data.medians_s.render)}</p>
    </div>
  );
}

function SourceCard({ s, now, open, toggle }: { s: JobSource; now: number; open: boolean; toggle: () => void }) {
  const done = s.counts.ready || 0;
  const total = s.total;
  const finished = ['ready', 'failed', 'qa_failed'].includes(s.stage);
  const stIdx = STAGES.findIndex((x) => x.id === s.stage);
  const spent = finished ? s.spent_s : (now - new Date(s.created_at).getTime()) / 1000;
  return (
    <article className={`job-card st-${s.stage}`}>
      <button className="job-head" onClick={toggle} aria-expanded={open}>
        <BrandAvatar brand={s.brand} size={30} />
        <div className="job-who">
          <b>{s.title}</b>
          <span>{s.kind ? `${s.kind} · ` : ''}{total ? `${total} pieces` : 'pieces not planned yet'} · started {dayClock(s.created_at)}</span>
        </div>
        <span className={`job-stage st-${s.stage}`}>{LABEL[s.stage]}</span>
      </button>

      <ol className="job-steps" aria-label="Stages">
        {STAGES.map((x, i) => (
          <li key={x.id} className={`${i < stIdx || s.stage === 'ready' ? 'done' : ''} ${i === stIdx && s.stage !== 'ready' ? 'on' : ''}`}>
            <i />
            <span>{x.label}{x.id === 'rendering' && s.counts.rendering ? ` ${s.counts.rendering}` : x.id === 'qa' && s.counts.qa ? ` ${s.counts.qa}` : x.id === 'queued' && s.counts.queued ? ` ${s.counts.queued}` : ''}</span>
          </li>
        ))}
      </ol>

      {total > 0 && (
        <div className="job-prog" aria-label={`${done} of ${total} ready`}>
          <div className="job-bar">
            <i className="b-ready" style={{ width: `${(done / total) * 100}%` }} />
            <i className="b-active" style={{ width: `${(((s.counts.rendering || 0) + (s.counts.qa || 0) + (s.counts.refix || 0)) / total) * 100}%` }} />
          </div>
          <span><b>{done}</b>/{total} ready{s.counts.qa_failed ? ` · ${s.counts.qa_failed} failed QA` : ''}</span>
        </div>
      )}

      <div className="job-times">
        <div><span>Time spent</span><b>{dur(spent)}</b></div>
        {finished ? (
          <div><span>Ready at</span><b>{dayClock(s.ready_at)}</b></div>
        ) : (
          <div><span>ETA{s.eta_kind === 'estimate' ? ' (est.)' : ''}</span><b>{s.eta_at ? `${dayClock(s.eta_at)}` : '–'}</b><small>{etaIn(s.eta_at, now)}</small></div>
        )}
        {!finished && s.stage_since && <div><span>In {LABEL[s.stage].toLowerCase()}</span><b>{since(s.stage_since, now)}</b></div>}
      </div>
      {s.error && <p className="q-err">{s.error}</p>}

      {total > 0 && (
        <button className="job-more" onClick={toggle}>{open ? 'Hide pieces' : `Show ${total} pieces`} <IconChevron size={14} dir={open ? 'left' : 'down'} /></button>
      )}
      {open && (
        <ul className="job-pieces">
          {s.pieces.map((p) => (
            <li key={p.id} className={`jp st-${p.stage}`}>
              <span className={`jp-dot st-${p.stage}`} />
              <div className="jp-main">
                <b>{p.title}</b>
                <span>{FMT[p.format] || p.format} · {LABEL[p.stage]}{p.stage_since && p.stage !== 'ready' ? ` ${since(p.stage_since, now)}` : ''}{p.attempts > 1 ? ` · try ${p.attempts}` : ''}</span>
              </div>
              <span className="jp-eta">{p.stage === 'ready' ? `✓ ${clock(p.ready_at)}` : p.eta_at ? `~${clock(p.eta_at)}` : ''}</span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
