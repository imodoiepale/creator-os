import { ownBrand, scope } from '@/lib/scope';
import { detail } from '@/lib/command';

// GET /api/factory/detail?d=<kind>:<id>[&brand=..] -> the DetailSheet (Overview / Items / Timeline / Cost / Logs).
// d is validated inside detail() (known kinds, uuid or slug ids); unknown -> 404. Read-only; auth by middleware.
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const u = new URL(req.url).searchParams;
  const d = (u.get('d') || '').slice(0, 80);
  const out = await detail(d, scope(req, u.get('brand')));
  return out ? Response.json(out) : Response.json({ error: 'not found' }, { status: 404 });
}
