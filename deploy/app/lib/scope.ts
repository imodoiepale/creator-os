import { SESSION_COOKIE, SOLO_USER, sessionUser } from './auth';
import { BRAND_IDS, BRANDS, isBrand, type Brand } from './brands';

// Which brands the signed-in person may see. brands.json lists each brand's `owners` (APP_USERS names);
// APP_ADMINS (comma list) sees every brand; the single-password login sees every brand. A user who owns
// nothing and is no admin sees nothing (never "everything by default").
// Every brand filter in lib/* takes the resulting list (SQL: brand = ANY($n::text[])).

export type Scope = Brand[];

export function userBrands(user: string | null): Scope {
  if (!user) return [];
  if (user === SOLO_USER) return [...BRAND_IDS];
  const admins = (process.env.APP_ADMINS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (admins.includes(user)) return [...BRAND_IDS];
  return BRAND_IDS.filter((b) => (BRANDS[b].owners || []).map((o) => o.toLowerCase()).includes(user));
}

function cookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return undefined;
}

/** The request's user, from the signed cookie itself (not a header a client could set). */
export const requestUser = (req: Request): string | null => sessionUser(cookie(req, SESSION_COOKIE));

/** Brands this request may read: the user's brands, narrowed to ?brand= / a body brand when that one is allowed. */
export function scope(req: Request, requested?: string | null): Scope {
  const mine = userBrands(requestUser(req));
  return isBrand(requested) && mine.includes(requested) ? [requested] : mine;
}

/** For a write to one brand: that brand if the user owns it, else null (the route answers 403). */
export function ownBrand(req: Request, brand: unknown): Brand | null {
  return isBrand(brand) && userBrands(requestUser(req)).includes(brand) ? brand : null;
}

/**
 * Guard for routes that take a piece / source id: null when this user may touch it, else a 404 Response (404, not
 * 403, so ids of other people's pieces are not confirmed). Unknown ids get the same 404.
 */
export async function forbidden(req: Request, kind: 'piece' | 'source', id: string): Promise<Response | null> {
  const { q } = await import('./db');
  let [r] = await q<{ brand: string }>(`SELECT brand FROM ${kind === 'piece' ? 'pieces' : 'sources'} WHERE id::text = $1`, [id]);
  // an upload in progress has no sources row until 'complete': check the brand it was started for
  if (!r && kind === 'source') {
    const b = (await import('./uploads')).uploadBrand(id);
    if (b) r = { brand: b };
  }
  return r && scope(req).includes(r.brand) ? null : Response.json({ error: 'not found' }, { status: 404 });
}
