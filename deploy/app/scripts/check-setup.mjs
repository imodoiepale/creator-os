// Self-check for lib/setup.ts (the /setup checklist): key presence -> ok/missing, optional items do not count,
// live checks are used only once keys are present, and no key VALUE ever appears in the output.
// Run: node scripts/check-setup.mjs
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import ts from 'typescript';

const out = '.local/check-setup';
mkdirSync(out, { recursive: true });
writeFileSync(`${out}/db.mjs`, `export async function q(sql) { return [{ n: globalThis.__tables ?? '4' }]; }`);
writeFileSync(`${out}/postiz.mjs`, `export const postizConfigured = () => !!process.env.POSTIZ_API_KEY;
export async function cachedIntegrations() { return [{ identifier: 'tiktok', disabled: false }, { identifier: 'instagram-standalone', disabled: false }, { identifier: 'x', disabled: true }]; }`);
writeFileSync(`${out}/setup.mjs`, ts.transpileModule(readFileSync('lib/setup.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
  .outputText.replace(/from '@\/lib\/(\w+)'/g, "from './$1.mjs'"));
globalThis.fetch = async () => new Response(JSON.stringify({ instance: { state: 'close' } }));
const { setupStatus, ITEMS } = await import(new URL(`../${out}/setup.mjs`, import.meta.url));

const SECRET = 'sk-ant-oat01-SHOULD-NEVER-LEAK';
const env = { DOMAIN: 'x.com', POSTGRES_PASSWORD: 'p', APP_DB_PASSWORD: 'p', HERMES_API_KEY: 'h', WA_BRIDGE_TOKEN: 't', CLAUDE_CODE_OAUTH_TOKEN: SECRET, RUNPOD_API_KEY: ' ' };
Object.assign(process.env, env);
let s = await setupStatus(env);
const by = Object.fromEntries(s.items.map((i) => [i.id, i]));
assert.equal(by.core.ok, true);
assert.equal(by.claude.ok, true);
assert.deepEqual(by.runpod.missing, ['RUNPOD_API_KEY', 'RUNPOD_ENDPOINT_ID'], 'blank value counts as missing');
assert.equal(by.database.ok, true);
assert.equal(by.channels.ok, false, 'no Postiz key -> channels not ok');
assert.equal(by.whatsapp.ok, false);
assert.equal(s.total, ITEMS.filter((i) => !i.optional).length);
assert.ok(!JSON.stringify(s).includes(SECRET), 'never leaks a value');

env.POSTIZ_API_URL = 'https://post.x.com/api'; env.POSTIZ_API_KEY = 'k'; process.env.POSTIZ_API_KEY = 'k';
globalThis.__tables = '3';
s = await setupStatus(env);
const by2 = Object.fromEntries(s.items.map((i) => [i.id, i]));
assert.equal(by2.channels.ok, true);
assert.match(by2.channels.detail, /2 connected: tiktok, instagram/);
assert.equal(by2.database.ok, false);
assert.match(by2.database.detail, /1 security table/);
for (const i of ITEMS) assert.ok(i.guide.steps.length > 0, `${i.id} has a guide`);
console.log(`check-setup: ok (${s.done}/${s.total} in the sample)`);
