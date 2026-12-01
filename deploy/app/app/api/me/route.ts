import { requestUser, scope } from '@/lib/scope';

// GET /api/me -> {user, brands}: who is signed in and which brands this session may see (lib/scope.ts).
// The UI shows only these in the account picker, recorder, studio and rules; the server enforces it anyway.
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return Response.json({ user: requestUser(req), brands: scope(req) });
}
