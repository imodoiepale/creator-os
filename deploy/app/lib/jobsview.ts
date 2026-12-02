import type { Scope } from './scope';
import { q } from './db';
import type { Brand } from './brands';

// The "Generating" view: every source the autopilot is working on (or finished in the last 24 h), each piece's
// stage, time spent, ETA / ready-at, and today's GPU spend.
//
// Stage timestamps and ETAs come from lane C (orchestrator) when it writes them:
//   jobs.started_at / finished_at, sources|pieces.stage_times jsonb {"<stage>": ts}, sources|pieces.eta_at
// They are read through to_jsonb(row), so this works before those columns exist; then times come from the
// jobs rows and ETAs are estimated from recent job durations (marked eta_kind 'estimate').

export type Stage = 'queued' | 'transcribing' | 'planning' | 'rendering' | 'qa' | 'ready' | 'qa_failed' | 'refix' | 'failed';
export interface JobPiece {
  id: string; format: string; title: string; status: string; stage: Stage; recipe: string;
  started_at: string; stage_since: string | null; eta_at: string | null; ready_at: string | null; attempts: number;
}
export interface JobSource {
  id: string; title: string; brand: Brand; kind: string | null; status: string; stage: Stage; error: string | null;
  created_at: string; spent_s: number; stage_since: string | null; eta_at: string | null; eta_kind: 'lane-c' | 'estimate' | null;
  ready_at: string | null; total: number; counts: Partial<Record<Stage, number>>; pieces: JobPiece[];
}
export interface JobsView {
  sources: JobSource[];
  totals: { generating: number; ready: number; by_brand: Record<string, { sources: number; generating: number; ready: number }> };
  gpu: { today_usd: number; budget_usd: number | null; jobs_today: number; running: number; queued: number; day_start: string };
  medians_s: { transcribe: number; plan: number; render: number };
  at: string;
}

type Json = Record<string, string | undefined> | null;
type SrcRow = { id: string; title: string; brand: Brand; kind: string | null; status: string; error: string | null; created_at: string; updated_at: string; stage_times: Json; eta_at: string | null; job: JobRef | null };
type JobRef = { kind: string; status: string; created_at: string; updated_at: string; started_at: string | null; finished_at: string | null };
type PieceRow = { id: string; source_id: string; format: string; title: string | null; hook: string | null; status: string; recipe: string; created_at: string; updated_at: string; attempts: number; stage_times: Json; eta_at: string | null; job: JobRef | null };

const WORKERS = () => Math.max(1, Number(process.env.RUNPOD_MAX_WORKERS || 10));
const DEFAULTS = { transcribe: 240, plan: 360, render: 420 };

/** Start of "today" for the GPU budget (RUNPOD_BUDGET_TZ, default UTC). */
function dayStart(): Date {
  const tz = 'UTC'; // lane C's budget day
  const now = new Date();
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .formatToParts(now).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]));
  const sinceMidnight = ((p.hour % 24) * 3600 + p.minute * 60 + p.second) * 1000;
  return new Date(Math.floor((now.getTime() - sinceMidnight) / 1000) * 1000);
}

const JOB_JSON = (alias: string) => `json_build_object('kind', ${alias}.kind, 'status', ${alias}.status, 'created_at', ${alias}.created_at,
  'updated_at', ${alias}.updated_at, 'started_at', to_jsonb(${alias})->>'started_at', 'finished_at', to_jsonb(${alias})->>'finished_at')`;

async function medians(): Promise<JobsView['medians_s']> {
  // running time of finished jobs over the last 7 days (started_at when lane C writes it, else created_at)
  const rows = await q<{ kind: string; med: number | null }>(
    `SELECT kind, percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM
        coalesce((to_jsonb(j)->>'finished_at')::timestamptz, j.updated_at) - coalesce((to_jsonb(j)->>'started_at')::timestamptz, j.created_at)))::float8 AS med
     FROM jobs j WHERE j.status = 'done' AND j.kind IN ('transcribe','plan','render','refix') AND j.updated_at > now() - interval '7 days'
     GROUP BY kind`,
  );
  const get = (k: string, d: number) => {
    const v = rows.find((r) => r.kind === k)?.med;
    return v && v > 5 && v < 6 * 3600 ? Math.round(v) : d;
  };
  return { transcribe: get('transcribe', DEFAULTS.transcribe), plan: get('plan', DEFAULTS.plan), render: get('render', get('refix', DEFAULTS.render)) };
}

