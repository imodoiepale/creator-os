import { q } from './db';
import type { Brand } from './brands';

// Read-only SQL for Factory -> Live (factory()) and Factory -> Reports (reports()).
// jobs.started_at/finished_at are read through to_jsonb(row) (older rows have none); meta and result through jsonb
// operators that never throw on odd values. Every number is per brand when ?brand= is set.

// ------------------------------------------------------------------ shared bits
/** Seconds a job ran: finished_at - started_at when the orchestrator wrote them, else updated_at - created_at. */
const JOB_SECS = `extract(epoch FROM coalesce((to_jsonb(j)->>'finished_at')::timestamptz, j.updated_at)
  - coalesce((to_jsonb(j)->>'started_at')::timestamptz, j.created_at))::float8`;
/** jobs j joined to its piece p and source s, so a job has a brand and a format. */
const JOB_FROM = `jobs j LEFT JOIN pieces p ON p.id = j.piece_id LEFT JOIN sources s ON s.id = coalesce(j.source_id, p.source_id)`;
const JOB_BRAND = `($1::text IS NULL OR coalesce(p.brand, s.brand) = $1)`;
/** A number from a jsonb text field, or null when it is missing or not numeric (never throws). */
const num = (expr: string) => `CASE WHEN (${expr}) ~ '^-?[0-9]+(\\.[0-9]+)?([eE][-+]?[0-9]+)?$' THEN (${expr})::float8 END`;
/** UGC creator: the piece's meta.creator, else the creator folder in the source title ("Creator / file.mp4"). */
const CREATOR = `coalesce(nullif(p.meta->>'creator',''), split_part(s.title,' / ',1))`;

// ------------------------------------------------------------------ Factory (Live)
export type StationId = 'inbox' | 'intake' | 'transcribe' | 'plan' | 'render' | 'qa' | 'copy' | 'ready' | 'scheduled' | 'posted';
export interface Station {
  id: StationId;
  count: number; // items at this station now
  running: number; // of which actively being worked on
  failed: number; // failed / stuck here in the last 7 days
  median_s: number | null; // median time an item spends here (last 30 days)
  last_s: number | null; // time the most recent finished item took
  last_at: string | null; // when that item finished
  note?: string; // extra fact for the card ("of 41 total", "today")
}
export interface Factory {
  stations: Station[];
  gpu_today_usd: number;
  claude_today_usd: number;
  at: string;
}

type JobAgg = { k: string; queued: number; running: number; failed: number; med: number | null; last_s: number | null; last_at: string | null };

