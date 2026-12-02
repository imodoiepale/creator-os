import { requestUser, scope } from '@/lib/scope';
import { people, refreshTeam, rolesOf } from '@/lib/team';

// GET /api/me -> {user, brands, roles, name, avatar}: who is signed in, which brands this session may see
// (lib/scope.ts) and their role on each (lib/team.ts). The UI shows only these; the server enforces it anyway.
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  await refreshTeam();
  const user = requestUser(req);
  const brands = scope(req);
  const me = user ? (await people([user]).catch(() => ({})) as Record<string, { name: string | null; avatar: string | null }>)[user] : undefined;
  return Response.json({ user, brands, roles: Object.fromEntries(brands.map((b) => [b, rolesOf(user, b)])), name: me?.name || null, avatar: me?.avatar || null });
}