function pieceStage(p: PieceRow): Stage {
  if (['ready', 'approved', 'scheduled', 'posted'].includes(p.status)) return 'ready';
  if (p.status === 'qa_failed') return 'qa_failed';
  if (p.status === 'fix_requested') return 'refix';
  const j = p.job;
  if (j && j.status === 'running') return j.kind === 'qa' ? 'qa' : 'rendering';
  if (j && j.status === 'failed') return 'failed';
  if (p.status === 'rendering') return 'rendering';
  if (p.format === '4x5') return 'rendering'; // carousels: the app renders them within seconds
  return 'queued';
}
function sourceStage(s: SrcRow, pieces: JobPiece[]): Stage {
  if (s.status === 'failed') return 'failed';
  if (['new', 'uploaded', 'downloading', 'pairing', 'unmatched'].includes(s.status)) return 'queued';
  if (s.status === 'transcribing') return 'transcribing';
  if (s.status === 'planning') return 'planning';
  const open = pieces.filter((p) => !['ready', 'qa_failed'].includes(p.stage));
  if (!open.length && pieces.length) return pieces.some((p) => p.stage === 'qa_failed') ? 'qa_failed' : 'ready';
  if (open.length && open.every((p) => p.stage === 'qa')) return 'qa';
  if (open.some((p) => p.stage === 'rendering' || p.stage === 'qa' || p.stage === 'refix')) return 'rendering';
  return s.status === 'done' && !open.length ? 'ready' : 'rendering';
}

