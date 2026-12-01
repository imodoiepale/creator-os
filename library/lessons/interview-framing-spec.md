---
name: interview-framing-spec
description: "Measured framing/zoom language of Dan's two-monk interview edits (Lumpi River videos 1 and 2): always a centred two-shot, bottom-anchored crop ladder, jump cuts between zoom levels plus slow push-ins"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-11-08T16:03:30.324Z
---

Measured 2026-11-08 by matching every 1 fps frame of Dan's finished LUMPI RIVER WISDOM V4 and NIMITTAS LATEST edits to the locked wide raw shot (`edits/lumpi-river/framing.py`, data in `framing.json` / `framing_shots.json`).

- The raw is one locked wide two-shot (Dan left, Lumpi River right). The edit NEVER punches in on a single speaker: every talking shot is a centred two-shot, window centre x = 0.51-0.52 of the frame.
- The crop is anchored to the BOTTOM of the frame (window bottom about 0.98-1.0): centre y = 0.53 at zoom 1.08, 0.60 at 1.25, 0.65 at 1.5.
- Zoom ladder (scale of the visible window): 1.05-1.08 (almost the full wide), 1.12, 1.23-1.27, 1.32-1.38, 1.41-1.50 (tight two-shot), rare 1.6-1.8 as an emphasis push.
- Rhythm: jump cuts between ladder levels every 4-14 s (mean about 8 s; some holds of 18-32 s at 1.5), so every shot looks like a different "camera". Plus a SLOW ZOOM on some shots: push-in 1.08->1.21 or 1.25->1.48 over 5-16 s (about 1-2 % per second), occasionally a slow pull-out 1.5->1.3. Roughly 1 in 10 shots has a slow move.
- B-roll cutaways: 14 % (video 1) to 24 % (video 2) of the runtime, full-frame stock with the same bottom subtitle; key questions as yellow all-caps YU-Helvetica text at the top.
- Subtitles: small lowercase white Public Sans Italic at the bottom (y about 85 % of the height), not the huge negative words of the guided meditations.
- Timing: references keep the raw timing almost untouched (cuts only trim stumbles/long pauses).

**Why:** Dan said "take note of the different framing and slow zoom effects in my reference videos" while the next Lumpi River long-form was being built.
**How to apply:** for any interview/podcast long-form from the locked wide raw, build the picture as a ladder of bottom-anchored centred crops from the tone-mapped 2560x1440 proxy (z up to 1.5 stays sharp), with jump cuts at phrase gaps and a slow push on about one shot in ten. Related: [[guided-meditation-format]], [[edit-polish-rules]].
