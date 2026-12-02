import { q } from '@/lib/db';

// Small security helpers shared by the routes (deploy/SECURITY.md has the why for each).

/** The caller's IP. Caddy appends the real client to X-Forwarded-For, so trust the LAST hop:
 *  the first entries are whatever the client sent and can be spoofed to dodge rate limits. */
export function clientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const hops = xff.split(',').map((s) => s.trim()).filter(Boolean);
    if (hops.length) return hops[hops.length - 1].slice(0, 64);
  }
  return req.headers.get('x-real-ip')?.slice(0, 64) || 'local';
}

/** Sliding-window rate limits shared by every app process, stored in Postgres (schema.sql "rate_limits").
 *  If the database is down they fall back to a per-process memory counter, so limits never switch off. */
const g = globalThis as unknown as { __danRl?: Map<string, number[]>; __danRlSweep?: number };
function memHits(key: string, windowMs: number, now: number): number[] {
  return ((g.__danRl ||= new Map()).get(key) || []).filter((t: number) => now - t < windowMs);
}
function memRecord(key: string, windowMs: number, now: number): void {
  const m = (g.__danRl ||= new Map());
  m.set(key, [...memHits(key, windowMs, now), now]);
  if (m.size > 20_000) for (const k of m.keys()) { m.delete(k); if (m.size < 10_000) break; }
}
async function sweep(now: number) {
  if (now - (g.__danRlSweep || 0) < 600_000) return;
  g.__danRlSweep = now;
  await q(`DELETE FROM rate_limits WHERE at < now() - interval '1 day'`).catch(() => {});
}

/** Count hits in the window without recording one (for "only failures count" limits). */
export async function rateCount(key: string, windowMs: number, now = Date.now()): Promise<number> {
  try {
    const r = await q<{ n: string }>(`SELECT count(*) AS n FROM rate_limits WHERE key = $1 AND at > now() - make_interval(secs => $2)`, [key, windowMs / 1000]);
    return Number(r[0]?.n || 0);
  } catch {
    return memHits(key, windowMs, now).length;
  }
}

/** Records a hit unless `max` hits are already in the window. Returns true when the call is allowed. */
export async function rateLimit(key: string, max: number, windowMs: number, now = Date.now()): Promise<boolean> {
  if ((await rateCount(key, windowMs, now)) >= max) return false;
  try {
    await q(`INSERT INTO rate_limits (key) VALUES ($1)`, [key]);
    await sweep(now);
  } catch {
    memRecord(key, windowMs, now);
  }
  return true;
}

export async function rateClear(key: string): Promise<void> {
  g.__danRl?.delete(key);
  await q(`DELETE FROM rate_limits WHERE key = $1`, [key]).catch(() => {});
}

export class BodyTooLarge extends Error {}

/** Reads the body as text but stops at `limit` bytes (route handlers have no body limit of their own). */
export async function readTextLimited(req: Request, limit: number): Promise<string> {
  const len = Number(req.headers.get('content-length') || 0);
  if (len > limit) throw new BodyTooLarge(`body over ${limit} bytes`);
  if (!req.body) return '';
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > limit) {
      await reader.cancel().catch(() => {});
      throw new BodyTooLarge(`body over ${limit} bytes`);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function readJsonLimited<T = Record<string, unknown>>(req: Request, limit = 64 * 1024): Promise<T> {
  const raw = await readTextLimited(req, limit);
  try {
    return (raw ? JSON.parse(raw) : {}) as T;
  } catch {
    return {} as T;
  }
}

/** Hosts the server may fetch slide images from. Everything else (internal services, metadata IPs,
 *  file:, http:) is refused: slide JSON is written by Claude and by the Studio, so its URLs are untrusted. */
const IMAGE_HOSTS = (process.env.IMAGE_FETCH_HOSTS || 'dm0qx8t0i9gc9.cloudfront.net')
  .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
export function safeImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 2048) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return null;
  const host = u.hostname.toLowerCase();
  const ok = IMAGE_HOSTS.some((h) => (h.startsWith('*.') ? host.endsWith(h.slice(1)) : host === h));
  return ok ? u.toString() : null;
}

/** pieces/<piece id>/slide-<n>.png and nothing else (png_key comes from slide JSON). */
export function isSlideKey(key: unknown, pieceId: string): key is string {
  return typeof key === 'string' && key === key.trim() &&
    new RegExp(`^pieces/${pieceId.replace(/[^0-9a-f-]/gi, '')}/slide-\\d{1,2}\\.png$`).test(key);
}

/** CSRF: a state-changing request must come from our own origin. Browsers always send Origin on
 *  cross-site POST/PUT/PATCH/DELETE; SameSite=Lax alone does not cover sibling subdomains (post.<domain>). */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  const site = req.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return false;
  if (!origin) return site === 'same-origin' || site === 'none' || !site;
  let o: URL;
  try {
    o = new URL(origin);
  } catch {
    return false;
  }
  const allowed = new Set<string>();
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (host) allowed.add(host.toLowerCase());
  for (const v of [process.env.APP_PUBLIC_URL, process.env.DOMAIN ? `https://app.${process.env.DOMAIN}` : '']) {
    try { if (v) allowed.add(new URL(v).host.toLowerCase()); } catch {}
  }
  return allowed.has(o.host.toLowerCase());
}

/** Magic bytes of the video containers we accept (mp4/mov/m4v/insv = ISO BMFF "ftyp", mkv/webm = EBML). */
export function looksLikeVideo(head: Uint8Array): boolean {
  if (head.length >= 12 && String.fromCharCode(...head.slice(4, 8)) === 'ftyp') return true;
  if (head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return true;
  return false;
}
