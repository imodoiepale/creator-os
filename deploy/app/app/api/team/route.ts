import { isBrand } from '@/lib/brands';
import { audit } from '@/lib/audit';
import { q } from '@/lib/db';
import { requestUser, scope } from '@/lib/scope';
import { BodyTooLarge, readJsonLimited } from '@/lib/security';
import { AVATAR, can, members, removeMember, ROLES, upsertMember, USERNAME, type Role } from '@/lib/team';

// Team per brand (lib/team.ts).
// GET  /api/team[?brand=]  -> {members}: every member of the brands this user sees
// POST /api/team {action:'save', brand, username, roles, password?, display_name?, avatar?}  owner only
//      (anyone may save their own name / picture / password: roles are then left as they are)
// POST /api/team {action:'remove', brand, username}  owner only; an owner cannot remove the last owner
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return Response.json({ members: await members(scope(req, new URL(req.url).searchParams.get('brand'))) });
}

export async function POST(req: Request) {
  const user = requestUser(req);
  let b: { action?: string; brand?: string; username?: string; roles?: unknown; password?: unknown; display_name?: unknown; avatar?: unknown };
  try {
    b = await readJsonLimited(req, 400 * 1024);
  } catch (e) {
    if (e instanceof BodyTooLarge) return Response.json({ error: 'picture too large' }, { status: 413 });
    throw e;
  }
  const username = String(b.username || '').trim().toLowerCase();
  if (!isBrand(b.brand) || !scope(req).includes(b.brand)) return Response.json({ error: 'not your account' }, { status: 403 });
  if (!USERNAME.test(username)) return Response.json({ error: 'username: 3-32 of a-z 0-9 . _ -' }, { status: 400 });
  const owner = can(user, b.brand, 'owner');
  const self = username === user;
  if (!owner && !self) return Response.json({ error: "only the account's owner manages the team" }, { status: 403 });
  const list = await members([b.brand]);
  const owners = list.filter((m) => m.roles.includes('owner')).map((m) => m.username);

  if (b.action === 'remove') {
    if (!owner) return Response.json({ error: 'only an owner can remove people' }, { status: 403 });
    if (owners.length === 1 && owners[0] === username) return Response.json({ error: 'the account needs at least one owner' }, { status: 409 });
    await removeMember(b.brand, username);
    await audit('team_remove', { actor: user, target: `${b.brand}:${username}` });
    return Response.json({ ok: true });
  }
  if (b.action !== 'save') return Response.json({ error: 'unknown action' }, { status: 400 });
  const current = list.find((m) => m.username === username);
  let roles = (Array.isArray(b.roles) ? b.roles : []).filter((r): r is Role => ROLES.includes(r as Role));
  if (!owner) roles = current?.roles || []; // a member editing themself keeps their roles
  if (!roles.length) return Response.json({ error: 'pick a role' }, { status: 400 });
  if (owner && owners.length === 1 && owners[0] === username && !roles.includes('owner')) return Response.json({ error: 'the account needs at least one owner' }, { status: 409 });
  const password = typeof b.password === 'string' && b.password ? b.password : undefined;
  if (password && (password.length < 8 || password.length > 256)) return Response.json({ error: 'password: at least 8 characters' }, { status: 400 });
  if (password && !self) {
    // an owner may set someone's password only when every account that login belongs to is one they own
    // (never take over a login of another brand) and it is not an APP_USERS (.env) login
    const inEnv = (process.env.APP_USERS || '').split(',').some((p) => p.split(':')[0].trim().toLowerCase() === username);
    const theirs = await q<{ brand: string }>(`SELECT brand FROM team_members WHERE username=$1`, [username]);
    if (inEnv || theirs.some((r) => !can(user, r.brand, 'owner'))) return Response.json({ error: 'that login belongs to someone else: they change their own password' }, { status: 403 });
  }
  if (!current && !password && owner) {
    // a brand-new login needs a password unless it already exists (APP_USERS or another brand)
    const known = (process.env.APP_USERS || '').split(',').some((p) => p.split(':')[0].trim().toLowerCase() === username)
      || (await members(scope(req))).some((m) => m.username === username);
    if (!known) return Response.json({ error: 'set a password for the new login' }, { status: 400 });
  }
  const avatar = b.avatar === null ? null : typeof b.avatar === 'string' ? b.avatar : undefined;
  if (avatar && (!AVATAR.test(avatar) || avatar.length > 300_000)) return Response.json({ error: 'picture must be a small PNG / JPEG / WebP' }, { status: 400 });
  const display_name = typeof b.display_name === 'string' ? b.display_name.trim().slice(0, 60) || undefined : undefined;
  await upsertMember(b.brand, username, roles, user || 'owner', { password, display_name, avatar });
  await audit('team_save', { actor: user, target: `${b.brand}:${username}`, detail: { roles, password: !!password, avatar: avatar !== undefined } });
  return Response.json({ ok: true });
}
