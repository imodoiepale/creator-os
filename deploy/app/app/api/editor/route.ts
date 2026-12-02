import { requestUser, scope } from '@/lib/scope';
import { editorFeed } from '@/lib/pieces';
import { can, people } from '@/lib/team';

// GET /api/editor[?brand=] -> {pieces, people}: rejected pieces waiting for this user as the brand's editor.
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const user = requestUser(req);
  const brands = scope(req, new URL(req.url).searchParams.get('brand')).filter((b) => can(user, b, 'editor'));
  const pieces = await editorFeed(brands);
  const names = [...new Set(pieces.flatMap((p) => [p.reviewed_by, p.edited_by]).filter((x): x is string => !!x))];
  return Response.json({ pieces, people: await people(names) });
}
