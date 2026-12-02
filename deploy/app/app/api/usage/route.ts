import { ownBrand, scope } from '@/lib/scope';
import { meter } from '@/lib/usage';

// GET /api/usage[?brand=..] -> the live meter snapshot (today per provider vs budget). Read-only; auth by middleware.
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return Response.json(await meter(scope(req, new URL(req.url).searchParams.get('brand'))));
}
