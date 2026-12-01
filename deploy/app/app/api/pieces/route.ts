import { ownBrand, scope } from '@/lib/scope';
import { readyFeed } from '@/lib/pieces';

export const dynamic = 'force-dynamic';

// GET /api/pieces?format=9x16|16x9|4x5 (omit = all)&source=<uuid>  -> ready pieces with streamable URLs
export async function GET(req: Request) {
  const u = new URL(req.url);
  const f = u.searchParams.get('format');
  const format = f === '16x9' || f === '9x16' || f === '4x5' ? f : null;
  const src = u.searchParams.get('source');
  return Response.json({ pieces: await readyFeed(format, src && src.length <= 200 ? src : null, scope(req, u.searchParams.get('brand'))) });
}
