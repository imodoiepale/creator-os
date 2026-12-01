---
name: shorts-broll-covers
description: "Dan 2026-11-28 - every Short gets 1-2 cinematic Storyblocks B-roll moments (3.5-5 s, on the words they illustrate) and B-roll hides rough cuts / lost framing"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-11-28T07:34:01.019Z
---

Dan on the Temple of Truth Shorts (2026-11-28): "incorporate some very cinematic b-rolls to enhance the storytelling, only for the shorts".

- **Duration:** give each clip significant screen time (about 3.5-5 s, not flashes), but don't overdo it: 1-2 per Short.
- **Relevance:** it must match what is said, in a literal, positive way. Examples: people meditating for "people who have done the work"; the real temple (Sanctuary of Truth aerials) when they talk about the temple.
- **Use B-roll to hide problems:**
  - a rough jump-cut run (S11, three cuts at 0:49-0:52);
  - a moment where the 360 lost one person while they readjust (S5 0:11);
  - a camera that didn't follow (S2: start the roof shot earlier).
  - Release the B-roll once both are back centred in frame.
- **Where it sits:** keep it clear of explainer cards, truth overlays and the giant word. It must not cover a moment that should show the speaker, such as Dan's solo truth clip. Never end a Short on B-roll.
- **How it looks:** full-screen 9:16 (vertical 4K preferred), a slow 2-7 % push-in, 0.2 s soft fades, a soft whoosh on entry. Captions stay on top.

**How to apply:** in `tdefs.py` use `cover=[dict(at="spoken phrase", dur=4.2, src="<storyblocks id>.mp4", ss=…)]`, or a `(t0, t1, src, ss, sx, fade)` tuple to cover a glitch. Files go in `edits/<project>/broll_sb/`; `tb.py covers` checks for clashes. Licensing Storyblocks clips was authorized by Dan's request. Related: [[broll-context-and-sound-design]], [[faceless-doc-broll-rules]].
