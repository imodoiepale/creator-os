---
name: faceless-doc-broll-rules
description: "Dan's B-roll and graphics rules for the faceless book documentaries (2026-11-19 review of ep 1) - unique 4K cinematic clips in context, 1 s lead-in, longer graphics, on-screen text = spoken words"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-11-19T22:29:13.234Z
---

Dan reviewed ep 1 of the book documentary on 2026-11-19 and set these rules:
- **No clip used twice anywhere.** The intro (before "Hey, I'm Dan") especially needs its own B-roll. v1 had 150 shots from 100 clips, with one clip appearing 5 times.
- **Every shot matches the exact words over it.** Cinematography beats literal matching: for "rain", pick the most cinematic rain shot that fits the thought, not any rain shot.
- **4K, clean and cinematic.** Slow motion is not required. No cheesy stock acting, visible brand badges or near-black shots.
- **B-roll lands ~1 s before the line** it illustrates, to prime the viewer. In fast lists ("The car. The relationship.") use ~0.3 s.
- **Graphic explainers run longer.** Chapter cards were 1.5-2 s; make them at least 4 s.
- **On-screen text and graphics always match what he's saying at that moment.** Only reword when he misspoke.
- He loves the motion graphics and dynamic text; keep that style.
- **No "CHAPTER N" cards** (the whole video is chapter 1 of the actual book). Use section dividers (`gfx/g_divider.py`, spec in `gfx/dividers.py`). They have no label and no number, show only words he is saying, and land on the spoken word. He liked the TIME and COMPARISON look. Never invent titles or headings: the episode title card was removed because "Why Your Mind Always Wants More" was not his book's title.
- On-screen text = his exact words (no paraphrase: "mentally somewhere else", not "elsewhere"). A stack lands each word on its spoken word.
- **Drive:** long-form videos go to DAN MEJIA/YOUTUBE LONG VIDEOS/<new folder>, 4K only (no 1080p, no notes). SHORT CONTENT is for Shorts only.

**Why:** a compose bug put the hedonic-adaptation graphic at 1:44, over unrelated words, and repeated clips looked unprofessional.

**How to apply** (edits/book-doc):
- `slots.py` holds a keep/new brief per beat. Sourcing agents follow `broll4k/BRIEF.md`.
- `shots.py` enforces one clip per beat. `plan.py` handles the lead-in and minimum graphic durations.
- Render natively in 4K.
- Run `normalize.py` before assembly: mixed SAR and colour-range tags make ffmpeg stop mid-stream.
- `compose.py` slices the body by frame and asserts frame counts.
- Run `qa_sync.py` plus blackdetect before upload.

See [[book-documentary-project]], [[final-qa-before-delivery]].
