import { ownBrand, scope } from '@/lib/scope';
import { command } from '@/lib/command';

// GET /api/command[?brand=..] -> Factory -> Live snapshot: stations, usage meter, KPIs, alerts. Read-only; auth by middleware.
// The client refetches it when /api/events says something changed.
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return Response.json(await command(scope(req, new URL(req.url).searchParams.get('brand'))));
}
