---
name: voice-training-dataset
description: Dan wants voice-only WAVs (no music/SFX/picture, pauses removed, loud, high quality) to train a model on his voice; recipe and where the first set lives
metadata:
  type: project
---

Dan is training a voice model on his own voice (asked 2026-11-10). He wants each source as one whole file, not chopped: his voice only, cleaned with the approved chain, long pauses removed, no words cut, loud, WAV.

**Why:** "I want to train a model based on my voice ... don't even chop it up ... only my voice, no SFX, no visuals ... in high quality, preferably in wave format."

**How to apply:** reuse `edits/voice-dataset/make_voice_dataset.py` (approved chain from `tools/clean_voice.sh`, pauses > 0.4 s -> 0.3 s, linear loudnorm to about -16 LUFS, 48 kHz 24-bit mono) and `verify.py` (Whisper word count before/after). Use cleaned voice stems, never the final mixes (music/SFX in them). Only Dan's voice: two-speaker interviews (Luang Pi River) need the other speaker removed first. First set: Great Wall + Come to Awareness in `out/2026-11-10/pending/DAN-VOICE-TRAINING/`. Related: [[video-structure-intro-outro]].

**Clips for Fish Audio (2026-11-10):** Dan trains on Fish Audio and asked for ~5 min total as 45-60 s WAV clips, cleanest natural parts, Great Wall plus the talking (non-guided) parts of Come to Awareness; he says his meditation voice is close enough to his normal voice. Recipe: `transcribe_words.py medium` -> `pick_clips.py <key>` (sentence list with filler/repeat/low-confidence flags) -> pick by hand -> `cut_clips.py` (cuts at the quietest 10 ms in the pause, .txt transcript beside each WAV). He then asked for ~15 min total: `cut_more.py` tiles the rest of both files into clips 07-17 (14:40 in all; only messy fragments left out).

**Pro-camera interview audio (CLV2, 2026-11-11):** raw night monk footage now lives in `CLAUDE EDIT RAW FILES/NIGHT MONK FOOTAGE (pro camera)/`. Its audio is a lav-quality mic, both channels identical, noise floor ~-65 dB but recorded hot (clips): use `adeclip` + highpass + very light afftdn, no rnnoise/EQ/compressor. Keep only energy runs covered by Whisper words; off-camera questions are 20-40 dB quieter than Dan (find them by level); never let pause padding reach a removed sound. Recipe: `edits/voice-dataset/clv2/build_clv2.py` (`cut` re-cuts clips only).
