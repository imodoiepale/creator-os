---
name: dan-thumbnails
description: Dan Free Mind YouTube thumbnails in the measured house style - a real cut-out of Dan (never a generated face) on the right, 2-5 words of Bebas Neue caps on the left with one metallic-gold key line, dark left third, warm cinematic grade, a temple / concept / golden-hour background. The thumbnail bible (references/THUMBNAIL_BIBLE.md) holds the numbers measured from all 28 processed thumbnails; scripts/thumb.py picks the best frames from a finished video, writes the builder spec and builds/compares 2-3 variations with the approved builder in PROCESSED THUMBNAILS/_studio, and Higgsfield only makes background plates or concept elements, always after a cost estimate the user approved in this session. Use it for every long-form the autopilot finishes, the app's "thumbnail variations" button, or whenever someone says "thumbnail", "make a thumbnail for this video", "thumbnail options", "new thumbnail like the others", even if the skill is not named.
---

# dan-thumbnails

Read `references/THUMBNAIL_BIBLE.md` first (numbers) and `_studio/BRAND_STYLE_GUIDE.md` + `_studio/README.md`
(the builder's options) in `~/Documents/DAN FREE MIND HUB/PROCESSED THUMBNAILS/`. Run scripts with the editor venv:
`PY=~/.ai-video-editor/venv/bin/python`, `T=.claude/skills/dan-thumbnails/scripts/thumb.py`.

## Flow (one long-form -> 2-3 variations)
1. **Frames.** `$PY $T frames "<final.mp4>" --tag <slug>` saves the 6 sharpest big-face frames (>= 20 s apart, no
   half faces) to `_studio/_frames/` and a contact sheet in `_drafts/`. Look at the sheet; pick the frame that
   matches the bible's composition (close-up for teachings, scene for vlogs/meditations/interviews). Avoid frames
   with burned-in subtitles in the crop (crop above them), mid-blink, mid-word mouth.
2. **Words.** 2-4 headline words (+ optional 2-5 word subline), from the video's title idea (dan-seo top 3), key
   line last, ends with a period. Write 2-3 options.
3. **Background.** Default: the frame's own scene (`"mode":"keep"`), free. For a concept scene write ONE plate
   prompt per variation (no people, dark left third, empty right side where Dan goes, warm grade, the topic's
   object). **Cost gate:** call Higgsfield `estimate_image_cost` (model `gpt_image_2_6`, 16:9, quality high, 2k,
   count 2-3), show the credits and the balance, and generate ONLY after the user says yes in this session. The
   autopilot server (headless, nobody to ask) never generates: it builds "keep" variations and leaves a plate
   prompt in the piece notes for the app's thumbnail button, where Dan's tap is the approval.
4. **Spec + build.** `$PY $T spec _studio/_frames/<f>.png "THE 3 LEVELS OF|SAMADHI." --sub "WITH LUANG PI RIVER."
   [--bg plate.png] [--close] --tag <slug>_a` then `$PY $T build _studio/specs/<slug>_a.json` (the builder's own
   venv; PNG + JPG < 2 MB in `_drafts/`). Tune cutout/relight in the spec as `_studio/README.md` says.
5. **QA + show.** `$PY $T sheet a.png b.png c.png --out cmp.jpg` (full size + 320x180 phone test). Check: face
   untouched (`_studio/_tests/face_check.py`), text legible at 320 px, bottom-right 12 % clear, no watermark.
6. **Deliver.** `<VIDEO TITLE> THUMBNAIL.png/.jpg` in `PROCESSED THUMBNAILS/NEW THUMBNAILS/` (Mac), or the piece's
   render folder + `pieces.thumbnail` on the server (contracts in `deploy/CONTRACTS.md`).

## Rules
- Dan's face and body are real pixels. Higgsfield never draws a person.
- Bebas Neue only (book series: Cormorant Garamond). Gold = gradient, never flat yellow. One gold line.
- Never spend Higgsfield credits without a yes for that spend; always show the estimate first.
- Update the bible's numbers by re-running `scripts/measure_thumbs.py` when Dan adds thumbnails.
