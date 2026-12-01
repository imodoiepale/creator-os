---
name: long-form-hook-and-sfx-rules
description: "Dan's 2026-11-08 rules for the long-form intro montage, sound palette, name tags, CTA placement and cut-out quality (Luang Pi River video)"
metadata:
  type: feedback
---

- **Intro montage:** keep Dan's own text position and fonts (centred lower-middle, YU-Helvetica white + Bodoni-H yellow emphasis), combined with the print-texture giant word BEHIND the speaker. Never park montage text at the top of the frame. Dynamic caption on EVERY spoken word. Give the people screen time (close and two-shot from the 4K raw), not stock.
- **Montage transitions:** very short sunset-flash between segments with a simple camera click; no other SFX between them. The montage ends on a flare riser that peaks exactly on the cut into the welcome clip. NO SFX over the welcome clip (music only, clip muted).
- **Sound palette:** glitches, HUD, flare/dark risers, low whooshes, sub drops. No bright sounds (bells, sparkles, pops, button chirps). Rank candidates by spectral centroid; list in `edits/lumpi-river/sfx_paths.json`.
- **Name tags:** "Luang Pi River: Teaching monk and meditation instructor"; "Dan Mejia: host" (not "monk", no "his").
- **CTA:** must never cover anyone; whole stack (including Like/Share) sits above the heads, on the same print textures as the graphics.
- **Cut-outs behind type:** the AI matte keeps trees/vases and flickers; on a locked camera use hard exclusion zones plus guided-filter edges (`matte_tools.py`), and don't colour-key near faces (it ate skin).

**Why:** Dan's review of v2.
**How to apply:** default for every monk long-form; see [[interview-longform-recipe]], [[video-structure-intro-outro]], [[motion-graphics-references]].

**v4 notes (2026-11-09):** big-type beats must land together (dim, Bodoni line, punch word within 0.3 s), never a long gap that exposes the cut-out. Body music: one continuous drum-free bed starting the frame after the welcome clip; scan the whole track for beats in 10 s windows (Storyblocks plan doesn't include music; ElevenLabs Music v2.5 via Higgsfield makes 10 min, about 87 credits). Keep all relevant information in the edit; remove a question when the answer has moved on. The whole recipe is now the `dan-cinematic-edit` skill.
