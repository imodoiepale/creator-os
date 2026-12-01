---
name: final-qa-before-delivery
description: "Checks every long-form must pass before it is sent to Dan (freeze scan, shot fps assert, dark-shot and sliver checks)"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-11-17T09:32:20.562Z
---

Before sending any finished long-form, run and read: black/freeze scan of the final, a start/mid/end contact sheet of every shot, and a caption lint for doubled words. Dan asked (2026-11-17) to "identify and fix all these issues before the final render".

**Why:** Shanghai v2's first build froze for up to 68 s because cached B-roll shots were 29.97 fps in a 30 fps timeline (concat held frames); the tunnel car had ~30 s of near-black shots; 1-5 frame shot slivers flashed; the long Whisper pass invented doubled words in captions.

**How to apply:** assert every shot file is the timeline rate with its planned frame count before assembly; merge shots under 12 frames; cover shots too dark to read (lift does not rescue them) with real-place views or his own B-roll ([[dan-own-broll-folder]]); confirm doubled caption words with a local large-v3 probe before cutting audio. See [[clean-cuts-no-repeats]], [[360-vlog-framing]].
