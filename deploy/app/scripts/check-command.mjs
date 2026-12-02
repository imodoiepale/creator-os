// Self-check for the Command Center SQL (P1 + P2): an in-memory PGlite with deploy/schema.sql (applied twice: it must
// be re-runnable), then the creator_events NOTIFY triggers, usage_events + budgets, and lib/usage.ts meter(),
// lib/command.ts command() / detail() must return the expected numbers. Run: node scripts/check-command.mjs
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const db = await PGlite.create();
const schema = readFileSync('../schema.sql', 'utf8');
await db.exec(schema);
await db.exec(schema); // re-runnable

// 1. triggers: status changes + usage inserts NOTIFY creator_events; non-status updates stay quiet
const got = [];
await db.listen('creator_events', (p) => got.push(JSON.parse(p)));
await db.exec(`
  INSERT INTO sources (id, drive_file_id, title, status, brand) VALUES ('00000000-0000-0000-0000-000000000001','d1','Talk','transcribing','dan');
  INSERT INTO pieces (id, source_id, format, recipe, status, brand, stage_times, title) VALUES
    ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','9x16','dan-shorts-chop','ready','dan',
     jsonb_build_object('ready', now()), 'Short one'),
    ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','9x16','dan-shorts-chop','qa_failed','dan','{}','Bad one');
  INSERT INTO jobs (id, kind, source_id, status, result, started_at, eta_at) VALUES
    ('20000000-0000-0000-0000-000000000001','transcribe','00000000-0000-0000-0000-000000000001','running',NULL, now() - interval '2 hours', now() - interval '1 hour'),
    ('20000000-0000-0000-0000-000000000002','plan','00000000-0000-0000-0000-000000000001','failed','{"error":"claude timed out"}',NULL,NULL);
  UPDATE sources SET title = 'Talk (renamed)' WHERE id = '00000000-0000-0000-0000-000000000001';
  UPDATE sources SET status = 'planning' WHERE id = '00000000-0000-0000-0000-000000000001';
`);
await new Promise((r) => setTimeout(r, 50));
const kinds = got.map((e) => `${e.t}:${e.status}`);
assert.deepEqual(kinds, ['source:transcribing', 'piece:ready', 'piece:qa_failed', 'job:running', 'job:failed', 'source:planning'], kinds.join(','));
assert.equal(got[3].kind, 'transcribe');
assert.equal(got[1].brand, 'dan');

// 2. usage rows (orchestrator shape: brand from the piece when not given) + its NOTIFY
got.length = 0;
await db.exec(`
  INSERT INTO usage_events (provider, kind, brand, job_id, gpu_s, usd, est) VALUES ('runpod','transcribe','dan','20000000-0000-0000-0000-000000000001',240,0.13,true);
  INSERT INTO usage_events (provider, kind, model, brand, piece_id, tokens_in, tokens_out, cached_tokens, usd)
    VALUES ('claude','copy','claude-opus-5-5','dan','10000000-0000-0000-0000-000000000001',1000,500,200,17.5);
  INSERT INTO usage_events (provider, kind, brand, chars, usd, est) VALUES ('fish','tts','depthme',1000,0.015,true);
  INSERT INTO usage_events (provider, kind, usd, ts) VALUES ('openrouter','copy',5, now() - interval '2 days');
`);
await new Promise((r) => setTimeout(r, 50));
assert.equal(got.filter((e) => e.t === 'usage').length, 4);
assert.equal(got[1].tokens, 1500);
await assert.rejects(db.exec(`INSERT INTO usage_events (provider, kind) VALUES ('nope','x')`)); // provider check

