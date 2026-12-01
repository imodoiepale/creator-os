---
name: clean-cuts-no-repeats
description: "Dan rejects any repeated word, stutter, replayed audio or word-fragment at a cut, and any B-roll so still it looks frozen"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-11-12T05:04:59.334Z
---

Every cut must be clean and seamless: no word said twice ("So So", "I'm sold, I'm sold", "you you"), no half-word or breath of a removed word bleeding in, no frozen-looking picture. Dan caught these on the night monk Shorts (2026-11-12) after the first delivery.

**Why:** a splice planner that pads both sides of a cut replayed up to 0.3 s of the same audio when two kept passages were close together, which produced a doubled "So". Whisper's word times are off by 0.1 to 0.5 s, so cutting on them clipped words or let removed ones leak in. Plain Whisper also hides stutters ("any- any", "to- to be"). A locked-off stock clip (motion 0.13) read as a hung screen.

**How to apply:**
- Neighbouring segments that touch in the source meet at ONE quiet point; assert no source time is ever played twice.
- (Superseded for picture: see [[night-shorts-framing-measured]] — a voice splice may be a same-framing jump cut.)
- Place cuts on the voice energy (5 ms / 2 ms frames, aim below -60 dB), not on Whisper times.
- Test-splice fused stutters and transcribe the result.
- Run a stutter-prompted Whisper pass on every cut voice (`edits/night-shorts/repeat_check.py`) and remove real repeats. Keep rhetorical ones ("the level of wisdom, the level of knowledge").
- Measure B-roll motion; replace clips with near-zero motion or push them harder.

- A line moved from elsewhere in the interview must end on a finished thought. On Short 1, "...because you're just like sitting" went straight to "yeah, meditation has been..." and Dan heard it as a skip. Two causes: the story after it (monks looking lazy, "...deeper than that") was cut, and the cut-in landed after "So". When Dan says "it jumps", restore what comes next if it is relevant, drop only the long silences, and start each passage before its first word on the energy curve (here "So" sat at 1178.60 s; Whisper put it at 1179.25 s).

See [[shorts-length-and-curiosity]], [[interview-shorts-recipe]].

**THE cutting rule (Dan, angry, 2026-11-18, Shanghai Shorts):** "I only told you to cut out repeating words... you take out the one that doesn't sound natural... and you cut out the long silences that feel awkward... don't cut out any word that is important." Only two kinds of cut are allowed in a Short or long-form:
1. A real repeat: keep one copy, the more natural-sounding one.
2. A long, awkward silence: shorten it, never to zero.
Nothing else is cut: no "tightening", no dropping clauses, no trimming a long-form EDL's words further. After every cut, transcribe the cut voice and diff it against the source transcript. Every word that is missing and not a repeat goes back in. Whisper hears clipped endings as other words ("useful"->"used", "bad" dropped), so set ends on the energy dip after the word (about 0.1-0.2 s after Whisper's end).

**Join audit before delivery (Dan, 2026-11-19, S1 0:29 "overlap of sounds"):** joins inherited from the long-form EDL or from Whisper-snapped `a_word`/`b_word` landed mid-word ("so I thi-|-ave if you will", "see the sky-|Shanghai skyline", "useful"->"used", a sliver of "else" before "So"). Whisper's large-v3 run on the whole voice "looked fine", and I missed "so I have". Every join now gets three checks:
1. Plot the energy at both edges and set each edge in a dip.
2. Splice the candidate with the build's own voice (`vad.load2`, 30 ms crossfade) and transcribe ~2 s each side.
3. Read the transcript of every join against the source words.
Rhetorical repeats Dan really said stay ("same with the relationship, the relationship you have"). Clauses with information are never cut ("I mean you're somewhere else, it's pretty rigid about the payments"). Tools: scratchpad joinaudit/eplot/splicetest (recreate from the 2026-11-19 transcript if wiped).
Whisper low-probability words are suspects for captions: "just run" (p 0.29) was Dan's "just rot".

**Hand-set fa/fb overrides too (Dan, 2026-11-25, Temple 8:50 "you cut me off before finishing"):** truth 3 ended on a hand-typed fb=7.80 placed from Whisper's "connected" end (7.66). The real voice ran to 7.85, so the word's tail was clipped, and the closing line "So this is the third truth of the temple" was dropped. Energy-check every manual fa/fb exactly like an automatic join. A solo insert ends on its summary or closing line, not mid-run.

**Accent check on captions (Dan, 2026-11-26):** Whisper hears Dan's "breath" as "bread" and "breathing" as "breeding", and it hears names wrong ("Melly" for Nellie). Before delivery, read every caption line. Re-transcribe each odd one with large-v3, once without a prompt and once with a domain prompt (breath, breathwork, names), then fix it in full_caps PH.

**2026-12-01 (Luang Pi Peem V2 fixes):** Dan caught a clipped "thoughts" (final "s" cut), a half "thoughts" at a span start, and the tail of "this" heard as "is" at a Short's first frame. Whisper word ends are 0.1-0.3 s early on sibilant/"-ing" tails: set every span edge from the 10 ms energy plus high-frequency (sibilance) share, in true silence, and re-transcribe the final mix around each join (a quiet "okay" only showed up there).
