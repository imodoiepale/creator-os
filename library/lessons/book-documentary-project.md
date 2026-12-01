---
name: book-documentary-project
description: Faceless Buddhist-wisdom doc series for Dan's book "Your Perception Is F*cking Up Your Life" - ep 1 built 2026-11-18 in edits/book-doc (pipeline, music, delivery folder)
metadata:
  type: project
---

**Series:** faceless, cinematic Buddhist-wisdom documentaries made from Dan's own script and voice-over for his book *Your Perception Is F*cking Up Your Life* (orange/black cover; the image is saved at `edits/book-doc/cover.png`).
- Inspiration is youtube.com/@BuddhasWizdom, for IDEAS ONLY: structure, pacing and retention. Our look stays our own: black/yellow print graphics, YU-Helvetica + BodoniH dynamic text, Archivo giant words, Public Sans Italic captions.
- Dan's instruction on 2026-11-18: "do not await permission, go straight into it". He wants it very premium, cinematic and intriguing, with the audio perfect.

**Episode 1, "Why Your Mind Always Wants More" (hedonic adaptation), built 2026-11-18 in `edits/book-doc/`:**
- VO: `~/Downloads/DAN FACELESS VOICEOVER DRAFT 1 .wav` (17:48, read almost verbatim, about 330 pauses of 1-1.6 s).
- `vo/edit.py` shortens pauses by punctuation ("…" 1.0 s, "?" 0.9, "." 0.72, "," 0.45, chapter start 1.4); words are never cut. Result: 14:52.
- Pipeline:
  - `beats.py` (visual beat sheet anchored to script phrases, plus dynamic-text moments)
  - -> `plan.py` (`timeline.json` + `gfx/cues.json`)
  - -> `shots.py` (B-roll split on words; back-to-back same-clip shots merged)
  - -> `render.py` (graded segments with content-hash names)
  - -> `caps.py`
  - -> `mix.py`
  - -> `compose.py` (60-s chunks, then a 4K upscale)
- Graphics: HyperFrames modules `gfx/g_*.py`, with timing only through `kit.Cue`. `npx hyperframes` broke (0.9.66 not downloadable); `kit.render` uses the cached binary `~/.npm/_npx/702923228c2ce1e6/node_modules/.bin/hyperframes`.
- B-roll: 112 Storyblocks HD clips, `broll/manifest_[ABC].json`.
- Music:
  - The Storyblocks plan has NO music access.
  - Generating music through Higgsfield ElevenLabs was blocked without Dan's explicit OK to spend credits (about 35 credits per 4 min).
  - So: one drum-free DAN SOUNDTRAX track per act. DARKEST HOUR, Lemon Voltage, COUSIN, Organlight Silences, WINGS TO FRY, SKY DADDY were chosen with an HPSS percussion scan.
- Delivery: Drive "DAN MEJIA/YOUTUBE LONG VIDEOS/<new folder>", 4K only (Dan 2026-11-20; ep 1 first went to SHORT CONTENT by mistake).

Related: [[motion-graphics-references]], [[vlog-graphics-black-yellow]], [[civilian-caption-spec-measured]], [[edit-polish-rules]].

**Ep 1 V2 (2026-11-20, Dan asked for a hook):** `edits/book-doc/intro.py` builds a 17 s hook montage, the muted MEDITATION TABLE welcome clip (4.5 s), then joins the 4K master.
- Montage: three VO lines (three months / barely notice / normalize), each over two fresh 4K clips that are not used elsewhere in the film. `gfx/g_montage.py` captions every word and lands a giant print word on each line.
- Sound: sunset flash + camera click on each cut. SULTAN OF ABABUA starts at 24.6 s so its drop lands on the welcome cut, with a flare riser into it.
- Limiter must use `level=disabled` (auto-level made it -14.4 LUFS with +0.6 dB peaks).
- Delivered as "... - V2 (4K).mp4" in the YOUTUBE LONG VIDEOS folder.
