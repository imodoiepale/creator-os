// Mock of the Postiz Public API for local testing (shapes from docs.postiz.com/public-api/openapi.json).
// Base: http://127.0.0.1:5055/api/public/v1   Auth header must equal MOCK_POSTIZ_KEY (default "test-key").
// Validates the create-post body per provider the way Postiz does, enforces API_LIMIT/h on POST /posts,
// and flips scheduled posts to PUBLISHED once their date passes. Every request is appended to .local/mock-postiz.log.
import http from 'node:http';
import { appendFileSync, mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const PORT = Number(process.env.MOCK_POSTIZ_PORT || 5055);
const KEY = process.env.MOCK_POSTIZ_KEY || 'test-key';
const LIMIT = Number(process.env.MOCK_API_LIMIT || 30);
const BASE = '/api/public/v1';
mkdirSync('.local', { recursive: true });
const LOG = '.local/mock-postiz.log';

const integrations = [
  { id: 'int-yt-1', name: 'Dan Mejia', identifier: 'youtube', picture: '', disabled: false, profile: 'danfreemind', customer: null },
  { id: 'int-ig-1', name: 'danmejia3d', identifier: 'instagram', picture: '', disabled: false, profile: 'danmejia3d', customer: null },
  { id: 'int-tt-1', name: 'danmejia', identifier: 'tiktok', picture: '', disabled: false, profile: 'danmejia', customer: null },
  { id: 'int-ig-dm', name: 'depthme.app', identifier: 'instagram', picture: '', disabled: false, profile: 'depthme.app', customer: { id: 'cust-dm', name: 'DepthMe' } },
  { id: 'int-tt-dm', name: 'depthme.app', identifier: 'tiktok', picture: '', disabled: false, profile: 'depthme.app', customer: { id: 'cust-dm', name: 'DepthMe' } },
  { id: 'int-yt-dm', name: 'DepthMe', identifier: 'youtube', picture: '', disabled: false, profile: 'depthme', customer: { id: 'cust-dm', name: 'DepthMe' } },
];
const media = new Map();
const posts = new Map();
const creates = [];
let slotCursor = 0;

const log = (o) => appendFileSync(LOG, JSON.stringify({ t: new Date().toISOString(), ...o }) + '\n');
const send = (res, code, body) => {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};

function validate(body) {
  const errs = [];
  if (!['draft', 'schedule', 'now'].includes(body.type)) errs.push('type');
  if (!body.date || Number.isNaN(Date.parse(body.date))) errs.push('date');
  if (typeof body.shortLink !== 'boolean') errs.push('shortLink must be boolean');
  if (!Array.isArray(body.tags)) errs.push('tags must be an array');
  if (body.type !== 'draft' && (!Array.isArray(body.posts) || !body.posts.length)) errs.push('posts required');
  for (const p of body.posts || []) {
    const integ = integrations.find((i) => i.id === p.integration?.id);
    if (!integ) { errs.push(`unknown integration ${p.integration?.id}`); continue; }
    if (!Array.isArray(p.value) || !p.value.length || typeof p.value[0].content !== 'string') errs.push(`${integ.identifier}: value[0].content`);
    for (const m of p.value?.[0]?.image || []) if (!m.id || !m.path) errs.push(`${integ.identifier}: media needs id+path`);
    const s = p.settings || {};
    if (integ.identifier === 'youtube') {
      if (s.__type !== 'youtube') errs.push('youtube __type');
      if (typeof s.title !== 'string' || s.title.length < 2 || s.title.length > 100) errs.push('youtube title 2-100');
      if (!['public', 'private', 'unlisted'].includes(s.type)) errs.push('youtube type');
      if (s.selfDeclaredMadeForKids && !['yes', 'no'].includes(s.selfDeclaredMadeForKids)) errs.push('youtube selfDeclaredMadeForKids');
      for (const t of s.tags || []) if (!t.value || !t.label) errs.push('youtube tags need value+label');
      if (s.thumbnail && (!s.thumbnail.id || !s.thumbnail.path)) errs.push('youtube thumbnail id+path');
    } else if (integ.identifier === 'instagram' || integ.identifier === 'instagram-standalone') {
      if (s.__type !== integ.identifier) errs.push('instagram __type');
      if (!['post', 'story'].includes(s.post_type)) errs.push('instagram post_type');
      if ((p.value?.[0]?.image || []).length > 10) errs.push('instagram: max 10 media');
    } else if (integ.identifier === 'tiktok') {
      if (s.__type !== 'tiktok') errs.push('tiktok __type');
      if (!['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'FOLLOWER_OF_CREATOR', 'SELF_ONLY'].includes(s.privacy_level)) errs.push('tiktok privacy_level');
      for (const k of ['duet', 'stitch', 'comment', 'brand_content_toggle', 'brand_organic_toggle']) if (typeof s[k] !== 'boolean') errs.push(`tiktok ${k} boolean`);
      if (!['yes', 'no'].includes(s.autoAddMusic)) errs.push('tiktok autoAddMusic');
      if (!['DIRECT_POST', 'UPLOAD'].includes(s.content_posting_method)) errs.push('tiktok content_posting_method');
      if (s.title && s.title.length > 90) errs.push('tiktok title max 90');
    }
  }
  return errs;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = url.pathname.startsWith(BASE) ? url.pathname.slice(BASE.length) : null;
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (!req.headers['content-type']?.startsWith('multipart/')) chunks.push(c);
  }
  const raw = Buffer.concat(chunks).toString();
  log({ method: req.method, path: url.pathname + url.search, bytes: size, body: raw.slice(0, 20000) || undefined });
  if (p === null) return send(res, 404, { message: 'not found' });
  if (req.headers.authorization !== KEY) return send(res, 401, { message: 'Invalid API key' });

  if (req.method === 'GET' && p === '/integrations') return send(res, 200, integrations);
  if (req.method === 'GET' && p === '/is-connected') return send(res, 200, { connected: true });
  if (req.method === 'GET' && p.startsWith('/find-slot/')) {
    // Slots every 2 h from the next full hour, advancing as posts take them.
    const d = new Date();
    d.setMinutes(0, 0, 0);
    d.setHours(d.getHours() + 1 + 2 * slotCursor);
    return send(res, 200, { date: d.toISOString() });
  }
  if (req.method === 'POST' && p === '/upload') {
    if (!req.headers['content-type']?.startsWith('multipart/form-data')) return send(res, 400, { message: 'multipart required' });
    const id = randomUUID();
    const m = { id, name: `upload-${id}.mp4`, path: `https://uploads.mock-postiz.local/${id}`, organizationId: 'org-1', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), status: 'ready' };
    media.set(id, { ...m, bytes: size });
    return send(res, 200, m);
  }
  if (req.method === 'POST' && p === '/upload-from-url') {
    let b; try { b = JSON.parse(raw); } catch { return send(res, 400, { message: 'invalid json' }); }
    if (!/^https:\/\//.test(b.url || '')) return send(res, 400, { message: 'url must be public https' });
    const id = randomUUID();
    return send(res, 200, { id, name: 'from-url.mp4', path: `https://uploads.mock-postiz.local/${id}`, status: 'ready' });
  }
  if (req.method === 'POST' && p === '/posts') {
    const now = Date.now();
    while (creates.length && now - creates[0] > 3600_000) creates.shift();
    if (creates.length >= LIMIT) return send(res, 429, { message: 'ThrottlerException: Too Many Requests' });
    creates.push(now);
    let body;
    try { body = JSON.parse(raw); } catch { return send(res, 400, { message: 'invalid json' }); }
    if (process.env.MOCK_FAIL_NEXT === '1' && !globalThis.__failed) { globalThis.__failed = true; return send(res, 500, { message: 'mock: transient failure' }); }
    const errs = validate(body);
    if (errs.length) return send(res, 400, { message: errs });
    const group = randomUUID();
    const out = body.posts.map((it) => {
      const id = 'post-' + randomUUID().slice(0, 8);
      const integ = integrations.find((i) => i.id === it.integration.id);
      posts.set(id, { id, group, content: it.value[0].content, settings: it.settings, publishDate: body.type === 'now' ? new Date().toISOString() : body.date, state: 'QUEUE', integration: { id: integ.id, providerIdentifier: integ.identifier, name: integ.name } });
      return { postId: id, integration: integ.id };
    });
    slotCursor++;
    return send(res, 200, out);
  }
  if (req.method === 'GET' && p === '/posts') {
    const s = Date.parse(url.searchParams.get('startDate'));
    const e = Date.parse(url.searchParams.get('endDate'));
    if (Number.isNaN(s) || Number.isNaN(e)) return send(res, 400, { message: 'startDate and endDate required' });
    const list = [];
    for (const post of posts.values()) {
      const t = Date.parse(post.publishDate);
      if (post.state === 'QUEUE' && t <= Date.now()) {
        post.state = 'PUBLISHED';
        post.releaseURL = `https://example.com/${post.integration.providerIdentifier}/${post.id}`;
      }
      if (t >= s && t <= e) list.push({ ...post, error: post.state === 'ERROR' ? post.error : null });
    }
    return send(res, 200, { posts: list });
  }
  if (req.method === 'GET' && p.startsWith('/analytics/')) {
    // Synthetic but stable numbers so the Insights screen can be exercised locally.
    const days = Math.min(90, Number(url.searchParams.get('date') || 7));
    const seed = [...p].reduce((a, c) => a + c.charCodeAt(0), 0);
    const series = (label, base, step, noise) => ({
      label,
      data: Array.from({ length: days }, (_, i) => {
        const d = new Date(Date.now() - (days - 1 - i) * 86400000);
        return { date: d.toISOString().slice(0, 10), total: String(Math.round(base + step * i + ((seed * (i + 3)) % noise))) };
      }),
      percentageChange: 3.2,
    });
    if (p.startsWith('/analytics/post/')) {
      return send(res, 200, [series('Views', 800 + (seed % 900), 140, 60), series('Likes', 60, 9, 7), series('Comments', 4, 1, 3), series('Shares', 6, 2, 4), series('Saves', 10, 3, 5)]);
    }
    const id = p.split('/')[2];
    const base = id.includes('yt') ? 21000 : id.includes('ig') ? 47800 : 12500;
    return send(res, 200, [series('Followers', base, 35, 20), series('Impressions', 9000, 120, 900), series('Reach', 6000, 80, 600), series('Profile views', 300, 4, 60)]);
  }
  if (req.method === 'POST' && p === '/__publish-all') {
    // Test helper: pretend every queued post went live now.
    for (const post of posts.values()) if (post.state === 'QUEUE') post.publishDate = new Date(Date.now() - 1000).toISOString();
    return send(res, 200, { ok: true });
  }
  send(res, 404, { message: `no mock for ${req.method} ${p}` });
});
server.listen(PORT, '127.0.0.1', () => console.log(`mock Postiz on http://127.0.0.1:${PORT}${BASE} (key "${KEY}", limit ${LIMIT}/h)`));
