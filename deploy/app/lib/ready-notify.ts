import { brandName } from './brands';
import { q } from './db';
import { alertReady } from './push';
import { notify } from './notify';
import { BRAND_IDS, BRANDS, DEFAULT_BRAND, type Brand } from './brands';

// Watches for pieces that became ready (GPU renders, app-rendered carousels) and alerts once per batch:
//  - a source whose last open piece just finished -> "Batch ready: <source> · N to review"
//  - otherwise new ready pieces are grouped per source and sent when 5 have piled up or the oldest waited 10 min.
// Pieces already ready when the app starts count as seen (no flood after a restart).

const g = globalThis as unknown as { __danReady?: { seen: Set<string>; pending: Map<string, { ids: string[]; since: number }>; boot: boolean } };
const st = () => (g.__danReady ||= { seen: new Set(), pending: new Map(), boot: false });
const FLUSH_N = Number(process.env.NOTIFY_READY_BATCH || 5);
const FLUSH_MS = Number(process.env.NOTIFY_READY_WAIT_MIN || 10) * 60_000;

export async function checkReady(): Promise<void> {
  if (process.env.NOTIFY_READY === 'off') return;
  const s = st();
  const rows = await q<{ id: string; source_id: string }>(
    `SELECT id, source_id FROM pieces WHERE status = 'ready' AND updated_at > now() - interval '3 days'`,
  );
  if (!s.boot) { rows.forEach((r) => s.seen.add(r.id)); s.boot = true; return; }
  for (const r of rows) {
    if (s.seen.has(r.id)) continue;
    s.seen.add(r.id);
    const p = s.pending.get(r.source_id) || { ids: [], since: Date.now() };
    p.ids.push(r.id);
    s.pending.set(r.source_id, p);
  }
  if (s.seen.size > 20_000) s.seen = new Set(rows.map((r) => r.id));
  for (const [src, p] of s.pending) {
    const [info] = await q<{ title: string; brand: Brand; kind: string | null; open: number; ready: number; status: string }>(
      `SELECT s.title, coalesce(s.brand,'dan') AS brand, s.kind, s.status,
              count(p.id) FILTER (WHERE p.status IN ('planned','rendering','fix_requested'))::int AS open,
              count(p.id) FILTER (WHERE p.status = 'ready')::int AS ready
       FROM sources s LEFT JOIN pieces p ON p.source_id = s.id WHERE s.id = $1 GROUP BY s.id`,
      [src],
    );
    if (!info) { s.pending.delete(src); continue; }
    const batchDone = info.open === 0 && !['new', 'uploaded', 'downloading', 'transcribing', 'planning'].includes(info.status);
    if (!batchDone && p.ids.length < FLUSH_N && Date.now() - p.since < FLUSH_MS) continue;
    s.pending.delete(src);
    const n = p.ids.length;
    const title = batchDone ? `Batch ready · ${info.ready} to review` : `${n} new piece${n === 1 ? '' : 's'} ready`;
    const body = batchDone
      ? `${info.title}${info.brand === DEFAULT_BRAND ? '' : ` (${BRANDS[info.brand]?.name || info.brand})`}: everything rendered. Swipe through them now.`
      : `${info.title}${info.brand === DEFAULT_BRAND ? '' : ` (${BRANDS[info.brand]?.name || info.brand})`}: ${info.open} still rendering.`;
    const key = `ready:${src}:${batchDone ? 'batch' : p.ids[0]}`;
    const r = await alertReady({ title, body, url: p.ids.length === 1 ? `/home?piece=${p.ids[0]}` : '/home?tab=home', tag: `ready-${src}` }, info.brand, key);
    // WhatsApp: every new piece with its own deep link (unless the push path above already sent WhatsApp)
    let wa = r.whatsapp;
    if (!wa && process.env.NOTIFY_READY_WA !== 'off') {
      const list = await pieceLines(batchDone
        ? `p.source_id = $1 AND p.status = 'ready'`
        : `p.id = ANY($1::uuid[])`, [batchDone ? src : p.ids]);
      wa = await notify(`✅ ${title}
${body}

${list}`, { dedupeKey: `${key}:wa`, brand: info.brand });
    }
    console.log(`[ready] ${title} (${info.title}) -> push ${r.push}${wa ? ', whatsapp' : ''}`);
  }
}

