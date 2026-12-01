---
name: captions-premium-v5
description: "Dan 2026-11-28 (all videos) - captions with no outline, soft blur shadow only, every word on its spoken onset, phrases by meaning, Apple-like blur-in/breathe/blur-out, no glitch"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-11-28T10:15:48.482Z
---

Dan, on the Temple of Truth Shorts (2026-11-28), "the font thing goes to all videos":

- **No outline** on YU-Helvetica white, and **no heavy black / olive shadow** on the yellow Bodoni. Use only a soft blurred drop shadow (a separate black copy, blur ~11, about 40-45 % opacity, 5 px down) that is just enough to read. His references (Kite / Da Nang Shorts) have clean letters with a soft shadow.
- **Timing:** a word must never appear before it is said. Each word fades in on its own spoken onset inside the laid-out phrase. The whole phrase popping in at its first word looked early and unprofessional.
  - Onsets come from the Short's own voice: the Whisper start moves to the rise out of a clear ≥10 dB dip just before it. Words that run together keep Whisper's time.
  - Never shift every word back. The first try walked each start back 80 ms, which made captions earlier.
  - Whisper also stretches the first word after a pause back into the silence: a clip's first word sits at 0.0, and "So" lands 0.2-0.6 s early. That was 249 words across the 16 Temple Shorts. If a word's start sits in silence (< -45 dB for 40 ms), move it to where the voice rises (> -38 dB). The explainer-card caption filter keeps using the time from before this move, so the word list stays stable for `phrases.json`.
- **Phrases by meaning**, not by time or word count. A unit is a clause that reads as a sentence piece; it never ends on a dangling connector and never crosses a sentence end. Write the plan per Short (`phrases.json`: l1 white / l2 white or yellow key, indices into `capwords.json`) and validate it with `shorts/phcheck.py`.
- **Animation feel: premium, Apple/iOS, "breathing".**
  - Words blur in (blur 6→0, 0.19 s).
  - The line slowly grows 2 % while it is on screen.
  - Key Bodoni phrases settle from 112 % scale.
  - The phrase blurs out (0.22 s) when there is time; otherwise the next phrase takes over.
  - Never two phrases on screen at once. **No glitch, no sci-fi scan boxes, no corner ticks, no marker sweeps.** Dan called those cartoony.
- **Same fonts and sizes:** YU-Helvetica 88 (ScaleX 94, spacing -5), BodoniH 138 (ScaleY 112), Bodoni 72 italic 110. Max 690 px wide, centred on x 540.
- Fix words Dan says differently from the transcript (`capdrop`, e.g. "from switching", not "I'm switching"). Drop a spoken false start ("conscious consciousness") from the captions so two words never stack.

**Why:** he called the outlined text and sci-fi entrances "cartoony", "not premium", and said captions came before the words.
**How to apply:** every Dan caption (Shorts and long-form): implementation in `edits/temple-of-truth/work/shorts/tb.py` caps stage (v5). Supersedes the outline/shadow and effect parts of [[civilian-caption-spec-measured]]; sizes there still hold. Related: [[captions-sense-units]], [[shorts-captions-centered-synced]].

**Timing audit before upload (2026-11-30, Luang Pi Peem Shorts):** run `edits/expand-mind/work/timing_audit.py sN` on every final. It checks voice sync in the final, each caption word against the real voice onset (early in silence / late after an onset), speech with no caption, giant-word words against their spoken words, and lists every B-roll/graphic cut with its words. It found what the eye missed:
- A caption still on screen while the giant word's kicker types on: a phrase followed by a hidden (`#`) giant line must end as that line starts (`build.py` caps).
- A `[fix]` display word (e.g. [reap] for Whisper's "leave") times to the NEXT real word, 0.36 s late: pin it `[reap@t]`.
- The first words of the answer right after the question opener were 0.4 s late (Whisper compressed "I started my" onto one burst): pin `[I@t]`. Check every answer start.
- Hidden spoken words ({Okay.}) that are clear speech should be shown.
