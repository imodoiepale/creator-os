---
name: night-shorts-framing-measured
description: "Dan's measured two-camera Shorts framing (17 night monk Shorts) - one fixed scale per camera, 3-6 s holds, same-scale jump cuts, no punch/zoom ladders; exact subtitle spec"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-11-12T10:44:11.524Z
---

Dan's rule (2026-11-12): his framing is the biggest problem in my Shorts. Mine switched angle and scale every 1.5 s and looked jittery. He wants:
- the same camera held longer;
- the scale changed only when really necessary;
- the message always making sense, with no information cut to save time;
- his exact subtitle style;
- B-roll and graphics kept as they are;
- his face never covered by text or graphics.

Measured on his 17 night Shorts (`edits/night-shorts/framing_study.py`, `study2/`). The figures below come from 17 of his Shorts against 7 of mine.

**Framing**
- Close camera (CLV, warm bokeh): face width 0.38-0.41 of the frame, centred x 0.50, face centre y 0.36.
- Wide camera (IRE, black background with the plant): face width 0.22-0.26, x 0.50, y 0.45.
- One fixed scale per camera per Short.
- No punch-ins, no zoom ladder, no slow pushes. The median in-shot zoom is 0 %/s.

**Shots and cuts**
- Holds: median 3.5 s, quartiles 2-6 s, up to 8-10 s. About 2.2-3.3 cuts per 10 s; mine were 5.
- Voice splices inside a held shot are plain jump cuts at the SAME framing (about 3 per Short), never a punch.
- Angle switches: 4-12 per Short.
- Screen time: close 40-60 %, wide 30-50 %, B-roll cards 5-30 %.

**Subtitles**
- Public Sans Italic 400, size 56 in libass, spacing 0.
- Fill #FDF0CE (ASS `&H00CEF0FD`), thin dark outline about 2 px plus a soft shadow.
- Centred, lines up to about 730 px (about 40 characters), 1-2 lines.
- Bottom line about y 1585-1640 of 1920.
- Phrase chunks, not 2-3 word lines.

**Why:** Dan said the cuts and constant scaling look jittery and unlike his strategic angle switches.

**How to apply:** for any two-camera interview Short:
- Plan shots per thought or sentence (3-6 s).
- Switch angle at sentence or topic turns, B-roll and graphics.
- Keep each camera at its one framing.
- Let other splices be same-framing jump cuts.
- Never add a scale change just to hide a cut.

Supersedes the "every voice splice is a camera/zoom change" rule in [[clean-cuts-no-repeats]]; see also [[interview-shorts-recipe]].
