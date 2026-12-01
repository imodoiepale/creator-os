// Local only: pretends to be lane C's orchestrator + the GPU so the Generating view and the "ready" alerts move.
// Every TICK_S: one running render/qa finishes (piece -> ready, job done with cost_usd), the oldest queued render
// starts; when a source has nothing open it becomes done. Writes the stage_times / eta_at / started_at / finished_at
// fields proposed to lane C. Usage: DATABASE_URL=... node scripts/sim-gpu.mjs [ticks]
import pg from 'pg';
const TICK_S = Number(process.env.TICK_S || 8);
const max = Number(process.argv[2] || 40);
const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();
const vid = (await c.query(`SELECT video_key, thumb_key FROM pieces WHERE brand='dan' AND format='9x16' AND video_key IS NOT NULL AND status='ready' LIMIT 1`)).rows[0];
for (let t = 0; t < max; t++) {
  const [run] = (await c.query(`SELECT j.id, j.piece_id, j.source_id FROM jobs j WHERE j.kind IN ('render','qa') AND j.status='running' ORDER BY j.started_at LIMIT 1`)).rows;
  if (run) {
    await c.query(`UPDATE jobs SET status='done', finished_at=now(), updated_at=now(), result=coalesce(result,'{}'::jsonb) || jsonb_build_object('cost_usd', round((0.18 + random()*0.1)::numeric, 3)) WHERE id=$1`, [run.id]);
    await c.query(`UPDATE pieces SET status='ready', eta_at=NULL, stage_times=coalesce(stage_times,'{}'::jsonb) || jsonb_build_object('ready', now()), video_key=coalesce(video_key,$2), thumb_key=coalesce(thumb_key,$3), updated_at=now() WHERE id=$1`, [run.piece_id, vid?.video_key, vid?.thumb_key]);
    console.log('ready', run.piece_id);
  }
  const [q] = (await c.query(`SELECT id, piece_id FROM jobs WHERE kind='render' AND status='queued' ORDER BY created_at LIMIT 1`)).rows;
  if (q) {
    await c.query(`UPDATE jobs SET status='running', started_at=now(), updated_at=now() WHERE id=$1`, [q.id]);
    await c.query(`UPDATE pieces SET status='rendering', eta_at=now() + interval '7 minutes', stage_times=coalesce(stage_times,'{}'::jsonb) || jsonb_build_object('rendering', now()), updated_at=now() WHERE id=$1`, [q.piece_id]);
  }
  const done = (await c.query(`UPDATE sources s SET status='done', eta_at=NULL, stage_times=coalesce(stage_times,'{}'::jsonb) || jsonb_build_object('done', now()), updated_at=now()
     WHERE s.status='rendering' AND NOT EXISTS (SELECT 1 FROM pieces p WHERE p.source_id=s.id AND p.status IN ('planned','rendering')) RETURNING title`)).rows;
  for (const d of done) console.log('batch done', d.title);
  if (!run && !q) break;
  await new Promise((r) => setTimeout(r, TICK_S * 1000));
}
await c.end();
