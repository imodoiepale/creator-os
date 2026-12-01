// Self-check for the P5 SQL (characters, character_assets, loras, the consent gate on jobs) and lib/characters.ts's
// quote: an in-memory PGlite with deploy/schema.sql. Run: node scripts/check-characters.mjs
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';

const db = await PGlite.create();
const schema = readFileSync('../schema.sql', 'utf8');
await db.exec(schema);
await db.exec(schema); // re-runnable

const refused = async (sql, re) => {
  await assert.rejects(db.exec(sql), (e) => re.test(e.message), sql);
};
const signed = `'{"rights":"owned","file_key":"characters/x/consent/release.pdf","by":"James","at":"2026-12-01T10:00:00Z"}'`;

await db.exec(`
  INSERT INTO characters (id, brand, name, trigger, kind, consent) VALUES
    ('a0000000-0000-0000-0000-000000000001','dan','Nia (no release)','nia_real','real','{"rights":"owned"}'),
    ('a0000000-0000-0000-0000-000000000002','dan','Nia (signed)','nia_signed','real',${signed}),
    ('a0000000-0000-0000-0000-000000000003','dan','Robo','robo_mascot','fictional','{"rights":"owned"}'),
    ('a0000000-0000-0000-0000-000000000004','dan','Famous','famous_one','real',${signed});
  UPDATE characters SET public_figure = true WHERE trigger = 'famous_one';
  INSERT INTO loras (id, character_id, quote_usd, approved_by) VALUES
    ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001',1.64,'james'),
    ('b0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000002',1.64,'james'),
    ('b0000000-0000-0000-0000-000000000003','a0000000-0000-0000-0000-000000000003',1.64,'james'),
    ('b0000000-0000-0000-0000-000000000004','a0000000-0000-0000-0000-000000000004',1.64,'james');
`);

// consent_ok on its own
const ok = async (k, pf, c) => (await db.query(`SELECT consent_ok($1,$2,$3::jsonb) v`, [k, pf, c])).rows[0].v;
assert.equal(await ok('fictional', false, '{"rights":"owned"}'), true);
assert.equal(await ok('fictional', false, '{"rights":"unclear"}'), false); // refs must still be owned/licensed
assert.equal(await ok('real', false, '{"rights":"licensed"}'), false);     // no signed release
assert.equal(await ok('real', false, signed.slice(1, -1)), true);
assert.equal(await ok('real', true, signed.slice(1, -1)), false);         // public figures: never
assert.equal(await ok('real', null, signed.slice(1, -1)), false);         // unknown counts as a public figure

// lora_train: the gate in the database
await refused(`INSERT INTO jobs (kind, payload) VALUES ('lora_train','{"lora_id":"b0000000-0000-0000-0000-000000000001"}')`, /no consent record/);
await refused(`INSERT INTO jobs (kind, payload) VALUES ('lora_train','{"lora_id":"b0000000-0000-0000-0000-000000000004"}')`, /public figure/);
await refused(`INSERT INTO jobs (kind, payload) VALUES ('lora_train','{}')`, /needs payload.lora_id/);
await db.exec(`INSERT INTO jobs (kind, payload) VALUES ('lora_train','{"lora_id":"b0000000-0000-0000-0000-000000000002"}'),
                                                    ('lora_train','{"lora_id":"b0000000-0000-0000-0000-000000000003"}')`);
// an approval is required to exist on the lora row
await refused(`INSERT INTO loras (character_id, quote_usd, approved_by) VALUES ('a0000000-0000-0000-0000-000000000003', 1, NULL)`, /null value/);
await db.exec(`UPDATE loras SET approved_by = '' WHERE id = 'b0000000-0000-0000-0000-000000000003'`);
await refused(`INSERT INTO jobs (kind, payload) VALUES ('lora_train','{"lora_id":"b0000000-0000-0000-0000-000000000003"}')`, /approved quote/);

// ugc_gen: saved character and one image
await refused(`INSERT INTO jobs (kind, payload) VALUES ('ugc_gen','{"mode":"character","character_id":"a0000000-0000-0000-0000-000000000001"}')`, /no consent record/);
await db.exec(`INSERT INTO jobs (kind, payload) VALUES ('ugc_gen','{"mode":"character","character_id":"a0000000-0000-0000-0000-000000000003"}')`);
await refused(`INSERT INTO jobs (kind, payload) VALUES ('ugc_gen','{"mode":"one_image","image_key":"characters/x/refs/a.jpg"}')`, /no consent record/);
await refused(`INSERT INTO jobs (kind, payload) VALUES ('ugc_gen','{"mode":"one_image","subject":{"kind":"real","public_figure":false,"consent":{"rights":"owned"}}}')`, /no consent record/);
await refused(`INSERT INTO jobs (kind, payload) VALUES ('ugc_gen','{"mode":"whatever"}')`, /mode must be/);
await db.exec(`INSERT INTO jobs (kind, payload) VALUES ('ugc_gen', jsonb_build_object('mode','one_image','subject',
  jsonb_build_object('kind','real','public_figure',false,'consent',${signed}::jsonb)))`);
// revoking consent stops an existing job from being re-written (the orchestrator's next payload update fails)
await db.exec(`UPDATE characters SET consent = '{}' WHERE trigger = 'robo_mascot'`);
await refused(`UPDATE jobs SET payload = payload || '{"stage":"gpu"}' WHERE kind='ugc_gen' AND payload->>'mode'='character'`, /no consent record/);
// other job kinds are untouched by the gate
await db.exec(`INSERT INTO jobs (kind, payload) VALUES ('plan','{}')`);

// keys stay inside the character's folder; bad triggers are refused
await db.exec(`INSERT INTO character_assets (character_id, kind, r2_key) VALUES
  ('a0000000-0000-0000-0000-000000000002','ref','characters/a0000000-0000-0000-0000-000000000002/refs/01.jpg')`);
await refused(`INSERT INTO character_assets (character_id, kind, r2_key) VALUES
  ('a0000000-0000-0000-0000-000000000002','ref','characters/a0000000-0000-0000-0000-000000000003/refs/01.jpg')`, /check/);
await refused(`INSERT INTO character_assets (character_id, kind, r2_key) VALUES
  ('a0000000-0000-0000-0000-000000000002','ref','characters/a0000000-0000-0000-0000-000000000002/refs/../../x')`, /check/);
await refused(`INSERT INTO characters (brand, name, trigger, kind) VALUES ('dan','x','Bad Trigger','fictional')`, /check/);
await refused(`UPDATE loras SET r2_key = 'models/loras/other.safetensors' WHERE id = 'b0000000-0000-0000-0000-000000000002'`, /check/);

// lib/characters.ts: the quote shown before a person approves training
mkdirSync('.local/check-characters', { recursive: true });
const js = ts.transpileModule(readFileSync('lib/characters.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
  .outputText.replace(/^import .*$/gm, '');
writeFileSync('.local/check-characters/characters.mjs', js);
const { quote, gateWhy } = await import(new URL('../.local/check-characters/characters.mjs', import.meta.url));
const qt = quote(3000);
assert.ok(qt.usd > 1 && qt.usd < 4, `3000 steps should be about one A100-hour, got ${qt.usd}`);
assert.ok(quote(6000).usd > qt.usd);
assert.equal(gateWhy({ kind: 'real', public_figure: false, consent: { rights: 'owned' } }) !== null, true);
assert.equal(gateWhy({ kind: 'fictional', public_figure: false, consent: { rights: 'owned' } }), null);

console.log('check-characters ok');
process.exit(0);
