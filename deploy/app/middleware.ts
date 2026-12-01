import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySession } from '@/lib/auth';
import { sameOrigin } from '@/lib/security';

export const config = {
  runtime: 'nodejs',
  matcher: ['/((?!_next/|login|privacy|terms|go/|api/login|api/health|api/conversions|manifest.webmanifest|sw.js|icons/|favicon.ico).*)'],
};

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

export function middleware(req: NextRequest) {
  // CSRF: every state-changing call must come from this app's own pages (deploy/SECURITY.md F11)
  if (!SAFE.has(req.method) && !sameOrigin(req)) {
    return NextResponse.json({ error: 'cross-site request refused' }, { status: 403 });
  }
  if (verifySession(req.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'not signed in' }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  return NextResponse.redirect(url);
}
