# Timing and the artist review loop

## Pipeline (`lvs align`)
1. `demucs -n htdemucs` splits the song into vocals, drums, bass and other, saved in `<project>/.lvs/stems`. This takes about 3–5 minutes once.
2. MMS_FA (torchaudio) letter posteriors over the 16 kHz vocal stem, saved in `.lvs/em.npy`.
3. Viterbi forced alignment of every lyric line in order, over the whole song. Each `[section]` run is then re-aligned inside its own window, and the better result of the two is kept.
4. Lines with confidence below −3 (heavily effected or doubled vocals) have their words spread by length across the line instead of trusting the per-word times.
5. Overlaps are trimmed, and `fixes.toml` is applied last on every run.
6. The result is written to `timing.json`, the renderer's input:
   - `lines[]`: `line`, `section`, `start`, `end`, `confidence`
   - `words[]`: `w`, `start`, `end`

   An `.lrc` file is written alongside it, for Spotify, Musixmatch and other lyric services.

Lines printed with `<- check` need ears. Preview those moments first.

## lyrics.txt rules (they decide alignment quality)
- Write lines exactly as sung, in sung order, with every repeat written out. A missing repeat throws everything after it off.
- Spell out numbers and symbols in the sung half: `24 karat | twenty four karat`.
- Ad-libs on their own line in `(brackets)` become echo lines. Brackets inside a line render smaller.
- Only a–z letters are aligned; accents are folded. Very short shouted ad-libs often won't align, so pin them with `[[set]]`.

## fixes.toml grammar
```toml
[[nudge]]  line = "…"  shift = 0.25                 # whole line; + later, − earlier
[[nudge]]  line = "…"  word = "Medellin)"  shift = 0.12   # one word's start
[[set]]    line = "…"  start = 52.71  end = 54.05  words = [52.71, 53.27, 53.53]
[[hold]]   line = "…"  until = 50.95                # held note stays on screen
[[replace]] from = "wao ni majangili"  to = "psst! ni majangili"
[[repeat]] section = "Outro hook"  like = "Hook"  offset = 87.27   # same vocal take reused later
```
Add `occurrence = 2` to touch only one repeat, or `index = N` to address a line by number.

## When the end of a song drifts
Long songs with effected outros can drift late in the song: one line swallows several seconds and pushes everything after it. These lines are flagged as `<- check` because their duration is implausible. Hooks are usually the same vocal take pasted again, so align the first hook well, find the offset from one line that aligned well in both places, and add a `[[repeat]]`. Pin any stray ad-lib with `[[set]]`. This is how the SHAOLIN outro was solved.

## Translating artist notes (from the MIZIZI sessions)
- "Comes in late / slow coming in": shift −0.08 to −0.15. "Still late": a further −0.06. "Just a bit / a hair": ±0.05–0.06.
- "Comes too early, cuts me off before I finish my line": the next singer's line starts before the current line ends. Move that next line later (`set` its start to just after the current singer's last syllable). Check the hand-off on the clip.
- "Time the echo better": echoes sit on the beat grid. Snap to the nearest eighth note, using the beat times printed by `lvs analyze` (60/tempo/2 s).
- Text changes ("it should be *nami niwe*, not *naami niwe*", "remove the (die)", "remove the brackets") go in `replace` or the lyrics file. They are not timing fixes.
- After every round, render only the affected stretch with `lvs clip`, about 6–10 s around the note. Render the full master only on approval.
