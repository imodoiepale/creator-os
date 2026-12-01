import { randomBytes } from 'node:crypto';
import { q } from '@/lib/db';
import { SESSION_DAYS } from '@/lib/auth';

// Revocable sessions (schema.sql "sessions"). The middleware asks sessionOpen() on every request; answers are
// cached for 30 s per process, so a revoke takes effect within 30 s and the database sees ~2 queries a minute
// per active phone. If the database is down the cached answer stands, else the request is refused (fail closed).

const g = globalThis as unknown as { __danSess?: Map<string, { ok: boolean; at: number }> };
const CACHE_MS = 30_000;

export async function createSession(username: string, ip: string, userAgent: string): Promise<string> {
  const id = randomBytes(16).toString('hex');
  await q(
    `INSERT INTO sessions (id, username, expires_at, ip, user_agent) VALUES ($1, $2, now() + make_interval(days => $3), $4, $5)`,
    [id, username || 'owner', SESSION_DAYS, ip, userAgent.slice(0, 200)],
  );
  return id;
}

export async function sessionOpen(id: string, now = Date.now()): Promise<boolean> {
  const m = (g.__danSess ||= new Map());
  const hit = m.get(id);
  if (hit && now - hit.at < CACHE_MS) return hit.ok;
  try {
    const rows = await q<{ ok: boolean }>(
      `UPDATE sessions SET last_seen_at = now() WHERE id = $1 RETURNING (revoked_at IS NULL AND expires_at > now()) AS ok`,
      [id],
    );
    const ok = !!rows[0]?.ok;
    m.set(id, { ok, at: now });
    if (m.size > 5000) m.delete(m.keys().next().value!);
    return ok;
  } catch (e) {
    console.error('[sessions]', (e as Error).message);
    return hit?.ok ?? false;
  }
}

export async function revokeSession(id: string): Promise<boolean> {
  const rows = await q(`UPDATE sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL RETURNING id`, [id]);
  g.__danSess?.delete(id);
  return rows.length > 0;
}

export async function sessionUser(id: string | null): Promise<string | null> {
  if (!id) return null;
  const rows = await q<{ username: string }>(`SELECT username FROM sessions WHERE id = $1`, [id]);
  return rows[0]?.username ?? null;
}

export async function listSessions() {
  return q<{ id: string; username: string; created_at: string; last_seen_at: string; ip: string | null; user_agent: string | null }>(
    `SELECT id, username, created_at, last_seen_at, ip, user_agent FROM sessions
      WHERE revoked_at IS NULL AND expires_at > now() ORDER BY last_seen_at DESC LIMIT 100`,
  );
}

/** Username of the signed-in caller (route handlers only), for the audit log. */
export async function currentUser(): Promise<string | null> {
  const { cookies } = await import('next/headers');
  const { SESSION_COOKIE, sessionId } = await import('@/lib/auth');
  return sessionUser(sessionId((await cookies()).get(SESSION_COOKIE)?.value)).catch(() => null);
}
