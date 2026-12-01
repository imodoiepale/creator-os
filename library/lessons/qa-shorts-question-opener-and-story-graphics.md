---
name: qa-shorts-question-opener-and-story-graphics
description: "Dan 2026-11-23 (monk Q&A Shorts) - question opening scene like his night Shorts, no caption glow, explainers must be animated story scenes, surgical stutter/filler removal, longer B-roll"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-11-23T01:46:25.995Z
---

Dan's review of the monk Q&A Shorts N1-N7 (2026-11-23):
- **Question opener:** every Q&A Short opens like his night monk Shorts (`out/2026-11-11/pending/NIGHT-MONK-SHORTS-NEW/`): a short cinematic question scene (small lowercase BodoniH italic kicker, thin yellow rule, giant yellow Archivo word behind his crown, wide shot of him listening, darkened world), then a clean jump into his answer. Built as `edits/monk-qa/qscene.py` (pre-roll; warm light-leak into the answer).
- **Captions:** no dark glow/shadow box behind the captions (the soft "G" layer is gone); thin outline + soft drop shadow only.
- **Explainer graphics:** not just text. Animated story scenes in the black/yellow style: drawn icons, diagrams, counters, arrows, bubbles that move on his exact words (superseded below: book-doc style, opaque, `gfx/scenes2.py`).
- **Stutters and fillers:** remove every "uh/um", repeated word ("the the the", "I I I") and false start, surgically and cleanly. Whisper's normal pass hides them: use a verbatim prompt pass per flagged spot, then `work/autocut.py` (energy dips on frame edges, each candidate splice re-transcribed until it reads clean). Cut quiet interviewer gaps too.
- **Starts:** open straight on the strong line (no "So as we", no "I mean ehh"); the interviewer's question goes in the question scene.
- **B-roll:** more of it where it fits, each held long enough (about 3 s+), literal to the passage, cut before any messy camera move; his gym footage framed well (steady window, centred, rounded card).
- **Opener text** must stay on screen long enough to read before the next shot.

**Why:** "do everything to completion cleanly and professionally"; the graphics should "tell a story", the words should "feel alive".
**How to apply:** for any Q&A / interview Short use the question scene + story scenes; run the stutter search before building. Related: [[onscreen-text-exact-words]], [[clean-cuts-no-repeats]], [[shorts-graphics-restraint]], [[night-shorts-framing-measured]].

**Dan 2026-11-23, second review ("premium and professional"):**
- Explainers must be in the BOOK-DOC style (edits/book-doc/gfx v_* graphics): opaque black paper + grain, letter-spaced yellow labels with a rule, white YU caps with lowercase BodoniH yellow accent words, icons in glowing rings, numbered tick panels, centred. NOT transparent over a blurred shot. Renderer: edits/monk-qa/gfx/scenes2.py.
- Questions must be high-CTR: the exact curiosity the video answers (e.g. "what is the root of / ALL EVIL?", "what did 45 days as a monk / DO TO YOUR MIND?").
- Cut-outs must be clean and steady: BiRefNet on a 1080x1080 square (never squash the 9:16 frame into its 1024 square), keys every 2 frames + 3-frame median (mq.clean_alphas).
- Never clip a word: pause trims keep 0.26 s after the last word; window ends checked for loud edges.
- Screen time: B-roll >= 2.5 s, graphics >= 4 s, no sub-second slivers anywhere (build.py asserts; book-doc shorts/build.py merges slivers < 1 s). B-roll never runs past its clip end (freeze) and is face-centred.
