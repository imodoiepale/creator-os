import { ownBrand, scope } from '@/lib/scope';
import { attentionFeed, queueFeed } from '@/lib/pieces';
import { rateGate } from '@/lib/publisher';
import { postizConfigured } from '@/lib/postiz';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const brand = scope(req, new URL(req.url).searchParams.get('brand'));
  const [pieces, gate, attention] = await Promise.all([queueFeed(brand), rateGate(), attentionFeed(brand)]);
  return Response.json({ pieces, attention, rate: gate, postiz: postizConfigured() });
}
