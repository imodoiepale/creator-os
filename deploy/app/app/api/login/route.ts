import { NextResponse } from 'next/server';
import { checkPassword, SESSION_COOKIE, SESSION_DAYS, signSession, SOLO_USER, users } from '@/lib/auth';
import { BodyTooLarge, clientIp, rateClear, rateCount, rateLimit, readJsonLimited, sameOrigin } from '@/lib/security';

export const dynamic = 'force-dynamic';

// Brakes on guessing (deploy/SECURITY.md F12): 8 wrong tries per 10 minutes per IP (real IP = last
// X-Forwarded-For hop, added by Caddy), and 40 wrong tries per 10 minutes from everyone together, so
// many IPs cannot share the work. bcrypt cost 12 already makes each guess slow.
const WINDOW = 600_000;

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'cross-site request refused' }, { status: 403 });
  const ip = clientIp(req);
  if (rateCount('login:' + ip, WINDOW) >= 8 || rateCount('login:*', WINDOW) >= 40) {
    return NextResponse.json({ error: 'Too many tries. Wait 10 minutes.' }, { status: 429, headers: { 'Retry-After': '600' } });
  }
  let password = '';
  let username = '';
  try {
    const body = await readJsonLimited<{ password?: unknown; username?: unknown }>(req, 4096);
    password = String(body.password ?? '').slice(0, 256);
    username = String(body.username ?? '').slice(0, 64);
  } catch (e) {
    if (e instanceof BodyTooLarge) return NextResponse.json({ error: 'too large' }, { status: 413 });
    throw e;
  }
  if (!(await checkPassword(password, username))) {
    rateLimit('login:' + ip, Infinity, WINDOW);
    rateLimit('login:*', Infinity, WINDOW);
    return NextResponse.json({ error: 'Wrong username or password' }, { status: 401 });
  }
  rateClear('login:' + ip);
  const res = NextResponse.json({ ok: true });
  const secure = (req.headers.get('x-forwarded-proto') || new URL(req.url).protocol.replace(':', '')) === 'https';
  res.cookies.set(SESSION_COOKIE, signSession(users().size ? username : SOLO_USER), { httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: SESSION_DAYS * 86400 });
  return res;
}
