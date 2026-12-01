---
name: caption-style-by-outfit
description: "Dan's caption rule. Monk-robe footage gets plain Public Sans Italic subtitles; civilian or shirtless footage gets dynamic YU-Helvetica + BodoniH italic motion text"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-10-18T07:51:36.868Z
---

The user is Dan Mejia (@danfreemind). Every short falls into one of two categories, and the caption style depends on which one it is.

- **Monk outfit (saffron robe):** simple captions in Public Sans Italic. Allowed on top (confirmed 2026-10-18): at most one opening hook, a caps question, plus 1-2 big caps words such as FREE or SUFFERING. Nothing else.
- **Non-monk (civilian clothes or shirtless):** dynamic motion-graphic text.
  - Use only YU-Helvetica Bold for the body text and BodoniH Bold Italic for emphasis.
  - Never use Public Sans here.
  - Sizes should be modern and varied, neither too big nor too small. Be creative with the motion.

**Fonts:** copies are in `library/fonts/dan-exact/`. YU-Helvetica and BodoniH come from `~/Library/Fonts`; Public Sans Italic comes from the CapCut cache.

**Detection:** to classify footage automatically, measure the share of saffron pixels in sampled frames. The script that does this writes `data/outfit_scores.json`. Robe share of 0.08 or more means monk footage; under 0.03 means civilian.

**Why:** Dan said so directly on 2026-10-18. His channel never labels the two styles, but they are central to how he edits.

**How to apply:** classify every clip before choosing its text treatment. The IMG_5277 temple footage is monk footage. The ROUTE dive guide is civilian. Related: [[autonomous-content-batches]]
