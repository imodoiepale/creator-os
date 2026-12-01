// Sanity check for deploy/brands.json (and that deploy/app/brands.json, the copy the Docker build sees, matches).
import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
const here = new URL('../brands.json', import.meta.url), root = new URL('../../brands.json', import.meta.url);
const src = existsSync(root) ? root : here;
const brands = JSON.parse(readFileSync(src, 'utf8'));
assert.ok(Array.isArray(brands) && brands.length > 0, 'brands.json must be a non-empty array');
const ids = brands.map((b) => b.id);
assert.equal(new Set(ids).size, ids.length, `duplicate brand ids: ${ids}`);
for (const b of brands) {
  for (const k of ['id', 'name', 'handle', 'initial', 'postizCustomer']) assert.ok(typeof b[k] === 'string' && b[k].trim(), `${b.id}: ${k} required`);
  assert.match(b.id, /^[a-z0-9-]+$/, `${b.id}: id must be lowercase [a-z0-9-] (used in channel keys "<brand>:<platform>")`);
  assert.ok(Array.isArray(b.platforms) && b.platforms.length && b.platforms.every((p) => ['youtube', 'instagram', 'tiktok'].includes(p)), `${b.id}: bad platforms`);
}
if (src === root && existsSync(here)) assert.deepEqual(JSON.parse(readFileSync(here, 'utf8')), brands, 'deploy/app/brands.json is stale: run npm run prebuild');
console.log(`brands ok: ${ids.join(', ')}`);
