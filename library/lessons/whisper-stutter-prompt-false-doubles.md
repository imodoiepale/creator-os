---
name: whisper-stutter-prompt-false-doubles
description: Large-v3 with the stutter initial_prompt hallucinates doubled words; verify every flag without the prompt and in long context before cutting
metadata:
  type: feedback
---
final_tx.py (stutter prompt) flags doubles that are not in the audio (often zero-length words, e.g. "I think I think", "just just"), and short-window splice tests can miss real ones. Before cutting a flagged repeat: check with no prompt (edits/monk-qa/work/noprompt.py), test candidate splices with >= 5 s context both ways (work/judge.py, NOP=1), and read 10-20 ms energy (work/en10.py). If the uncut source reads clean, do not cut.

**Why:** 2026-11-23 a wrong "I think I think" cut removed real words in N6 and a "for for" cut removed "for" in N5. Dan has complained "why do you love cutting out words". Over-cutting is worse than leaving a tiny hesitation.
**How to apply:** Any Short QA. Also, after any spans change run voices.py so voice.npy/words_out.json match ([[clean-cuts-no-repeats]]).