// 3. the app's SQL over a socket (lib/db.ts uses pg)
const server = new PGLiteSocketServer({ db, port: 5440, host: '127.0.0.1' });
await server.start();
process.env.DATABASE_URL = 'postgres://postgres:postgres@127.0.0.1:5440/postgres';
process.env.PG_POOL_MAX = '1';
mkdirSync('.local/check-command', { recursive: true });
process.env.STORAGE_MODE = 'local'; // mediaUrl() for the piece video, no R2
for (const f of ['db', 'reports', 'usage', 'storage', 'command']) {
  const js = ts.transpileModule(readFileSync(`lib/${f}.ts`, 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
    .outputText.replace(/from '\.\/(db|reports|usage|storage)'/g, "from './$1.mjs'");
  writeFileSync(`.local/check-command/${f}.mjs`, js);
}
const { meter } = await import(new URL('../.local/check-command/usage.mjs', import.meta.url));
const { command, detail } = await import(new URL('../.local/check-command/command.mjs', import.meta.url));
const { pool } = await import(new URL('../.local/check-command/db.mjs', import.meta.url));

const ALL = ['dan', 'depthme', 'james'];
const m = await meter(ALL);
const p = Object.fromEntries(m.providers.map((x) => [x.provider, x]));
assert.equal(m.usd_today, 17.645); // the 2-day-old openrouter row is not today
assert.equal(p.claude.usd, 17.5);
assert.equal(p.claude.budget, 20);
assert.equal(p.claude.tokens, 1500);
assert.equal(p.runpod.gpu_s, 240);
assert.equal(p.openrouter.calls, 0); // budget row only
assert.equal(p.hermes.usd, 0);
assert.equal(m.tokens_per_min, 150);
assert.equal((await meter(['depthme'])).usd_today, 0.015);

const c = await command(ALL);
assert.equal(c.kpis.made_today, 1);
assert.equal(c.kpis.ready, 1);
assert.equal(c.kpis.target_today, null); // no brand_slots
assert.equal(c.kpis.error_rate, 1); // 1 failed of 1 finished job in 24 h
const ids = c.alerts.map((a) => a.id);
assert.ok(ids.includes('budget:claude'), ids.join()); // 17.5 of 20 = 87 % -> warn
assert.equal(c.alerts.find((a) => a.id === 'budget:claude').level, 'warn');
assert.ok(ids.includes('job:20000000-0000-0000-0000-000000000002'));
assert.ok(ids.includes('piece:10000000-0000-0000-0000-000000000002'));
assert.ok(c.alerts.some((a) => a.level === 'warn' && a.text.includes('past its ETA')));

assert.equal(c.world.views_weekly.length, 8); // 8 weeks, empty ones included
assert.deepEqual(c.world.posted_7d, []);
assert.equal(c.world.thumbs.length, 0); // no thumb_key yet
assert.equal(c.world.lessons, 0);

const st = await detail('station:plan', ALL);
assert.equal(st.items.rows.length, 1);
assert.equal(st.items.d[0], 'job:20000000-0000-0000-0000-000000000002');
assert.equal(st.logs[0].text, 'claude timed out');
const br = await detail('brand:dan', ALL);
assert.equal(br.items.rows.length, 2);
assert.equal(br.cost.reduce((a, x) => a + x.usd, 0), 17.63);
const lm = await detail('landmark:runpod', ALL);
assert.equal(lm.items.rows.length, 1);
assert.equal(lm.overview[0][1], '$0.13');
const pc = await detail('piece:10000000-0000-0000-0000-000000000001', ALL);
assert.equal(pc.cost[0].usd, 17.5);
assert.ok(pc.timeline.some((t) => t.text === 'entered ready'));
assert.equal(pc.media, undefined); // no video_key / thumb_key on this seed piece
// "How it was made": the source's transcribe + plan jobs show on the piece, with the plan's error
assert.deepEqual(pc.process.steps.map((s) => s.kind), ['transcribe', 'plan']);
assert.match(pc.process.steps[1].how, /claude timed out/);
assert.ok(pc.process.stages.some((s) => s.name === 'Ready for review'));
const sc = await detail('source:00000000-0000-0000-0000-000000000001', ALL);
assert.equal(sc.items.rows.length, 2);
assert.equal(sc.cost[0].label, 'runpod'); // via its transcribe job
assert.equal(await detail('piece:not-a-uuid', ALL), null);
assert.equal(await detail("brand:x'; drop table pieces;--", ALL), null);
assert.equal(await detail('nope:1', ALL), null);

// per-user scope: James's session sees none of Dan's rows, by list or by id
const j = await command(['james']);
assert.equal(j.kpis.ready, 0);
assert.equal(j.meter.usd_today, 0);
assert.equal(j.alerts.filter((a) => !a.id.startsWith('budget:')).length, 0);
assert.equal(await detail('piece:10000000-0000-0000-0000-000000000001', ['james']), null);
assert.equal(await detail('source:00000000-0000-0000-0000-000000000001', ['james']), null);
assert.equal(await detail('job:20000000-0000-0000-0000-000000000002', ['james']), null);
assert.equal(await detail('brand:dan', ['james']), null);
assert.equal((await detail('station:plan', ['james'])).items.rows.length, 0);
assert.equal((await detail('landmark:runpod', ['james'])).items.rows.length, 0);
assert.equal((await command([])).kpis.ready, 0); // owns nothing -> sees nothing

await pool().end();
await server.stop();
await db.close();
console.log('check-command: ok');
