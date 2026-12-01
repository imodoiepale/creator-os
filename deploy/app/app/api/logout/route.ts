import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE, sessionId } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { revokeSession, sessionUser } from '@/lib/sessions';

export async function POST() {
  const sid = sessionId((await cookies()).get(SESSION_COOKIE)?.value);
  if (sid) {
    await revokeSession(sid).catch(() => false);
    await audit('logout', { actor: await sessionUser(sid).catch(() => null), target: sid.slice(0, 8) });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 });
  return res;
}
