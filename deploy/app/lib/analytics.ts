import type { Scope } from './scope';
import { q } from './db';
import { cachedIntegrations, channelsByBrand, postiz, postizFor, postizConfigured, type Platform } from './postiz';
import { BRAND_IDS, type Brand } from './brands';
import { refPlatform, type PostRef } from './types';

// Analytics: pulls Postiz analytics into account_metrics (per day) and post_metrics (time series),
// and computes the Insights screen. Postiz: GET /analytics/{integration}?date=N and
// GET /analytics/post/{postId}?date=N -> [{label, data:[{total, date}], percentageChange}].
// Neither endpoint is rate-limited like create-post, but we stay gentle: every ANALYTICS_SYNC_MIN (360).

const METRIC: Record<string, string> = {
  followers: 'followers', subscribers: 'followers', 'followers count': 'followers', fans: 'followers',
  impressions: 'impressions', reach: 'reach', 'accounts reached': 'reach',
  views: 'views', 'video views': 'views', plays: 'views', 'total views': 'views',
  likes: 'likes', comments: 'comments', shares: 'shares', saves: 'saves', saved: 'saves', bookmarks: 'saves',
  'profile views': 'profile_views', 'profile visits': 'profile_views',
  'website clicks': 'link_clicks', 'link clicks': 'link_clicks',
  'watch time': 'watch_time_s', 'estimated minutes watched': 'watch_time_min',
  engagement: 'engagement', 'subscribers gained': 'followers_gained', 'followers gained': 'followers_gained',
};
export const metricName = (label: string) => METRIC[label.trim().toLowerCase()] || label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');

export async function collectAccountMetrics(days = 30): Promise<number> {
  const map = channelsByBrand(await cachedIntegrations());
  const channels = Object.values(map).flatMap((m) => Object.entries(m) as [Platform, { id: string; _ws?: string }][]);
  let n = 0;
  for (const [platform, integ] of channels) {
    try {
      const series = await postizFor(integ._ws).analytics(integ.id, days);
      for (const s of series) {
        const metric = metricName(s.label);
        for (const d of s.data || []) {
          const v = Number(d.total);
          if (!d.date || Number.isNaN(v)) continue;
          await q(
            `INSERT INTO account_metrics (platform, integration_id, metric, value, day) VALUES ($1,$2,$3,$4,$5)
             ON CONFLICT (platform, integration_id, metric, day) DO UPDATE SET value = EXCLUDED.value`,
            [platform, integ.id, metric, v, d.date.slice(0, 10)],
          );
          n++;
        }
      }
    } catch (e) {
      console.log('[analytics] account', platform, (e as Error).message);
    }
  }
  return n;
}

export async function collectPostMetrics(maxCalls = 60): Promise<number> {
  const rows = await q<{ id: string; postiz_post_ids: Record<string, PostRef> }>(
    `SELECT id, postiz_post_ids FROM pieces
     WHERE status IN ('posted','scheduled') AND postiz_post_ids IS NOT NULL
       AND coalesce(scheduled_at, updated_at) > now() - interval '60 days'
       AND coalesce(scheduled_at, updated_at) < now()
     ORDER BY scheduled_at DESC NULLS LAST LIMIT 200`,
  );
  let calls = 0;
  let n = 0;
  for (const r of rows) {
    for (const [key, ref] of Object.entries(r.postiz_post_ids)) {
      const platform = refPlatform(key, ref);
      if (calls >= maxCalls) return n;
      if (ref.state && ref.state !== 'PUBLISHED') continue;
      calls++;
      try {
        const series = await postizFor(ref.brand).postAnalytics(ref.postId, 30);
        for (const s of series) {
          const last = [...(s.data || [])].reverse().find((d) => !Number.isNaN(Number(d.total)));
          if (!last) continue;
          await q(
            `INSERT INTO post_metrics (piece_id, platform, postiz_post_id, metric, value) VALUES ($1,$2,$3,$4,$5)`,
            [r.id, platform, ref.postId, metricName(s.label), Number(last.total)],
          );
          n++;
        }
      } catch (e) {
        console.log('[analytics] post', ref.postId, (e as Error).message);
      }
    }
  }
  return n;
}

