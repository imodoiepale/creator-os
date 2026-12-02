// Local test data: applies deploy/schema.sql, wipes the tables, and seeds 8 ready pieces that point at
// real finished files in out/ (symlinked into LOCAL_STORAGE_DIR under the R2 key layout). Thumbs via ffmpeg.
// Usage: DATABASE_URL=... LOCAL_STORAGE_DIR=.local/storage node scripts/seed-local.mjs
import pg from 'pg';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../..');
const store = path.resolve(process.env.LOCAL_STORAGE_DIR || '.local/storage');
const out = (p) => path.join(repo, 'out', p);

const SOURCES = [
  { key: 'sh', title: 'Shanghai - Everything Has a Checkout Date', kind: 'vlog360', drive: 'local-shanghai' },
  { key: 'tot', title: 'The Sanctuary of Truth - Temple talk', kind: 'interview', drive: 'local-temple-of-truth' },
  { key: 'peem', title: 'Luang Pi Peem - Wisdom at the stupa', kind: 'interview', drive: 'local-luang-pi-peem' },
  { key: 'dm', title: 'DepthMe templates', kind: 'product', drive: 'local-depthme', brand: 'depthme' },
];

// ---- DepthMe 10-a-day: the slots from .claude/skills/depthme-daily-10 (times are US Eastern) ----
const SLOT_TZ = 'America/New_York';
const BRAND_SLOTS = [
  [1, '07:00', '9x16', 'dm-affirmation-claim', ['tiktok', 'youtube']],
  [2, '08:30', '4x5', 'dan-carousel', ['instagram']],
  [3, '11:00', '9x16', 'dm-signs-list', ['tiktok', 'youtube']],
  [4, '12:30', '9x16', 'dm-hook-captions', ['instagram', 'youtube']],
  [5, '14:00', '4x5', 'dan-carousel', ['tiktok']],
  [6, '16:00', '9x16', 'dm-journal-prompt', ['tiktok', 'youtube']],
  [7, '18:00', '9x16', 'dm-hook-captions', ['instagram']],
  [8, '19:30', '4x5', 'dan-carousel', ['instagram']],
  [9, '21:00', '9x16', 'dm-affirmation-claim', ['instagram', 'youtube']],
  [10, '22:30', '9x16', 'dm-journal-prompt', ['youtube']],
];
const SLOT = Object.fromEntries(BRAND_SLOTS.map(([n, t, f, r, p]) => [n, { time: t, format: f, recipe: r, platforms: p }]));
function tzParts(d, tz) {
  const o = {};
  for (const p of new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d))
    if (p.type !== 'literal') o[p.type] = Number(p.value);
  return o;
}
const dayIn = (d, tz) => { const p = tzParts(d, tz); return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`; };
const addDays = (day, n) => { const [y, m, d] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
function zoned(day, hhmm, tz) {
  const [y, m, d] = day.split('-').map(Number); const [h, mi] = hhmm.split(':').map(Number);
  const want = Date.UTC(y, m - 1, d, h, mi); let t = want;
  for (let i = 0; i < 3; i++) { const p = tzParts(new Date(t), tz); t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute); }
  return new Date(t);
}
const TODAY = dayIn(new Date(), SLOT_TZ);
const TOMORROW = addDays(TODAY, 1);
SOURCES.push({ key: 'dmday', title: `DepthMe daily · ${TOMORROW}`, kind: 'daily', drive: `depthme-daily-${TOMORROW}`, brand: 'depthme' });
const DM = 'depthme/templates/';

const TOT = '2026-11-28/pending/TEMPLE-OF-TRUTH-SHORTS-V2/';
const PEEM = '2026-11-30/pending/LUANG-PI-PEEM-WISDOM-SHORTS/';
const PIECES = [
  { src: 'peem', format: '9x16', recipe: 'dan-shorts-chop', file: PEEM + '2 Is Hell Real.mp4',
    title: 'Is Hell Real?', hook: 'Is hell real?',
    caption: 'A Thai monk answers the question everyone is afraid to ask.',
    hashtags: ['buddhism', 'monk', 'karma', 'wisdom'] },
  { src: 'peem', format: '9x16', recipe: 'dan-shorts-chop', file: PEEM + '4 The Core Teaching of Buddhism Let Go.mp4',
    title: 'The Core Teaching of Buddhism: Let Go', hook: 'The whole teaching in two words',
    caption: 'Every practice, every sutta, every retreat points back to one thing.',
    hashtags: ['lettinggo', 'buddhism', 'meditation'] },
  { src: 'peem', format: '9x16', recipe: 'dan-shorts-chop', file: PEEM + '5 Your Thoughts Are the Thief of Your Happiness.mp4',
    title: 'Your Thoughts Are the Thief of Your Happiness', hook: 'Your thoughts are the thief',
    caption: 'Nothing outside you stole your peace. Watch where it actually goes.',
    hashtags: ['overthinking', 'mindfulness', 'monklife'] },
  { src: 'tot', format: '9x16', recipe: 'dan-shorts-chop', file: TOT + '7 The Breath Is Your Anchor V2.mp4',
    title: 'The Breath Is Your Anchor', hook: 'The breath is your anchor',
    caption: 'When the mind runs, come back to the one thing that is always here.',
    hashtags: ['breathwork', 'meditation', 'anxietyrelief'] },
  { src: 'tot', format: '9x16', recipe: 'dan-shorts-chop', file: TOT + '4 Anxiety Is Arising V2.mp4',
    title: 'Anxiety Is Arising', hook: 'Say this when anxiety hits',
    caption: '"I am anxious" becomes "anxiety is arising". One sentence, a different life.',
    hashtags: ['anxiety', 'mindfulness', 'buddhism'] },
  { src: 'tot', format: '9x16', recipe: 'dan-shorts-chop', file: TOT + '13 No One Can Make You Feel Inferior V2.mp4',
    title: 'No One Can Make You Feel Inferior', hook: 'No one can make you feel inferior',
    caption: 'Without your consent, the insult has nowhere to land.',
    hashtags: ['selfworth', 'confidence', 'wisdom'] },
  { src: 'tot', format: '16x9', recipe: 'dan-cinematic-edit', file: '2026-11-24/pending/TEMPLE-OF-TRUTH-SAMPLE/TEMPLE OF TRUTH - SAMPLE A (1080p).mp4',
    title: 'Inside the Sanctuary of Truth | A Monk Explains', hook: 'Every carving here tells you how to live',
    caption: 'A walk through the Sanctuary of Truth and the teaching carved into its walls.\n\n0:00 Arrival\n0:45 The teaching',
    hashtags: ['sanctuaryoftruth', 'thailand', 'buddhism', 'pattaya'] },
  { src: 'dmday', brand: 'depthme', slot: 4, format: '9x16', recipe: 'dm-hook-captions', file: DM + 'dm-hook-captions.mp4',
    title: 'Your inner voice is not you', hook: 'Your inner voice is not you',
    caption: 'inner voice reframe',
    hashtags: ['innervoice', 'selftalk', 'mindset'],
    meta: { device: 'dm-hook-captions', hook_pattern: 'reframe', trigger: 'curiosity gap + transformation', guide: 'core-loop' } },
  { src: 'dmday', brand: 'depthme', slot: 1, format: '9x16', recipe: 'dm-affirmation-claim', file: DM + 'dm-affirmation-claim.mp4',
    title: 'Morning affirmations: say it with me', hook: 'If this found you this morning, it is yours',
    caption: 'morning affirmations',
    hashtags: ['affirmations', 'morningroutine', 'selflove'],
    meta: { device: 'dm-affirmation-claim', hook_pattern: 'claim-it', trigger: 'identity + participation', guide: 'morning-intentions' } },
  { src: 'dmday', brand: 'depthme', slot: 3, format: '9x16', recipe: 'dm-signs-list', file: DM + 'dm-signs-list.mp4',
    title: '4 signs your inner voice is working against you', hook: '4 signs your inner voice is working against you',
    caption: 'inner voice signs most people miss',
    hashtags: ['shadowwork', 'innervoice', 'selftalk', 'healing'],
    meta: { device: 'dm-signs-list', hook_pattern: 'signs', trigger: 'relatability + self-diagnosis', guide: 'shadow-work' } },
];

const probe = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim());

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
await client.query(readFileSync(path.join(repo, 'deploy/schema.sql'), 'utf8'));
// Local stand-ins until they land in deploy/schema.sql (asked of the coordinator / lane C, 2026-11-30):
// push_subscriptions for web push, and lane C's stage timestamps + ETAs. All re-runnable no-ops once real.
await client.query(`CREATE TABLE IF NOT EXISTS push_subscriptions (endpoint text PRIMARY KEY, keys jsonb NOT NULL,
  brand text DEFAULT 'all' CHECK (brand ~ '^[a-z0-9][a-z0-9-]{0,31}$'), user_agent text, created_at timestamptz NOT NULL DEFAULT now(), last_ok_at timestamptz, failures int NOT NULL DEFAULT 0)`);
await client.query('TRUNCATE feedback, jobs, pieces, sources, brand_slots, push_subscriptions RESTART IDENTITY CASCADE');
for (const [n, t, f, r, p] of BRAND_SLOTS)
  await client.query(`INSERT INTO brand_slots (brand, slot, local_time, tz, format, recipe, platforms) VALUES ('depthme',$1,$2,$3,$4,$5,$6)`, [n, t, SLOT_TZ, f, r, p]);
console.log(`seeded ${BRAND_SLOTS.length} DepthMe brand_slots (${SLOT_TZ}), daily source for ${TOMORROW}`);
rmSync(path.join(store, 'pieces'), { recursive: true, force: true });

const srcIds = {};
for (const s of SOURCES) {
  const { rows } = await client.query(
    `INSERT INTO sources (drive_file_id, title, kind, status, brand) VALUES ($1,$2,$3,'done',$4) RETURNING id`,
    [s.drive, s.title, s.kind, s.brand || 'dan'],
  );
  srcIds[s.key] = rows[0].id;
}

let n = 0;
for (const [i, p] of PIECES.entries()) {
  const file = out(p.file);
  if (!existsSync(file)) {
    console.warn('missing, skipped:', file);
    continue;
  }
  const { rows } = await client.query(
    `INSERT INTO pieces (source_id, format, recipe, title, hook, caption, hashtags, duration_s, status, created_at, brand, slot, meta, platforms)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'ready', now() - make_interval(mins => $9), $10, $11, $12, $13) RETURNING id`,
    [srcIds[p.src], p.format, p.recipe, p.title, p.hook, p.caption, p.hashtags, probe(file), i, p.brand || 'dan',
     p.slot ?? null, p.slot ? JSON.stringify({ slot: p.slot, ...p.meta }) : null, p.slot ? SLOT[p.slot].platforms : '{}'],
  );
  const id = rows[0].id;
  const dir = path.join(store, 'pieces', id);
  mkdirSync(dir, { recursive: true });
  symlinkSync(file, path.join(dir, 'video.mp4'));
  const scale = p.format === '9x16' ? 'scale=1080:1920' : 'scale=1280:720';
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', '4', '-i', file, '-frames:v', '1', '-vf', scale, '-q:v', '3', path.join(dir, 'thumb.jpg')]);
  await client.query(`UPDATE pieces SET video_key=$2, thumb_key=$3 WHERE id=$1`, [id, `pieces/${id}/video.mp4`, `pieces/${id}/thumb.jpg`]);
  n++;
  console.log(`seeded ${p.format} ${p.title}`);
}
console.log(`${n} ready pieces, storage ${store}`);

// ---- carousels (format 4x5): two planned by "the autopilot" (the app renders them -> ready), one Studio draft
const carousels = JSON.parse(readFileSync(path.join(here, 'fixtures', 'carousel-seed.json'), 'utf8'));
const { rows: studioRows } = await client.query(
  `INSERT INTO sources (drive_file_id, title, kind, status) VALUES ('app-carousel-studio','Carousel Studio','studio','done') RETURNING id`);
for (const c of carousels) {
  const slides = { storyline: c.storyline, series: c.series, slides: c.slides.map((s, i) => ({ n: i + 1, ...s })) };
  await client.query(
    `INSERT INTO pieces (source_id, format, recipe, title, hook, caption, hashtags, status, platforms, slides, qa, updated_at, brand)
     VALUES ($1,'4x5','dan-carousel',$2,$3,$4,$5,'planned','{instagram,tiktok}',$6,$7, now() - interval '1 minute', $8)`,
    [c.studio ? studioRows[0].id : srcIds.sh, c.title, c.hook, c.caption, c.hashtags, JSON.stringify(slides), JSON.stringify(c.studio ? { studio_draft: true } : {}), c.brand || 'dan'],
  );
  console.log(`seeded carousel ${c.title}${c.studio ? ' (studio draft)' : ''}`);
}

// ---- DepthMe daily slate for tomorrow: three mood carousels (slots 2, 5, 8; slot 5 in TikTok's 3:4) the app
//      renders in the DepthMe theme, two slots already scheduled (6, 10) and three posts today (caps test)
const MOODS = [
  { slot: 2, title: "Journal prompts for the nights your mind won't switch off", caption: 'journal prompts for overthinking', hashtags: ['journalprompts', 'journaling', 'shadowwork'],
    guide: 'journal', trigger: 'self-insight + save', aspect: '4x5',
    lines: ["Journal prompts for the nights your mind won't *switch off*", 'What did I keep replaying today, and what was I really afraid of?', 'Whose voice was that criticism in, mine or someone I grew up with?',
      'What would I say to a friend who had my exact day?', 'What is one thing I handled better than I admit?', 'Which worry can wait until morning, on paper, not in my head?',
      'Save this for tonight. *Night Reflections* in DepthMe reads it back to you.'] },
  { slot: 5, title: 'Why your inner voice sounds like someone else', caption: 'inner voice psychology', hashtags: ['innervoice', 'psychology', 'selftalk'],
    guide: 'affirmations', trigger: 'curiosity + validation', aspect: '3x4',
    lines: ['Why your inner voice sounds like *someone else*', 'Most of your self-talk was learned before you could question it.', 'The tone you use on yourself is usually the tone you heard most.',
      'Repeated words become the default voice your mind falls back on.', 'You can re-teach it, one sentence at a time, out loud.', 'Hear your own voice say the new line. That is the whole idea of *DepthMe*.'] },
  { slot: 8, title: "Signs you're healing, even when it doesn't feel like it", caption: 'signs of healing', hashtags: ['healing', 'growth', 'selfcare'],
    guide: 'streaks', trigger: 'validation + identity', aspect: '4x5',
    lines: ["Signs you're *healing*, even when it doesn't feel like it", 'You notice the old reaction a second before it happens.', 'Rest stopped feeling like something you have to earn.',
      'You leave conversations that drain you, without a speech.', 'Your evenings are quieter, and you do not rush to fill them.', 'Seven nights in a row. Start the *7-Day Ritual* in DepthMe tonight.'] },
];
for (const c of MOODS) {
  const slides = { storyline: 'depthme-mood', theme: 'depthme', aspect: c.aspect, slides: c.lines.map((text, i) => ({ n: i + 1, layout: 'mood', text })) };
  await client.query(
    `INSERT INTO pieces (source_id, format, recipe, title, hook, caption, hashtags, status, platforms, slides, qa, updated_at, brand, slot, meta)
     VALUES ($1,'4x5','dan-carousel',$2,$2,$3,$4,'planned',$5,$6,'{}', now() - interval '1 minute', 'depthme', $7, $8)`,
    [srcIds.dmday, c.title, c.caption, c.hashtags, SLOT[c.slot].platforms, JSON.stringify(slides), c.slot,
     JSON.stringify({ slot: c.slot, device: 'dm-carousel-mood', hook_pattern: 'list', trigger: c.trigger, guide: c.guide })],
  );
  console.log(`seeded DepthMe mood carousel (slot ${c.slot}, ${c.aspect}) ${c.title}`);
}
const dmVideo = (await client.query(`SELECT video_key, thumb_key FROM pieces WHERE brand='depthme' AND video_key IS NOT NULL LIMIT 1`)).rows[0];
const dmPost = async (title, slot, when, status, keys) => {
  const ids = Object.fromEntries(keys.map((k) => { const [b, p] = k.split(':'); return [k, { postId: `dm-${slot ?? 'x'}-${p}-${when.getTime()}`, integration: `int-${p.slice(0, 2)}-dm`, platform: p, brand: b, state: status === 'posted' ? 'PUBLISHED' : 'QUEUE', publishDate: when.toISOString() }]; }));
  await client.query(
    `INSERT INTO pieces (source_id, format, recipe, title, hook, status, platforms, scheduled_at, postiz_post_ids, duration_s, updated_at, brand, slot, meta, video_key, thumb_key)
     VALUES ($1,'9x16',$2,$3,$3,$4,$5,$6,$7,16,now(),'depthme',$8,$9,$10,$11)`,
    [srcIds.dmday, slot ? SLOT[slot].recipe : 'dm-hook-captions', title, status, keys.map((k) => k.split(':')[1]), when.toISOString(), JSON.stringify(ids), slot,
     slot ? JSON.stringify({ slot, device: SLOT[slot].recipe }) : null, dmVideo?.video_key || null, dmVideo?.thumb_key || null],
  );
};
await dmPost('Day 7/30: what are you still carrying from last year?', 6, zoned(TOMORROW, SLOT[6].time, SLOT_TZ), 'scheduled', ['depthme:tiktok', 'depthme:youtube']);
await dmPost('Night 7/30: what did today ask of you?', 10, zoned(TOMORROW, SLOT[10].time, SLOT_TZ), 'scheduled', ['depthme:youtube']);
for (const [i, t] of ['07:00', '11:00', '14:00'].entries())
  await dmPost(`Earlier today #${i + 1}`, null, zoned(TODAY, t, SLOT_TZ), 'posted', ['depthme:tiktok']);
