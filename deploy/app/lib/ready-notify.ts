import { brandName } from './brands';
import { q } from './db';
import { alertReady } from './push';
import { BRANDS, DEFAULT_BRAND, type Brand } from './brands';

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
    const r = await alertReady({ title, body, url: '/home?tab=home', tag: `ready-${src}` }, info.brand, `ready:${src}:${batchDone ? 'batch' : p.ids[0]}`);
    console.log(`[ready] ${title} (${info.title}) -> push ${r.push}${r.whatsapp ? ', whatsapp' : ''}`);
  }
}
