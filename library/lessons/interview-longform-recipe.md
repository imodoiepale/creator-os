---
name: interview-longform-recipe
description: "Recipe + pitfalls for Dan's two-monk interview long-forms (Lumpi River part 3, 2026-11-08): montage + muted .app welcome clip + framed body + Public Sans subtitles/cards + drum-free looped music"
metadata:
  type: project
---

Built `edits/lumpi-river/` (scripts listed in STATUS.md 2026-11-08). Order: 12 s hook montage (3 snippets, B-roll / two-shot, HyperFrames text) -> muted welcome clip that reads depthme.APP (OUTSIDE WALK INTRO / MEDITATION TABLE / ROUND TABLE read .app; INTRO DAN MEDITATE and COOL WALK OUT read .com: do not use) -> body -> THANKS FOR WATCHING 2.
- Framing per [[interview-framing-spec]]; captions = reference subtitle (Public Sans Italic ~42 px, #FFFBE6, y ~85 %), yellow YU-Helvetica question cards on top, Bodoni-H "Level n" + Metropolis (libass name "Metropolis Extra Bold") key cards; text-card windows force wide static framing.
- Music: pick drum-free tracks from DAN SOUNDTRAX by spectrogram (vertical regular lines = percussion) + beat periodicity; MOONLIGHT (hook) and Glass Current (body loop 30-250 s) are smooth. CHERUBIM / DARKEST HOUR / SKY DADDY are rhythmic.
- B-roll: delegate Storyblocks sourcing to a helper agent (search results are huge); clips need per-key fixes (crop out signs, reverse, shorten drifting drone shots).
- Pitfalls: ffmpeg `-t` after `-i` truncates the delayed output (use atrim in the filter); rawvideo pipes need `-fps_mode passthrough`; overlay with `-itsoffset` adds trailing frames (force `-frames:v`); trimming the proxy decode must be frame-counted; never `rm` with a glob (safety check blocks it): overwrite instead.
**Why:** Dan asked for a high-CTR monk long-form "in the same style as the other two footages" with the reference framing.
**How to apply:** for the next interview/podcast raw reuse plan_shots/render_body/assemble from `edits/lumpi-river/`, changing only the raw time window, text_cards.json, slots and music.

**Name (Dan, 2026-11-08):** the teacher is written **Luang Pi River**, never "Lumpi River" (Whisper hears "Lumpy River"; correct it in captions, cards, titles and file names).

**v2 additions (2026-11-08):** Whisper drops "you know"/"yeah"/"like", so verify a finished cut with a second transcript of the finished voice plus short-clip votes across models (capcheck.py/capvote.py), never trust one pass. Graphics system lives in `mg_build.py` + `textures.py`: giant Bodoni Moda 900 stretched tall (fit width <= 1540 px or it runs off frame), YU-Helvetica / BodoniH / Metropolis, ink-mask and paper textures, cut-out monks via `hyperframes remove-background`. Palette per [[motion-graphics-references]].

Cut-outs (2026-11-09): BiRefNet portrait replaced u2net after Dan saw trees, haze and choppiness. 1024 input only, about 13 s per frame on CPU, every third frame plus optical flow, no exclusion zones (they sliced the robe). Render chains must `set -e` and write to a candidate file; see `.claude/skills/dan-cinematic-edit/SKILL.md`.