const g = globalThis as unknown as { __danAnalyticsAt?: number };
export async function maybeCollect(): Promise<void> {
  if (!postizConfigured() || process.env.ANALYTICS_ENABLED === 'false') return;
  const every = Number(process.env.ANALYTICS_SYNC_MIN || 360) * 60_000;
  if (g.__danAnalyticsAt && Date.now() - g.__danAnalyticsAt < every) return;
  g.__danAnalyticsAt = Date.now();
  const a = await collectAccountMetrics();
  const p = await collectPostMetrics();
  console.log(`[analytics] stored ${a} account points, ${p} post metrics`);
}

// ---------------------------------------------------------------- Insights (read side)

export interface Insights {
  days: number;
  followers: { platform: string; now: number; before: number | null }[];
  account: { metric: string; series: { day: string; value: number }[]; total: number; prev: number }[];
  posts: { totals: Record<string, number>; prev: Record<string, number>; byFormat: { format: string; posted: number; views: number; saves: number; shares: number }[] };
  top: { id: string; title: string; format: string; thumb_key: string | null; views: number; saves: number; shares: number; likes: number }[];
  output: { week: string; format: string; n: number }[];
  review: { approve: number; reject: number; fix: number; topReasons: { reason: string; n: number }[] };
  conversions: { event: string; n: number; value: number; prev: number }[];
  convByPlatform: { platform: string; event: string; n: number }[];
  funnel: { step: string; value: number }[];
  pipeline: Record<string, number>;
}

/** Postiz integration ids of the brands in scope; null = no filter (only for someone who sees every brand).
 *  Postiz down -> [] for a narrower scope: show no account numbers rather than another brand's. */
async function brandIntegrations(brand: Scope): Promise<string[] | null> {
  if (BRAND_IDS.every((b) => brand.includes(b))) return null;
  if (!postizConfigured()) return [];
  try {
    const by = channelsByBrand(await cachedIntegrations());
    return brand.flatMap((b) => Object.values(by[b] || {}).map((i) => i!.id));
  } catch {
    return [];
  }
}

