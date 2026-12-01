import { q } from '@/lib/db';
import { clientIp, rateLimit } from '@/lib/security';

// Public tracked link: /go/<piece id or 8-char prefix | bio>?p=<platform>. Logs a 'click' conversion,
// then redirects to CONVERSION_TARGET_URL (e.g. the DepthMe landing / App Store link) with UTM tags,
// so installs/trials reported back by the conversions webhook can be tied to the piece (utm_content).
export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const u = new URL(req.url);
  const platform = (u.searchParams.get('p') || 'unknown').slice(0, 20).replace(/[^a-z0-9_-]/gi, '');
  const target = process.env.CONVERSION_TARGET_URL;
  if (!target) return new Response('No target configured', { status: 404 });
  // public and unauthenticated: look up and count at most 30 clicks a minute per IP so a script cannot
  // flood the database or fake a winner (deploy/SECURITY.md F15); the redirect itself always works
  const counted = await rateLimit('go:' + clientIp(req), 30, 60_000);
  let pieceId: string | null = null;
  if (counted && /^[0-9a-f-]{8,36}$/i.test(id)) {
    const [p] = await q<{ id: string }>(`SELECT id FROM pieces WHERE id::text LIKE $1 || '%' ORDER BY created_at DESC LIMIT 1`, [id.toLowerCase()]);
    pieceId = p?.id || null;
  }
  const utm = { source: platform, medium: 'social', campaign: 'autopilot', content: pieceId || id.slice(0, 40) };
  if (counted) {
    await q(`INSERT INTO conversions (piece_id, platform, event, utm) VALUES ($1,$2,'click',$3)`, [pieceId, platform, JSON.stringify(utm)]).catch(() => {});
  }
  const dest = new URL(target);
  dest.searchParams.set('utm_source', utm.source);
  dest.searchParams.set('utm_medium', utm.medium);
  dest.searchParams.set('utm_campaign', utm.campaign);
  dest.searchParams.set('utm_content', utm.content);
  return Response.redirect(dest.toString(), 302);
}
