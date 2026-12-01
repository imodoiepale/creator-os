---
name: reorder-joins-clean-voice
description: "When re-ordering a posted mix, Dan hears bed/level jumps at joins; rebuild join phrases from the raw clean voice matched to the neighbouring section, let music beds enter in pauses"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-11-14T22:10:16.683Z
---

Dan rejected the meditation v2 re-order: "the change does not happen smoothly... audio cleanliness and levels don't match". The cause was the talk's music bed swelling under the intro line and then cutting to the near-silent meditation.

The approved fix was v3 (2026-11-15):
- Rebuild the phrases on each side of a join from the raw camera audio. Use the processing learned from the posted mix where no music plays (`edits/meditation-v2/work/voicematch.py` learns EQ and expander from the spectral ratio and the level map, with a per-phrase level ride to the speech level of the neighbouring section).
- Leave a natural breath of about 0.45 s at a join, covered by a flash or dissolve.
- Bring a music bed in during a sentence pause with a fade of about 0.4 s, never at full level on the first word.
- Put a gentle limiter at the end so peaks stay at or below -1 dBTP.

**Why:** Dan wants every join "super clean and tight... from sound to visuals". He hears bed and level jumps even when the words are cut cleanly.

**How to apply:** for any re-order of a mixed video, check every join's envelope (`work/joins.py`) and the background in the pauses, not only the words. Related: [[clean-cuts-no-repeats]], [[guided-meditation-format]].
