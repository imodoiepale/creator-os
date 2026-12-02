import { q } from './db';
import { BRAND_IDS, BRANDS, type Brand } from './brands';
import { SOLO_USER } from './auth';

// Team members and roles per brand (schema.sql app_users / team_members).
//   owner  approves / rejects, manages the brand's team
//   editor gets rejected pieces, writes the fix notes, sends them to Claude
// One person may hold both. Admins (APP_ADMINS) and the single-password login are owner+editor everywhere.
// brands.json `owners` still count (owner+editor) for a brand that has no team row for that person.
// The table is cached per process and refreshed every 20 s (userBrands is sync and runs on every request).
// ponytail: a role change takes up to 20 s to reach every process; upgrade = LISTEN/NOTIFY.

export type Role = 'owner' | 'editor';
export const ROLES: Role[] = ['owner', 'editor'];
export interface Member { brand: Brand; username: string; roles: Role[]; display_name: string | null; avatar: string | null; has_password: boolean }

type Cache = { at: number; roles: Map<string, Map<Brand, Role[]>>; hashes: Map<string, string>; loading?: Promise<void> };
const g = globalThis as unknown as { __danTeam?: Cache };
const cache = (): Cache => (g.__danTeam ||= { at: 0, roles: new Map(), hashes: new Map() });
const TTL = 20_000;

export function refreshTeam(force = false): Promise<void> {
  const c = cache();
  if (!force && Date.now() - c.at < TTL) return Promise.resolve();
  if (c.loading && !force) return c.loading;
  c.loading = (async () => {
    try {
      const rows = await q<{ brand: string; username: string; roles: Role[] }>(`SELECT brand, username, roles FROM team_members`);
      const users = await q<{ username: string; password_hash: string | null }>(`SELECT username, password_hash FROM app_users`);
      const roles = new Map<string, Map<Brand, Role[]>>();
      for (const r of rows) {
        if (!roles.has(r.username)) roles.set(r.username, new Map());
        roles.get(r.username)!.set(r.brand, r.roles.filter((x): x is Role => ROLES.includes(x as Role)));
      }
      c.roles = roles;
      c.hashes = new Map(users.filter((u) => u.password_hash).map((u) => [u.username, u.password_hash!]));
      c.at = Date.now();
    } catch (e) {
      // table not migrated yet / db down: keep what we had (brands.json owners still work)
      console.log('[team] load failed:', (e as Error).message);
      c.at = Date.now() - TTL + 5000;
    } finally {
      c.loading = undefined;
    }
  })();
  return c.loading;
}

const admins = () => (process.env.APP_ADMINS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

/** The roles `user` holds on `brand` (empty = no access). */
export function rolesOf(user: string | null, brand: Brand): Role[] {
  if (!user) return [];
  if (user === SOLO_USER || admins().includes(user)) return ['owner', 'editor'];
  void refreshTeam();
  const row = cache().roles.get(user)?.get(brand);
  if (row) return row;
  return (BRANDS[brand]?.owners || []).map((o) => o.toLowerCase()).includes(user) ? ['owner', 'editor'] : [];
}

export const brandsOf = (user: string | null): Brand[] => BRAND_IDS.filter((b) => rolesOf(user, b).length > 0);
export const can = (user: string | null, brand: Brand, role: Role) => rolesOf(user, brand).includes(role);

/** bcrypt hash of a team login made in the app (null = not one; APP_USERS is checked first by lib/auth). */
export async function dbHash(username: string): Promise<string | null> {
  await refreshTeam();
  return cache().hashes.get(username) || null;
}

export async function members(brands: Brand[]): Promise<Member[]> {
  if (!brands.length) return [];
  return q<Member>(
    `SELECT t.brand, t.username, t.roles, u.display_name, u.avatar, (u.password_hash IS NOT NULL) AS has_password
     FROM team_members t LEFT JOIN app_users u ON u.username = t.username
     WHERE t.brand = ANY($1::text[]) ORDER BY t.brand, ('owner' = ANY(t.roles)) DESC, t.username`, [brands]);
}

/** Pictures and names for a list of usernames (header, piece badges). */
export async function people(names: string[]): Promise<Record<string, { name: string | null; avatar: string | null }>> {
  if (!names.length) return {};
  const rows = await q<{ username: string; display_name: string | null; avatar: string | null }>(
    `SELECT username, display_name, avatar FROM app_users WHERE username = ANY($1::text[])`, [names]);
  return Object.fromEntries(rows.map((r) => [r.username, { name: r.display_name, avatar: r.avatar }]));
}

export const USERNAME = /^[a-z0-9._-]{3,32}$/;
export const AVATAR = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export async function upsertMember(brand: Brand, username: string, roles: Role[], by: string,
  extra: { password?: string; display_name?: string; avatar?: string | null }): Promise<void> {
  const hash = extra.password ? (await import('bcryptjs')).default.hashSync(extra.password, 12) : null;
  await q(
    `INSERT INTO app_users (username, display_name, avatar, password_hash) VALUES ($1,$2,$3,$4)
     ON CONFLICT (username) DO UPDATE SET
       display_name = coalesce($2, app_users.display_name),
       avatar = CASE WHEN $5 THEN $3 ELSE app_users.avatar END,
       password_hash = coalesce($4, app_users.password_hash)`,
    [username, extra.display_name ?? null, extra.avatar ?? null, hash, extra.avatar !== undefined]);
  await q(
    `INSERT INTO team_members (brand, username, roles, added_by) VALUES ($1,$2,$3,$4)
     ON CONFLICT (brand, username) DO UPDATE SET roles = EXCLUDED.roles`, [brand, username, roles, by]);
  await refreshTeam(true);
}

export async function removeMember(brand: Brand, username: string): Promise<void> {
  await q(`DELETE FROM team_members WHERE brand=$1 AND username=$2`, [brand, username]);
  await refreshTeam(true);
}

/** Owners and editors of a brand (for "who gets this"). */
export async function brandPeople(brand: Brand, role: Role): Promise<string[]> {
  await refreshTeam();
  const out: string[] = [];
  for (const [u, m] of cache().roles) if (m.get(brand)?.includes(role)) out.push(u);
  return out;
}
