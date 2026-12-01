'use client';
import { BRANDS, DEFAULT_BRAND } from '@/lib/brands';
import { useEffect, useMemo, useState } from 'react';
import { api, withBrand } from './api';
import { useReview } from './review';
import { AppHeader } from './AppHeader';
import { BrandAvatar } from './BrandAvatar';
import { PlatformIcon } from './PlatformIcon';
import { IconChevron } from './Icons';

type Item = {
  id: string; brand: string; title: string | null; hook: string | null; format: string; status: string; platforms: string[];
  scheduled_at: string | null; thumb_url: string | null; postiz_post_ids: Record<string, { state?: string; releaseURL?: string }> | null;
};
const PL: Record<string, string> = { youtube: 'YT', instagram: 'IG', tiktok: 'TT' };
const FMT: Record<string, string> = { '9x16': 'Short', '16x9': 'Long', '4x5': 'Carousel' };
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Calendar: what posts when (scheduled + posted from the DB, which mirrors Postiz), month grid + day agenda. */
export function CalendarView() {
  const { brand } = useReview();
  const [month, setMonth] = useState(() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d; });
  const [sel, setSel] = useState(() => dayKey(new Date()));
  const [items, setItems] = useState<Item[] | null>(null);
  const [view, setView] = useState<'month' | 'list'>('month');

  const grid = useMemo(() => {
    const first = new Date(month);
    const offset = (first.getDay() + 6) % 7; // Monday first
    const start = new Date(first);
    start.setDate(1 - offset);
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }, [month]);

  useEffect(() => {
    const from = dayKey(grid[0]);
    const to = dayKey(grid[41]);
    setItems(null);
    api.get<{ items: Item[] }>(withBrand(`/api/calendar?from=${from}&to=${to}`, brand)).then((r) => setItems(r.items)).catch(() => setItems([]));
  }, [grid, brand]);

  const byDay = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const it of items || []) {
      if (!it.scheduled_at) continue;
      const k = dayKey(new Date(it.scheduled_at));
      m.set(k, [...(m.get(k) || []), it]);
    }
    return m;
  }, [items]);
  const waiting = (items || []).filter((i) => i.status === 'approved');
  const today = dayKey(new Date());
  const upcoming = (items || []).filter((i) => i.scheduled_at && dayKey(new Date(i.scheduled_at)) >= today).sort((a, b) => a.scheduled_at!.localeCompare(b.scheduled_at!));
  const shift = (n: number) => { const d = new Date(month); d.setMonth(d.getMonth() + n); setMonth(d); };
  const dayItems = byDay.get(sel) || [];

  return (
    <div className="page cal">
      <AppHeader title="Calendar" sub={`${(items || []).filter((i) => i.status === 'scheduled').length} scheduled · ${(items || []).filter((i) => i.status === 'posted').length} posted · ${(items || []).filter((i) => i.status === 'approved').length} waiting`} />
      <div className="month-nav">
        <button className="appbar-btn" aria-label="Previous month" onClick={() => shift(-1)}><IconChevron dir="left" /></button>
        <b>{month.toLocaleDateString([], { month: 'long', year: 'numeric' })}</b>
        <button className="appbar-btn" aria-label="Next month" onClick={() => shift(1)}><IconChevron /></button>
      </div>

      <div className="seg pad-x">
        <button className={view === 'month' ? 'on' : ''} onClick={() => setView('month')}>Month</button>
        <button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>Upcoming</button>
      </div>

      {view === 'month' ? (
        <>
          <div className="cal-grid" role="grid">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <div key={i} className="cal-wd">{d}</div>)}
            {grid.map((d) => {
              const k = dayKey(d);
              const list = byDay.get(k) || [];
              const out = d.getMonth() !== month.getMonth();
              return (
                <button key={k} role="gridcell" className={`cal-day ${out ? 'out' : ''} ${k === today ? 'today' : ''} ${k === sel ? 'sel' : ''}`} onClick={() => setSel(k)} aria-label={`${k}: ${list.length} posts`}>
                  <span className="cal-n">{d.getDate()}</span>
                  <span className="cal-dots">
                    {list.slice(0, 4).map((it) => <i key={it.id} className={`cd f${it.format.replace('x', '')} ${it.status}`} />)}
                    {list.length > 4 ? <em>+{list.length - 4}</em> : null}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="legend"><i className="cd f916" /> Short <i className="cd f169" /> Long-form <i className="cd f45" /> Carousel <i className="cd posted" /> posted</p>
          <h3 className="sec-h">{new Date(sel + 'T12:00:00').toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
          <Agenda items={dayItems} empty="Nothing on this day." />
        </>
      ) : (
        <>
          <h3 className="sec-h">Next up</h3>
          <Agenda items={upcoming} empty="Nothing scheduled yet." showDay />
        </>
      )}

      {waiting.length > 0 && (
        <>
          <h3 className="sec-h">Waiting for a slot ({waiting.length})</h3>
          <Agenda items={waiting} empty="" />
        </>
      )}
    </div>
  );
}

function Agenda({ items, empty, showDay }: { items: Item[]; empty: string; showDay?: boolean }) {
  if (!items.length) return empty ? <p className="muted pad">{empty}</p> : null;
  return (
    <div className="agenda">
      {items.map((it) => {
        const d = it.scheduled_at ? new Date(it.scheduled_at) : null;
        return (
          <div key={it.id} className="ag-item">
            <div className="ag-time">
              {d ? <b>{d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</b> : <b>—</b>}
              {showDay && d ? <span>{d.toLocaleDateString([], { weekday: 'short', day: 'numeric' })}</span> : null}
            </div>
            <div className={`ag-thumb ${it.format === '16x9' ? 'h' : 'v'}`}>{it.thumb_url ? <img src={it.thumb_url} alt="" /> : null}<span className="ag-brand"><BrandAvatar brand={it.brand} size={18} /></span></div>
            <div className="ag-body">
              <b>{(it.title || it.hook || 'Untitled').replace(/\*/g, '')}</b>
              <span className="ag-meta">
                {FMT[it.format]} · {(it.postiz_post_ids && Object.keys(it.postiz_post_ids).length ? Object.entries(it.postiz_post_ids).map(([k, r]) => [k, (r as { platform?: string }).platform || k.split(':').pop()!, r.state] as const) : it.platforms.map((p) => [p, p, undefined] as const)).map(([k, p, st]) => (
                  <i key={k} className={`plat-tag ${st || ''} ${k.split(':')[0] !== DEFAULT_BRAND ? 'dm' : ''}`} title={`${k.split(':')[0] !== DEFAULT_BRAND ? `${BRANDS[k.split(':')[0]]?.name || k.split(':')[0]} ` : ''}${PL[p] || p}${st ? ` · ${st}` : ''}`}><PlatformIcon p={p} size={15} />{st === 'PUBLISHED' ? '✓' : st === 'ERROR' ? '!' : ''}</i>
                ))}
              </span>
            </div>
            <span className={`status ${it.status === 'posted' ? 'ok' : it.status === 'scheduled' ? 'sched' : 'wait'}`}>{it.status}</span>
          </div>
        );
      })}
    </div>
  );
}
