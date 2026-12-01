import { brandParam } from '@/lib/brands';
import { reports } from '@/lib/reports';

// GET /api/reports[?brand=..&days=30] -> Factory -> Reports: job timings + cost, output per brand, UGC tracker, writers.
// Read-only; auth by middleware (same as /api/jobs).
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const days = Math.min(365, Math.max(1, Math.round(Number(sp.get('days')) || 30)));
  return Response.json(await reports(brandParam(sp.get('brand')), days));
}