const FMT: Record<string, string> = { '9x16': 'Short', '16x9': 'Long-form', '4x5': 'Carousel' };
const base = () => (process.env.APP_PUBLIC_URL || 'https://engine.depthme.app').replace(/\/+$/, '');
const dur = (s: number | null) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '');
/** "• Title · Short · 0:42
  https://.../home?piece=<id>" per piece (max 25, then "+N more"). */
async function pieceLines(where: string, args: unknown[], max = 25): Promise<string> {
  const rows = await q<{ id: string; title: string | null; hook: string | null; format: string; duration_s: number | null; n: number | null; scheduled_at: string | null }>(
    `SELECT p.id, p.title, coalesce(nullif(p.hook,''), split_part(p.caption, E'\\n', 1)) AS hook, p.format, p.duration_s,
            jsonb_array_length(coalesce(p.slides->'slides','[]'::jsonb))::int AS n, p.scheduled_at
     FROM pieces p WHERE ${where} ORDER BY p.scheduled_at NULLS LAST, p.updated_at DESC`, args);
  const out = rows.slice(0, max).map((x) => {
    const what = x.format === '4x5' ? `Carousel · ${x.n || 0} slides` : `${FMT[x.format] || x.format}${x.duration_s ? ` · ${dur(x.duration_s)}` : ''}`;
    const when = x.scheduled_at ? ` · ${new Date(x.scheduled_at).toLocaleString('en-US', { timeZone: process.env.SLOT_TZ_DEFAULT || 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : '';
    // the topic: the piece's hook (or its caption's first line) when it says more than the title
    const about = (x.hook || '').replace(/\*/g, '').trim();
    const topic = about && about.toLowerCase() !== (x.title || '').toLowerCase() ? `\n  ↳ ${about.slice(0, 120)}` : '';
    return `• ${(x.title || 'Untitled').slice(0, 80)} · ${what}${when}${topic}
  ${base()}/home?piece=${x.id}`;
  });
  if (rows.length > max) out.push(`+${rows.length - max} more: ${base()}/home`);
  return out.join('\n') || '(none)';
}

const gd = globalThis as unknown as { __danDaily?: string };
/** Once a day (DAILY_SUMMARY_HOUR, default 8, in SLOT_TZ_DEFAULT): what is waiting, scheduled and posted, with links. */
export async function dailySummary(now = new Date()): Promise<boolean> {
  const hour = Number(process.env.DAILY_SUMMARY_HOUR ?? 8);
  if (process.env.DAILY_SUMMARY === 'off' || !(hour >= 0)) return false;
  const tz = process.env.SLOT_TZ_DEFAULT || 'America/New_York';
  const [d, h] = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
    .format(now).split(', ');
  if (Number(h) < hour || gd.__danDaily === d) return false;
  gd.__danDaily = d;
  // one summary per brand, into that brand's own group
  let any = false;
  for (const brand of BRAND_IDS) {
    const [c] = await q<{ waiting: number; scheduled: number; posted: number; editor: number }>(
      `SELECT count(*) FILTER (WHERE status='ready')::int AS waiting,
              count(*) FILTER (WHERE status IN ('approved','scheduled'))::int AS scheduled,
              count(*) FILTER (WHERE status='posted' AND updated_at > now() - interval '24 hours')::int AS posted,
              count(*) FILTER (WHERE status='rejected' AND editor_state='pending')::int AS editor
       FROM pieces WHERE brand = $1`, [brand]);
    if (!c.waiting && !c.scheduled && !c.posted && !c.editor) continue;
    const b = `p.brand = $1 AND `;
    const text = [
      `☀️ ${BRANDS[brand].name} daily summary (${d})`,
      `${c.waiting} waiting for review · ${c.editor} with the editor · ${c.scheduled} scheduled · ${c.posted} posted in the last 24 h`,
      '', `*Waiting for review*`, await pieceLines(`${b}p.status = 'ready'`, [brand], 15),
      ...(c.editor ? ['', `*With the editor*`, await pieceLines(`${b}p.status = 'rejected' AND p.editor_state = 'pending'`, [brand], 10)] : []),
      '', `*Scheduled*`, await pieceLines(`${b}p.status IN ('approved','scheduled')`, [brand], 10),
      '', `*Posted (24 h)*`, await pieceLines(`${b}p.status = 'posted' AND p.updated_at > now() - interval '24 hours'`, [brand], 10),
      '', `Open the app: ${base()}/home`,
    ].join('\n');
    any = (await notify(text, { dedupeKey: `daily:${d}`, dedupeMin: 20 * 60, brand })) || any;
  }
  return any;

}
