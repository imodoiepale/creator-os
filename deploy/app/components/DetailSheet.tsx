'use client';
// One sheet for every entity in Factory -> Live (station, brand, service, source, piece, job): tabs
// Overview / Items / Timeline / Cost / Logs from /api/factory/detail. Items filter + CSV; a row that is itself
// an entity opens it (the URL's ?d= follows, so every sheet is a link). Uses the Sheets.tsx Sheet.
import { useEffect, useMemo, useState } from 'react';
import type { Detail, Process } from '@/lib/command';
import { Sheet } from './Sheets';
import { dur } from './JobsView';

type Tab = 'how' | 'overview' | 'items' | 'timeline' | 'cost' | 'logs';
const TABS: Tab[] = ['how', 'overview', 'items', 'timeline', 'cost', 'logs'];
const TAB_LABEL: Partial<Record<Tab, string>> = { how: 'how it was made' };
const secs = (s: number | null) => (s == null ? '—' : s < 1 ? '<1s' : dur(Math.round(s)));

function HowItWasMade({ p, onOpen }: { p: Process; onOpen: (d: string) => void }) {
  const max = Math.max(1, ...p.stages.map((s) => s.secs || 0));
  // GPU jobs are real spend; Claude reports an API-equivalent figure that the subscription covers
  const isClaude = (k: string) => k === 'plan' || k === 'refix';
  const usd = p.steps.reduce((a, s) => a + (isClaude(s.kind) ? 0 : s.usd || 0), 0);
  const claudeUsd = p.steps.reduce((a, s) => a + (isClaude(s.kind) ? s.usd || 0 : 0), 0);
  return (
    <div className="how">
      <p className="how-total">
        {p.total_s != null ? <>Start to ready: <b>{dur(p.total_s)}</b></> : 'Still in progress'}
        {usd > 0 && <> · GPU <b>${usd.toFixed(2)}</b></>}
      </p>
      {claudeUsd > 0 && <p className="muted small">Claude: ${claudeUsd.toFixed(2)} at API prices, covered by the subscription (not billed per piece).</p>}
      <h3 className="how-h">Stages</h3>
      {p.stages.length ? (
        <ol className="how-stages">{p.stages.map((s, i) => (
          <li key={i} title={when(s.at)}>
            <span>{s.name}</span>
            <span className="how-bar"><i style={{ width: `${((s.secs || 0) / max) * 100}%` }} /></span>
            <b>{s.secs == null ? (i === p.stages.length - 1 ? when(s.at).split(',').pop() : '—') : secs(s.secs)}</b>
          </li>
        ))}</ol>
      ) : <p className="muted small">No stages yet.</p>}
      <h3 className="how-h">Steps ({p.steps.length})</h3>
      {p.steps.length ? (
        <div className="cc-table-wrap">
          <table className="cc-table how-steps">
            <thead><tr><th>Step</th><th>Status</th><th>Waited</th><th>Ran</th><th>How</th><th>USD</th></tr></thead>
            <tbody>{p.steps.map((s, i) => (
              <tr key={i} className={s.d ? 'link' : ''} onClick={s.d ? () => onOpen(s.d!) : undefined} tabIndex={s.d ? 0 : undefined}
                onKeyDown={s.d ? (e) => e.key === 'Enter' && onOpen(s.d!) : undefined}>
                <td>{s.kind}</td><td className={s.status === 'failed' ? 'bad' : ''}>{s.status}</td>
                <td>{secs(s.wait_s)}</td><td>{secs(s.run_s)}</td><td className="how">{s.how || '—'}</td>
                <td>{s.usd != null ? `$${s.usd.toFixed(3)}${isClaude(s.kind) ? '*' : ''}` : '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : <p className="muted small">No jobs yet.</p>}
      {p.qa.length > 0 && (
        <>
          <h3 className="how-h">Last QA {p.qa_fail.length ? `· missed ${p.qa_fail.join(', ')}` : '· all passed'}</h3>
          <ul className="how-qa">{p.qa.map((c) => <li key={c.name} className={c.ok ? '' : 'bad'}>{c.ok ? '✓' : '✗'} {c.name.replace(/_/g, ' ')}: {c.value.slice(0, 40)}</li>)}</ul>
        </>
      )}
    </div>
  );
}
const when = (s: string) => { const t = new Date(s); return Number.isNaN(t.getTime()) ? s : t.toLocaleString(); };
const csvCell = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export function DetailSheet({ d, brand, onOpen, onClose }: { d: string; brand: string; onOpen: (d: string) => void; onClose: () => void }) {
  const [data, setData] = useState<Detail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [picked, setTab] = useState<Tab | null>(() => {
    const t = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('dt');
    return TABS.includes(t as Tab) ? (t as Tab) : null;
  });
  // pieces and sources open on "how it was made"; everything else on the overview
  const tab: Tab = picked && (picked !== 'how' || data?.process) ? picked : data?.process ? 'how' : 'overview';
  const tabs = TABS.filter((t) => t !== 'how' || data?.process);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    let off = false;
    fetch(`/api/factory/detail?d=${encodeURIComponent(d)}${brand ? `&brand=${brand}` : ''}`, { cache: 'no-store' })
      .then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`); return j as Detail; })
      .then((j) => { if (!off) setData(j); })
      .catch((e) => { if (!off) setErr((e as Error).message); });
    return () => { off = true; };
  }, [d, brand]);
  const pick = (t: Tab) => {
    setTab(t);
    const u = new URL(location.href);
    u.searchParams.set('dt', t);
    history.replaceState(history.state, '', u);
  };

  const rows = useMemo(() => {
    if (!data) return [];
    const f = filter.trim().toLowerCase();
    return data.items.rows.map((r, i) => ({ r, d: data.items.d?.[i] || null })).filter(({ r }) => !f || r.some((c) => String(c ?? '').toLowerCase().includes(f)));
  }, [data, filter]);
  const csvHref = useMemo(() => {
    if (!data) return '';
    const text = [data.items.cols, ...rows.map((x) => x.r)].map((r) => r.map(csvCell).join(',')).join('\n');
    return `data:text/csv;charset=utf-8,${encodeURIComponent(text)}`;
  }, [data, rows]);

  return (
    <Sheet title={data ? data.title : d} onClose={onClose}>
      {err && <p className="empty small">Could not load: {err}</p>}
      {!data && !err && <p className="empty small">Loading…</p>}
      {data && (
        <div className="ds">
          <p className="ds-sub">{data.sub}</p>
          {data.media?.video ? (
            <div className={`ds-video f${data.media.format}`}>
              <video src={data.media.video} poster={data.media.poster || undefined} controls autoPlay muted playsInline preload="metadata" />
            </div>
          ) : data.media?.poster ? (
            <div className={`ds-video f${data.media.format}`}><img src={data.media.poster} alt={`${data.title} cover`} /></div>
          ) : null}
          <div className="seg scroll small" role="tablist">
            {tabs.map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => pick(t)}>{TAB_LABEL[t] || t}{t === 'items' ? ` ${data.items.rows.length}` : t === 'logs' && data.logs.length ? ` ${data.logs.length}` : ''}</button>)}
          </div>
          {tab === 'how' && data.process && <HowItWasMade p={data.process} onOpen={onOpen} />}
          {tab === 'overview' && (
            data.overview.length ? <dl className="ds-kv">{data.overview.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v.length > 30 && !Number.isNaN(Date.parse(v)) ? when(v) : v}</dd></div>)}</dl>
              : <p className="muted small">Nothing here yet.</p>
          )}
          {tab === 'items' && (
            <>
              <div className="ds-tools">
                <input type="search" placeholder="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter items" />
                <a className="btn-secondary ds-csv" href={csvHref} download={`${d.replace(/[^a-z0-9-]+/gi, '_')}.csv`}>CSV</a>
              </div>
              {rows.length === 0 ? <p className="muted small">No items.</p> : (
                <div className="cc-table-wrap">
                  <table className="cc-table">
                    <thead><tr>{data.items.cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                    <tbody>{rows.map(({ r, d: rd }, i) => (
                      <tr key={i} className={rd ? 'link' : ''} onClick={rd ? () => onOpen(rd) : undefined} tabIndex={rd ? 0 : undefined} onKeyDown={rd ? (e) => e.key === 'Enter' && onOpen(rd) : undefined}>
                        {r.map((c, j) => <td key={j}>{typeof c === 'string' && /^\d{4}-\d\d-\d\d[ T]/.test(c) ? when(c) : c ?? '—'}</td>)}
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </>
          )}
          {tab === 'timeline' && (
            data.timeline.length ? <ol className="ds-tl">{data.timeline.map((t, i) => <li key={i}><time>{when(t.at)}</time><span>{t.text}</span></li>)}</ol>
              : <p className="muted small">No events yet.</p>
          )}
          {tab === 'cost' && (
            data.cost.length ? (
              <table className="cc-table"><thead><tr><th>What</th><th>USD</th><th>Tokens</th><th>GPU</th></tr></thead>
                <tbody>{data.cost.map((c) => <tr key={c.label}><td>{c.label}</td><td>${c.usd.toFixed(3)}</td><td>{Math.round(c.tokens).toLocaleString()}</td><td>{c.gpu_s ? dur(c.gpu_s) : '—'}</td></tr>)}</tbody>
              </table>
            ) : <p className="muted small">No metered usage for this yet.</p>
          )}
          {tab === 'logs' && (
            data.logs.length ? <ul className="ds-logs">{data.logs.map((l, i) => <li key={i}><time>{when(l.at)}</time><pre>{l.text || '(no message)'}</pre></li>)}</ul>
              : <p className="muted small">No errors.</p>
          )}
        </div>
      )}
    </Sheet>
  );
}
