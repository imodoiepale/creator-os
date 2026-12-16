---
name: kinetic-lyric-video
description: The channel's lyric-video system, grown out of the MIZIZI lyric videos (Aktor King). It makes audio-reactive kinetic-typography lyric videos with a moving 2.5D camera from any song, audio plus lyrics, in one consistent house style with per-song looks. Use it whenever the user wants a lyric video, lyric visualizer, karaoke-style video, YouTube lyric upload, a Short or Reel of a hook with lyrics, word-synced lyric timing or an .lrc file, or wants a new song to "match the MIZIZI lyric video style" or "our channel style", even if they don't name this skill. Read it before timing lyrics, picking fonts or colours, or rendering anything with words on music.
---

# Kinetic Lyric Video

This is the house system for the channel. Every video should feel like the same channel, with each song dressed in its own look:

- **Constant (the signature):** words pop in on the syllable; the word being sung burns in the accent colour, then cools to ink; an underline fills as the line is sung; a script title writes itself over the intro; camera moves are slow and continuous; the frame has printed grain.
- **Varies per song:** the look (palette, font, material, particles), camera energy, which motion each section gets, and the backdrop.

The engine is a Python package in `engine/lvs`. It is driven by one `song.toml` per song. Every frame is a pure function of time, so long renders run in parallel and any moment can be previewed on its own.

## Two ways to use it

- **Creator OS / a quick vertical video: `lvs.shorts`, five fixed templates, no decisions.** Studio -> Song in the app, or here:
  ```bash
  PYTHONPATH=engine python -m lvs.shorts spec.json            # out/video.mp4 + thumb.jpg + qa.json
  PYTHONPATH=engine python -m lvs.shorts spec.json --template spotlight --still 12 30    # frames only
  ```
  `spec.json`: `{"title","artist","audio","lyrics":"lyrics.txt","image":"bg.jpg","template":"golden-hour","length":"full|hook"}`.
  Needs only numpy, opencv, pillow, ffmpeg (and faster-whisper to listen). The rules are in the docstring of `engine/lvs/shorts.py`:
  title, then artist, then the words; up to 8 s of intro; ends on a line; never over 175 s.

  | template | look | fits |
  |---|---|---|
  | `golden-hour` | warm dusk, soft type letter by letter, light rays | ballads, soul, R&B, gospel |
  | `midnight-neon` | rain, glowing capitals that slam on the beat | drill, trap, dark R&B |
  | `street-poster` | black-and-white photo, heavy yellow/red type | hip-hop, amapiano, dancehall |
  | `spotlight` | one to three huge words at a time over mist | pop, worship, anything fast |
  | `now-playing` | music-player column that scrolls and fills | any |

  A new template = one TOML in `templates/` (copy the nearest, keep `stage.box` inside x 0.07-0.83, y 0.15-0.78) + one line in
  `deploy/app/lib/songs.ts`; `python -m lvs.shorts` and `npm run check:songs` fail if the two differ. Do not add per-song
  choices here: that is what the song-by-song way below is for.
