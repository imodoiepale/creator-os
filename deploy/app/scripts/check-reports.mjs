// Self-check for lib/reports.ts (Factory -> Live + Reports SQL): an in-memory PGlite with deploy/schema.sql, a few
// seed rows, then factory() and reports() must return the expected numbers. Run: node scripts/check-reports.mjs
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const db = await PGlite.create();
await db.exec(readFileSync('../schema.sql', 'utf8'));
const server = new PGLiteSocketServer({ db, port: 5439, host: '127.0.0.1' });
await server.start();
process.env.DATABASE_URL = 'postgres://postgres:postgres@127.0.0.1:5439/postgres';
process.env.PG_POOL_MAX = '1'; // PGlite is single-connection

await db.exec(`
  INSERT INTO sources (id, drive_file_id, title, status, track, brand, kind) VALUES
    ('00000000-0000-0000-0000-000000000001','u1','Flare Creatives / a.mp4','done','ugc','dan','ugc'),
    ('00000000-0000-0000-0000-000000000002','u2','Flare Creatives / b.mp4','rendering','ugc','dan',NULL),
    ('00000000-0000-0000-0000-000000000003','t1','Talk','rendering',NULL,'dan','talk'),
    ('00000000-0000-0000-0000-000000000004','n1','New one','new',NULL,'depthme',NULL);
  INSERT INTO pieces (id, source_id, format, recipe, status, brand, stage_times, meta) VALUES
    ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','9x16','ugc-refresh','ready','dan',
      jsonb_build_object('queued', now() - interval '90 seconds'),
      '{"ugc":true,"creator_file":"Flare Creatives / a.mp4","repurposed":["x"],
        "copy":{"opus":{"ok":true,"ms":12000},"free":{"ok":false,"error":"hit your limit","ms":"oops"},
                "picked":{"title":{"writer":"opus","i":0}}}}'),
    ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002','9x16','ugc-refresh','rendering','dan','{}',NULL),
    ('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000003','16x9','dan-cinematic-edit','posted','dan',
      jsonb_build_object('ready', now() - interval '1 day'),'{"repurposed":"not-an-array"}'),
    ('10000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000003','9x16','dan-shorts-chop','planned','dan','{}',NULL);
  INSERT INTO jobs (kind, source_id, piece_id, status, result, started_at, finished_at) VALUES
    ('transcribe','00000000-0000-0000-0000-000000000003',NULL,'done','{"seconds":240,"cost_usd":0.05}', now() - interval '300 seconds', now() - interval '50 seconds'),
    ('plan','00000000-0000-0000-0000-000000000003',NULL,'done','{"cost_usd":1.25}', now() - interval '40 seconds', now() - interval '10 seconds'),
    ('render',NULL,'10000000-0000-0000-0000-000000000003','done','{"seconds":"n/a","cost_usd":0.2}', now() - interval '500 seconds', now() - interval '100 seconds'),
    ('render',NULL,'10000000-0000-0000-0000-000000000004','queued',NULL,NULL,NULL),
    ('render',NULL,'10000000-0000-0000-0000-000000000004','failed','{"error":"x"}',NULL,NULL);
`);

// compile lib/reports.ts + lib/db.ts to ESM next to node_modules (.local is gitignored) and import them
mkdirSync('.local/check-reports', { recursive: true });
for (const f of ['db', 'reports']) {
  const js = ts.transpileModule(readFileSync(`lib/${f}.ts`, 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
    .outputText.replace(/from '\.\/db'/g, "from './db.mjs'");
  writeFileSync(`.local/check-reports/${f}.mjs`, js);
}
const { factory, reports } = await import(new URL('../.local/check-reports/reports.mjs', import.meta.url));
const { pool } = await import(new URL('../.local/check-reports/db.mjs', import.meta.url));

const f = await factory(['dan', 'depthme']);
const st = Object.fromEntries(f.stations.map((s) => [s.id, s]));
assert.equal(f.stations.length, 10);
assert.equal(st.inbox.count, 1);
assert.equal(st.intake.count, 1); // one UGC refresh running
assert.equal(st.intake.median_s, 90);
assert.equal(st.transcribe.median_s, 250);
assert.equal(st.plan.median_s, 30);
assert.equal(st.render.count, 1);
assert.equal(st.render.failed, 1);
assert.equal(st.copy.count, 0); // the one ready piece has copy
assert.equal(st.ready.count, 1);
assert.equal(st.posted.count, 1);
assert.equal(f.gpu_today_usd, 0.25);
assert.equal(f.claude_today_usd, 1.25);
assert.equal((await factory(['depthme'])).stations.find((s) => s.id === 'render').count, 0);

const r = await reports(['dan', 'depthme'], 30);
const t = Object.fromEntries(r.timings.map((x) => [`${x.kind}/${x.format}`, x]));
assert.equal(t['transcribe/'].median_s, 250);
assert.equal(t['transcribe/'].gpu_s, 240);
assert.equal(t['render/16x9'].median_s, 400);
assert.equal(t['render/16x9'].gpu_s, null); // non-numeric seconds are ignored, not an error
assert.equal(t['render/9x16'].failed, 1);
assert.deepEqual(r.spend, { gpu_usd: 0.25, claude_usd: 1.25, jobs: 4 });
assert.equal(r.by_brand.find((x) => x.status === 'posted').n, 1);
assert.equal(r.weekly.length, 8); // 8 weeks x 1 brand with pieces
assert.equal(r.weekly.reduce((a, w) => a + w.made, 0), 2);
assert.equal(r.ugc.length, 1);
assert.deepEqual({ ...r.ugc[0], last_at: undefined }, {
  brand: 'dan', creator: 'Flare Creatives', received: 2, processing: 1, ready: 1, approved: 0, scheduled: 0, posted: 0,
  failed: 0, rejected: 0, repurposed: 1, used: [], last_at: undefined,
});
const w = Object.fromEntries(r.writers.rows.map((x) => [x.writer, x]));
assert.equal(w.opus.title_picks, 1);
assert.equal(w.opus.median_ms, 12000);
assert.equal(w.free.failed, 1);
assert.equal(w.free.limit_hits, 1);
assert.equal(w.free.median_ms, null);
assert.deepEqual({ with_copy: r.writers.with_copy, picked: r.writers.picked }, { with_copy: 1, picked: 1 });

await pool().end();
await server.stop();
await db.close();
console.log('check-reports: ok');