export async function insights(days: number, brand: Scope): Promise<Insights> {
  const d = Math.min(365, Math.max(7, days));
  const ints = await brandIntegrations(brand);
  const followers = await q<{ platform: string; now: number; before: number | null }>(
    `WITH f AS (SELECT platform, day, sum(value)::float8 v FROM account_metrics WHERE metric='followers' AND ($2::text[] IS NULL OR integration_id = ANY($2)) GROUP BY platform, day)
     SELECT p.platform,
       (SELECT v FROM f WHERE f.platform=p.platform ORDER BY day DESC LIMIT 1) AS now,
       coalesce((SELECT v FROM f WHERE f.platform=p.platform AND day <= current_date - $1::int ORDER BY day DESC LIMIT 1),
                (SELECT v FROM f WHERE f.platform=p.platform AND day > current_date - $1::int ORDER BY day ASC LIMIT 1)) AS before
     FROM (SELECT DISTINCT platform FROM f) p ORDER BY 2 DESC NULLS LAST`,
    [d, ints],
  );
  const accRows = await q<{ metric: string; day: string; value: number }>(
    `SELECT metric, to_char(day,'YYYY-MM-DD') AS day, sum(value)::float8 AS value FROM account_metrics
     WHERE metric IN ('impressions','reach','views','profile_views','link_clicks') AND day > current_date - ($1::int * 2)
       AND ($2::text[] IS NULL OR integration_id = ANY($2))
     GROUP BY metric, day ORDER BY day`,
    [d, ints],
  );
  const cutoff = new Date(Date.now() - d * 86400_000).toISOString().slice(0, 10);
  const account = [...new Set(accRows.map((r) => r.metric))].map((metric) => {
    const all = accRows.filter((r) => r.metric === metric);
    const cur = all.filter((r) => r.day > cutoff);
    return { metric, series: cur.map(({ day, value }) => ({ day, value })), total: cur.reduce((a, b) => a + b.value, 0), prev: all.filter((r) => r.day <= cutoff).reduce((a, b) => a + b.value, 0) };
  });

  // latest value per (piece, platform, metric), pieces published in the window vs the window before
  const pm = await q<{ win: string; metric: string; v: number }>(
    `WITH latest AS (
       SELECT DISTINCT ON (m.piece_id, m.platform, m.metric) m.piece_id, m.metric, m.value FROM post_metrics m
       ORDER BY m.piece_id, m.platform, m.metric, m.captured_at DESC)
     SELECT CASE WHEN p.scheduled_at > now() - make_interval(days => $1) THEN 'cur' ELSE 'prev' END AS win, l.metric, sum(l.value)::float8 AS v
     FROM latest l JOIN pieces p ON p.id = l.piece_id
     WHERE p.scheduled_at > now() - make_interval(days => $1 * 2) AND (p.brand = ANY($2::text[]))
     GROUP BY 1, 2`,
    [d, brand],
  );
  const totals: Record<string, number> = {};
  const prev: Record<string, number> = {};
  for (const r of pm) (r.win === 'cur' ? totals : prev)[r.metric] = r.v;

  const byFormat = await q<{ format: string; posted: number; views: number; saves: number; shares: number }>(
    `WITH latest AS (
       SELECT DISTINCT ON (m.piece_id, m.platform, m.metric) m.piece_id, m.metric, m.value FROM post_metrics m
       ORDER BY m.piece_id, m.platform, m.metric, m.captured_at DESC)
     SELECT p.format, count(DISTINCT p.id)::int AS posted,
       coalesce(sum(l.value) FILTER (WHERE l.metric='views'),0)::float8 AS views,
       coalesce(sum(l.value) FILTER (WHERE l.metric='saves'),0)::float8 AS saves,
       coalesce(sum(l.value) FILTER (WHERE l.metric='shares'),0)::float8 AS shares
     FROM pieces p LEFT JOIN latest l ON l.piece_id = p.id
     WHERE p.status IN ('posted','scheduled') AND p.scheduled_at > now() - make_interval(days => $1) AND p.scheduled_at < now()
       AND (p.brand = ANY($2::text[]))
     GROUP BY p.format ORDER BY p.format`,
    [d, brand],
  );
  const top = await q<Insights['top'][number]>(
    `WITH latest AS (
       SELECT DISTINCT ON (m.piece_id, m.platform, m.metric) m.piece_id, m.metric, m.value FROM post_metrics m
       ORDER BY m.piece_id, m.platform, m.metric, m.captured_at DESC)
     SELECT p.id, coalesce(p.title, p.hook, 'Untitled') AS title, p.format, p.thumb_key,
       coalesce(sum(l.value) FILTER (WHERE l.metric='views'),0)::float8 AS views,
       coalesce(sum(l.value) FILTER (WHERE l.metric='saves'),0)::float8 AS saves,
       coalesce(sum(l.value) FILTER (WHERE l.metric='shares'),0)::float8 AS shares,
       coalesce(sum(l.value) FILTER (WHERE l.metric='likes'),0)::float8 AS likes
     FROM pieces p JOIN latest l ON l.piece_id = p.id
     WHERE p.scheduled_at > now() - make_interval(days => $1) AND (p.brand = ANY($2::text[]))
     GROUP BY p.id ORDER BY views DESC, saves DESC LIMIT 6`,
    [d, brand],
  );
  const output = await q<{ week: string; format: string; n: number }>(
    `SELECT to_char(date_trunc('week', scheduled_at),'YYYY-MM-DD') AS week, format, count(*)::int AS n FROM pieces
     WHERE status IN ('scheduled','posted') AND scheduled_at > now() - make_interval(days => greatest($1, 56))
       AND (brand = ANY($2::text[]))
     GROUP BY 1, 2 ORDER BY 1`,
    [d, brand],
  );
  const [rv] = await q<{ approve: number; reject: number; fix: number }>(
    `SELECT count(*) FILTER (WHERE kind='approve')::int AS approve, count(*) FILTER (WHERE kind='reject')::int AS reject,
            count(*) FILTER (WHERE kind='fix')::int AS fix
     FROM feedback f WHERE created_at > now() - make_interval(days => $1)
       AND (EXISTS (SELECT 1 FROM pieces p WHERE p.id = f.piece_id AND p.brand = ANY($2::text[])))`,
    [d, brand],
  );
  const topReasons = await q<{ reason: string; n: number }>(
    `SELECT split_part(note, ':', 1) AS reason, count(*)::int AS n FROM feedback
     WHERE kind='reject' AND created_at > now() - make_interval(days => $1)
       AND (EXISTS (SELECT 1 FROM pieces p WHERE p.id = feedback.piece_id AND p.brand = ANY($2::text[])))
     GROUP BY 1 ORDER BY 2 DESC LIMIT 5`,
    [d, brand],
  );
  const conversions = await q<{ event: string; n: number; value: number; prev: number }>(
    `SELECT e.event,
       count(c.id) FILTER (WHERE c.created_at > now() - make_interval(days => $1))::int AS n,
       coalesce(sum(c.value) FILTER (WHERE c.created_at > now() - make_interval(days => $1)),0)::float8 AS value,
       count(c.id) FILTER (WHERE c.created_at <= now() - make_interval(days => $1))::int AS prev
     FROM (VALUES ('click'),('install'),('trial'),('paid')) e(event)
     LEFT JOIN conversions c ON c.event = e.event AND c.created_at > now() - make_interval(days => $1 * 2)
       AND (EXISTS (SELECT 1 FROM pieces p WHERE p.id = c.piece_id AND p.brand = ANY($2::text[])))
     GROUP BY e.event`,
    [d, brand],
  );
  const convByPlatform = await q<{ platform: string; event: string; n: number }>(
    `SELECT coalesce(c.platform, utm->>'source', 'unknown') AS platform, event, count(*)::int AS n FROM conversions c
     WHERE created_at > now() - make_interval(days => $1)
       AND (EXISTS (SELECT 1 FROM pieces p WHERE p.id = c.piece_id AND p.brand = ANY($2::text[])))
     GROUP BY 1, 2 ORDER BY 3 DESC`,
    [d, brand],
  );
  const pipeline = Object.fromEntries(
    (await q<{ status: string; n: number }>(`SELECT status, count(*)::int AS n FROM pieces WHERE (brand = ANY($1::text[])) GROUP BY status`, [brand])).map((r) => [r.status, r.n]),
  );
  const ev = (e: string) => conversions.find((c) => c.event === e)?.n || 0;
  const acc = (m: string) => account.find((a) => a.metric === m)?.total || 0;
  const funnel = [
    { step: 'Views', value: totals.views || acc('views') || acc('impressions') },
    { step: 'Profile visits', value: acc('profile_views') },
    { step: 'Link clicks', value: acc('link_clicks') || ev('click') },
    { step: 'Installs', value: ev('install') },
    { step: 'Trials', value: ev('trial') },
    { step: 'Paid', value: ev('paid') },
  ];
  return {
    days: d, followers, account, posts: { totals, prev, byFormat }, top, output,
    review: { approve: rv.approve, reject: rv.reject, fix: rv.fix, topReasons }, conversions, convByPlatform, funnel, pipeline,
  };
}
