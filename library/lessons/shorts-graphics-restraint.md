---
name: shorts-graphics-restraint
description: "Dan 2026-11-13 - no skewed yellow sticker chips anywhere, <=2 top key lines per Short, explainer cards short and clear, straight or nothing; plain shot or B-roll beats filler graphics"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-11-13T12:04:01.184Z
---

Dan's review of the 7 night monk Shorts (2026-11-13):

- **No sticker chips.** Yellow-background black text stickers, rotated a few degrees (START SMALL, EIGHT HOURS, MY MOM IS GONNA KILL ME, SIMPLICITY/KINDNESS/PEACE), "don't look professional". Remove them everywhere, long-form and Shorts alike. Fill the moment with B-roll (Storyblocks or [[dan-own-broll-folder]]), or leave the plain shot. A plain shot is better than a filler graphic.
- **Everything straight.** Anything skewed is either straightened and aligned, or removed.
- **Top key-sentence lines** (YU-Helvetica words landing as he speaks) at most once or twice per Short.
- **Explainer cards** must explain the point at a glance and stay short. Rejected: the 2019 route card ran too long, and "any course vs the monks" compare bars were boring and unclear. When no graphic makes the point clearly, use literal B-roll instead (e.g. someone watching an online course).
- **Framing.** On the camera facing him he must be centred every shot. The robe centre sits right of his face, so centre between the two and re-centre per shot. The side camera is fine fixed.
- **Endings and cuts.** Never end on a message that sounds cut off; restore what he says next, or close on his own sign-off ("So yeah, thank you guys"). Remove stutters ("my my my", "so- so") and long pauses (shorten anything over ~0.4 s).

**Why:** he judged the stickers and long cards as amateur, and the drift and cut-off endings as unprofessional.

**How to apply:** in `edits/night-shorts/beats.py` use no `chips` type and at most 2 `K(...)` per Short. Test-transcribe every new splice with the stutter prompt before rendering. Related: [[shorts-playback-and-graphic-timing]], [[clean-cuts-no-repeats]], [[night-shorts-framing-measured]].
