'use client';
// One sheet for every entity in Factory -> Live (station, brand, service, source, piece, job): tabs
// Overview / Items / Timeline / Cost / Logs from /api/factory/detail. Items filter + CSV; a row that is itself
// an entity opens it (the URL's ?d= follows, so every sheet is a link). Uses the Sheets.tsx Sheet.
import { useEffect, useMemo, useState } from 'react';
import type { Detail } from '@/lib/command';
import { Sheet } from './Sheets';
import { dur } from './JobsView';

type Tab = 'overview' | 'items' | 'timeline' | 'cost' | 'logs';
const TABS: Tab[] = ['overview', 'items', 'timeline', 'cost', 'logs'];
const when = (s: string) => { const t = new Date(s); return Number.isNaN(t.getTime()) ? s : t.toLocaleString(); };
const csvCell = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export function DetailSheet({ d, brand, onOpen, onClose }: { d: string; brand: string; onOpen: (d: string) => void; onClose: () => void }) {
  const [data, setData] = useState<Detail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(() => {
    const t = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('dt');
    return TABS.includes(t as Tab) ? (t as Tab) : 'overview';
  });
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
    if (t === 'overview') u.searchParams.delete('dt'); else u.searchParams.set('dt', t);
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
            {TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => pick(t)}>{t}{t === 'items' ? ` ${data.items.rows.length}` : t === 'logs' && data.logs.length ? ` ${data.logs.length}` : ''}</button>)}
          </div>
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
