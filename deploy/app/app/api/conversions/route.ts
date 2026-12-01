import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { q } from '@/lib/db';
import { BodyTooLarge, clientIp, rateLimit, readTextLimited } from '@/lib/security';

// Conversions webhook (DepthMe backend / RevenueCat relay / App Store Connect job).
// POST JSON {event: install|trial|paid|click, value?, platform?, piece_id?, utm?: {source, medium, campaign, content}}
// Header X-Signature: hex HMAC-SHA256(CONVERSION_WEBHOOK_SECRET, raw body). utm.content = piece id (from /go links).
// Hardening (deploy/SECURITY.md F14): body <= 16 KB, 120 calls/min per IP, and the same signed body is
// accepted once per 24 h (a captured request cannot be replayed to inflate conversions). Senders that
// repeat an identical event on purpose should add a unique "id" field to the JSON.
export const dynamic = 'force-dynamic';
const seen = new Map<string, number>();
const DAY = 86_400_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  const secret = process.env.CONVERSION_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: 'webhook disabled' }, { status: 404 });
  if (!(await rateLimit('conv:' + clientIp(req), 120, 60_000))) return Response.json({ error: 'slow down' }, { status: 429 });
  let raw: string;
  try {
    raw = await readTextLimited(req, 16 * 1024);
  } catch (e) {
    if (e instanceof BodyTooLarge) return Response.json({ error: 'too large' }, { status: 413 });
    throw e;
  }
  const want = createHmac('sha256', secret).update(raw).digest();
  const got = Buffer.from((req.headers.get('x-signature') || '').replace(/^sha256=/, ''), 'hex');
  if (got.length !== want.length || !timingSafeEqual(got, want)) return Response.json({ error: 'bad signature' }, { status: 401 });
  const now = Date.now();
  const digest = createHash('sha256').update(raw).digest('hex');
  if ((seen.get(digest) || 0) > now - DAY) return Response.json({ error: 'replayed request' }, { status: 409 });
  seen.set(digest, now);
  if (seen.size > 50_000) for (const [k, t] of seen) if (t < now - DAY || seen.size > 40_000) seen.delete(k);
  let b: { event?: string; value?: number; platform?: string; piece_id?: string; utm?: Record<string, string> };
  try { b = JSON.parse(raw); } catch { return Response.json({ error: 'bad json' }, { status: 400 }); }
  if (!['install', 'trial', 'paid', 'click'].includes(b.event || '')) return Response.json({ error: 'event must be install|trial|paid|click' }, { status: 400 });
  let pieceId = b.piece_id && UUID.test(b.piece_id) ? b.piece_id : null;
  if (!pieceId && b.utm?.content && /^[0-9a-f-]{8,36}$/i.test(b.utm.content)) {
    const [p] = await q<{ id: string }>(`SELECT id FROM pieces WHERE id::text LIKE $1 || '%' LIMIT 1`, [b.utm.content.toLowerCase()]);
    pieceId = p?.id || null;
  }
  await q(`INSERT INTO conversions (piece_id, platform, event, value, utm) VALUES ($1,$2,$3,$4,$5)`,
    [pieceId, b.platform || b.utm?.source || null, b.event, b.value ?? null, b.utm ? JSON.stringify(b.utm) : null]);
  return Response.json({ ok: true, piece_id: pieceId });
}
