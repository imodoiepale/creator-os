---
name: interview-shorts-v2-rules
description: "Dan 2026-11-30 (Luang Pi Peem Shorts V2) - rounded SQUARE two-shot card held still, whole-phrase captions, one timed riser, clean starts, levelled voice, join audit"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-11-30T17:35:22.917Z
---

Dan's notes on the Luang Pi Peem wisdom Shorts (2026-11-30), for every interview / monk-conversation Short:

- **Two-shot = rounded SQUARE card** (1036 x 998, radius 48, his Luang Pi River card) over the same frame blurred and darkened, both people inside. Never the 16:9 rounded rectangle.
- **No zoom-cut-zoom.** A push-in that restarts at every jump cut inside one shot looks broken. Hold one still framing per camera; slow push only on a single uncut B-roll clip.
- **Captions show the whole phrase at once** on its first spoken word (Public Sans white, yellow key words, inside the safe margins). Word-by-word reveal lagged fast speakers. This overrides the word-by-word part of [[captions-premium-v5]] for Public Sans monk captions.
- **Clean start:** no black first frame, no fade-in, no warm bloom or cream fade from the question card into the answer - a straight cut. The first audio sample must not land on a word tail (start in silence + 20 ms fade).
- **Opening SFX: one simple riser**, its peak on the spoken key moment (the giant word's main line, else the answer's first word). No flare + sub drop + riser stacks.
- **Even audio start to end:** ride the voice per line (`level_voice` in edits/expand-mind/build.py) - he heard lines fading near the end.
- **Glitches = joins inside words or dropped information.** Run `work/joins.py` (every join: removed words, edge energy) and splice-test each new join (`work/judge.py`, NOP=1) before rendering. Keep self-corrections whole when no silence allows a clean cut.
- Cut a speaker's stalling before the answer (e.g. go straight to "You reap what you sow") and Dan's own repeated question so the answer comes fast.
- A spoken factual slip gets a small yellow correction note on screen (e.g. "*hell"), `P.NOTES` in build.py.
- B-roll from his own clips: end before any camera move/lift.
- **Clean cut-outs** (Dan: "ensure the cut out looks clean"): the opener matte cache (`edits/lumpi-river/matte_cache/expmind_<sN>_q_<cam>_<at>*`) is keyed by time only, so a matte from an older crop silently sits off the head and leaves a pale halo (S1 V2 had a 32 px offset). Before delivering, check each opener matte against its `q_src.mp4` (Sobel-edge alignment, shift must be 0) and look at a full-res crop of the head in the question scene and under the giant word.
- Revisions go to Drive `<SET>/<SET> V2/` as "<n> <Title> V2.mp4" ([[drive-revisions-v2-subfolder]]).

**Why:** his review of the first delivery called out glitches at joins, zoom-cut-zoom, the 16:9 card, word-by-word captions lagging, busy opening SFX, fades at the start and fading audio.
**How to apply:** the expand-mind build (`edits/expand-mind/build.py`, `qscene.py`, `work/joins.py`, `work/remap.py` after any re-cut) is the reference. Related: [[interview-shorts-recipe]], [[shorts-captions-centered-synced]].

**2026-12-01 (V3 round):**
- **Show only the speaker.** While Dan talks, only Dan; while the guest talks, only the guest. Never cut to the listener's single shot waiting (looked confusing). A reaction is shown only in the rounded square two-shot card (both visible). Check with `edits/expand-mind/work/spkaudit.py` (shot vs speaker; the lav-level labels in work/spk.json mislabel loud guest words, so judge by meaning).
- **Clean card/shot switches:** every switch sits in a real pause (`work/snap.py`, quietest frame within 0.35 s) or exactly on a span join (the scale change hides the jump); no card shorter than ~2 s.
- **Fix a spoken slip in the AUDIO, not with an on-screen note:** re-cut so the wrong words are never heard and only real words in their real order remain (S2: drop "heaven ... as a punishment" and Dan's "did they say heaven?"; S5: drop the reversed "enemy of your thoughts is happiness" lines, keep Dan's correct summary, extend with the real follow-on talk to stay 60-90 s). Never splice words into a new order.
- Mirror + brighten for a "new episode" look: `MIRROR=1` in build.py/qscene.py flips and lifts footage only; text and graphics stay readable. Revisions to Drive as "<SET> V3", "<n> <Title> V3.mp4".
