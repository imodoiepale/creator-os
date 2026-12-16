import { NextResponse, type NextRequest } from 'next/server';
import { gate } from '@/lib/gate';

export const config = {
  runtime: 'nodejs',
  // api/uploads/<id>, api/characters/<id> and api/ugc receive files and call gate() themselves (lib/gate.ts says why)
  matcher: ['/((?!_next/|login|privacy|terms|go/|api/login|api/health|api/conversions|api/uploads/|api/characters/|api/ugc$|manifest.webmanifest|sw.js|icons/|favicon.ico).*)'],
};

export async function middleware(req: NextRequest) {
  const no = await gate(req);
  if (!no) return NextResponse.next();
  if (no.status === 403 || req.nextUrl.pathname.startsWith('/api/')) return no;
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  return NextResponse.redirect(url);
}