export async function factory(brand: Brand | null): Promise<Factory> {
  // jobs per station: live counts, failures (7 d), median + last run time of finished jobs (30 d)
  const jobs = await q<JobAgg>(
    `WITH j AS (
       SELECT CASE WHEN j.kind IN ('plan','refix') THEN 'plan' WHEN j.kind IN ('render','tts') THEN 'render' ELSE j.kind END AS k,
              j.status, j.updated_at, ${JOB_SECS} AS secs, coalesce((to_jsonb(j)->>'finished_at')::timestamptz, j.updated_at) AS fin
       FROM ${JOB_FROM}
       WHERE j.kind IN ('transcribe','plan','refix','render','tts','qa') AND ${JOB_BRAND}
         AND (j.status IN ('queued','running') OR j.updated_at > now() - interval '30 days'))
     SELECT k,
            count(*) FILTER (WHERE status = 'queued')::int AS queued,
            count(*) FILTER (WHERE status = 'running')::int AS running,
            count(*) FILTER (WHERE status = 'failed' AND updated_at > now() - interval '7 days')::int AS failed,
            percentile_cont(0.5) WITHIN GROUP (ORDER BY secs) FILTER (WHERE status = 'done') AS med,
            (array_agg(secs ORDER BY fin DESC) FILTER (WHERE status = 'done'))[1] AS last_s,
            (max(fin) FILTER (WHERE status = 'done'))::text AS last_at
     FROM j GROUP BY k`,
    [brand],
  );
  // sources and pieces by status (the stations without a job row)
  const [c] = await q<{
    inbox: number; intake: number; pairing: number; ugc_run: number; ugc_failed: number;
    copy_wait: number; ready: number; approved: number; scheduled: number; posted: number; posted_7d: number;
    qa_failed: number; ugc_med: number | null; ugc_last: number | null; ugc_last_at: string | null;
    copy_med: number | null; ready_med: number | null; sched_med: number | null; last_ready_at: string | null; last_posted_at: string | null;
  }>(
    `WITH s AS (SELECT * FROM sources s WHERE ($1::text IS NULL OR s.brand = $1) AND coalesce(s.kind,'') <> 'studio'),
          p AS (SELECT * FROM pieces p WHERE ($1::text IS NULL OR p.brand = $1)),
          ugc AS (  -- one UGC refresh = queued (stage_times) -> ready (updated_at of a piece still 'ready')
            SELECT extract(epoch FROM p.updated_at - (p.stage_times->>'queued')::timestamptz)::float8 AS secs, p.updated_at
            FROM p WHERE p.recipe = 'ugc-refresh' AND p.status = 'ready' AND p.stage_times ? 'queued'
              AND p.updated_at > now() - interval '30 days')
     SELECT
       (SELECT count(*) FROM s WHERE s.status IN ('new','downloading'))::int AS inbox,
       (SELECT count(*) FROM s WHERE s.status = 'uploaded')::int AS intake,
       (SELECT count(*) FROM s WHERE s.status IN ('pairing','unmatched'))::int AS pairing,
       (SELECT count(*) FROM s WHERE s.track = 'ugc' AND s.status = 'rendering')::int AS ugc_run,
       (SELECT count(*) FROM s WHERE s.track = 'ugc' AND s.status = 'failed' AND s.updated_at > now() - interval '7 days')::int AS ugc_failed,
       (SELECT count(*) FROM p WHERE p.status = 'ready' AND p.meta->'copy' IS NULL)::int AS copy_wait,
       (SELECT count(*) FROM p WHERE p.status = 'ready')::int AS ready,
       (SELECT count(*) FROM p WHERE p.status = 'approved')::int AS approved,
       (SELECT count(*) FROM p WHERE p.status = 'scheduled')::int AS scheduled,
       (SELECT count(*) FROM p WHERE p.status = 'posted')::int AS posted,
       (SELECT count(*) FROM p WHERE p.status = 'posted' AND p.updated_at > now() - interval '7 days')::int AS posted_7d,
       (SELECT count(*) FROM p WHERE p.status = 'qa_failed' AND p.updated_at > now() - interval '7 days')::int AS qa_failed,
       (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY secs) FROM ugc) AS ugc_med,
       (SELECT secs FROM ugc ORDER BY updated_at DESC LIMIT 1) AS ugc_last,
       (SELECT max(updated_at)::text FROM ugc) AS ugc_last_at,
       (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY v) FROM (
          SELECT ${num(`p.meta#>>'{copy,opus,ms}'`)} / 1000 AS v FROM p UNION ALL
          SELECT ${num(`p.meta#>>'{copy,free,ms}'`)} / 1000 FROM p) x WHERE v IS NOT NULL) AS copy_med,
       (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM (p.stage_times->>'ready')::timestamptz - p.created_at)::float8)
          FROM p WHERE p.stage_times ? 'ready' AND p.created_at > now() - interval '30 days') AS ready_med,
       (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM p.scheduled_at - p.updated_at)::float8)
          FROM p WHERE p.status = 'scheduled' AND p.scheduled_at > p.updated_at) AS sched_med,
       (SELECT max(coalesce((p.stage_times->>'ready')::timestamptz, p.updated_at))::text FROM p WHERE p.status = 'ready') AS last_ready_at,
       (SELECT max(p.updated_at)::text FROM p WHERE p.status = 'posted') AS last_posted_at`,
    [brand],
  );
  const [cost] = await q<{ gpu: number; claude: number }>(
    `SELECT coalesce(sum(${num(`j.result->>'cost_usd'`)}) FILTER (WHERE j.kind IN ('transcribe','render','qa','tts')), 0)::float8 AS gpu,
            coalesce(sum(${num(`j.result->>'cost_usd'`)}) FILTER (WHERE j.kind IN ('plan','refix')), 0)::float8 AS claude
     FROM ${JOB_FROM} WHERE j.updated_at >= date_trunc('day', now()) AND ${JOB_BRAND}`,
    [brand],
  );

  const r = (v: number | null | undefined) => (v == null || !Number.isFinite(Number(v)) ? null : Math.round(Number(v)));
  const fromJobs = (id: StationId, k: string, note?: string): Station => {
    const a = jobs.find((x) => x.k === k);
    return {
      id, count: (a?.queued || 0) + (a?.running || 0), running: a?.running || 0, failed: a?.failed || 0,
      median_s: r(a?.med), last_s: r(a?.last_s), last_at: a?.last_at || null, note,
    };
  };
  const empty = { running: 0, failed: 0, median_s: null, last_s: null, last_at: null };
  const stations: Station[] = [
    { id: 'inbox', ...empty, count: c.inbox },
    { id: 'intake', ...empty, count: c.intake + c.pairing + c.ugc_run, running: c.ugc_run, failed: c.ugc_failed,
      median_s: r(c.ugc_med), last_s: r(c.ugc_last), last_at: c.ugc_last_at, note: c.pairing ? `${c.pairing} waiting for a pair` : undefined },
    fromJobs('transcribe', 'transcribe'),
    fromJobs('plan', 'plan'),
    fromJobs('render', 'render'),
    (() => { const s = fromJobs('qa', 'qa'); return { ...s, failed: s.failed + c.qa_failed }; })(), // + pieces that failed QA (7 d)
    { id: 'copy', ...empty, count: c.copy_wait, median_s: r(c.copy_med), note: c.copy_wait ? 'ready pieces without written copy' : undefined },
    { id: 'ready', ...empty, count: c.ready, median_s: r(c.ready_med), last_at: c.last_ready_at, note: 'waiting for your swipe' },
    { id: 'scheduled', ...empty, count: c.approved + c.scheduled, running: c.approved, median_s: r(c.sched_med),
      note: c.approved ? `${c.approved} approved, sending to Postiz` : undefined },
    { id: 'posted', ...empty, count: c.posted, last_at: c.last_posted_at, note: `${c.posted_7d} this week` },
  ];
  return {
    stations,
    gpu_today_usd: Math.round(cost.gpu * 100) / 100,
    claude_today_usd: Math.round(cost.claude * 100) / 100,
    at: new Date().toISOString(),
  };
}

// ------------------------------------------------------------------ Reports
export interface TimingRow { kind: string; format: string; runs: number; failed: number; median_s: number | null; p90_s: number | null; gpu_s: number | null; usd_per_job: number | null; usd_total: number }
export interface BrandStatusRow { brand: string; status: string; n: number }
export interface WeekRow { week: string; brand: string; made: number; posted: number }
export interface UgcRow {
  brand: string; creator: string; received: number; processing: number; ready: number; approved: number; scheduled: number;
  posted: number; failed: number; rejected: number; repurposed: number; used: string[]; last_at: string;
}
export interface WriterRow { writer: string; pieces: number; ok: number; failed: number; limit_hits: number; median_ms: number | null; title_picks: number; caption_picks: number }
export interface Reports {
  days: number;
  timings: TimingRow[];
  spend: { gpu_usd: number; claude_usd: number; jobs: number };
  by_brand: BrandStatusRow[];
  weekly: WeekRow[];
  ugc: UgcRow[];
  writers: { rows: WriterRow[]; with_copy: number; picked: number };
  at: string;
}

export async function reports(brand: Brand | null, days = 30): Promise<Reports> {
  const timings = await q<TimingRow>(
    `SELECT j.kind, coalesce(p.format, j.payload->>'format', '') AS format,
            count(*) FILTER (WHERE j.status = 'done')::int AS runs,
            count(*) FILTER (WHERE j.status = 'failed')::int AS failed,
            round(percentile_cont(0.5) WITHIN GROUP (ORDER BY ${JOB_SECS}) FILTER (WHERE j.status = 'done'))::float8 AS median_s,
            round(percentile_cont(0.9) WITHIN GROUP (ORDER BY ${JOB_SECS}) FILTER (WHERE j.status = 'done'))::float8 AS p90_s,
            round(avg(${num(`j.result->>'seconds'`)}) FILTER (WHERE j.status = 'done'))::float8 AS gpu_s,
            round(avg(${num(`j.result->>'cost_usd'`)})::numeric, 4)::float8 AS usd_per_job,
            round(coalesce(sum(${num(`j.result->>'cost_usd'`)}), 0)::numeric, 2)::float8 AS usd_total
     FROM ${JOB_FROM}
     WHERE j.status IN ('done','failed') AND j.kind <> 'publish' AND j.updated_at > now() - make_interval(days => $2) AND ${JOB_BRAND}
     GROUP BY 1, 2
     ORDER BY array_position(ARRAY['transcribe','plan','render','tts','qa','refix'], j.kind), 2`,
    [brand, days],
  );
  const gpuKinds = new Set(['transcribe', 'render', 'qa', 'tts']);
  const spend = timings.reduce(
    (a, t) => {
      if (gpuKinds.has(t.kind)) a.gpu_usd += t.usd_total; else a.claude_usd += t.usd_total;
      a.jobs += t.runs + t.failed;
      return a;
    },
    { gpu_usd: 0, claude_usd: 0, jobs: 0 },
  );
  spend.gpu_usd = Math.round(spend.gpu_usd * 100) / 100;
  spend.claude_usd = Math.round(spend.claude_usd * 100) / 100;

  const by_brand = await q<BrandStatusRow>(
    `SELECT brand, status, count(*)::int AS n FROM pieces WHERE ($1::text IS NULL OR brand = $1) GROUP BY 1, 2 ORDER BY 1, 2`,
    [brand],
  );
  // weekly output (last 8 weeks): pieces that reached ready, and pieces posted (by their post time)
  const weekly = await q<WeekRow>(
    `WITH w AS (SELECT generate_series(date_trunc('week', now()) - interval '7 weeks', date_trunc('week', now()), interval '1 week') AS week),
          p AS (SELECT * FROM pieces WHERE ($1::text IS NULL OR brand = $1)),
          made AS (SELECT brand, date_trunc('week', coalesce((stage_times->>'ready')::timestamptz, created_at)) AS week, count(*)::int AS n
                   FROM p WHERE status IN ('ready','approved','scheduled','posted') GROUP BY 1, 2),
          posted AS (SELECT brand, date_trunc('week', coalesce(scheduled_at, updated_at)) AS week, count(*)::int AS n
                     FROM p WHERE status = 'posted' GROUP BY 1, 2),
          b AS (SELECT DISTINCT brand FROM p)
     SELECT to_char(w.week, 'YYYY-MM-DD') AS week, b.brand, coalesce(made.n, 0) AS made, coalesce(posted.n, 0) AS posted
     FROM w CROSS JOIN b
     LEFT JOIN made ON made.week = w.week AND made.brand = b.brand
     LEFT JOIN posted ON posted.week = w.week AND posted.brand = b.brand
     ORDER BY w.week, b.brand`,
    [brand],
  );
  // UGC tracker: one row per creator (sources.track = 'ugc')
  const ugc = await q<UgcRow>(
    `SELECT s.brand, ${CREATOR} AS creator,
            count(DISTINCT s.id)::int AS received,
            count(*) FILTER (WHERE p.id IS NULL OR p.status IN ('planned','rendering'))::int AS processing,
            count(*) FILTER (WHERE p.status = 'ready')::int AS ready,
            count(*) FILTER (WHERE p.status = 'approved')::int AS approved,
            count(*) FILTER (WHERE p.status = 'scheduled')::int AS scheduled,
            count(*) FILTER (WHERE p.status = 'posted')::int AS posted,
            count(*) FILTER (WHERE p.status = 'qa_failed' OR s.status = 'failed')::int AS failed,
            count(*) FILTER (WHERE p.status = 'rejected')::int AS rejected,
            count(*) FILTER (WHERE CASE WHEN jsonb_typeof(p.meta->'repurposed') = 'array' THEN jsonb_array_length(p.meta->'repurposed') ELSE 0 END > 0)::int AS repurposed,
            coalesce((array_agg(DISTINCT coalesce(nullif(p.meta->>'creator_file',''), s.title))
              FILTER (WHERE p.status IN ('approved','scheduled','posted')))[1:60], '{}') AS used,
            max(greatest(s.updated_at, coalesce(p.updated_at, s.updated_at)))::text AS last_at
     FROM sources s LEFT JOIN pieces p ON p.source_id = s.id
     WHERE s.track = 'ugc' AND ($1::text IS NULL OR s.brand = $1)
     GROUP BY 1, 2
     ORDER BY count(DISTINCT s.id) DESC, 2`,
    [brand],
  );
  // writer comparison: pieces.meta.copy = {opus:{titles,captions,ms,ok,error?}, free:{...}, picked:{title:{writer,i}, caption:{writer,i}}}
  const writers = await q<WriterRow>(
    `WITH c AS (SELECT p.meta->'copy' AS c FROM pieces p WHERE p.meta ? 'copy' AND ($1::text IS NULL OR p.brand = $1)),
          w AS (SELECT x.writer, c.c FROM c CROSS JOIN (VALUES ('opus'), ('free')) AS x(writer))
     SELECT writer,
            count(*) FILTER (WHERE c ? writer)::int AS pieces,
            count(*) FILTER (WHERE c->writer->>'ok' = 'true')::int AS ok,
            count(*) FILTER (WHERE c ? writer AND coalesce(c->writer->>'ok','') <> 'true')::int AS failed,
            count(*) FILTER (WHERE c->writer->>'limited' = 'true' OR (c->writer->>'error') ILIKE '%limit%')::int AS limit_hits,
            round(percentile_cont(0.5) WITHIN GROUP (ORDER BY ${num(`c->writer->>'ms'`)}))::float8 AS median_ms,
            count(*) FILTER (WHERE c#>>'{picked,title,writer}' = writer)::int AS title_picks,
            count(*) FILTER (WHERE c#>>'{picked,caption,writer}' = writer)::int AS caption_picks
     FROM w GROUP BY writer ORDER BY writer = 'free', writer`,
    [brand],
  );
  const [wc] = await q<{ with_copy: number; picked: number }>(
    `SELECT count(*)::int AS with_copy, count(*) FILTER (WHERE p.meta->'copy' ? 'picked')::int AS picked
     FROM pieces p WHERE p.meta ? 'copy' AND ($1::text IS NULL OR p.brand = $1)`,
    [brand],
  );
  return { days, timings, spend, by_brand, weekly, ugc, writers: { rows: writers, ...wc }, at: new Date().toISOString() };
}
