import type { Scope } from './scope';
import { brandName } from './brands';
import { q } from './db';
import { BRANDS, type Brand } from './brands';
import { parseChannelKey } from './postiz';
import type { CapUse, DailySlate, Platform } from './types';

// DepthMe 10-a-day (deploy/CONTRACTS.md "DepthMe 10-a-day"):
//   brand_slots   : a brand's fixed daily posting slots (local time + tz). A piece with pieces.slot is scheduled
//                   at that day's slot time; if the time has passed (or the slot is taken), the next free day.
//   platform_caps : max posts per brand account per day. A day that is full rolls the post to the next day.
// Days are counted in the brand's slot time zone. Postgres only sees UTC instants (ranges), so the app does not
// depend on the database's time zone data.

export interface BrandSlot { brand: Brand; slot: number; local_time: string; tz: string; format: string; recipe: string; platforms: string[]; active: boolean }
export interface Plan { date: Date; rolled: { from: string; to: string; reason: string } | null }

const DEFAULT_TZ = () => process.env.SLOT_TZ_DEFAULT || 'America/New_York';

// ---- time zone helpers (Intl only) ----
function parts(d: Date, tz: string) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const o: Record<string, number> = {};
  for (const p of f.formatToParts(d)) if (p.type !== 'literal') o[p.type] = Number(p.value);
  return { y: o.year, m: o.month, d: o.day, h: o.hour % 24, mi: o.minute };
}
/** Calendar day (YYYY-MM-DD) of an instant in a time zone. */
export function dayIn(d: Date, tz: string): string {
  const p = parts(d, tz);
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
/** The instant of a local wall-clock time ("HH:MM[:SS]") on a day in a time zone (DST-safe). */
export function zoned(day: string, hhmm: string, tz: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  const want = Date.UTC(y, m - 1, d, h, mi);
  let t = want;
  for (let i = 0; i < 3; i++) {
    const p = parts(new Date(t), tz);
    const diff = want - Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi);
    if (!diff) break;
    t += diff;
  }
  return new Date(t);
}
const dayRange = (day: string, tz: string) => [zoned(day, '00:00', tz), zoned(addDays(day, 1), '00:00', tz)] as const;
const hhmm = (d: Date, tz: string) => { const p = parts(d, tz); return `${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')}`; };
const short = (d: Date, tz: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric' }).format(d);

// ---- reads (cached briefly; both tables change rarely) ----
let slotCache: { at: number; rows: BrandSlot[] } | null = null;
let capCache: { at: number; rows: { brand: Brand; platform: Platform; per_day: number }[] } | null = null;
export async function brandSlots(): Promise<BrandSlot[]> {
  if (!slotCache || Date.now() - slotCache.at > 60_000) {
    const rows = await q<BrandSlot>(
      `SELECT brand, slot, to_char(local_time, 'HH24:MI') AS local_time, tz, format, recipe, platforms, active FROM brand_slots ORDER BY brand, slot`,
    ).catch(() => [] as BrandSlot[]); // table missing on an old schema: no slots
    slotCache = { at: Date.now(), rows };
  }
  return slotCache.rows;
}
export async function platformCaps() {
  if (!capCache || Date.now() - capCache.at > 60_000) {
    const rows = await q<{ brand: Brand; platform: Platform; per_day: number }>(`SELECT brand, platform, per_day FROM platform_caps`)
      .catch(() => [] as { brand: Brand; platform: Platform; per_day: number }[]);
    capCache = { at: Date.now(), rows };
  }
  return capCache.rows;
}
export function clearSlotCache() { slotCache = null; capCache = null; }

export async function brandTz(brand: Brand): Promise<string> {
  return (await brandSlots()).find((s) => s.brand === brand && s.active)?.tz || DEFAULT_TZ();
}

/** Posts going to one brand account ("<brand>:<platform>") in [start, end), not counting `exclude`. */
export async function channelCount(key: string, start: Date, end: Date, exclude: string | null = null): Promise<number> {
  const c = parseChannelKey(key);
  if (!c) return 0;
  const [r] = await q<{ n: number }>(
    `SELECT count(*)::int AS n FROM pieces p
     WHERE p.id IS DISTINCT FROM $1::uuid AND p.scheduled_at >= $2 AND p.scheduled_at < $3 AND (
       (p.status IN ('scheduled','posted') AND (p.postiz_post_ids ? $4 OR (p.brand = $5 AND p.postiz_post_ids ? $6)))
       OR (p.status = 'approved' AND EXISTS (
         SELECT 1 FROM jobs j WHERE j.piece_id = p.id AND j.kind = 'publish' AND j.status IN ('queued','running')
           AND (j.payload->'channels' ? $4 OR (j.payload->'channels' IS NULL AND p.brand = $5 AND $6 = ANY(p.platforms))))))`,
    [exclude, start.toISOString(), end.toISOString(), key, c.brand, c.platform],
  );
  return r.n;
}

async function slotTaken(brand: Brand, slot: number, start: Date, end: Date, exclude: string | null): Promise<boolean> {
  const rows = await q(
    `SELECT 1 FROM pieces WHERE brand=$1 AND slot=$2 AND id IS DISTINCT FROM $3::uuid AND status IN ('approved','scheduled','posted')
       AND scheduled_at >= $4 AND scheduled_at < $5 LIMIT 1`,
    [brand, slot, exclude, start.toISOString(), end.toISOString()],
  );
  return rows.length > 0;
}

/** Channels that already hold their per_day posts on `day` (empty = room on every channel). */
async function fullChannels(keys: string[], day: string, exclude: string | null): Promise<string[]> {
  const caps = await platformCaps();
  const full: string[] = [];
  for (const k of keys) {
    const c = parseChannelKey(k);
    const cap = c && caps.find((x) => x.brand === c.brand && x.platform === c.platform);
    if (!cap) continue;
    const tz = await brandTz(c!.brand);
    const [a, b] = dayRange(day, tz);
    const n = await channelCount(k, a, b, exclude);
    if (n >= cap.per_day) full.push(`${BRANDS[c!.brand]?.name || c!.brand} ${c!.platform} ${n}/${cap.per_day}`);
  }
  return full;
}

/** Day of a daily source ('<brand>-daily-YYYY-MM-DD'), if the piece came from one. */
export async function sourceDay(pieceId: string): Promise<string | null> {
  const [r] = await q<{ d: string | null }>(
    `SELECT substring(s.drive_file_id from '-daily-(\\d{4}-\\d{2}-\\d{2})$') AS d FROM pieces p JOIN sources s ON s.id = p.source_id WHERE p.id=$1`,
    [pieceId],
  );
  return r?.d || null;
}

/**
 * When a piece goes out.
 *  - slot piece, when='slot': that day's slot time (the daily source's day, else today), else the next day whose
 *    slot is free and whose channels are under their caps;
 *  - otherwise: `base` (now, or Postiz's next free slot), moved a day at a time (same clock time) while any
 *    chosen channel is at its cap.
 */
export async function planDate(o: { pieceId: string; brand: Brand; slot: number | null; keys: string[]; when: 'now' | 'slot'; base: Date }): Promise<Plan> {
  const now = Date.now();
  const slot = o.slot != null && o.when === 'slot'
    ? (await brandSlots()).find((s) => s.brand === o.brand && s.slot === o.slot && s.active) || null
    : null;
  const tz = slot?.tz || (await brandTz(o.brand));
  let firstDay: string | null = null; // first day the post could go out if nothing were full
  let reason = '';
  if (slot) {
    const start = (await sourceDay(o.pieceId)) || dayIn(new Date(now), tz);
    for (let i = 0; i < 60; i++) {
      const day = addDays(start, i);
      const t = zoned(day, slot.local_time, tz);
      if (t.getTime() < now + 90_000) continue; // slot already passed that day
      firstDay ||= day;
      const [a, b] = dayRange(day, tz);
      if (await slotTaken(o.brand, slot.slot, a, b, o.pieceId)) { reason ||= `slot ${slot.slot} taken`; continue; }
      const full = await fullChannels(o.keys, day, o.pieceId);
      if (full.length) { reason ||= `daily cap: ${full.join(', ')}`; continue; }
      return { date: t, rolled: day !== firstDay ? { from: firstDay, to: day, reason } : null };
    }
    throw new Error(`no free day for slot ${slot.slot} in the next 60 days`);
  }
  const base = new Date(Math.max(o.base.getTime(), now));
  const day0 = dayIn(base, tz);
  const clock = hhmm(base, tz);
  for (let i = 0; i < 60; i++) {
    const day = addDays(day0, i);
    const full = await fullChannels(o.keys, day, o.pieceId);
    if (full.length) { reason ||= `daily cap: ${full.join(', ')}`; continue; }
    if (i === 0) return { date: base, rolled: null };
    // rolled: the next day at the first slot of the capped account's brand, else the same clock time
    const capped = new Set(o.keys.map((k) => parseChannelKey(k)?.brand).filter(Boolean));
    const first = (await brandSlots()).filter((s) => capped.has(s.brand) && s.active).sort((a, b) => a.local_time.localeCompare(b.local_time))[0];
    return { date: first ? zoned(day, first.local_time, first.tz) : zoned(day, clock, tz), rolled: { from: day0, to: day, reason } };
  }
  throw new Error('every chosen account is at its daily cap for the next 60 days');
}

export const describeRoll = (r: Plan['rolled'], date: Date, tz: string) => (r ? `${r.reason}: moved to ${short(date, tz)}` : '');

/** The "x/10 approved for tomorrow" strip, one per brand with active slots. */
export async function dailySlates(brand: Scope): Promise<DailySlate[]> {
  const slots = (await brandSlots()).filter((s) => s.active && brand.includes(s.brand));
  const brands = [...new Set(slots.map((s) => s.brand))];
  const out: DailySlate[] = [];
  for (const b of brands) {
    const mine = slots.filter((s) => s.brand === b);
    const tz = mine[0].tz;
    const day = addDays(dayIn(new Date(), tz), 1);
    const [a, z] = dayRange(day, tz);
    const rows = await q<{ slot: number; status: string }>(
      `SELECT slot, status FROM pieces WHERE brand=$1 AND slot IS NOT NULL AND (
         (status IN ('approved','scheduled','posted') AND scheduled_at >= $2 AND scheduled_at < $3)
         OR status = 'ready')`,
      [b, a.toISOString(), z.toISOString()],
    );
    const rank: Record<string, number> = { ready: 1, approved: 2, scheduled: 3, posted: 4 };
    const state = (n: number) => {
      let best: DailySlate['slots'][number]['state'] = 'open';
      for (const r of rows) if (r.slot === n && (rank[r.status] || 0) > (rank[best] || 0)) best = r.status as typeof best;
      return best;
    };
    const list = mine.map((s) => ({ slot: s.slot, time: s.local_time, format: s.format, recipe: s.recipe, platforms: s.platforms, state: state(s.slot) }));
    out.push({ brand: b, day, tz, total: list.length, approved: list.filter((s) => ['approved', 'scheduled', 'posted'].includes(s.state)).length, slots: list });
  }
  return out;
}

/** platform_caps with what is booked today and tomorrow, per brand account. */
export async function capUse(brand: Scope): Promise<CapUse[]> {
  const caps = (await platformCaps()).filter((c) => brand.includes(c.brand));
  const out: CapUse[] = [];
  for (const c of caps) {
    const tz = await brandTz(c.brand);
    const today = dayIn(new Date(), tz);
    const key = `${c.brand}:${c.platform}`;
    const [a, b] = dayRange(today, tz);
    const [, b2] = dayRange(addDays(today, 1), tz);
    out.push({ brand: c.brand, platform: c.platform, per_day: c.per_day, today: await channelCount(key, a, b), tomorrow: await channelCount(key, b, b2) });
  }
  return out;
}
