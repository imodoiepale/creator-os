---
name: epale-video-pipeline
description: The end-to-end EPALE production pipeline, from a raw video to finished vertical and horizontal videos, with the whole editing process targeted at under 60 seconds and long recordings automatically split into a series for short-form and long-form. Use whenever the user drops or links raw footage, asks to edit, cut, chop up, batch, render or export EPALE content, make shorts or reels, make a series from a long video, or change the end screen, even if they don't mention a pipeline.
---

# EPALE video pipeline

Turn raw footage into finished, on-brand videos with the fewest steps. Style decisions live in the `epale-motion-graphics` skill and `References/02-EDIT-BIBLE.md`. Read that skill before changing any visuals; this one covers the process.

## The promises
- **The full editing process targets under 60 seconds of machine time per video.** Video length is not trimmed to fit: keep the speaker's full content.
- **Longer recordings become a series automatically,** using the same style. A cut never lands mid-sentence.
- **Same system in both formats:** vertical 1080×1920 and horizontal 1920×1080.
- **Show one short test and get approval** before a batch when the look changes. Repeat renders of an approved look need no test.

## Steps
Run from the workspace root. `P` is the raw clip folder under `Raw Footage/<name>/`.

1. **Ingest.** Put the source in its own folder. Convert to constant 30 fps with a keyframe every second:
   `ffmpeg -i source.mp4 -vf "fps=30,format=yuv420p" -c:v libx264 -preset veryfast -crf 16 -g 30 -keyint_min 30 -c:a copy cfr30.mp4`
2. **Voice.** `Pipeline/prep_voice.sh P/cfr30.mp4 P/voice_clean.wav -15`. It sets its boost from the recording's own level, then denoises and levels it.
3. **Words.** Convert the clean voice to 16 kHz and run whisper with `-ojf -ml 1 -sow -dtw large.v3.turbo`, model `Pipeline/models/ggml-large-v3-turbo.bin`. Read the transcript and correct names and web addresses by hand: captions are shown large, so errors are obvious.
4. **Split.** `python3 -I Pipeline/plan_series.py P/whisper.json P/series --mode short` (parts up to 56 s) or `--mode long` (parts up to 8 min). Each part lists a suggested hook sentence to open with. Review the hooks.
5. **Decide framing from quality.** If the source can fill the vertical frame without enlarging it (about 2160 px tall or more), fill the frame. Otherwise use the rounded card on the mesh. Bake `card_src.mp4` and `mesh_*.mp4` as in `Pipeline/build_card.mjs`.
6. **Build.** Add the part's segments to `src/segments.json`, then `MASTER_DB=-1.6 node Pipeline/build_card.mjs all all`.
7. **Check.** `node Pipeline/gate_text.mjs <project>` for every project until there are no violations and no overlaps. Nothing is rendered until this passes.
8. **Render.** `node Pipeline/fast_render.mjs <project> "Exported Media/<name>.mp4"` for speed, or `Pipeline/render_card.sh` for the slower x264 masters.
9. **Verify each file** with ffprobe (size, duration) and ebur128 (−14 LUFS, true peak ≤ −1 dB), and look at a contact sheet.

## Categorise every video first
Before cutting anything, work out what the video is. After transcribing, run:
`python3 -I Pipeline/classify_video.py <whisper.json> <source> <project>/classified.json`

It scores tutorial, motivational, vlog, explainer and promo from the words and the footage, and returns the matching profile from `Pipeline/profiles.json` (grade, framing, captions, music, pace, sound, cuts). Treat it as a first read: read the transcript and look at frames, then override it if the content says otherwise.

Word times from whisper can drift by up to a second, especially at the start of a clip. Map the voiced stretches of the cleaned voice and set phrase timing from those; cut any dead air before the first word.

It also removes phrases whisper invents over music or noise, such as "Thank you" repeated. Check for these before captioning.

| Category | Build with | Look and feel |
|---|---|---|
| Tutorial, explainer, promo | `build_card.mjs` | Rounded cards on mesh, split screens for steps, fast |
| Motivational, vlog | `build_card.mjs` in story mode | Full frame, graded, slow, b-roll from the clip |

