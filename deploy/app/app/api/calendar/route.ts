import { ownBrand, scope } from '@/lib/scope';
import { q } from '@/lib/db';
import { mediaUrl } from '@/lib/storage';

// GET /api/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD -> scheduled/posted pieces in range + approved ones waiting for a slot.
export const dynamic = 'force-dynamic';
const D = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(req: Request) {
  const u = new URL(req.url);
  const from = D.test(u.searchParams.get('from') || '') ? u.searchParams.get('from')! : new Date(Date.now() - 31 * 86400_000).toISOString().slice(0, 10);
  const to = D.test(u.searchParams.get('to') || '') ? u.searchParams.get('to')! : new Date(Date.now() + 62 * 86400_000).toISOString().slice(0, 10);
  const brand = scope(req, u.searchParams.get('brand'));
  const rows = await q<{ id: string; brand: string; title: string | null; hook: string | null; format: string; status: string; platforms: string[]; scheduled_at: string | null; thumb_key: string | null; postiz_post_ids: Record<string, { state?: string; releaseURL?: string }> | null }>(
    `SELECT id, brand, title, hook, format, status, platforms, scheduled_at, thumb_key, postiz_post_ids FROM pieces
     WHERE ((status IN ('scheduled','posted') AND scheduled_at >= $1::date AND scheduled_at < $2::date + 1)
        OR status = 'approved') AND (brand = ANY($3::text[]))
     ORDER BY scheduled_at NULLS LAST LIMIT 1000`,
    [from, to, brand],
  );
  const items = await Promise.all(rows.map(async (r) => ({ ...r, thumb_url: await mediaUrl(r.thumb_key) })));
  return Response.json({ from, to, items });
}
