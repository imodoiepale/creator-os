---
name: shorts-playback-and-graphic-timing
description: Dan 2026-11-12 - Shorts stalled on his laptop (50 Mbps, level 6.2); full-screen cards must not start before the spoken word; Bodoni digits unreadable
metadata:
  type: feedback
---

Three fixes from Dan's review of night Short 1 (2026-11-12):

1. **Playback stall.** The video "stops for ~2 s" at the giant-word moments. Cause: the final encode peaked at 50+ Mbps and x264 picked H.264 level 6.2, which laptop players struggle with. Always encode finals with `-crf 18 -maxrate 10M -bufsize 6M -profile:v high -level:v 4.2 -g 60` (2026-11-30: 14M/28M still let B-roll and grain seconds burst to 21 Mb/s; measure the 1-s peak, must be <= 15).
2. **Card timing.** A full-screen card (list, route, compare) must start on the word it illustrates (for example "wake up"), not on the lead-in sentence. Keep Dan talking on camera until then. A black card with only a small kicker line reads as dead air.
3. **Digits.** Numbers in the condensed Bodoni print font are unreadable (a 4 looks like a 1). Use Metropolis ExtraBold for list numbers. The timer digits in night Short 2 still use Bodoni and need the same change when that Short is revisited.

4. **Giant word held through the line** (second review, 2026-11-12). A poster such as SILENT stays up until he finishes the sentence it belongs to ("...a really profound teacher"), and its sub-line appears when he says it, not right after the punch word. The shot still ends on the next voice splice. In `beats.py` this is `until=` / `sub_at=`.
5. **First B-roll long enough to read.** Under about 3 s feels like a flash. Let it run through the whole thought (about 5-6 s), with the key line above the card.

**Why:** Dan said each one looked broken or confusing.

**How to apply:** use these settings in `build.py` final(), `vmg.py` listcard, and the `beats.py` card start times for every Short.

Related: [[night-shorts-framing-measured]].
