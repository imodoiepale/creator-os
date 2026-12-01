import { brandParam } from '@/lib/brands';
import { factory } from '@/lib/reports';

// GET /api/factory[?brand=..] -> Factory -> Live: items and timings per pipeline station. Read-only; auth by middleware.
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return Response.json(await factory(brandParam(new URL(req.url).searchParams.get('brand'))));
}