console.log(`seeded DepthMe: slots 6 + 10 scheduled for ${TOMORROW}, 3 TikTok posts today (cap 4)`);

// ---- in progress (the Generating view): a Dan source mid-render with lane C's stage times (24 pieces: 6 ready,
//      4 rendering, 1 in QA, 13 queued; GPU jobs done today with cost), a DepthMe source being planned, and a
//      Dan source just transcribing WITHOUT stage times (exercises the app's own estimates).
// scripts/sim-gpu.mjs then moves them along live (and so fires the "ready" alerts).
{
  const iso = (minAgo) => new Date(Date.now() - minAgo * 60_000).toISOString();
  const danVid = (await client.query(`SELECT video_key, thumb_key FROM pieces WHERE brand='dan' AND format='9x16' AND video_key IS NOT NULL LIMIT 1`)).rows[0] || dmVideo;
  const { rows: [koh] } = await client.query(
    `INSERT INTO sources (drive_file_id, title, kind, status, brand, duration_s, created_at, updated_at, stage_times, eta_at)
     VALUES ('local-koh-phangan','Koh Phangan - Silence Is the Answer','talk','rendering','dan',2710, now() - interval '58 minutes', now(), $1, now() + interval '24 minutes') RETURNING id`,
    [JSON.stringify({ queued: iso(58), transcribing: iso(57), planning: iso(49), rendering: iso(41) })]);
  await client.query(`INSERT INTO jobs (kind, source_id, status, created_at, updated_at, started_at, finished_at, result) VALUES
    ('transcribe',$1,'done', now() - interval '57 minutes', now() - interval '49 minutes', now() - interval '57 minutes', now() - interval '49 minutes', '{"cost_usd":0.21}'),
    ('plan',$1,'done', now() - interval '49 minutes', now() - interval '41 minutes', now() - interval '49 minutes', now() - interval '41 minutes', '{}')`, [koh.id]);
  const TITLES = ['Silence is the answer', 'Why you cannot stop thinking', 'The monk who never spoke', 'Your phone is a slot machine', 'Stop chasing calm',
    'What 10 days of silence did', 'The loudest thing in the room', 'Boredom is a door', 'You are not your thoughts', 'Noise is a habit',
    'Say less, see more', 'The pause before you react', 'Island rules for the mind', 'Why monks walk slowly', 'Where silence lives',
    'Listening without waiting', 'The 3 second rule', 'Quiet is not empty', 'Your inner commentary', 'Sitting with nothing',
    'The question behind the noise', 'Rest without a screen', 'The full moon party lesson', 'Silence Is the Answer (long-form)'];
  for (const [i, t] of TITLES.entries()) {
    const long = i === TITLES.length - 1;
    const stage = i < 6 ? 'ready' : i < 10 ? 'rendering' : i === 10 ? 'qa' : 'queued';
    const status = stage === 'ready' ? 'ready' : stage === 'queued' ? 'planned' : 'rendering';
    const readyAt = 38 - i * 4, runFor = 3 + (i - 6) * 2;
    const sa = { queued: iso(41), ...(stage !== 'queued' ? { rendering: iso(stage === 'ready' ? readyAt + 7 : runFor) } : {}), ...(stage === 'qa' ? { qa: iso(1) } : {}), ...(stage === 'ready' ? { qa: iso(readyAt + 1), ready: iso(readyAt) } : {}) };
    const { rows: [p] } = await client.query(
      `INSERT INTO pieces (source_id, format, recipe, title, hook, caption, hashtags, duration_s, status, brand, created_at, updated_at, stage_times, eta_at, video_key, thumb_key)
       VALUES ($1,$2,$3,$4,$4,$5,$6,$7,$8,'dan', now() - interval '41 minutes', now() - make_interval(mins => $9), $10, $11, $12, $13) RETURNING id`,
      [koh.id, long ? '16x9' : '9x16', long ? 'dan-masterpiece-edit' : 'dan-shorts-chop', t, `${t}. A lesson from a silent retreat on Koh Phangan.`, ['silence', 'meditation', 'kohphangan'],
       long ? 1260 : 70, status, stage === 'ready' ? readyAt : 0, JSON.stringify(sa),
       stage === 'ready' ? null : new Date(Date.now() + (stage === 'queued' ? (Math.floor((i - 11) / 10) + 1) * 7 + 4 : 9 - runFor + (stage === 'qa' ? -7 : 0)) * 60_000).toISOString(),
       stage === 'ready' ? (danVid?.video_key || null) : null, stage === 'ready' ? (danVid?.thumb_key || null) : null]);
    await client.query(
      `INSERT INTO jobs (kind, source_id, piece_id, status, created_at, updated_at, started_at, finished_at, result)
       VALUES ($1,$2,$3,$4, now() - interval '41 minutes', now(), $5, $6, $7)`,
      [stage === 'qa' ? 'qa' : 'render', koh.id, p.id, stage === 'ready' ? 'done' : stage === 'queued' ? 'queued' : 'running',
       stage === 'queued' ? null : iso(stage === 'ready' ? readyAt + 7 : runFor), stage === 'ready' ? iso(readyAt) : null,
       stage === 'ready' ? JSON.stringify({ cost_usd: 0.19 + (i % 3) * 0.04 }) : null]);
  }
  const { rows: [dmSrc] } = await client.query(
    `INSERT INTO sources (drive_file_id, title, kind, status, brand, created_at, updated_at, stage_times) VALUES
     ('app-upload-local-dm1','DepthMe: why journaling at night works','talk','planning','depthme', now() - interval '14 minutes', now() - interval '6 minutes', $1) RETURNING id`,
    [JSON.stringify({ queued: iso(14), transcribing: iso(13), planning: iso(6) })]);
  await client.query(`INSERT INTO jobs (kind, source_id, status, created_at, updated_at, started_at) VALUES ('plan',$1,'running', now() - interval '6 minutes', now(), now() - interval '6 minutes')`, [dmSrc.id]);
  const { rows: [raw] } = await client.query(
    `INSERT INTO sources (drive_file_id, title, kind, status, brand, duration_s, created_at, updated_at) VALUES
     ('local-bangkok-raw','Bangkok street walk (raw 360)','vlog360','transcribing','dan', 3300, now() - interval '3 minutes', now() - interval '2 minutes') RETURNING id`);
  await client.query(`INSERT INTO jobs (kind, source_id, status, created_at, updated_at) VALUES ('transcribe',$1,'running', now() - interval '2 minutes', now() - interval '2 minutes')`, [raw.id]);
  console.log('seeded Generating: Koh Phangan (24 pieces mid-render), DepthMe planning, Bangkok transcribing (no stage times)');
}

