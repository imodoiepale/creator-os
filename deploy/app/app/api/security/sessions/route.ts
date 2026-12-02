import { q } from '@/lib/db';
import { audit } from '@/lib/audit';
import { currentUser, revokeSession } from '@/lib/sessions';
import { readJsonLimited } from '@/lib/security';

// POST {id: "<first 8 chars from the Security sheet>"} -> that device is logged out within 30 s (SECURITY.md R7).
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const { id } = await readJsonLimited<{ id?: unknown }>(req, 1024);
  const prefix = String(id || '');
  if (!/^[0-9a-f]{8}$/.test(prefix)) return Response.json({ error: 'bad id' }, { status: 400 });
  const rows = await q<{ id: string }>(`SELECT id FROM sessions WHERE id LIKE $1 || '%' AND revoked_at IS NULL`, [prefix]);
  if (rows.length !== 1) return Response.json({ error: rows.length ? 'ambiguous id' : 'no such session' }, { status: 404 });
  await revokeSession(rows[0].id);
  await audit('session_revoked', { actor: await currentUser(), target: prefix });
  return Response.json({ ok: true });
}