export async function jobsView(brand: Scope): Promise<JobsView> {
  const med = await medians();
  const srcs = await q<SrcRow>(
    `SELECT s.id, s.title, coalesce(s.brand,'dan') AS brand, s.kind, s.status, s.error, s.created_at, s.updated_at,
            to_jsonb(s)->'stage_times' AS stage_times, to_jsonb(s)->>'eta_at' AS eta_at,
            (SELECT ${JOB_JSON('j')} FROM jobs j WHERE j.source_id = s.id AND j.piece_id IS NULL AND j.kind IN ('transcribe','plan')
              ORDER BY j.created_at DESC LIMIT 1) AS job
     FROM sources s
     WHERE coalesce(s.kind,'') <> 'studio' AND s.status <> 'paired' AND (s.brand = ANY($1::text[]))
       AND (s.status NOT IN ('done','failed') OR s.updated_at > now() - interval '24 hours'
            OR EXISTS (SELECT 1 FROM pieces p WHERE p.source_id = s.id AND p.status IN ('planned','rendering','fix_requested'))
            OR EXISTS (SELECT 1 FROM pieces p WHERE p.source_id = s.id AND p.updated_at > now() - interval '24 hours' AND p.status IN ('ready','qa_failed')))
     ORDER BY (s.status IN ('done','failed')), s.created_at DESC LIMIT 40`,
    [brand],
  );
  const ids = srcs.map((s) => s.id);
  const prow = ids.length ? await q<PieceRow>(
    `SELECT p.id, p.source_id, p.format, p.title, p.hook, p.status, p.recipe, p.created_at, p.updated_at, p.attempts,
            to_jsonb(p)->'stage_times' AS stage_times, to_jsonb(p)->>'eta_at' AS eta_at,
            (SELECT ${JOB_JSON('j')} FROM jobs j WHERE j.piece_id = p.id AND j.kind IN ('render','qa','refix')
              ORDER BY j.created_at DESC LIMIT 1) AS job
     FROM pieces p WHERE p.source_id = ANY($1::uuid[]) AND p.status <> 'rejected'
     ORDER BY p.created_at`,
    [ids],
  ) : [];
  // queue position of every queued render job (RunPod runs WORKERS at a time, oldest first)
  const queue = await q<{ piece_id: string; pos: number }>(
    `SELECT piece_id, (row_number() OVER (ORDER BY created_at) - 1)::int AS pos FROM jobs
     WHERE kind IN ('render','refix') AND status = 'queued' AND piece_id IS NOT NULL`,
  );
  const qpos = new Map(queue.map((r) => [r.piece_id, r.pos]));
  const [{ running }] = await q<{ running: number }>(`SELECT count(*)::int AS running FROM jobs WHERE kind IN ('render','refix','qa') AND status='running'`);
  const now = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString();
  const t = (s: string | null | undefined) => (s ? new Date(s).getTime() : NaN);

  const out: JobSource[] = srcs.map((s) => {
    const pieces: JobPiece[] = prow.filter((p) => p.source_id === s.id).map((p) => {
      const stage = pieceStage(p);
      const sa = p.stage_times || {};
      const since = sa[stage] || (stage === 'rendering' || stage === 'qa' ? p.job?.started_at || (p.job?.status === 'running' ? p.job.updated_at : null) : null)
        || (stage === 'queued' ? p.job?.created_at || p.created_at : null) || (stage === 'ready' ? sa.ready || p.updated_at : null);
      let eta: string | null = null;
      if (stage !== 'ready' && stage !== 'qa_failed' && stage !== 'failed') {
        if (p.eta_at) eta = p.eta_at;
        else if (stage === 'rendering' || stage === 'qa' || stage === 'refix') eta = iso(Math.max(now + 30_000, (t(since) || now) + med.render * 1000));
        else { const pos = qpos.get(p.id) ?? 0; eta = iso(now + (Math.floor(pos / WORKERS()) + 1) * med.render * 1000); }
      }
      return {
        id: p.id, format: p.format, title: (p.title || p.hook || 'Untitled').replace(/\*/g, ''), status: p.status, stage, recipe: p.recipe,
        started_at: p.created_at, stage_since: since, eta_at: eta, attempts: p.attempts,
        ready_at: stage === 'ready' ? (sa.ready || p.updated_at) : null,
      };
    });
    const stage = sourceStage(s, pieces);
    const sa = s.stage_times || {};
    const counts: JobSource['counts'] = {};
    for (const p of pieces) counts[p.stage] = (counts[p.stage] || 0) + 1;
    let eta: string | null = s.eta_at || null;
    let kind: JobSource['eta_kind'] = eta ? 'lane-c' : null;
    if (!eta && !['ready', 'failed', 'qa_failed'].includes(stage)) {
      kind = 'estimate';
      const wave = (n: number) => Math.max(1, Math.ceil(n / WORKERS())) * med.render;
      const expected = pieces.length || 25; // the planner writes 20-30 pieces per source
      if (stage === 'queued') eta = iso(now + (med.transcribe + med.plan + wave(expected)) * 1000);
      else if (stage === 'transcribing') eta = iso(Math.max(now, (t(sa.transcribing || s.job?.started_at || s.updated_at) || now) + med.transcribe * 1000) + (med.plan + wave(expected)) * 1000);
      else if (stage === 'planning') eta = iso(Math.max(now, (t(sa.planning || s.job?.started_at || s.updated_at) || now) + med.plan * 1000) + wave(expected) * 1000);
      else eta = pieces.map((p) => p.eta_at).filter(Boolean).sort().pop() || null;
    }
    const readyTimes = pieces.map((p) => p.ready_at).filter(Boolean).sort() as string[];
    const done = ['ready', 'qa_failed', 'failed'].includes(stage);
    const ready_at = done ? sa.done || readyTimes[readyTimes.length - 1] || s.updated_at : null;
    const end = done ? t(ready_at) : now;
    return {
      id: s.id, title: s.title, brand: s.brand, kind: s.kind, status: s.status, stage, error: s.error,
      created_at: s.created_at, spent_s: Math.max(0, Math.round((end - t(s.created_at)) / 1000)),
      stage_since: sa[stage] || (stage === 'transcribing' || stage === 'planning' ? s.job?.started_at || s.job?.updated_at || s.updated_at : null),
      eta_at: done ? null : eta, eta_kind: done ? null : kind, ready_at, total: pieces.length, counts, pieces,
    };
  });

  const ds = dayStart();
  const [g] = await q<{ usd: number; n: number }>(
    `SELECT coalesce(sum((result->>'cost_usd')::numeric),0)::float8 AS usd, count(*) FILTER (WHERE result ? 'cost_usd')::int AS n
     FROM jobs WHERE kind IN ('transcribe','render','qa','tts') AND updated_at >= date_trunc('day', now())`, // lane C's budget query (UTC day)
  );
  const by: JobsView['totals']['by_brand'] = {};
  let generating = 0, ready = 0;
  for (const s of out) {
    const b = (by[s.brand] ||= { sources: 0, generating: 0, ready: 0 });
    b.sources++;
    const gen = s.pieces.filter((p) => !['ready', 'qa_failed', 'failed'].includes(p.stage)).length;
    b.generating += gen; generating += gen;
    const r = s.counts.ready || 0; b.ready += r; ready += r;
  }
  const budget = Number(process.env.RUNPOD_DAILY_BUDGET_USD);
  return {
    sources: out,
    totals: { generating, ready, by_brand: by },
    gpu: { today_usd: Math.round(g.usd * 100) / 100, budget_usd: Number.isFinite(budget) && budget > 0 ? budget : null, jobs_today: g.n, running, queued: queue.length, day_start: ds.toISOString() },
    medians_s: med,
    at: new Date().toISOString(),
  };
}
