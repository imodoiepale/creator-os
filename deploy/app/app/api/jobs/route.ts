import { brandParam } from '@/lib/brands';
import { jobsView } from '@/lib/jobsview';

// GET /api/jobs[?brand=dan|depthme] -> what the autopilot is generating: sources, piece stages, ETAs, GPU cost today.
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return Response.json(await jobsView(brandParam(new URL(req.url).searchParams.get('brand'))));
}
