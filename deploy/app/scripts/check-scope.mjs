// Self-check for per-user sessions (lib/auth.ts) and brand scope (lib/scope.ts): who a cookie belongs to, which
// brands that person sees, and that tampered / old cookies and other people's brands are refused.
// Run: node scripts/check-scope.mjs
import assert from 'node:assert/strict';
import { createHmac, createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import ts from 'typescript';

mkdirSync('.local/check-scope', { recursive: true });
writeFileSync('.local/check-scope/brands.json', readFileSync('../brands.json'));
// no database here: lib/team.ts then falls back to the owners in brands.json
writeFileSync('.local/check-scope/db.mjs', "export const q = async () => { throw new Error('no database in this check'); };\n");
for (const f of ['auth', 'scope', 'brands', 'team']) {
  const js = ts.transpileModule(readFileSync(`lib/${f}.ts`, 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, resolveJsonModule: true } })
    .outputText.replace(/from '\.\/(auth|brands|team|db)'/g, "from './$1.mjs'").replace("from '../brands.json'", "from './brands.json' with { type: 'json' }");
  writeFileSync(`.local/check-scope/${f}.mjs`, js);
}
const env = (o) => { for (const k of ['APP_USERS', 'APP_PASSWORD_HASH', 'APP_ADMINS']) delete process.env[k]; Object.assign(process.env, o); };
env({ APP_USERS: 'danmejia:$2b$10$aaaaaaaaaaaaaaaaaaaaaa,jamesepale:$2b$10$bbbbbbbbbbbbbbbbbbbbbb,ops:$2b$10$cccccccccccccccccccccc' });
const { signSession, sessionUser, SOLO_USER } = await import(new URL('../.local/check-scope/auth.mjs', import.meta.url));
const { userBrands, scope, ownBrand } = await import(new URL('../.local/check-scope/scope.mjs', import.meta.url));
const req = (token, url = 'http://x/api') => new Request(url, { headers: token ? { cookie: `a=1; dan_session=${encodeURIComponent(token)}` } : {} });

// sessions carry the user and can't be edited
const SID = 'a'.repeat(32);
const dan = signSession(SID, 'DanMejia');
assert.equal(sessionUser(dan), 'danmejia');
const [exp, , , mac] = dan.split('.');
assert.equal(sessionUser(`${exp}.${SID}.jamesepale.${mac}`), null); // swapped user, same mac
assert.equal(sessionUser(`${Number(exp) + 999}.${SID}.danmejia.${mac}`), null); // extended expiry
assert.equal(sessionUser(`${exp}.${'b'.repeat(32)}.danmejia.${mac}`), null); // swapped session id
assert.equal(sessionUser('garbage'), null);
assert.equal(sessionUser(signSession(SID, 'dan', Date.now() - 40 * 86400e3)), null); // expired
// an old "<exp>.<mac>" cookie is refused once there are named users
const k = createHash('sha256').update('dan-autopilot-session:' + process.env.APP_USERS).digest();
const oldExp = Math.floor(Date.now() / 1000) + 3600;
assert.equal(sessionUser(`${oldExp}.${createHmac('sha256', k).update(String(oldExp)).digest('base64url')}`), null);

// brands per user: brands.json owners; nobody else's; unknown users see nothing
assert.deepEqual(userBrands('danmejia'), ['dan', 'depthme']);
assert.deepEqual(userBrands('jamesepale'), ['james']);
assert.deepEqual(userBrands('ops'), []);
assert.deepEqual(userBrands(null), []);
process.env.APP_ADMINS = 'ops';
assert.deepEqual(userBrands('ops'), ['dan', 'depthme', 'james']);

// scope(): from the cookie, ?brand= only narrows inside the user's own brands
assert.deepEqual(scope(req(dan)), ['dan', 'depthme']);
assert.deepEqual(scope(req(dan), 'depthme'), ['depthme']);
assert.deepEqual(scope(req(dan), 'james'), ['dan', 'depthme']); // asking for someone else's brand gets your own
assert.deepEqual(scope(req(signSession(SID, 'jamesepale'))), ['james']);
assert.deepEqual(scope(req(null)), []);
assert.equal(ownBrand(req(dan), 'james'), null);
assert.equal(ownBrand(req(dan), 'dan'), 'dan');

// single-password mode: one person, every brand; cookies from before revocable sessions are refused
env({ APP_PASSWORD_HASH: '$2b$10$solosolosolosolosolosolo' });
const solo = signSession(SID, SOLO_USER);
assert.equal(sessionUser(solo), SOLO_USER);
assert.deepEqual(scope(req(solo)), ['dan', 'depthme', 'james']);
const k2 = createHash('sha256').update('dan-autopilot-session:' + process.env.APP_PASSWORD_HASH).digest();
assert.equal(sessionUser(`${oldExp}.${createHmac('sha256', k2).update(String(oldExp)).digest('base64url')}`), null);

console.log('check-scope: ok');
