'use client';
// Factory -> Live as a command center: HUD KPIs, a live usage meter, alerts + bell, and a view switcher
// (Conveyor / 3D World / Table, remembered per device). Data: one /api/command snapshot, refetched when
// /api/events (Postgres LISTEN/NOTIFY) says something moved; a 30 s poll only while the stream is down.
// Clicking any station, brand, service, piece or job opens DetailSheet; the URL keeps ?d=<kind>:<id> so it
// deep-links (e.g. /?tab=queue&d=station:render).
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import type { Command } from '@/lib/command';
import { BRANDS } from '@/lib/brands';
import { useMyBrands } from './me';
import { useReview } from './review';
import { Factory } from './Factory';
import { DetailSheet } from './DetailSheet';
import { dur } from './JobsView';
import { applyEvent, setSnapshot, setState, useWorld } from './world/store';
import { buildSpec, LANDMARKS, ROOMS, roomOf, STATIONS, WHERE_COLOR } from './world/spec';
import { useNav } from './nav';
import type { Preset } from './world/CameraRig';
import { envAt, type EnvPick } from './world/env';

const World3D = dynamic(() => import('./world/World3D'), { ssr: false, loading: () => <div className="cc-world cc-loading">Building the world…</div> });

type View = 'conveyor' | 'world' | 'table';
const VIEWS: { id: View; label: string }[] = [{ id: 'world', label: '3D World' }, { id: 'conveyor', label: 'Conveyor' }, { id: 'table', label: 'Table' }];
const usd = (n: number) => `$${n < 10 ? n.toFixed(2) : n.toFixed(0)}`;

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}
const readD = () => (typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('d'));
function writeD(d: string | null) {
  const u = new URL(location.href);
  if (d) u.searchParams.set('d', d); else u.searchParams.delete('d');
  history.replaceState(history.state, '', u);
}

