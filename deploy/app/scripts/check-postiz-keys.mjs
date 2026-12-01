// Brands never publish with another brand's Postiz key (option B: dan + depthme share POSTIZ_API_KEY,
// james has POSTIZ_API_KEY_JAMES). Compiles the real lib/postiz.ts + lib/brands.ts and checks keyFor/sameWorkspace.
//   npm run check:postiz-keys
import ts from 'typescript';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const app = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const out = mkdtempSync(path.join(tmpdir(), 'postiz-keys-'));
try {
  mkdirSync(path.join(out, 'lib'));
  for (const f of ['postiz.ts', 'brands.ts']) {
    const src = readFileSync(path.join(app, 'lib', f), 'utf8').replace(/'@\/lib\//g, "'./");
    const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, resolveJsonModule: true } }).outputText;
    writeFileSync(path.join(out, 'lib', f.replace(/\.ts$/, '.js')), js);
  }
  copyFileSync(path.join(app, 'brands.json'), path.join(out, 'brands.json'));

  // fake keys only: never a real one
  process.env.POSTIZ_API_KEY = 'test-shared-dan-depthme';
  process.env.POSTIZ_API_KEY_JAMES = 'test-james-only';
  delete process.env.POSTIZ_API_KEY_DAN;
  delete process.env.POSTIZ_API_KEY_DEPTHME;
  const { keyFor, sameWorkspace } = createRequire(import.meta.url)(path.join(out, 'lib', 'postiz.js'));

  assert.equal(keyFor('dan'), 'test-shared-dan-depthme');
  assert.equal(keyFor('depthme'), 'test-shared-dan-depthme');
  assert.equal(keyFor('james'), 'test-james-only');
  assert.notEqual(keyFor('james'), keyFor('dan'), 'james must never use the dan key');
  assert.equal(sameWorkspace('james', 'dan'), false, 'a james piece must not publish to a dan channel');
  assert.equal(sameWorkspace('dan', 'james'), false, 'a dan piece must not publish to a james channel');
  assert.equal(sameWorkspace('depthme', 'james'), false);
  assert.equal(sameWorkspace('dan', 'depthme'), true, 'dan and depthme share one workspace');
  assert.equal(sameWorkspace('james', 'james'), true);

  // without a james key james falls back to the shared one, so the separation needs POSTIZ_API_KEY_JAMES set
  delete process.env.POSTIZ_API_KEY_JAMES;
  assert.equal(keyFor('james'), 'test-shared-dan-depthme');
  console.log('postiz keys ok: dan+depthme share one key, james has its own; no cross-brand publishing');
} finally {
  rmSync(out, { recursive: true, force: true });
}
