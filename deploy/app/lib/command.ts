import type { Scope } from './scope';
import { q } from './db';
import { mediaUrl } from './storage';
import { factory, type Factory, type StationId } from './reports';
import { meter, type Meter } from './usage';
import type { Brand } from './brands';

// Factory -> Live as a command center: one snapshot (stations, usage meter, KPIs, alerts) for every view
// (Conveyor / 3D World / Table), and detail() for the sheet that opens on any entity. Read-only SQL.
// Entity ids ("d" in the URL): station:<StationId> | brand:<id> | landmark:<provider|platform> | piece:<uuid>
// | source:<uuid> | job:<uuid> | alert:<n>.

export interface Kpis { made_today: number; target_today: number | null; ready: number; posted_today: number; usd_today: number; error_rate: number | null }
export interface Alert { id: string; level: 'bad' | 'warn'; text: string; at: string | null; d: string }
/** Extras the 3D world shows: shipping screens, the video wall, the growth tower, the Brand Brain. */
export interface WorldData {
  posted_7d: { platform: string; n: number }[];
  thumbs: { id: string; title: string | null }[];
  views_weekly: { week: string; views: number; posts: number }[];
  lessons: number;
}
export interface Command { factory: Factory; meter: Meter; kpis: Kpis; alerts: Alert[]; world: WorldData; at: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function command(brand: Scope): Promise<Command> {
  const [f, m] = await Promise.all([factory(brand), meter(brand)]);
  const [k] = await q<Omit<Kpis, 'ready' | 'usd_today'> & { jobs_24h: number; failed_24h: number }>(
    `SELECT
       (SELECT count(*) FROM pieces p WHERE (p.brand = ANY($1::text[])) AND (p.stage_times->>'ready')::timestamptz >= date_trunc('day', now()))::int AS made_today,
       (SELECT nullif(count(*), 0) FROM brand_slots b WHERE b.active AND (b.brand = ANY($1::text[])))::int AS target_today,
       (SELECT count(*) FROM pieces p WHERE (p.brand = ANY($1::text[])) AND p.status = 'posted' AND p.updated_at >= date_trunc('day', now()))::int AS posted_today,
       (SELECT count(*) FROM jobs j WHERE j.updated_at > now() - interval '24 hours' AND j.status IN ('done','failed'))::int AS jobs_24h,
       (SELECT count(*) FROM jobs j WHERE j.updated_at > now() - interval '24 hours' AND j.status = 'failed')::int AS failed_24h`,
    [brand],
  );
  const ready = f.stations.find((s) => s.id === 'ready')?.count ?? 0;
  const kpis: Kpis = {
    made_today: k.made_today, target_today: k.target_today, ready, posted_today: k.posted_today, usd_today: m.usd_today,
    error_rate: k.jobs_24h ? k.failed_24h / k.jobs_24h : null,
  };
  return { factory: f, meter: m, kpis, alerts: await alerts(brand, m), world: await worldData(brand), at: new Date().toISOString() };
}

async function worldData(brand: Scope): Promise<WorldData> {
  const [posted_7d, thumbs, views_weekly, [l]] = await Promise.all([
    q<{ platform: string; n: number }>(
      `SELECT pl AS platform, count(*)::int AS n FROM pieces p, unnest(p.platforms) pl
       WHERE p.status = 'posted' AND p.updated_at > now() - interval '7 days' AND (p.brand = ANY($1::text[])) GROUP BY 1 ORDER BY 2 DESC`, [brand]),
    q<{ id: string; title: string | null }>(
      `SELECT id, title FROM pieces p WHERE thumb_key IS NOT NULL AND status IN ('ready','approved','scheduled','posted')
       AND (p.brand = ANY($1::text[])) ORDER BY updated_at DESC LIMIT 12`, [brand]),
    q<{ week: string; views: number; posts: number }>(
      `WITH w AS (SELECT generate_series(date_trunc('week', now()) - interval '7 weeks', date_trunc('week', now()), interval '1 week') AS week),
            v AS (SELECT m.piece_id, max(m.value) AS views FROM post_metrics m WHERE m.metric = 'views' GROUP BY 1)
       SELECT to_char(w.week, 'YYYY-MM-DD') AS week, coalesce(sum(v.views), 0)::float8 AS views, count(p.id)::int AS posts
       FROM w LEFT JOIN pieces p ON date_trunc('week', p.created_at) = w.week AND p.status = 'posted' AND (p.brand = ANY($1::text[]))
       LEFT JOIN v ON v.piece_id = p.id GROUP BY w.week ORDER BY w.week`, [brand]),
    q<{ n: number }>(`SELECT count(*)::int AS n FROM lesson_proposals WHERE status IN ('approved','committed') AND (brand = ANY($1::text[]))`, [brand]),
  ]);
  return { posted_7d, thumbs, views_weekly, lessons: l?.n ?? 0 };
}

/** What needs a look: failed jobs (24 h), QA failures, jobs running far past their ETA, budgets at 80 / 100 %. */
async function alerts(brand: Scope, m: Meter): Promise<Alert[]> {
  const rows = await q<{ id: string; kind: string; what: string; at: string | null; level: 'bad' | 'warn' }>(
    `SELECT * FROM (
       SELECT 'job:' || j.id AS id, j.kind, coalesce(left(j.result->>'error', 140), 'failed') AS what, j.updated_at::text AS at, 'bad' AS level
       FROM jobs j LEFT JOIN pieces p ON p.id = j.piece_id LEFT JOIN sources s ON s.id = coalesce(j.source_id, p.source_id)
       WHERE j.status = 'failed' AND j.updated_at > now() - interval '24 hours' AND (coalesce(p.brand, s.brand) = ANY($1::text[]))
       UNION ALL
       SELECT 'piece:' || p.id, 'qa', coalesce(p.title, p.recipe) || ' failed QA', p.updated_at::text, 'bad'
       FROM pieces p WHERE p.status = 'qa_failed' AND p.updated_at > now() - interval '7 days' AND (p.brand = ANY($1::text[]))
       UNION ALL
       SELECT 'job:' || j.id, j.kind, 'running ' || round(extract(epoch FROM now() - j.started_at) / 60) || ' min, past its ETA', j.started_at::text, 'warn'
       FROM jobs j LEFT JOIN pieces p ON p.id = j.piece_id LEFT JOIN sources s ON s.id = coalesce(j.source_id, p.source_id)
       WHERE j.status = 'running' AND j.eta_at < now() - interval '15 minutes' AND (coalesce(p.brand, s.brand) = ANY($1::text[]))
     ) a ORDER BY at DESC NULLS LAST LIMIT 30`,
    [brand],
  );
  const out: Alert[] = rows.map((r) => ({ id: r.id, level: r.level, text: `${r.kind}: ${r.what}`, at: r.at, d: r.id }));
  for (const p of m.providers) {
    if (!p.budget || p.usd < p.budget * 0.8) continue;
    const over = p.usd >= p.budget;
    out.unshift({ id: `budget:${p.provider}`, level: over ? 'bad' : 'warn', at: m.at, d: `landmark:${p.provider}`,
      text: `${p.provider} at $${p.usd.toFixed(2)} of its $${p.budget.toFixed(0)} daily budget${over ? ' (over)' : ''}` });
  }
  return out;
}

// ------------------------------------------------------------------ detail sheet
export interface Detail {
  d: string; title: string; sub: string;
  /** A piece's finished video (presigned R2 URL or the local media route) for the popup player. */
  media?: { video: string | null; poster: string | null; format: string };
  overview: [string, string][];
  items: { cols: string[]; rows: (string | number | null)[][]; d?: (string | null)[] };
  timeline: { at: string; text: string }[];
  cost: { label: string; usd: number; tokens: number; gpu_s: number }[];
  logs: { at: string; text: string }[];
  /** "How it was made" (pieces and sources): every stage with how long it took, every job with its wait, run time,
   *  model and cost, and the last QA's checks. */
  process?: Process;
}

export interface Process {
  stages: { name: string; at: string; secs: number | null }[];
  total_s: number | null;
  steps: { kind: string; status: string; at: string; wait_s: number | null; run_s: number | null; how: string; usd: number | null; d: string | null }[];
  qa: { name: string; ok: boolean; value: string }[];
  qa_fail: string[];
}

const STAGE_LABEL: Record<string, string> = {
  queued: 'Queued', paired: 'Paired with screen', transcribing: 'Transcribe (GPU)', planning: 'Plan (Claude)', rendering: 'Render (GPU)',
  qa: 'QA', qa_failed: 'QA failed', ready: 'Ready for review', approved: 'Approved', scheduled: 'Scheduled', posted: 'Posted',
  done: 'Done', failed: 'Failed', squeezed: 'Squeezed',
};
const STAGE_END = new Set(['ready', 'done', 'posted', 'failed']);
type Stamps = Record<string, string> | null | undefined;

/** Stage stamps (latest entry per stage) in time order; each lasts until the next one starts. */
export function stageRun(sets: [prefix: string, st: Stamps, only?: string[]][]): Pick<Process, 'stages' | 'total_s'> {
  const all = sets.flatMap(([pre, st, only]) => Object.entries(st || {})
    .filter(([k]) => !only || only.includes(k))
    .map(([k, at]) => ({ key: k, name: `${pre}${STAGE_LABEL[k] || k}`, at, t: Date.parse(String(at).replace(' ', 'T')) })))
    .filter((s) => !Number.isNaN(s.t)).sort((a, b) => a.t - b.t);
  const stages = all.map((s, i) => ({
    name: s.name, at: s.at, secs: STAGE_END.has(s.key) || i === all.length - 1 ? null : Math.round((all[i + 1].t - s.t) / 1000) }));
  const end = all.find((s) => s.key === 'ready' || s.key === 'done') || null;
  return { stages, total_s: all.length && end ? Math.round((end.t - all[0].t) / 1000) : null };
}

type JobRes = Record<string, unknown> & { qa?: { pass?: boolean; fail?: string[]; checks?: Record<string, { ok?: boolean; value?: unknown }> } };
function howJob(j: { status: string; result: JobRes | null; fix_note: string | null }): string {
  const r = j.result || {};
  const out: string[] = [];
  if (r.model) out.push(`${r.model}${r.fallback ? ' (free fallback)' : ''}`);
  if (r.turns) out.push(`${r.turns} turns`);
  if (r.render_jobs_found != null) out.push(`${Array.isArray(r.render_jobs_found) ? r.render_jobs_found.length : r.render_jobs_found} render jobs`);
  if (j.fix_note) out.push(`fix note: ${j.fix_note}`);
  if (r.qa && typeof r.qa === 'object') out.push(r.qa.pass ? 'QA passed' : `QA missed: ${(r.qa.fail || []).join(', ') || '?'}`);
  if (r.type) out.push(`${r.type}${r.draft ? ` · draft (${r.draft})` : ''}`);
  if (j.status === 'failed' && (r.error || r.log_tail)) out.push(String(r.error || r.log_tail).slice(-160));
  return out.join(' · ');
}

async function processOf(kind: 'piece' | 'source', r: Record<string, unknown>): Promise<Process> {
  const id = String(r.id);
  const srcId = kind === 'piece' ? String(r.source_id || '') : id;
  const jobs = await q<{ id: string; kind: string; status: string; at: string; wait_s: number | null; run_s: number | null; result: JobRes | null; fix_note: string | null }>(
    `SELECT id, kind, status, created_at::text AS at, extract(epoch FROM started_at - created_at)::float8 AS wait_s,
            extract(epoch FROM finished_at - started_at)::float8 AS run_s, result, payload->>'fix_note' AS fix_note
     FROM jobs WHERE ${kind === 'piece' ? `piece_id = $1 OR (piece_id IS NULL AND source_id::text = $2)`
       : `source_id = $1 OR piece_id IN (SELECT id FROM pieces WHERE source_id = $1)`}
     ORDER BY created_at LIMIT 300`, kind === 'piece' ? [id, srcId] : [id]);
  const src = kind === 'piece' && srcId
    ? (await q<{ st: Stamps }>(`SELECT stage_times AS st FROM sources WHERE id::text = $1`, [srcId]))[0]?.st : null;
  // carousels and other pieces the plan makes finished get no 'ready' stamp: they were ready when created
  const pst = { ...((r.stage_times as Stamps) || {}) };
  if (!pst.ready && ['ready', 'approved', 'scheduled', 'posted'].includes(String(r.status)) && r.created_at) pst.ready = String(r.created_at);
  const run = kind === 'piece'
    ? stageRun([['Source · ', src, ['queued', 'paired', 'transcribing', 'planning']], ['', pst]])
    : stageRun([['', r.stage_times as Stamps]]);
  const steps: Process['steps'] = jobs.map((j) => ({
    kind: j.kind, status: j.status, at: j.at, wait_s: j.wait_s, run_s: j.run_s, how: howJob(j),
    usd: typeof j.result?.cost_usd === 'number' ? j.result.cost_usd : null, d: `job:${j.id}` }));
  // the two copy writers (Opus + free model) run outside the jobs table; their timing is in meta.copy
  const copy = ((r.meta as Record<string, unknown> | null)?.copy || {}) as Record<string, { ms?: number; ok?: boolean; model?: string }>;
  for (const [who, c] of Object.entries(copy)) {
    if (c && typeof c === 'object' && 'model' in c)
      steps.push({ kind: `copy (${who})`, status: c.ok ? 'done' : 'failed', at: '', wait_s: null, run_s: c.ms ? c.ms / 1000 : null, how: String(c.model || ''), usd: null, d: null });
  }
  const lastQa = [...jobs].reverse().find((j) => j.result?.qa?.checks)?.result?.qa;
  return {
    ...run, steps,
    qa: Object.entries(lastQa?.checks || {}).map(([name, c]) => ({ name, ok: !!c?.ok, value: typeof c?.value === 'object' ? JSON.stringify(c.value) : String(c?.value ?? '') })),
    qa_fail: lastQa?.fail || [],
  };
}

/** Station -> which pieces / sources / jobs sit there. */
const STATION_SQL: Record<StationId, { from: 'sources' | 'pieces' | 'jobs'; where: string }> = {
  inbox: { from: 'sources', where: `x.status IN ('new','downloading')` },
  intake: { from: 'sources', where: `(x.status IN ('uploaded','pairing','unmatched') OR (x.track = 'ugc' AND x.status = 'rendering'))` },
  transcribe: { from: 'jobs', where: `x.kind = 'transcribe'` },
  plan: { from: 'jobs', where: `x.kind IN ('plan','refix')` },
  render: { from: 'jobs', where: `x.kind IN ('render','tts')` },
  qa: { from: 'jobs', where: `x.kind = 'qa'` },
  copy: { from: 'pieces', where: `x.status = 'ready' AND x.meta->'copy' IS NULL` },
  ready: { from: 'pieces', where: `x.status = 'ready'` },
  scheduled: { from: 'pieces', where: `x.status IN ('approved','scheduled')` },
  posted: { from: 'pieces', where: `x.status = 'posted'` },
};
const PROVIDER_KINDS: Record<string, string[]> = {
  runpod: ['transcribe', 'render', 'qa', 'tts'], claude: ['plan', 'refix'], fish: ['render', 'tts'], elevenlabs: ['render', 'tts'],
};

const usageCost = (where: string, params: unknown[], group = `provider || coalesce(' · ' || model, '')`) =>
  q<{ label: string; usd: number; tokens: number; gpu_s: number }>(
    `SELECT ${group} AS label, sum(usd)::float8 AS usd, sum(tokens_in + tokens_out)::float8 AS tokens, sum(gpu_s)::float8 AS gpu_s
     FROM usage_events WHERE ${where} GROUP BY 1 ORDER BY 2 DESC LIMIT 40`, params);
const fmtErr = (r: { result?: { error?: string; log_tail?: string } | null }) => String(r.result?.error || r.result?.log_tail || '').slice(-600);

export async function detail(d: string, brand: Scope): Promise<Detail | null> {
  const [kind, id = ''] = d.split(/:(.*)/s);
  const base = { d, overview: [] as [string, string][], items: { cols: [] as string[], rows: [] as (string | number | null)[][] }, timeline: [] as Detail['timeline'], cost: [] as Detail['cost'], logs: [] as Detail['logs'] };

  if (kind === 'station' && id in STATION_SQL) {
    const st = STATION_SQL[id as StationId];
    const bw = st.from === 'jobs'
      ? `(coalesce((SELECT brand FROM pieces WHERE id = x.piece_id), (SELECT brand FROM sources WHERE id = x.source_id)) = ANY($1::text[]))`
      : `(x.brand = ANY($1::text[]))`;
    const live = st.from === 'jobs' ? ` AND (x.status IN ('queued','running') OR x.updated_at > now() - interval '24 hours')` : '';
    const rows = await q<{ id: string; label: string; status: string; at: string; result: { error?: string; log_tail?: string } | null }>(
      `SELECT x.id, ${st.from === 'jobs' ? `x.kind` : st.from === 'sources' ? `x.title` : `coalesce(x.title, x.recipe)`} AS label, x.status,
              x.updated_at::text AS at, ${st.from === 'jobs' ? 'x.result' : 'NULL::jsonb'} AS result
       FROM ${st.from} x WHERE ${st.where} AND ${bw}${live} ORDER BY x.updated_at DESC LIMIT 200`, [brand]);
    const kinds = st.from === 'jobs' ? (id === 'plan' ? ['plan', 'refix'] : id === 'render' ? ['render', 'tts'] : [id]) : [];
    const ref = st.from === 'jobs' ? 'job' : st.from === 'sources' ? 'source' : 'piece';
    return {
      ...base, title: id[0].toUpperCase() + id.slice(1), sub: `station · ${rows.length} item(s)`,
      overview: [['Items here', String(rows.filter((r) => !['done', 'failed'].includes(r.status)).length)], ['Failed (shown)', String(rows.filter((r) => r.status === 'failed').length)]],
      items: { cols: ['Item', 'Status', 'Updated'], rows: rows.map((r) => [r.label, r.status, r.at]), d: rows.map((r) => `${ref}:${r.id}`) },
      timeline: rows.slice(0, 40).map((r) => ({ at: r.at, text: `${r.label} → ${r.status}` })),
      cost: kinds.length ? await usageCost(`kind = ANY($1) AND ts > now() - interval '7 days' AND (brand = ANY($2::text[]))`, [kinds, brand]) : [],
      logs: rows.filter((r) => r.status === 'failed').map((r) => ({ at: r.at, text: fmtErr(r) })),
    };
  }

  if (kind === 'brand' && brand.includes(id)) {
    const rows = await q<{ id: string; title: string | null; recipe: string; status: string; format: string; at: string }>(
      `SELECT id, title, recipe, status, format, updated_at::text AS at FROM pieces WHERE brand = $1 ORDER BY updated_at DESC LIMIT 200`, [id]);
    const by = await q<{ status: string; n: number }>(`SELECT status, count(*)::int AS n FROM pieces WHERE brand = $1 GROUP BY 1 ORDER BY 2 DESC`, [id]);
    const src = await q<{ at: string; text: string }>(`SELECT updated_at::text AS at, title || ' → ' || status AS text FROM sources WHERE brand = $1 ORDER BY updated_at DESC LIMIT 40`, [id]);
    return {
      ...base, title: id, sub: 'brand · district',
      overview: by.map((b) => [b.status, String(b.n)]),
      items: { cols: ['Piece', 'Format', 'Status', 'Updated'], rows: rows.map((r) => [r.title || r.recipe, r.format, r.status, r.at]), d: rows.map((r) => `piece:${r.id}`) },
      timeline: src,
      cost: await usageCost(`brand = $1 AND ts > now() - interval '30 days'`, [id]),
      logs: (await q<{ at: string; result: { error?: string } | null }>(
        `SELECT j.updated_at::text AS at, j.result FROM jobs j LEFT JOIN pieces p ON p.id = j.piece_id LEFT JOIN sources s ON s.id = coalesce(j.source_id, p.source_id)
         WHERE j.status = 'failed' AND coalesce(p.brand, s.brand) = $1 ORDER BY j.updated_at DESC LIMIT 30`, [id])).map((r) => ({ at: r.at, text: fmtErr(r) })),
    };
  }

  if (kind === 'landmark' && /^[a-z0-9-]{1,32}$/.test(id)) {
    const uses = await q<{ ts: string; kind: string; model: string | null; brand: string | null; tokens: number; gpu_s: number; chars: number; usd: number; est: boolean }>(
      `SELECT ts::text, kind, model, brand, (tokens_in + tokens_out)::float8 AS tokens, gpu_s::float8, chars, usd::float8, est
       FROM usage_events WHERE provider = $1 AND (brand = ANY($2::text[])) ORDER BY ts DESC LIMIT 200`, [id, brand]);
    const [b] = await q<{ daily_usd: number }>(`SELECT daily_usd::float8 FROM usage_budgets WHERE provider = $1`, [id]);
    const kinds = PROVIDER_KINDS[id] || [];
    const today = uses.filter((u) => u.ts >= new Date().toISOString().slice(0, 10)).reduce((a, u) => a + u.usd, 0);
    return {
      ...base, title: id, sub: 'landmark · provider',
      overview: [['Spend today', `$${today.toFixed(2)}`], ['Daily budget', b ? `$${b.daily_usd.toFixed(2)}` : '—'], ['Calls (shown)', String(uses.length)]],
      items: { cols: ['When', 'Kind', 'Model', 'Brand', 'Tokens', 'GPU s', 'USD'], rows: uses.map((u) => [u.ts, u.kind, u.model, u.brand, u.tokens, u.gpu_s, Number(u.usd.toFixed(4))]) },
      timeline: uses.slice(0, 40).map((u) => ({ at: u.ts, text: `${u.kind}${u.model ? ` · ${u.model}` : ''} · $${u.usd.toFixed(4)}${u.est ? ' (est.)' : ''}` })),
      cost: await usageCost(`provider = $1 AND ts > now() - interval '14 days' AND (brand = ANY($2::text[]))`, [id, brand], `to_char(ts, 'YYYY-MM-DD')`),
      logs: kinds.length ? (await q<{ at: string; result: { error?: string } | null }>(
        `SELECT j.updated_at::text AS at, j.result FROM jobs j LEFT JOIN pieces p ON p.id = j.piece_id LEFT JOIN sources s ON s.id = coalesce(j.source_id, p.source_id)
         WHERE j.status = 'failed' AND j.kind = ANY($1) AND coalesce(p.brand, s.brand) = ANY($2::text[]) ORDER BY j.updated_at DESC LIMIT 30`, [kinds, brand])).map((r) => ({ at: r.at, text: fmtErr(r) })) : [],
    };
  }

  if ((kind === 'piece' || kind === 'source' || kind === 'job') && UUID.test(id)) {
    const table = kind === 'piece' ? 'pieces' : kind === 'source' ? 'sources' : 'jobs';
    // only inside the user's brands (a job's brand is its piece's or source's)
    const owner = kind === 'job'
      ? `coalesce((SELECT brand FROM pieces WHERE id = x.piece_id), (SELECT brand FROM sources WHERE id = x.source_id))` : 'x.brand';
    const [row] = await q<Record<string, unknown>>(`SELECT to_jsonb(x) AS r FROM ${table} x WHERE id = $1 AND ${owner} = ANY($2::text[])`, [id, brand]);
    if (!row) return null;
    const r = row.r as Record<string, unknown>;
    const keep = ['status', 'brand', 'kind', 'format', 'recipe', 'title', 'attempts', 'created_at', 'updated_at', 'eta_at', 'runpod_id', 'source_id', 'piece_id'];
    const jobs = kind === 'job' ? [] : await q<{ id: string; kind: string; status: string; at: string; result: { error?: string; log_tail?: string } | null }>(
      `SELECT id, kind, status, updated_at::text AS at, result FROM jobs WHERE ${kind === 'piece' ? 'piece_id' : 'source_id'} = $1 ORDER BY created_at DESC LIMIT 100`, [id]);
    const pieces = kind === 'source' ? await q<{ id: string; title: string | null; recipe: string; status: string; at: string }>(
      `SELECT id, title, recipe, status, updated_at::text AS at FROM pieces WHERE source_id = $1 ORDER BY created_at LIMIT 200`, [id]) : [];
    const stages = Object.entries((r.stage_times as Record<string, string>) || {}).map(([s, at]) => ({ at, text: `entered ${s}` }));
    const items = kind === 'source'
      ? { cols: ['Piece', 'Status', 'Updated'], rows: pieces.map((p) => [p.title || p.recipe, p.status, p.at]), d: pieces.map((p) => `piece:${p.id}`) }
      : { cols: ['Job', 'Status', 'Updated'], rows: jobs.map((j) => [j.kind, j.status, j.at]), d: jobs.map((j) => `job:${j.id}`) };
    const self = kind === 'job' ? [{ at: String(r.updated_at), result: r.result as { error?: string; log_tail?: string } | null }] : jobs;
    const media = kind === 'piece' && (r.video_key || r.thumb_key)
      ? { video: await mediaUrl(r.video_key as string | null), poster: await mediaUrl(r.thumb_key as string | null), format: String(r.format) } : undefined;
    return {
      ...base, media, title: String(r.title || r.kind || kind), sub: `${kind} · ${String(r.status)}`,
      process: kind === 'job' ? undefined : await processOf(kind, r),
      overview: keep.filter((k) => r[k] != null && r[k] !== '').map((k) => [k, String(r[k])]),
      items,
      timeline: [...stages, ...jobs.map((j) => ({ at: j.at, text: `${j.kind} → ${j.status}` }))].sort((a, b) => (a.at < b.at ? 1 : -1)),
      cost: await usageCost(kind === 'job' ? `job_id = $1` : kind === 'piece' ? `piece_id = $1 OR job_id IN (SELECT id FROM jobs WHERE piece_id = $1)`
        : `job_id IN (SELECT id FROM jobs WHERE source_id = $1 OR piece_id IN (SELECT id FROM pieces WHERE source_id = $1))`, [id]),
      logs: self.filter((j) => j.result && (j.result.error || j.result.log_tail)).map((j) => ({ at: j.at, text: fmtErr(j) })),
    };
  }
  return null;
}
