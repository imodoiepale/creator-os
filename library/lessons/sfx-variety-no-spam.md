---
name: sfx-variety-no-spam
description: Dan's SFX rules for Shorts - no spammed pop-ins/whooshes, ~12-15 varied events, HUD/sci-fi/riser/glitch from his packs; planner lives in tools/sfx_plan.py
metadata:
  type: feedback
---

After Great Wall v7 he said the pop-in sound and the whoosh were overused (42 text pops + 23 whooshes in 82 s). Rule: roughly 12-16 SFX per 85 s Short, never the same sound twice in a row, quiet (clips -31..-33 LUFS before the -16 final mix).

- **Love:** the Digital HUD Interface Sounds (HUD Screen 01-03, Select 01-03, Digital Type Text) in `DAN SFX/1000+UR.FASTEDITOR SFX/450 cinematic sound effects/`, plus cinematic sci-fi/robotic/futuristic transitions, glitches (CINEMATIC GLITCH, glitch 01-06, soulfuljam/sound_garage packs), risers (QUICK RISER 7, dragon-studio dramatic/cinematic risers), reverse sweeps, soft impact stingers, bells. No "machine start-up" sounds exist in the packs (searched 977 files); use HUD Screen 01 as a boot-up and "Whoosh robotic high fast".
- **His references (registry):** ~4.2 SFX/min, impact 75%, other 11%, pop 10%, riser 2%, whoosh 1%; only 5% on a cut, most under speech on stressed words. So: no per-caption pop-ins; one sound per card cluster (not in and out); soft impacts only on the hook + ~3 stressed words; HUD select/zing on each 3D icon, a riser lead into the first/last icon; boot HUD + swell at 0.3 s, bell as the outro starts.
- **Where:** `tools/sfx_plan.py` (plan(cuts, icons, units, BD, seed)); `tools/patch_assemble.py edits/great-wall-N SEED` switches a project's assemble_final.py to it. Seeds I=0 II=1 III=2 IV=3 V=4 keep the palette different per Short.

**Why:** he heard the same pop/whoosh on every caption and card and called it overdone.
**How to apply:** use the planner for every new Short; extend its palette lists rather than adding per-caption sounds. See [[broll-context-and-sound-design]], [[great-wall-shorts-pipeline-v6]].
