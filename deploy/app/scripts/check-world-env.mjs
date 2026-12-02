// Self-check for components/world/env.ts (time of day, seasons, weather): the sun is up at noon and down at
// midnight, golden hour is warm, seasons follow the month, a day's weather is stable and never snow in summer.
// Run: node scripts/check-world-env.mjs
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import ts from 'typescript';

mkdirSync('.local/check-world-env', { recursive: true });
writeFileSync('.local/check-world-env/env.mjs', ts.transpileModule(readFileSync('components/world/env.ts', 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
const { envAt, seasonOf, weatherFor, dayRand } = await import(new URL('../.local/check-world-env/env.mjs', import.meta.url));
const auto = { time: 'auto', season: 'auto', weather: 'auto' };
const at = (h, m = 0, month = 5, day = 10) => new Date(2026, month, day, h, m);

const noon = envAt(at(12, 15), auto);
assert.ok(noon.sunElevation > 60 && noon.daylight === 1, `noon ${noon.sunElevation}`);
const night = envAt(at(0, 30), auto);
assert.ok(night.sunElevation < 0 && night.daylight === 0, `night ${night.sunElevation}`);
const dusk = envAt(at(18, 5), auto);
assert.ok(dusk.golden > 0.4 && dusk.daylight > 0 && dusk.daylight < 1, `dusk ${JSON.stringify(dusk)}`);
assert.ok(envAt(at(7), auto).sunAzimuth < envAt(at(17), auto).sunAzimuth); // rises east, sets west
assert.equal(envAt(at(3), { ...auto, time: 'day' }).daylight, 1); // forced day at 3 am
assert.equal(envAt(at(12), { ...auto, time: 'night' }).daylight, 0);

assert.deepEqual([0, 3, 6, 9, 11].map(seasonOf), ['winter', 'spring', 'summer', 'autumn', 'winter']);
assert.equal(dayRand(at(9)), dayRand(at(21))); // same weather all day
assert.notEqual(dayRand(at(9, 0, 5, 10)), dayRand(at(9, 0, 5, 11)));
for (let d = 1; d <= 28; d++) assert.notEqual(envAt(at(12, 0, 6, d), auto).weather, 'snow'); // July: never snow
assert.equal(weatherFor('winter', 0.01), 'snow');
assert.equal(envAt(at(12), { ...auto, weather: 'fog', season: 'autumn' }).weather, 'fog');
console.log('check-world-env: ok');
