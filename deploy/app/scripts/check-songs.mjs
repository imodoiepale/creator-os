// Self-check for songs (lib/songs.ts): what the upload accepts, and that the app offers exactly the engine's templates.
// Run: node scripts/check-songs.mjs
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import ts from 'typescript';
mkdirSync('.local/check-songs', { recursive: true });
writeFileSync('.local/check-songs/songs.mjs', ts.transpileModule(readFileSync('lib/songs.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
const { SONG_TEMPLATES, songFrom, looksLikeAudio } = await import(new URL('../.local/check-songs/songs.mjs', import.meta.url));

const dir = '../../.claude/skills/kinetic-lyric-video/templates';
const files = readdirSync(dir).filter((f) => f.endsWith('.toml')).map((f) => {
  const t = readFileSync(`${dir}/${f}`, 'utf8');
  return { id: f.slice(0, -5), order: Number(/^order = (\d+)/m.exec(t)[1]), label: /^label = "(.+)"/m.exec(t)[1] };
}).sort((a, b) => a.order - b.order);
assert.deepEqual(SONG_TEMPLATES.map((t) => [t.id, t.label]), files.map((f) => [f.id, f.label]));

const ok = { title: ' Desire ', artist: 'EPALLE', rights: true };
const s = songFrom(ok);
assert.equal(s.title, 'Desire');
assert.equal(s.templates.length, 5);
assert.equal(s.length, 'full');
assert.deepEqual(songFrom({ ...ok, templates: ['spotlight', 'evil', 'golden-hour'] }).templates, ['golden-hour', 'spotlight']);
assert.equal(songFrom({ ...ok, image_id: 123 }).image_id, '123');
assert.equal(songFrom({ ...ok, lang: 'sw' }).lang, 'sw');
assert.equal(songFrom({ ...ok, lang: 'zz' }).lang, '');
for (const bad of [{ title: 'x', rights: true }, { ...ok, rights: 'yes' }, { ...ok, templates: [] }, { ...ok, image_id: '../1' },
  { ...ok, image_key: 'assets/ugc/../x.jpg' }, { ...ok, image_key: 'sources/x.jpg' }, { ...ok, lyrics: 'a'.repeat(12_001) }]) assert.equal(typeof songFrom(bad), 'string', JSON.stringify(bad).slice(0, 80));

const odd = songFrom({ ...ok, title: 'a'.repeat(119) + '\u{1F525}', artist: 'A\0B', lyrics: 'one\r\ntwo\rthree\0 \u{1F525}' });
assert.deepEqual([odd.title, odd.artist, odd.lyrics], ['a'.repeat(119), 'AB', 'one\ntwo\nthree \u{1F525}']);

const b = (s) => new Uint8Array(Buffer.from(s, 'latin1'));
for (const good of ['ID3\x04\0\0', '\xff\xfb\x90\0', 'RIFF\0\0\0\0WAVEfmt ', 'fLaC\0', 'OggS\0', '\0\0\0\x20ftypM4A ']) assert.ok(looksLikeAudio(b(good)), good);
for (const no of ['<html>', '\x89PNG\r\n', 'RIFF\0\0\0\0AVI ', '', '\x1a\x45\xdf\xa3']) assert.ok(!looksLikeAudio(b(no)), no);
console.log('songs OK: 5 templates match the engine, bad input refused');
