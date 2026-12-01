import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, sessionId } from '@/lib/auth';
import { sessionOpen } from '@/lib/sessions';
import { sameOrigin } from '@/lib/security';

export const config = {
  runtime: 'nodejs',
  matcher: ['/((?!_next/|login|privacy|terms|go/|api/login|api/health|api/conversions|manifest.webmanifest|sw.js|icons/|favicon.ico).*)'],
};

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

export async function middleware(req: NextRequest) {
  // CSRF: every state-changing call must come from this app's own pages (deploy/SECURITY.md F11)
  if (!SAFE.has(req.method) && !sameOrigin(req)) {
    return NextResponse.json({ error: 'cross-site request refused' }, { status: 403 });
  }
  // signed cookie AND an open sessions row (revoked from the Security sheet = logged out within 30 s)
  const sid = sessionId(req.cookies.get(SESSION_COOKIE)?.value);
  if (sid && (await sessionOpen(sid))) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'not signed in' }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  return NextResponse.redirect(url);
}