- **A crafted video for one release** (landscape, 4K, stems, an artist's review): the workflow below.

## One-time setup

```bash
~/.claude/skills/kinetic-lyric-video/setup.sh     # creates ~/.lyricstudio/venv and the `~/.lyricstudio/lvs` launcher
```

If `~/.lyricstudio/lvs` exists, setup has already been done. Requirements: macOS or Linux, Python 3.12, and roughly 3 GB for torch and demucs.

## Workflow for a new song

Projects live in `~/Documents/Lyric Studio/<Artist> - <Title>/` unless the user says otherwise. `L=~/.lyricstudio/lvs`.

1. **Gather:** the audio (WAV preferred), the lyrics exactly as sung, the artwork or a backdrop loop, and the artist's vibe words. Ask the artist for the spelling of every name and slang word; never guess.
2. **Create the project:**
   ```bash
   $L new "<dir>" --audio song.wav --lyrics lyrics.txt --title "…" --artist "…" [--feat "…"] [--look …] [--backdrop art.png]
   ```
   Format `lyrics.txt` as shown in `examples/lyrics.example.txt`:
   - one sung line per line, in sung order, with every hook repeat written out
   - `[Hook]` headers for sections
   - `display | sung` when the spelling differs from the sound
   - `(ad-libs)` in brackets
3. **Analyze:** run `$L analyze <dir>`. It prints tempo, brightness, punch, bass weight, the sections with their energy, and a suggested look. **Choosing the look:** read `references/looks.md`. The suggestion only reads the numbers; the final choice should follow the artwork and the song's world.
4. **Align:** run `$L align <dir>`. It runs demucs stems, then MMS forced alignment, then writes `timing.json` and `.lrc`, and flags shaky lines with `<- check`. The stems also improve reactivity, because the drums give clean kicks and the vocal drives the letter wave.
5. **Dress it in `song.toml`:**
   - `emphasis` words: names, places, the title, punchlines
   - the backdrop, and the `stage` box placed in the artwork's negative space
   - camera intensity
   - any `[[line]]` mode overrides
   Check the mode plan with `$L modes <dir>`.
6. **Preview stills:** run `$L preview <dir> [times…]` and **look at `previews/sheet.jpg` yourself before showing anyone.** Check:
   - Do the words stay off faces?
   - Is every line readable at phone size?
   - Is anything clipped by the camera?
   - Is the ad-lib position clear of the main line?
7. **Preview motion:** run `$L clip <dir> T0 T1` (1080p, about 1 minute per 25 s of song). Send that clip for the artist's timing review.
8. **Review loop:** turn every note ("Washa comes in late", "move the second Silaha a hair forward") into `fixes.toml` entries (`nudge` / `set` / `hold` / `replace`). Then:
   - re-run `align`; it is fast now because stems and emissions are cached
   - re-render the clip
   - small nudges are 0.05–0.15 s, and "a hair" means about 0.06 s

   Repeat until the artist says it's right. See `references/timing-review.md`.
9. **Render the master** only after approval: `$L render <dir>` gives 4K in `renders/`. A full song at 4K takes about 25–40 min on this Mac, so run it in the background.
10. **Make a Short** with `$L render <dir> --format shorts`. It renders 1080×1920 over `song.shorts_range`, which is usually the hook. Set `[formats.shorts.stage]` to the open space in the vertical crop and preview with `--format shorts` first.

Standing rules from the artist:
- Confirm before uploading anything to Google Drive or YouTube.
- Never alter an artist's likeness in the artwork.
- An approved timing file is sacred. Copy it into a new project rather than re-aligning over it.

## Headless / VPS (agent autopilot)

When running unattended (Hermes on a Linux VPS), skip the interactive loop and use the autopilot:

```bash
LVS_TORCH=cpu ./setup.sh            # once; drop LVS_TORCH=cpu on a GPU box (demucs then auto-uses CUDA)
~/.lyricstudio/autopilot --inbox ~/songs          # every unfinished song folder; safe to run from cron
~/.lyricstudio/autopilot ~/songs/X --stages analyze,align,preview   # stop before rendering
```

Song folder: audio file + `meta.toml` (`title`, `artist`, `feat`, `look`, `caption`) + optional `lyrics.txt` and backdrop.
Every stage is resumable (`autopilot.json`). It writes `outbox.json`, which lists the rendered videos and the caption to post.
Rules for the agent:
- Look at `project/previews/sheet.jpg` before posting.
- **Never post when `outbox.json` has `approved: false`.** That means the lyrics were whisper-transcribed and need a human check of names and slang.
- Speed knobs:
  - `--draft` renders the master at 1080p, about 4x faster than 4K
  - `LVS_X264_PRESET=veryfast` speeds up preview and review renders
  - the Short is always 1080x1920 from the first hook line

## What makes it "interactive" (audio-reactive)

YouTube video can't take input. Instead, everything on screen reacts to the music, with every number derived from the track:

| Source | Drives |
|---|---|
| kicks (drum stem) | camera zoom punch, light flash, bloom, optional RGB split, particle bursts in high sections, the word being sung jumps |
| beats | the whole line pulses |
| vocal stem level | letters ride up and down with the voice (`letter_wave`) |
| section changes | a new camera framing (smoothed over about 2 beats), a light leak sweep, a roll nudge |
| section energy | which motion mode the lyrics use; the vignette opens up when the song lifts |
| slam words landing | camera shake |

## Motion modes (per line)

- `pop`: the signature.
- `slam`: hooks; 5 words or fewer, longer hook lines fall back to `pop`.
- `cascade`: letters drop in.
- `type`: quiet sections.
- `echo`: ad-libs, which hang under the current line with ghost repeats.

Exits are `drift` (float up and fade) or `scatter` (letters fly at the camera, used after slam).

**How modes are assigned automatically:**
- hook-named sections, or lines that repeat, get `slam`
- low-energy sections get `type`
- verse sections alternate `pop` and `cascade`

Each look can remap these in `[motion].modes`. Override single lines in song.toml:
```toml
[[line]]
index = 12        # from `lvs modes`
mode = "slam"
```

## Camera

The 2.5D camera works like this:
- **Path:** a single continuous path through the song. There is a framing per section (`shots`): push to the lyrics, push to the subject, drifts, low or high angle, and it opens and closes wide. On top of that sit a slow dolly-in, an energy-scaled float, kick punches and slam shake.
- **Parallax:** layers move with parallax. The backdrop is at 1.0, extra image layers sit at their `depth`, particles range from 0.45 to 1.7, and the words sit at `text_parallax` (0.3). That keeps the words readable while the world moves behind them.
- **Overscan:** worked out automatically, so no edge ever shows.
- **Overall strength:** `camera.intensity` is the main dial: 0.3 is calm, 0.6 is the house default, 0.85 is bold.

Backdrops:
- `video`: a seamless loop, as in MIZIZI. Set `file_4k` for 4K masters.
- `image`: one artwork, or `[[backdrop.layers]]` cut-outs with depths for real parallax. You can make the cut-outs with background removal or the image generator, but never from the artist's photos.
- `procedural`: a paper or night ground when there's no art yet.

## Files

- `looks/_house.toml`: the signature defaults, with every key documented inline. **Read it before tweaking anything.**
- `looks/*.toml`: the looks (`lvs looks` lists them). Add a new look by copying one, and keep the signature motion grammar.
- `references/looks.md`: matching a look to a song, and how to make a new one.
- `references/timing-review.md`: the alignment pipeline, the fixes.toml grammar, and lessons from the MIZIZI review rounds.
- `examples/`: the song.toml, fixes.toml and lyrics templates. A worked project is at `~/Documents/Lyric Studio/Aktor King - Shaolin/`.
- `engine/lvs/`:
  - `audio.py`: analysis
  - `align.py`: timing
  - `text.py`: kinetic type
  - `camera.py`
  - `scene.py`: backdrop, particles, finish
  - `title.py`
  - `render.py`

## Quality bar before sending anything

- Look at the stills and the clip yourself first.
- Every word must be readable at phone size for at least half a second.
- No word may cover a face.
- Ad-libs must not collide with the main line.
- There must be no visible jump anywhere. Render chunks join exactly; if a seam ever shows, check the backdrop video decode first.
- Titles and credits must be spelled exactly as the artist gives them, including features (`feat`).
- The master is 4K H.264, CRF 16, bt709, with AAC audio at 320k. The Short is 1080×1920.
