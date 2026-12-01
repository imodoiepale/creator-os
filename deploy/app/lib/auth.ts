import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

// Login. APP_USERS = 'name:bcrypt,name:bcrypt' (npm run hash-password), one entry per person
// (danmejia, jamesepale). Without APP_USERS the old single APP_PASSWORD_HASH still works.
// The session cookie is "<expiry>.<hmac>" signed with a key derived from those hashes,
// so changing any password logs every device out and no extra secret is needed.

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

export function signSession(now = Date.now()): string {
  const exp = Math.floor(now / 1000) + SESSION_DAYS * 86400;
  const mac = createHmac('sha256', key()).update(String(exp)).digest('base64url');
  return `${exp}.${mac}`;
}

export function verifySession(token: string | undefined | null): boolean {
  if (!token || !(process.env.APP_USERS || process.env.APP_PASSWORD_HASH)) return false;
  const [expS, mac] = token.split('.');
  const exp = Number(expS);
  if (!exp || !mac || exp * 1000 < Date.now()) return false;
  const want = createHmac('sha256', key()).update(String(exp)).digest();
  let got: Buffer;
  try {
    got = Buffer.from(mac, 'base64url');
  } catch {
    return false;
  }
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function checkPassword(password: string, username = ''): Promise<boolean> {
  if (!password) return false;
  const list = users();
  const hash = list.size ? list.get(username.trim().toLowerCase()) : process.env.APP_PASSWORD_HASH;
  if (!hash) return false;
  const bcrypt = (await import('bcryptjs')).default;
  return bcrypt.compare(password, hash);
}
