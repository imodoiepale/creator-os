import { SESSION_COOKIE, sessionId } from './auth';
import { sessionOpen } from './sessions';
import { sameOrigin } from './security';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * The door of every API route: null = come in. middleware.ts runs it for all of them except the three that
 * receive files (api/uploads/<id>, api/characters/<id>, api/ugc), which call it themselves: Next buffers a request body to pass it through
 * middleware, and from a browser about half of the 8 MB parts came out of that with their start missing.
 */
export async function gate(req: Request): Promise<Response | null> {
  // CSRF: every state-changing call must come from this app's own pages (deploy/SECURITY.md F11)
  if (!SAFE.has(req.method) && !sameOrigin(req)) return Response.json({ error: 'cross-site request refused' }, { status: 403 });
  // signed cookie AND an open sessions row (revoked from the Security sheet = logged out within 30 s)
  const cookie = (req.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  let token: string | undefined;
  try { token = cookie && decodeURIComponent(cookie.slice(SESSION_COOKIE.length + 1)); } catch {}
  const sid = sessionId(token);
  return sid && (await sessionOpen(sid)) ? null : Response.json({ error: 'not signed in' }, { status: 401 });
}
