---
name: vertical-360-pair-shorts
description: "Temple of Truth Shorts (2026-11-27) fixes for vertical 9:16 crops of a two-person 360 talk - tracker strangers, swing shots, dark card leads, stutter captions"
metadata:
  node_type: memory
  type: project
  modified: 2026-11-27T08:27:39.645Z
---

Rules learned building the 16 Temple of Truth Shorts (`edits/temple-of-truth/work/shorts/tb.py`, slate `tdefs.py`):

- **Pair trackers jump to strangers in crowds.** When the pair's spread is over 45 deg, fall back to the approved long-form's held lock (LF shot, hu >= 2.9) instead of the tracker centre. A per-Short `yawfix={t0: yaw}` pins a bad lock; test candidates on stills first (`shorts/yawtest.py`).
- **Swing shots** (someone half out at the start or end of a walking shot): `follow={t0: dyaw}` follows Dan's track with a yaw offset toward the other person (lag 5). Check with `shorts/shotpeek.py` before rendering.
- **Explainer cards fade up from black.** Skip each card's near-black lead (`card_lead`, cached in `shorts/gf_leads.json`) so the card starts on visible content. The overlay stays in sync because only the dark head is trimmed. Measure with >70-luma pixel share; storm needed 0.7 s.
- **People far apart** (over about 50 deg): use a wider held frame, `yawfix` plus `hufix={t0: 3.3-3.4}` at their midpoint, tested with `yawtest.py N t0 yaws hu`.
- **Truth / alpha overlays** start with a dark backing blob 1.5-4 s before their words. Trim each overlay to 0.3 s before its text (`ov_lead`, `shorts/ov_leads.json`); the SFX moves with it.
- **Any change to a card's lead needs `shots,render`**, not just `asm`: the black gfx gap in the base must start where the card starts, or that black shows as a held frame.
- **Slivers under 12 frames from another clip** are absorbed by the neighbouring shot's own footage.
- **Captions end at a card's start** so no caption runs under a card.
- **Fused stutters** ("when when") stay in the audio but are deduped in the captions.
- **Giant word:** limit how far it overlaps the heads so it is never hidden behind Dan's head.
- **Dark black/yellow cards** trip blackdetect. Check the flagged frames brightened before calling them black.
- **Outro (Dan 2026-11-27):** use the black/yellow print-style outro `edits/book-doc/gfx/out/v_outro_a.mp4` (4.0 s, silent; lay its own hits from `v_outro.py` OUTRO_SFX["a"]), never the old SHORTS OUTRO FOOTAGE.mov, and no book mention.
- **Giant word lands on the spoken word itself** (ARISING on "arising", not on the sentence start). Dan: "it comes in earlier".
- **Framing (Dan 2026-11-27):** zoom out so both are whole with space around them; one continuous follow (`merge`) instead of quick re-framed cuts where they walk and turn.

**Why:** Dan asked for "no glitches, black screens, no freezes, clean and natural"; each item was a real defect found on the contact sheets.
**How to apply:** For any vertical Short from a 360 two-person long-form, run these checks and overrides before delivery. Related: [[360-vlog-framing]], [[held-framing-clean-switches]], [[final-qa-before-delivery]].