// ---- history for Insights: posted pieces over the last 8 weeks + conversions
const posted = [];
for (let w = 1; w <= 8; w++) {
  for (let k = 0; k < (w % 3) + 2; k++) {
    const when = new Date(Date.now() - (w * 7 - k * 2) * 86400000).toISOString();
    const fmt = k % 3 === 2 ? '16x9' : '9x16';
    const { rows } = await client.query(
      `INSERT INTO pieces (source_id, format, recipe, title, hook, status, platforms, scheduled_at, postiz_post_ids, duration_s, updated_at)
       VALUES ($1,$2,'dan-shorts-chop',$3,$3,'posted',$4,$5,$6,80,$5) RETURNING id`,
      [srcIds.sh, fmt, `Past post W${w}.${k}`, fmt === '9x16' ? ['youtube', 'instagram', 'tiktok'] : ['youtube'], when,
       JSON.stringify(Object.fromEntries((fmt === '9x16' ? ['youtube', 'instagram', 'tiktok'] : ['youtube']).map((p) => [p, { postId: `hist-${w}-${k}-${p}`, integration: `int-${p.slice(0, 2)}-1`, state: 'PUBLISHED', releaseURL: `https://example.com/${p}/hist-${w}-${k}` }])))],
    );
    posted.push(rows[0].id);
  }
}
const anyReel = (await client.query(`SELECT id FROM pieces WHERE format='9x16' AND status='ready' AND thumb_key IS NOT NULL LIMIT 1`)).rows[0];
if (anyReel) for (const id of posted) {
  const dir = path.join(store, 'pieces', id); mkdirSync(dir, { recursive: true });
  symlinkSync(path.join(store, 'pieces', anyReel.id, 'thumb.jpg'), path.join(dir, 'thumb.jpg'));
  await client.query(`UPDATE pieces SET thumb_key=$2 WHERE id=$1`, [id, `pieces/${id}/thumb.jpg`]);
}
for (let i = 0; i < 160; i++) {
  const ev = i % 16 === 0 ? 'paid' : i % 7 === 0 ? 'trial' : i % 3 === 0 ? 'install' : 'click';
  const plat = ['youtube', 'instagram', 'tiktok'][i % 3];
  await client.query(`INSERT INTO conversions (piece_id, platform, event, value, utm, created_at) VALUES ($1,$2,$3,$4,$5, now() - make_interval(hours => $6))`,
    [posted[i % posted.length], plat, ev, ev === 'paid' ? 59.99 : null, JSON.stringify({ source: plat, medium: 'social', campaign: 'autopilot' }), (i * 9) % (55 * 24)]);
}
await client.query(`INSERT INTO feedback (piece_id, kind, note, created_at) SELECT id, 'approve', 'platforms=youtube; when=slot', scheduled_at - interval '1 day' FROM pieces WHERE status='posted'`);
for (const [r, k] of [['Weak hook', 4], ['Boring middle', 2], ['Captions wrong', 1]]) for (let i = 0; i < k; i++)
  await client.query(`INSERT INTO feedback (kind, note, created_at) VALUES ('reject', $1, now() - make_interval(days => $2))`, [r, i * 3 + 1]);
