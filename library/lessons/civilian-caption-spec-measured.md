---
name: civilian-caption-spec-measured
description: Measured spec of Dan's civilian-Short dynamic captions (sizes, tracking, line pitch, entrance) - use it instead of guessing
metadata:
  type: feedback
---

Captions must run on every spoken word and copy his refs exactly: white YU-Helvetica ~85px -0.066em, yellow BodoniH Bold Italic ~120px -0.09em on a second line (light Bodoni Italic when long), ~94px line pitch, chest-height, blur+glow rise entrance. Full numbers in library/TEXT_BLUEPRINT.md "MEASURED civilian-Short caption spec".

**Why:** he said my text had gaps, wide line spacing and uneven sizes, and asked for 100% accuracy to his own refs (Kite, Da Nang, Bottle Beach Shorts).
**How to apply:** build civilian-Short text with edits/claude-vid-5agg/make_dyn.py; never cover the face; check new refs against these numbers. See [[dynamic-text-references]].

**Update (2026-11-18, Shanghai Shorts, Dan: "beautiful letters, the delivery is beautiful"):**
- YU-Helvetica was a little too bold. In ASS, never set Bold=-1 on the YU-Helvetica Bold file, because libass adds synthetic bold on top. Use Bold=0.
- Tighten the tracking to -7 px at 85 px (about -0.082 em).
- He wants premium in/out effects in rotation, never the same twice in a row. Five are in `edits/shanghai-wisdom/work/shorts/sb.py`, caps stage:
  - sci-fi scan: a smoked box with white corner ticks wipes L→R and reveals the line;
  - RGB glitch with a yellow HUD rule drawn under the line;
  - a yellow border drawing itself around the key words;
  - typed Bodoni with a white caret;
  - out: a yellow marker sweep turns the words black, then fades.
- He loves the black/yellow explainer graphics and the on-screen text.
- **Update (2026-11-18, later):** Dan doesn't like the glitch effects.
  - No RGB glitch in or glitch out.
  - Use smooth premium blur instead: in, from soft focus and slightly larger, settling sharp (blur 16→0, scale 112→100, 0.36 s); out, softening into a blur and dissolving (0.26 s).
  - Keep the scan box, the yellow frame, typed + caret, and the yellow marker out.

**RE-MEASURED (2026-11-18, Dan: "yours looks childish and wide... what happened to the analysis"):**
- Rendered through libass side by side with his Da Nang / Kite frames, upscaled to 1080x1920.
- **White YU-Helvetica:** 106 px, ScaleX 92, spacing -14, word spaces at 30 % width, so letters and words almost touch. Not stretched tall: Dan said "don't make it too long height-wise". Never synthetic bold. Soft dark offset shadow.
- **Yellow BodoniH:** 150 px, natural proportions, spacing -12, hard olive shadow 4/5 px. Long phrases are scaled down uniformly to 960 px.
- **Lines** nearly touch: white top at y 1185, yellow top at y 1272.
- **ONE fixed position** for the whole Short. Never move units up or down: Dan called the shifting unprofessional. The face is kept clear by framing (`face_at`), not by moving text.
- **Every word appears exactly when spoken.** The whole line is laid out at once (gaps where coming words go), and each word reveals on its own time with a soft blur.
- **Word times** come from a large-v3 pass on the Short's own cut voice, aligned to the corrected caption text (`timed_words` in `shorts/sb.py`). Never use long-form times.
- **Units never cross a sentence end.**

**FINAL (2026-11-18 night, Dan's approved direction for S1):**
- **Base:** start from the first approved sample: YU-Helvetica 88 px, ScaleX 94, spacing -5, Bold off.
- **Bodoni-H:** 138 px, ScaleY 112. The Bodoni 72 Book Italic second line is 110 px.
- **Fixed sizes always.** Never scale a word to fit. Every Bodoni-H appears at the same size, and so does every white line.
- **Social-safe centre column, 760 px wide** (like and comment buttons, other screens). Text never spans margin to margin.
  - A white line that's too long splits into two lines at the same size.
  - A yellow key phrase that's too long becomes two stacked Bodoni-H lines (two-word phrases), or the thinner Bodoni 72 italic at its fixed size.
- **Phrases:** whole phrases of up to 3-4 words appear on their spoken time; never word by word (Dan rejected that).
  - A phrase never crosses a sentence start and never ends on a small connecting word (I, the, to, a...).
  - In two-line phrases the second line often (every other) switches to yellow Bodoni 72 italic.
  - Names and numbers can go yellow inline.
- **Out animation:** dropped only when speech is fast (next phrase within 0.2 s, or a phrase on screen under 0.7 s).
- **Graphics:** big (top band up to ~620 px tall), with Dan full body and small beneath them. Never the close shot under a graphic.
