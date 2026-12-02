import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

// Login. APP_USERS = 'name:bcrypt,name:bcrypt' (npm run hash-password), one entry per person
// (danmejia, jamesepale). Without APP_USERS the old single APP_PASSWORD_HASH still works.
// The session cookie is signed with a key derived from those hashes, so changing any password logs every device
// out and no extra secret is needed (format below).

export const SESSION_COOKIE = 'dan_session';
export const SESSION_DAYS = 30;

export function users(env = process.env): Map<string, string> {
  const m = new Map<string, string>();
  for (const part of (env.APP_USERS || '').split(',')) {
    const i = part.indexOf(':');
    if (i > 0) m.set(part.slice(0, i).trim().toLowerCase(), part.slice(i + 1).trim());
  }
  return m;
}

function secret(): string {
  const s = process.env.APP_USERS || process.env.APP_PASSWORD_HASH;
  if (!s) throw new Error('APP_USERS is not set');
  return s;
}

function key(): Buffer {
  return createHash('sha256').update('dan-autopilot-session:' + secret()).digest();
}

// The cookie is "<expiry>.<session id>.<user>.<hmac>". The id is a row in the sessions table, so one device can be
// logged out from the Security sheet (SECURITY.md R7) without changing any password; the user decides which
// brands the session sees (lib/scope.ts). Older cookies (two or three parts) are refused: sign in again.
/** The single-password login (no APP_USERS) is one person who sees every brand. */
export const SOLO_USER = '*';
const USER_RE = /^[a-z0-9._-]{1,64}$/;

export function signSession(sid: string, user: string, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + SESSION_DAYS * 86400;
  const u = user === SOLO_USER ? SOLO_USER : user.trim().toLowerCase();
  const mac = createHmac('sha256', key()).update(`${exp}.${sid}.${u}`).digest('base64url');
  return `${exp}.${sid}.${u}.${mac}`;
}

/** {sid, user} when the cookie's signature and expiry are good (the sessions row is checked separately). */
function parseSession(token: string | undefined | null): { sid: string; user: string } | null {
  if (!token || !(process.env.APP_USERS || process.env.APP_PASSWORD_HASH)) return null;
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [expS, sid, u, mac] = parts;
  const exp = Number(expS);
  if (!exp || !mac || !/^[0-9a-f]{32}$/.test(sid) || exp * 1000 < Date.now() || (u !== SOLO_USER && !USER_RE.test(u))) return null;
  const want = createHmac('sha256', key()).update(`${exp}.${sid}.${u}`).digest();
  let got: Buffer;
  try {
    got = Buffer.from(mac, 'base64url');
  } catch {
    return null;
  }
  return got.length === want.length && timingSafeEqual(got, want) ? { sid, user: u } : null;
}

export const sessionId = (token: string | undefined | null): string | null => parseSession(token)?.sid ?? null;
/** The signed-in user ('*' in single-password mode), or null when the cookie is missing, expired or forged. */
export const sessionUser = (token: string | undefined | null): string | null => parseSession(token)?.user ?? null;
export const verifySession = (token: string | undefined | null): boolean => parseSession(token) !== null;

export async function checkPassword(password: string, username = ''): Promise<boolean> {
  if (!password) return false;
  const list = users();
  const name = username.trim().toLowerCase();
  // team logins made in the app (lib/team.ts app_users) come after APP_USERS
  const hash = list.size ? list.get(name) || (await (await import('./team')).dbHash(name)) : process.env.APP_PASSWORD_HASH;
  if (!hash) return false;
  const bcrypt = (await import('bcryptjs')).default;
  return bcrypt.compare(password, hash);
}