console.log(`seeded ${posted.length} past posts, 160 conversions, review history`);
await client.query(`INSERT INTO sources (drive_file_id, title, status, brand, r2_key) VALUES ('app-upload-seed-1','Morning talk on attention (recorded in app)','planning','dan','sources/x/original.mp4'),
  ('app-upload-seed-2','DepthMe: how the evening wind-down works','uploaded','depthme','sources/y/original.mp4')`);
// James camera/screen pairs: one waiting, one paired with an offset to check (lag nudge), one unmatched.
{
  const ins = (t, track, status, pair, ago) => client.query(
    `INSERT INTO sources (drive_file_id, title, status, brand, r2_key, track, pair, created_at) VALUES ($1,$2,$3,'james',$4,$5,$6, now() - make_interval(mins => $7)) RETURNING id`,
    [`app-upload-james-${randomUUID()}`, t, status, `sources/j/${randomUUID()}.mp4`, track, pair, ago]).then((r) => r.rows[0].id);
  await ins('Python decorators explained (camera)', 'camera', 'uploaded', null, 4);
  const pr = { ok: true, method: 'audio_xcorr', lag_s: 1.84, confidence: 0.41, flags: ['verify_offset'] };
  const a = await ins('Git rebase in 5 minutes (camera)', 'camera', 'pairing', pr, 9);
  const b = await ins('Git rebase in 5 minutes (screen)', 'screen', 'pairing', pr, 9);
  await client.query('UPDATE sources SET pair_id = CASE id WHEN $1::uuid THEN $2::uuid ELSE $1::uuid END WHERE id IN ($1,$2)', [a, b]);
  await ins('Docker volumes (screen)', 'screen', 'unmatched', { ok: false, reason: 'no camera recorded within 6 h' }, 50);
}
// Usage meter (Factory -> Live): a day of metered calls so the budgets and the 3D landmarks have numbers.
await client.query('DELETE FROM usage_events');
await client.query(`INSERT INTO usage_events (ts, provider, kind, model, brand, tokens_in, tokens_out, cached_tokens, gpu_s, chars, usd, est)
  SELECT now() - make_interval(mins => g * 9), v.provider, v.kind, v.model, v.brand, v.tin, v.tout, v.cached, v.gpu, v.chars, v.usd, v.est
  FROM generate_series(1, 12) g, (VALUES
    ('claude','plan','claude-opus-5-5','dan',42000,9000,180000,0,0,1.35,false),
    ('claude','copy','claude-opus-5-5','depthme',3100,900,0,0,0,0.04,false),
    ('openrouter','copy','free','dan',2900,850,0,0,0,0,false),
    ('runpod','render',NULL,'dan',0,0,0,410,0,0.22,true),
    ('fish','tts','s1','depthme',0,0,0,0,900,0.014,true)) AS v(provider, kind, model, brand, tin, tout, cached, gpu, chars, usd, est)
  WHERE g * 9 < extract(hour FROM now()) * 60 + extract(minute FROM now()) OR g = 1`);
console.log('seeded usage_events for the meter');
await client.end();
