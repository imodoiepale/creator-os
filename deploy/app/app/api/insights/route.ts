import { ownBrand, scope } from '@/lib/scope';
import { insights } from '@/lib/analytics';
import { mediaUrl } from '@/lib/storage';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const u = new URL(req.url);
  const data = await insights(Number(u.searchParams.get('days') || 30), scope(req, u.searchParams.get('brand')));
  const top = await Promise.all(data.top.map(async (t) => ({ ...t, thumb_url: await mediaUrl(t.thumb_key) })));
  return Response.json({ ...data, top });
}
