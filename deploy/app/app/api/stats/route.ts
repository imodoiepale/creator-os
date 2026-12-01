import { ownBrand, scope } from '@/lib/scope';
import { stats } from '@/lib/pieces';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return Response.json(await stats(scope(req, new URL(req.url).searchParams.get('brand'))));
}
