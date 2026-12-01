'use client';
import { useEffect, useState, type CSSProperties } from 'react';
import type { Reports as Data, UgcRow } from '@/lib/reports';
import { BRANDS, brandName } from '@/lib/brands';
import { api, withBrand } from './api';
import { useReview } from './review';
import { useNav } from './nav';
import { BrandAvatar } from './BrandAvatar';
import { dur } from './JobsView';

// Factory -> Reports: how long each step takes and what it costs, what came out per brand and week, the UGC
// tracker per creator, and the two copy writers side by side. Audience numbers stay in Profile -> Insights.

const KIND: Record<string, string> = { transcribe: 'Transcribe', plan: 'Plan', refix: 'Re-edit', render: 'Render', qa: 'QA', tts: 'Voice' };
const FMT: Record<string, string> = { '9x16': 'Short', '16x9': 'Long-form', '4x5': 'Carousel', '': 'per source' };
const STATUS = ['planned', 'rendering', 'ready', 'approved', 'scheduled', 'posted', 'qa_failed', 'fix_requested', 'rejected'] as const;
const ST_LABEL: Record<string, string> = {
  planned: 'Planned', rendering: 'Rendering', ready: 'Ready', approved: 'Approved', scheduled: 'Scheduled', posted: 'Posted',
  qa_failed: 'QA failed', fix_requested: 'Fixing', rejected: 'Binned',
};
const WRITER: Record<string, string> = { opus: 'Claude Opus 5.5', free: 'Free model' };
const usd = (v: number | null) => (v == null ? '–' : v < 0.01 && v > 0 ? `$${v.toFixed(4)}` : `$${v.toFixed(2)}`);
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export function Reports() {
  const { brand } = useReview();
  const nav = useNav();
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setErr(null);
    api.get<Data>(withBrand(`/api/reports?days=${days}`, brand))
      .then((d) => live && setData(d))
      .catch((e: Error) => live && setErr(e.message));
    return () => { live = false; };
  }, [brand, days]);

  if (err && !data) return <div className="empty small">Could not load reports: {err}</div>;
  if (!data) return <div className="empty small">Adding it all up…</div>;

  return (
    <div className="reports">
      <div className="seg small rp-days" role="tablist" aria-label="Period">
        {[7, 30, 90].map((d) => (
          <button key={d} role="tab" aria-selected={days === d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>{d} days</button>
        ))}
      </div>
      <Timings data={data} />
      <Output data={data} />
      <Ugc rows={data.ugc} />
      <Writers data={data} />
      <button className="rp-link" onClick={() => nav.setTab('profile', { insights: true })}>
        <span><b>Audience numbers</b><small>Views, followers, best posts and conversions</small></span>
        <span className="rp-go">Profile · Insights →</span>
      </button>
      <p className="jobs-foot">Updated {new Date(data.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · reopen the tab to refresh</p>
    </div>
  );
}

function Timings({ data }: { data: Data }) {
  const rows = data.timings;
  const max = Math.max(1, ...rows.map((r) => r.p90_s || r.median_s || 0));
  return (
    <section className="card rp-card">
      <h3 className="card-h">Time and cost per job</h3>
      <p className="rp-sub">Last {data.days} days · median and p90 wall time, GPU seconds billed and cost per job</p>
      <div className="tiles rp-tiles">
        <div className="tile"><span className="tile-k">GPU spend</span><span className="tile-v">{usd(data.spend.gpu_usd)}</span><span className="tile-d">RunPod</span></div>
        <div className="tile"><span className="tile-k">Claude spend</span><span className="tile-v">{usd(data.spend.claude_usd)}</span><span className="tile-d">plans + re-edits</span></div>
      </div>
      {rows.length === 0 ? (
        <Empty title="No finished jobs yet" text="Timings appear here once the first RunPod job finishes." />
      ) : (
        <ul className="rp-timings">
          {rows.map((r) => (
            <li key={`${r.kind}-${r.format}`}>
              <div className="rp-t-head">
                <b>{KIND[r.kind] || r.kind}</b>
                <span>{FMT[r.format] ?? r.format}</span>
                <span className="rp-t-runs">{r.runs} done{r.failed ? <em> · {r.failed} failed</em> : null}</span>
              </div>
              <div className="rp-range" aria-label={`median ${dur(r.median_s ?? NaN)}, p90 ${dur(r.p90_s ?? NaN)}`}>
                <i className="p90" style={{ width: `${((r.p90_s || 0) / max) * 100}%` }} />
                <i className="med" style={{ width: `${((r.median_s || 0) / max) * 100}%` }} />
              </div>
              <dl className="rp-t-nums">
                <div><dt>median</dt><dd>{dur(r.median_s ?? NaN)}</dd></div>
                <div><dt>p90</dt><dd>{dur(r.p90_s ?? NaN)}</dd></div>
                <div><dt>GPU s</dt><dd>{r.gpu_s != null ? Math.round(r.gpu_s) : '–'}</dd></div>
                <div><dt>$/job</dt><dd>{usd(r.usd_per_job)}</dd></div>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Output({ data }: { data: Data }) {
  const brands = [...new Set(data.by_brand.map((r) => r.brand))];
  const weeks = [...new Set(data.weekly.map((w) => w.week))];
  const wk = weeks.map((w) => {
    const rows = data.weekly.filter((x) => x.week === w);
    return { w, rows, made: rows.reduce((a, x) => a + x.made, 0), posted: rows.reduce((a, x) => a + x.posted, 0) };
  });
  const wmax = Math.max(1, ...wk.map((x) => Math.max(x.made, x.posted)));
  return (
    <section className="card rp-card">
      <h3 className="card-h">Output</h3>
      <p className="rp-sub">Every piece by brand and status, and what came out each week</p>
      {brands.length === 0 ? (
        <Empty title="No pieces yet" text="Pieces show up here as soon as the planner writes them." />
      ) : (
        brands.map((b) => {
          const rows = data.by_brand.filter((r) => r.brand === b);
          const total = rows.reduce((a, r) => a + r.n, 0);
          const n = (s: string) => rows.find((r) => r.status === s)?.n || 0;
          return (
            <div key={b} className="rp-brand">
              <div className="rp-brand-h"><BrandAvatar brand={BRANDS[b] ? b : 'all'} size={22} /><b>{brandName(b)}</b><span>{total} pieces</span></div>
              <div className="rp-stack" role="img" aria-label={STATUS.filter((s) => n(s)).map((s) => `${ST_LABEL[s]} ${n(s)}`).join(', ')}>
                {STATUS.map((s) => n(s) ? <i key={s} className={`s-${s}`} style={{ flexGrow: n(s) }} title={`${ST_LABEL[s]}: ${n(s)}`} /> : null)}
              </div>
              <ul className="rp-keys">
                {STATUS.filter((s) => n(s)).map((s) => <li key={s} className={`s-${s}`}>{ST_LABEL[s]} <b>{n(s)}</b></li>)}
              </ul>
            </div>
          );
        })
      )}
      {wk.some((x) => x.made || x.posted) && (
        <>
          <h4 className="rp-h4">Weekly · made vs posted</h4>
          <div className="rp-weeks">
            {wk.map((x) => (
              <div key={x.w} className="rp-week" aria-label={`Week of ${x.w}: ${x.made} made, ${x.posted} posted`}>
                <div className="rp-bars">
                  <span className="rp-made" style={{ '--h': `${(x.made / wmax) * 100}%` } as CSSProperties}>
                    {x.rows.filter((r) => r.made).map((r) => <i key={r.brand} className={`b-${r.brand}`} style={{ flexGrow: r.made }} />)}
                  </span>
                  <span className="rp-posted" style={{ '--h': `${(x.posted / wmax) * 100}%` } as CSSProperties} />
                </div>
                <b>{x.made}</b>
                <small>{new Date(`${x.w}T00:00:00`).toLocaleDateString([], { day: 'numeric', month: 'short' })}</small>
              </div>
            ))}
          </div>
          <ul className="rp-keys">
            {brands.map((b) => <li key={b} className={`b-${b}`}>{brandName(b)} made</li>)}
            <li className="rp-posted">posted</li>
          </ul>
        </>
      )}
    </section>
  );
}

function Ugc({ rows }: { rows: UgcRow[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section className="card rp-card">
      <h3 className="card-h">UGC creators</h3>
      <p className="rp-sub">Per creator folder: files received, where they are now, and what was reused</p>
      {rows.length === 0 ? (
        <Empty title="No UGC yet" text="Files dropped in a creator folder of a UGC inbox appear here, one row per creator." />
      ) : (
        <ul className="rp-ugc">
          {rows.map((r) => {
            const key = `${r.brand}/${r.creator}`;
            const out = r.approved + r.scheduled + r.posted;
            return (
              <li key={key}>
                <div className="rp-ugc-h">
                  <span className="rp-av" aria-hidden="true">{r.creator.slice(0, 1).toUpperCase()}</span>
                  <div><b>{r.creator}</b><small>{brandName(r.brand)} · last activity {new Date(r.last_at).toLocaleDateString([], { day: 'numeric', month: 'short' })}</small></div>
                  <span className="rp-ugc-pct">{pct(out, r.received)}%<small>used</small></span>
                </div>
                <div className="rp-stack thin" aria-hidden="true">
                  {r.posted ? <i className="s-posted" style={{ flexGrow: r.posted }} /> : null}
                  {r.scheduled ? <i className="s-scheduled" style={{ flexGrow: r.scheduled }} /> : null}
                  {r.approved ? <i className="s-approved" style={{ flexGrow: r.approved }} /> : null}
                  {r.ready ? <i className="s-ready" style={{ flexGrow: r.ready }} /> : null}
                  {r.processing ? <i className="s-rendering" style={{ flexGrow: r.processing }} /> : null}
                  {r.failed ? <i className="s-qa_failed" style={{ flexGrow: r.failed }} /> : null}
                  {r.rejected ? <i className="s-rejected" style={{ flexGrow: r.rejected }} /> : null}
                </div>
                <dl className="rp-ugc-n">
                  <div><dt>received</dt><dd>{r.received}</dd></div>
                  <div><dt>ready</dt><dd>{r.ready}</dd></div>
                  <div><dt>approved</dt><dd>{r.approved}</dd></div>
                  <div><dt>scheduled</dt><dd>{r.scheduled}</dd></div>
                  <div><dt>posted</dt><dd>{r.posted}</dd></div>
                  <div><dt>repurposed</dt><dd>{r.repurposed}</dd></div>
                </dl>
                {(r.processing > 0 || r.failed > 0 || r.rejected > 0) && (
                  <p className="rp-ugc-x">{[r.processing && `${r.processing} refreshing`, r.failed && `${r.failed} failed`, r.rejected && `${r.rejected} binned`].filter(Boolean).join(' · ')}</p>
                )}
                {r.used.length > 0 && (
                  <>
                    <button className="job-more" onClick={() => setOpen(open === key ? null : key)} aria-expanded={open === key}>
                      {open === key ? 'Hide files used' : `Files used (${r.used.length})`}
                    </button>
                    {open === key && <ul className="rp-files">{r.used.map((f) => <li key={f}>{f.split(' / ').pop()}</li>)}</ul>}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Writers({ data }: { data: Data }) {
  const w = data.writers;
  const picks = (k: 'title_picks' | 'caption_picks') => w.rows.reduce((a, r) => a + r[k], 0);
  return (
    <section className="card rp-card">
      <h3 className="card-h">Copy writers</h3>
      <p className="rp-sub">Claude Opus 5.5 vs the free model: whose title and caption you pick</p>
      {w.with_copy === 0 ? (
        <Empty title="No written copy yet" text="When the copy step runs, each ready piece gets 3 titles and 3 captions from both writers. Your picks show up here so you can choose a default." />
      ) : (
        <>
          <div className="rp-writers">
            {w.rows.map((r) => (
              <div key={r.writer} className={`rp-writer wr-${r.writer}`}>
                <b>{WRITER[r.writer] || r.writer}</b>
                <div className="rp-share">
                  <span>Titles</span><div className="rp-meter"><i style={{ width: `${pct(r.title_picks, picks('title_picks'))}%` }} /></div>
                  <em>{pct(r.title_picks, picks('title_picks'))}%</em>
                </div>
                <div className="rp-share">
                  <span>Captions</span><div className="rp-meter"><i style={{ width: `${pct(r.caption_picks, picks('caption_picks'))}%` }} /></div>
                  <em>{pct(r.caption_picks, picks('caption_picks'))}%</em>
                </div>
                <small>
                  {r.ok}/{r.pieces} delivered{r.failed ? ` · ${r.failed} failed` : ''}{r.limit_hits ? ` (${r.limit_hits} usage limit)` : ''}
                  {r.median_ms != null ? ` · median ${dur(r.median_ms / 1000)}` : ''}
                </small>
              </div>
            ))}
          </div>
          <p className="rp-sub">{w.picked} of {w.with_copy} pieces with copy have a pick so far.</p>
        </>
      )}
    </section>
  );
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="rp-empty">
      <b>{title}</b>
      <span>{text}</span>
    </div>
  );
}