export function CommandCenter({ active }: { active: boolean }) {
  const { brand } = useReview();
  const b = brand === 'all' ? '' : brand;
  const snap = useWorld((s) => s.snap);
  const usdLive = useWorld((s) => s.usdLive);
  const unread = useWorld((s) => s.unread);
  const connected = useWorld((s) => s.connected);
  const [err, setErr] = useState<string | null>(null);
  const [view, setView] = useState<View>('world') // 3D first: it is the Live view people come for; the conveyor and table stay one tap away;
  const [d, setD] = useState<string | null>(null);
  const [bell, setBell] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [gl, setGl] = useState(true);
  const [tv, setTv] = useState(false);
  const [preset, setPreset] = useState<Preset>('focus');
  const [room, setRoom] = useState<string | null>(null);
  const [touring, setTouring] = useState(false);
  const [sky, setSky] = useState<EnvPick>({ time: 'auto', season: 'auto', weather: 'auto' });
  useEffect(() => {
    try { const s = JSON.parse(localStorage.getItem('dan.world.sky') || 'null'); if (s && s.time && s.season && s.weather) setSky(s); } catch { /* none */ }
  }, []);
  const pickSky = (s: EnvPick) => { setSky(s); try { localStorage.setItem('dan.world.sky', JSON.stringify(s)); } catch { /* private mode */ } };
  // Tour: walk the floor stop by stop (the camera flies, the panel opens); any manual pick ends it
  useEffect(() => {
    if (!touring || reduced) return;
    let i = Math.max(0, TOUR.indexOf(room || ''));
    if (!room) setRoom(TOUR[0]);
    const t = setInterval(() => { i = (i + 1) % TOUR.length; setRoom(TOUR[i]); }, 7000);
    return () => clearInterval(t);
  }, [touring, reduced]); // eslint-disable-line react-hooks/exhaustive-deps // Follow: overview until something is picked, then fly to it
  const busy = useRef(false);
  const again = useRef(false);

  // per-device prefs + deep link + reduced motion + WebGL check (client only)
  useEffect(() => {
    try { const v = localStorage.getItem('dan.live.view') as View | null; if (v && VIEWS.some((x) => x.id === v)) setView(v); } catch { /* private mode */ }
    setD(readD());
    setGl(hasWebGL());
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const pickView = (v: View) => { setView(v); try { localStorage.setItem('dan.live.view', v); } catch { /* private mode */ } };
  const open = useCallback((x: string) => { const v = x || null; setD(v); writeD(v); }, []);

  const load = useCallback(async () => {
    if (busy.current) { again.current = true; return; } // never stack fetches; one more after this one
    busy.current = true;
    try {
      const r = await fetch(`/api/command${b ? `?brand=${b}` : ''}`, { cache: 'no-store' });
      if (r.status === 401) { location.href = '/login'; return; }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      setSnapshot(j as Command);
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      busy.current = false;
      if (again.current) { again.current = false; setTimeout(() => void load(), 400); }
    }
  }, [b]);

  // live: SSE while the tab is on screen; every event animates at once, the snapshot refetch is debounced
  useEffect(() => {
    if (!active) return;
    void load();
    let t: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { clearTimeout(t); t = setTimeout(() => void load(), 1200); };
    const es = new EventSource(`/api/events${b ? `?brand=${b}` : ''}`);
    es.onopen = () => setState({ connected: true });
    es.onerror = () => setState({ connected: false });
    es.onmessage = (m) => {
      try { applyEvent(JSON.parse(m.data)); soon(); } catch { /* malformed frame */ }
    };
    const poll = setInterval(() => { if (!es || es.readyState !== EventSource.OPEN) void load(); }, 30_000);
    const vis = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', vis);
    return () => { es.close(); clearTimeout(t); clearInterval(poll); document.removeEventListener('visibilitychange', vis); setState({ connected: false }); };
  }, [active, b, load]);

  const mine = useMyBrands();
  const brands = useMemo(() => (b ? [b] : mine).map((id) => ({ id, name: BRANDS[id]?.name || id })), [b, mine]);
  const spec = useMemo(() => (snap ? buildSpec(snap, brands) : null), [snap, brands]);

  if (err && !snap) return <div className="empty small">Could not load the factory: {err}</div>;
  if (!snap || !spec) return <div className="empty small">Starting the belts…</div>;
  const k = snap.kpis;
  const m = snap.meter;
  const errPct = k.error_rate == null ? '—' : `${Math.round(k.error_rate * 100)}%`;

  return (
    <div className={`cc ${tv ? 'cc-tv' : ''}`}>
      <div className="cc-bar">
        <div className="seg cc-views" role="tablist" aria-label="Live view">
          {VIEWS.map((v) => <button key={v.id} role="tab" aria-selected={view === v.id} className={view === v.id ? 'on' : ''} onClick={() => pickView(v.id)}>{v.label}</button>)}
        </div>
        <span className={`cc-live ${connected ? 'on' : ''}`} title={connected ? 'Live stream connected' : 'Reconnecting; refreshing every 30 s'}>{connected ? 'Live' : 'Offline'}</span>
        <button className="cc-bell" aria-label={`Alerts${unread ? `, ${unread} new` : ''}`} aria-expanded={bell} onClick={() => { setBell((x) => !x); setState({ unread: 0 }); }}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z" /></svg>
          {unread > 0 && <b>{unread > 99 ? '99+' : unread}</b>}
        </button>
      </div>

      <div className="cc-kpis" data-hud-panel>
        <button className="tile" onClick={() => open('station:ready')}><span className="tile-k">Made today</span><span className="tile-v">{k.made_today}{k.target_today ? <small>/{k.target_today}</small> : null}</span><span className="tile-d">{k.target_today ? `${Math.round((k.made_today / k.target_today) * 100)}% of target` : 'no daily target set'}</span></button>
        <button className="tile" onClick={() => open('station:ready')}><span className="tile-k">Waiting for you</span><span className="tile-v">{k.ready}</span><span className="tile-d">ready to swipe</span></button>
        <button className="tile" onClick={() => open('station:posted')}><span className="tile-k">Posted today</span><span className="tile-v">{k.posted_today}</span><span className="tile-d">live on the platforms</span></button>
        <div className="tile"><span className="tile-k">Spend today</span><span className="tile-v">{usd(k.usd_today + usdLive)}</span><span className="tile-d">all providers, UTC day</span></div>
        <div className={`tile ${k.error_rate && k.error_rate > 0.1 ? 'bad' : ''}`}><span className="tile-k">Error rate</span><span className="tile-v">{errPct}</span><span className="tile-d">failed jobs, 24 h</span></div>
      </div>

      {bell && (
        <div className="cc-alerts" data-hud-panel role="region" aria-label="Alerts">
          {snap.alerts.length === 0 ? <p className="muted small">Nothing needs a look.</p> : (
            <ul>{snap.alerts.map((a) => (
              <li key={a.id} className={a.level}><button onClick={() => open(a.d)}><b>{a.text}</b>{a.at && <span>{new Date(a.at).toLocaleString()}</span>}</button></li>
            ))}</ul>
          )}
        </div>
      )}

      <div className="cc-main">
        <div className="cc-stage">
          {view === 'conveyor' && <Factory data={snap.factory} onPick={open} />}
          {view === 'world' && (gl ? (
            <>
              <div className="cc-cam" data-hud-panel>
                {(['focus', 'overview', 'top'] as Preset[]).map((p) => <button key={p} className={preset === p ? 'on' : ''} onClick={() => setPreset(p)}>{p === 'focus' ? 'Follow' : p === 'overview' ? 'Overview' : 'Top'}</button>)}
                <button className={tv ? 'on' : ''} onClick={() => setTv((x) => !x)} title="Wall screen: slow tour, bigger numbers">TV</button>
              </div>
              <SkyControls pick={sky} onPick={pickSky} />
              <World3D spec={spec} snap={snap} room={room} onRoom={setRoom} onPick={open} reduced={reduced} tv={tv} preset={preset} pick={sky} onFail={() => setGl(false)} perf={typeof location !== 'undefined' && location.search.includes('perf=1')} />
              {room && <RoomPanel c={snap} room={room} onRoom={setRoom} onPick={open} />}
              <TourBar room={room} onRoom={setRoom} touring={touring} onTour={() => setTouring((x) => !x)} />
              {reduced && <p className="jobs-foot">Reduced motion is on: a still scene, no moving packets.</p>}
            </>
          ) : (
            <>
              <p className="note">3D needs WebGL, which this device or browser has turned off. Here is the conveyor instead.</p>
              <Factory data={snap.factory} onPick={open} />
            </>
          ))}
          {view === 'table' && <StationTable c={snap} onPick={open} />}
        </div>
        <Meter c={snap} onPick={open} />
      </div>

      <AnimatePresence>{d && <DetailSheet key={d} d={d} brand={b} onOpen={open} onClose={() => open('')} />}</AnimatePresence>
    </div>
  );
}

const TOUR = ['brain', ...ROOMS.map((r) => r.id), 'growth', 'calendar'];
const STOP_NAME: Record<string, string> = { brain: 'Brain', ...Object.fromEntries(ROOMS.map((r) => [r.id, r.name.replace(' Studio', '').replace(' Dock', '')])), growth: 'Growth', calendar: 'Calendar' };

/** Time of day, season and weather for the 3D world: Auto follows your clock and the calendar. */
function SkyControls({ pick, onPick }: { pick: EnvPick; onPick: (p: EnvPick) => void }) {
  const env = envAt(new Date(), pick);
  const opt = <K extends keyof EnvPick>(k: K, vals: [EnvPick[K], string][], label: string) => (
    <label className="cc-sky-f">
      <span>{label}</span>
      <select value={pick[k]} onChange={(e) => onPick({ ...pick, [k]: e.target.value as EnvPick[K] })} aria-label={label}>
        {vals.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
  const hh = String(Math.floor(env.hour)).padStart(2, '0'), mm = String(Math.floor((env.hour % 1) * 60)).padStart(2, '0');
  const [open, setOpen] = useState(false); // phones: the line opens the pickers
  return (
    <div className={`cc-sky ${open ? 'open' : ''}`} data-hud-panel>
      <b className="cc-sky-now" role="button" tabIndex={0} aria-expanded={open} onClick={() => setOpen((x) => !x)} onKeyDown={(e) => e.key === 'Enter' && setOpen((x) => !x)}>{env.daylight > 0.5 ? '☀' : env.daylight > 0.05 ? '◐' : '☾'} {hh}:{mm} · {env.season} · {env.weather}</b>
      {opt('time', [['auto', 'Live'], ['day', 'Day'], ['golden', 'Golden hour'], ['night', 'Night']], 'Time')}
      {opt('season', [['auto', 'Auto'], ['spring', 'Spring'], ['summer', 'Summer'], ['autumn', 'Autumn'], ['winter', 'Winter']], 'Season')}
      {opt('weather', [['auto', 'Auto'], ['clear', 'Clear'], ['cloudy', 'Cloudy'], ['rain', 'Rain'], ['snow', 'Snow'], ['fog', 'Fog']], 'Weather')}
    </div>
  );
}

/** Bottom bar over the 3D floor: Overview, Tour, then every stop (as in a studio walkthrough). */
function TourBar({ room, onRoom, touring, onTour }: { room: string | null; onRoom: (r: string | null) => void; touring: boolean; onTour: () => void }) {
  return (
    <nav className="cc-tour" data-hud-panel aria-label="Floor stops">
      <button className={!room ? 'on' : ''} onClick={() => onRoom(null)}>Overview</button>
      <button className={touring ? 'on' : ''} onClick={onTour} aria-pressed={touring}>{touring ? 'Stop tour' : 'Tour'}</button>
      <i aria-hidden="true" />
      {TOUR.map((id) => <button key={id} className={room === id ? 'on' : ''} onClick={() => onRoom(id)}>{STOP_NAME[id]}</button>)}
    </nav>
  );
}

/** The panel for the room in focus: step, what it does, its agents, live numbers per station, next step. */
function RoomPanel({ c, room, onRoom, onPick }: { c: Command; room: string; onRoom: (r: string | null) => void; onPick: (d: string) => void }) {
  const nav = useNav();
  const r = roomOf(room);
  const st = (id: string) => c.factory.stations.find((s) => s.id === id);
  const next = r ? ROOMS[ROOMS.indexOf(r) + 1] : ROOMS[0];
  let body;
  if (r) {
    body = (
      <>
        <span className="cc-room-step">Step {r.n}</span>
        <h3>{r.name}</h3>
        <p className="cc-room-what">{r.what}</p>
        <ul className="cc-room-agents">{r.agents.map((a) => <li key={a}>{a}</li>)}</ul>
        <ul className="cc-room-st">{r.stations.map((id) => {
          const s = st(id);
          return (
            <li key={id}><button onClick={() => onPick(`station:${id}`)}>
              <b>{STATIONS.find((x) => x.id === id)?.name}</b>
              <span>{s?.count ?? 0} here{s?.running ? ` · ${s.running} running` : ''}{s?.failed ? ` · ${s.failed} failed` : ''}{s?.median_s != null ? ` · median ${dur(s.median_s)}` : ''}</span>
            </button></li>
          );
        })}</ul>
        {r.id === 'review' && <button className="cc-room-go" onClick={() => nav.setTab('home')}>Open the feed to swipe ›</button>}
        {r.id === 'shipping' && <button className="cc-room-go" onClick={() => nav.setTab('calendar')}>Open the calendar ›</button>}
        {next && <button className="cc-room-next" onClick={() => onRoom(next.id)}>Next step: {next.name} ›</button>}
      </>
    );
  } else if (room === 'brain') {
    body = (
      <>
        <span className="cc-room-step">Brand Brain</span>
        <h3>What every agent reads first</h3>
        <p className="cc-room-what">Brand voices, the approved lessons and the rules. {c.world.lessons} lesson{c.world.lessons === 1 ? '' : 's'} learned so far.</p>
        <button className="cc-room-go" onClick={() => nav.setTab('profile')}>Open Rules and lessons ›</button>
        <button className="cc-room-next" onClick={() => onRoom(ROOMS[0].id)}>Start at step 1: {ROOMS[0].name} ›</button>
      </>
    );
  } else if (room === 'growth') {
    const w = c.world.views_weekly;
    const best = Math.max(0, ...w.map((x) => x.views));
    const max = Math.max(1, best);
    body = (
      <>
        <span className="cc-room-step">Growth</span>
        <h3>Views on posts made each week</h3>
        <div className="cc-room-bars">{w.map((x) => <i key={x.week} style={{ height: `${Math.max(4, (x.views / max) * 100)}%` }} title={`${x.week}: ${Math.round(x.views).toLocaleString()} views · ${x.posts} posts`} />)}</div>
        <p className="cc-room-what">{best ? `Best week: ${Math.round(best).toLocaleString()} views.` : 'No views synced yet: they arrive with the analytics sync.'}</p>
        <button className="cc-room-go" onClick={() => nav.setTab('profile', { insights: true })}>Open Insights ›</button>
      </>
    );
  } else {
    body = (
      <>
        <span className="cc-room-step">Calendar</span>
        <h3>What goes out when</h3>
        <p className="cc-room-what">{st('scheduled')?.count ?? 0} booked · {c.kpis.posted_today} posted today.</p>
        <button className="cc-room-go" onClick={() => nav.setTab('calendar')}>Open the calendar ›</button>
      </>
    );
  }
  return (
    <aside className="cc-room" data-hud-panel aria-label="Room">
      <button className="cc-room-x" aria-label="Close" onClick={() => onRoom(null)}>✕</button>
      {body}
    </aside>
  );
}

/** Dense, sortable: every station and every metered service on one screen. */
function StationTable({ c, onPick }: { c: Command; onPick: (d: string) => void }) {
  type Col = 'name' | 'where' | 'count' | 'running' | 'failed' | 'median_s' | 'last_s';
  const [sort, setSort] = useState<{ col: Col; desc: boolean }>({ col: 'count', desc: true });
  const rows = c.factory.stations.map((s) => {
    const meta = STATIONS.find((x) => x.id === s.id)!;
    return { ...s, name: meta.name, where: meta.where };
  });
  rows.sort((a, b) => {
    const x = a[sort.col] ?? -1, y = b[sort.col] ?? -1;
    const r = typeof x === 'string' ? String(x).localeCompare(String(y)) : (x as number) - (y as number);
    return sort.desc ? -r : r;
  });
  const th = (col: Col, label: string) => (
    <th aria-sort={sort.col === col ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
      <button onClick={() => setSort((s) => ({ col, desc: s.col === col ? !s.desc : true }))}>{label}{sort.col === col ? (sort.desc ? ' ↓' : ' ↑') : ''}</button>
    </th>
  );
  return (
    <div className="cc-table-wrap">
      <table className="cc-table">
        <thead><tr>{th('name', 'Station')}{th('where', 'Runs on')}{th('count', 'Here')}{th('running', 'Running')}{th('failed', 'Failed 7d')}{th('median_s', 'Median')}{th('last_s', 'Last')}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id} onClick={() => onPick(`station:${r.id}`)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onPick(`station:${r.id}`)}>
            <td><i className="dot" style={{ background: WHERE_COLOR[r.where] }} />{r.name}</td><td>{r.where}</td><td>{r.count}</td><td>{r.running}</td>
            <td className={r.failed ? 'bad' : ''}>{r.failed}</td><td>{r.median_s != null ? dur(r.median_s) : '—'}</td><td>{r.last_s != null ? dur(r.last_s) : '—'}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

/** Live usage meter: $ today vs each provider's daily budget, tokens/min, GPU seconds. */
function Meter({ c, onPick }: { c: Command; onPick: (d: string) => void }) {
  const tokensLive = useWorld((s) => s.tokensLive);
  const usdLive = useWorld((s) => s.usdLive);
  const m = c.meter;
  const name = (p: string) => LANDMARKS.find((l) => l.id === p)?.name || ({ anthropic: 'Anthropic API (drafts)', elevenlabs: 'ElevenLabs voice' } as Record<string, string>)[p] || p;
  return (
    <aside className="cc-meter" data-hud-panel aria-label="Usage meter">
      <div className="cc-meter-head">
        <b>Usage today</b>
        <span>{usd(m.usd_today + usdLive)} · {Math.round(m.tokens_per_min + tokensLive / 10).toLocaleString()} tok/min · {dur(m.gpu_s_today)} GPU</span>
      </div>
      <ul>{m.providers.map((p) => {
        const pct = p.budget ? Math.min(1.2, p.usd / p.budget) : 0;
        const lvl = pct >= 1 ? 'bad' : pct >= 0.8 ? 'warn' : '';
        return (
          <li key={p.provider} className={lvl}>
            <button onClick={() => onPick(`landmark:${p.provider === 'elevenlabs' ? 'fish' : p.provider === 'anthropic' ? 'claude' : p.provider}`)}>
              <span className="cc-meter-name">{name(p.provider)}</span>
              <span className="cc-meter-num">{usd(p.usd)}{p.budget ? <small> / {usd(p.budget)}</small> : null}</span>
              <span className="cc-meter-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, pct * 100)}%` }} /></span>
              <span className="cc-meter-sub">{p.calls} call{p.calls === 1 ? '' : 's'}{p.tokens ? ` · ${Math.round(p.tokens).toLocaleString()} tok` : ''}{p.gpu_s ? ` · ${dur(p.gpu_s)}` : ''}{p.chars ? ` · ${Math.round(p.chars).toLocaleString()} chars` : ''}</span>
            </button>
          </li>
        );
      })}</ul>
      <p className="cc-meter-foot">RunPod and voice are estimates (billed seconds / characters × list price). Budgets: table usage_budgets.</p>
    </aside>
  );
}