## Story edits (motivational and vlog)
Write `<project>/story.json` (shots, cuts, music, bold words; `Projects/epale-kisumu/story.json` is the template), then:
1. `Pipeline/.venv/bin/python -I Pipeline/make_lut.py <gotham|warm|clean>` if the look is new.
2. `python3 -I Pipeline/bake_plate.py <story.json>` bakes the graded picture and ducked music (about 50 s).
3. `swift Pipeline/face_track.swift <plate> <faces.json> 3` finds the face (about 3 min), so captions avoid eyes and mouth.
4. `STORY=<story.json> node Pipeline/build_card.mjs story v`, then the gate, then `fast_render.mjs`. Add `--no-music` with `--mix-only` for a version ready for an in-app trending sound.

Cut b-roll against the words: show what is being said. Land the music drop on the key line and hold after the last word.
Phone compression turns into patches under strong grades, so `bake_plate.py` deblocks and smooths colour first, and looks in `make_lut.py` use wide, soft skin masks.

## Music rights
Trending TikTok and Instagram sounds and film scores such as The Dark Knight are copyrighted, and they are not available to this pipeline. Use tracks from `DAN SOUNDTRAX`, an original bed or a licensed track. Export a no-music version so the client can add a trending sound inside the app, where the platform licenses it.

## Series rules
- Short-form parts: 56 s of speech by default, so each part stays a true short and renders fast.
- Long-form parts: 8 minutes at most, horizontal first, same captions and framing switch-ups.
- Each part opens on its own hook sentence, then runs in spoken order. Add a part number to the file name, e.g. `<title>-part-01-vertical.mp4`.

## End screen
Fixed 2.6 s, built by `build_card.mjs`: Epale wordmark, the two emails in `end_emails` in `Assets/brand/brand.json`, then the Hadeazy and NSAIT logos on the textured wall. The phone number and the old personal email are off the end screen for now, at the client's request. Logos are in `Assets/brand/partners/`.
To change only the ending of finished videos, render `END_ONLY=1` for each format (about 30 s each) and swap it in with `Pipeline/replace_end.sh`. The rest of each video is untouched, so this avoids a full render.

## Render time
Target: under 60 s of machine time per video, without trimming the video.

Use `node Pipeline/fast_render.mjs <project> <out.mp4>`. Report the real time it prints.

What it does:
- 6 render workers. 8 and 10 sometimes stalled capture at nearly 2 minutes on this M1 Pro.
- Hardware encoding at 20 Mbps, streamed during capture. Add `--cpu` for software encoding.
- Sound mixed separately at the same time and set to −14 LUFS (about 2 s).
- GSAP from `Assets/vendor`, and a 720p background (`mesh_*_fast.mp4` in `shared/assets`; `--full-mesh` uses the original).

Capture sometimes stalls: one 25.6 s story render took 104 s, against 33 s for the run before it. If the time is far off, render again.

Measured first renders, M1 Pro:

| Video length | Render time |
|---|---|
| 57.7–58.7 s | 49.6–54.9 s (five runs at 6 workers) |
| 64.7 s | 60.6 s |

Keep every font declared with a local `@font-face`. One undeclared family makes the renderer fetch it from the internet, which added up to 20 s at random. The phone UI moved from Inter to Inter Tight for this reason.

Render time grows with video length, so anything much past 60 s goes over the target. Use the series split for those.

Not covered by these numbers: on new footage the person cut-out runs at about 4.5 fps, roughly 8 minutes for a 70 s clip, once per source. Ingest, voice cleanup and transcription have not been timed.

Fast renders are larger than the x264 masters (about 147 MB against 105 MB). Frames were compared by eye only at reduced size, so check one at full size before switching final delivery to this path.

Use end-only swaps and `-q draft` for tests. Clear the cache in the temp folder when disk is under 14 GB.

## Assets
- Fonts, textures: `Assets/fonts`, `Assets/textures`. SFX index: `Assets/sfx/index.json`.
- B-roll: Storyblocks through its MCP when connected, or `DAN FREE MIND HUB/ALL BROLLS`. Never generate backgrounds with Higgsfield.
- Music: original bed `Assets/music/epale-cobalt-arp.wav` unless a licensed track is chosen.
