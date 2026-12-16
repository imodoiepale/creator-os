// Every route the middleware does not cover must close its own door: `node scripts/check-gate.mjs`
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';

const OPEN = ['api/login', 'api/health', 'api/conversions']; // reachable without a session on purpose
const matcher = new RegExp('^' + readFileSync('middleware.ts', 'utf8').match(/matcher: \['(.+)'\]/)[1] + '$');
let own = 0;
for (const f of globSync('app/api/**/route.ts').map((x) => x.replaceAll('\\', '/'))) {
  const url = f.slice(3, -'/route.ts'.length).replace(/\[\w+\]/g, '4c7d0396-4222-4a9d-8c8d-83af49530fe6');
  if (matcher.test(url) || OPEN.some((o) => url.startsWith(`/${o}`))) continue;
  const bodies = readFileSync(f, 'utf8').split(/^export (?:async )?(?:function|const) (?=(?:GET|HEAD|POST|PUT|PATCH|DELETE)\b)/m).slice(1);
  assert.ok(bodies.length, f);
  for (const b of bodies) assert.match(b.split('\n').slice(0, 4).join('\n'), /await gate\(/, `${f} ${b.slice(0, 6)}: no gate() in the first lines`);
  own++;
}
assert.equal(own, 3);
console.log('gate OK: 3 file routes check the session themselves, the rest is behind the middleware');
