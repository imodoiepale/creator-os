---
name: james-shorts
description: Chop a paired James (EPALE) camera + screen-recording session into 9:16 Instagram Reels and TikTok shorts in his locked layout. It switches between his face, the screen and a split by what he says and does on screen, zooms on the tap, cursor or UI row he names, and adds his captions, hook flare, SFX, music bed and EPALE end card. Also writes the pieces and render bundles for James Autopilot (server mode). Use it whenever the user wants shorts, reels, TikToks or clips from James' session or screen recording, says "make shorts from this tutorial", "chop this", "do James' videos", or asks to change his short layout, even if they don't name the skill.
---

# James shorts

**House look (default since 2026-12-02):** `References/04-HOUSE-LOOK.md`, swappable in `house.json`. James fills the 9:16 frame; the rounded card on the stage appears only for a point graphic about what he is saying. Two styles, auto-detected per source with an override (`--style studio|handheld`): **studio** (tripod: clean 1-3 word captions + point graphics) and **handheld** (no captions, number graphics only). A light skin-safe grade runs on every video.
**Old layout:** `References/03-LOCKED-LAYOUT.md` (cobalt mesh wall, speaker cards), only with plan `"look": "locked"`.
**Style rules:** `References/02-EDIT-BIBLE.md` and the `epale-motion-graphics` skill.
**Pairing first:** the `james-intake` skill gives you `pair.json`.
Scripts are in `scripts/`. On this Mac use `Pipeline/.venv/bin/python -I` (numpy, fontTools); on the worker, `python3`.

## The four states (details in the layout file)
| State | Picture | Use when |
|---|---|---|
| `face` | James full frame (house look; a point graphic turns it into the card beat) | hook, opinion, result, CTA |
| `split_top` | Screen stage on top, captions between, speaker below | he names or taps something on screen (default) |
| `split_bottom` | Speaker on top, screen stage below | the active spot sits at the bottom of the screen (keyboard, Save, bottom bar) |
| `screen` | Big stage | typing or scrolling with no talking for 2 s or more |

**Phone recordings:** the stage shows the phone panel on one side, alternating left and right per step. The rotated Inter Tight 900 word on the other side names the step. The active row sits at 45% of the panel height every step. Zoom stays at or below 1.15×, so row labels are never cut.
**Desktop recordings:** a crop around the cursor or the changed area fills the stage, at 1.4× to 2×. Pans ease in over 0.3 s, then hold still.

## Workflow (a session in, N shorts out)
1. **Pair:** use `james-intake` to get `pair.json`. Check its flags.
2. **Words:** whisper on the camera, as in the `epale-video-pipeline` skill (steps 2–3), or the server's `transcript.json`. Correct names and web addresses by hand: captions are large.
3. **Screen focus:** `python3 scripts/screen_focus.py <screen> --out focus.json`. It lists the taps, cursor and typed text with screen coordinates, plus page changes and typing runs.
4. **Choose the pieces.** Read the transcript and pick stretches of 20 s or more (no upper cap: a full point that runs past a minute stays whole). Each one opens on a hook sentence and follows one complete how-to or one idea. Cut dead air and fluff with jump cuts; the camera-time `--spans` list those stretches. Keep all of his spoken content in a step. Don't trim content just to hit a length.
5. **Plan:** `python3 scripts/build_plan.py --pair pair.json --words words.json --spans "a-b,c-d,..." --focus focus.json --screen-kind phone|desktop --kit Assets/james-kit --title "..." --out plan.json`. Optional flags: `--style auto|studio|handheld` (fastedit's `meta.style`; default auto), `--camera-graded <plate>` (old look only), `--ui-terms "Chrome,Extensions"`, `--no-music`.
   It applies the switching rules and writes shots, captions (2–4 words, one key word last), SFX (riser and sub on the hook, a click per tap, typing under typing, a whoosh or glitch on each designed transition) and the music bed.
   **Read plan.json before rendering.** Fix any shot whose focus or stage word is wrong. It is plain JSON.
6. **Kit (once):** `bash scripts/make_kit.sh` stages `Assets/james-kit/`.
7. **Render:** `python3 scripts/render_short.py plan.json`. It writes:
   - `out/video.mp4` (with the music bed) and `out/video_no_music.mp4` (for a trending sound added in the app)
   - `out/thumb.jpg`
   - `out/qa.json`, which checks size, duration, −14 LUFS and true peak at or below −1 dBTP
8. **Look at it:** make a still sheet (12 frames) and compare it with `Exported Media/epale-adblock-final/v1-print-poster-vertical.mp4`. Show one test before a batch whenever the look changed.

The sample is `Projects/james-sample/`. It is built from his real camera take plus the synthetic screen recording in `Raw Footage/_synthetic-pair-test/`. It holds `plan.json`, `focus.json`, `words.json`, and `sheets/body_check.jpg`, a still sheet of the rendered body without captions.

**Status:** the body pass renders (35 chunks in about 61 s on the M1 Pro), and the stills match his layout. The first final pass (captions, flare and end card in one filter graph) stalled in ffmpeg twice. It was rewritten as separate steps: captions and flare, then the end card, a stream-copy concat and the audio mux. That rewrite has not been run yet, so test `--final-only` first.

## Rules that keep it his
- His face is visible in every state except `screen`, and `screen` never runs longer than 5 s.
- Never hold one state longer than about 3 s: face punches 100% and 110%, a split re-zooms.
- A face flash under 1.2 s between two screen steps is absorbed into the step.
- Studio: captions sit on the lower third (y 70%), never over his face; every spoken word appears, 1-3 words at a time. Handheld: no captions.
- A graphic is always the word he is saying at that moment (`house.pick_graphics`), never decoration.
- Contact details appear only on the 2.6 s end screen. Trending sounds are never baked in.
- **Old look only — the cobalt wall grade** (brick wall blue, skin natural) needs a person matte. Pass a graded plate with `--camera-graded` when one exists. The sample used `Projects/epale-adblock/shared/assets/card_src.mp4`, which is that same take, graded. Without one, the camera renders as recorded.

## Server mode (James Autopilot)
The contracts are `deploy/CONTRACTS.md` and `deploy/schema.sql`. Use brand `james`, platforms `{instagram,tiktok}`, format `9x16` and recipe `james-shorts`. Nothing posts without a swipe-approve.

Given a session with `sessions/<id>/pair.json` and `transcript.json` (camera clock), do this:
1. Read the `feedback` rows first. James' reject reasons and fix notes are his taste.
2. Plan 3–10 pieces per session with steps 3–5 above, plus 2–3 carousels (recipe `dan-carousel`, format `4x5`, `slides.theme: "james"`, Storyblocks images on every photo slide) built from the topic he discusses, and 2–3 Storyblocks B-roll clips per Short (`plan["broll"]`, see dan-autopilot "Brand james"). Never cut a point short to fit a length. The source files are downloaded to the work folder. Save one `plan.json` per piece.
3. Start with `python3 /app/james_helper.py context` (session, pair.json, transcript, both files, taste). Write the `pieces` rows with `james_helper.py slate --file slate.json --session <id>`, one object per piece; it returns the piece ids. Include:
   - `session_id`, `title`, `hook` (the first line on screen)
   - `caption`: in James' voice, a title line, one plain sentence on what the viewer gets, then "Follow for more phone tips"
   - `hashtags`: 4–6, lower case, without `#`
   - `duration_s`: the planned length plus the 2.6 s end card
   - `status 'planned'`
4. Write the bundle:
   Build the plan with `--style` from the slate's `meta.style` (default auto). Kit `kit/james-kit-2.tar.gz` carries the house look (`make_kit.sh --tar 2`).
   `python3 scripts/make_bundle.py --plan plan.json --piece-id <piece> --session-id <session> --camera-source <src> --camera-ext <ext> --screen-source <src> --screen-ext <ext> --kit-key kit/james-kit-<v>.tar.gz --out bundles`
   It writes `job.json` and `render.sh`, and rewrites the plan for the worker:
   - inputs: camera, screen and kit from R2
   - outputs: `out/video.mp4`, `thumb.jpg`, `qa.json` and `video_no_music.mp4`
   - `DAN_VENC=h264_nvenc`
   It refuses to write the bundle if a Mac path is left in it.
5. Submit it with `python3 /app/james_helper.py submit-bundle --piece <id> --dir bundles/<job_id>`. The worker uses Dan's image as it is. James' fonts and assets come in the kit tarball.
6. On `fix_requested`, read `fix_note`, change only what it asks in that piece's plan, and write a new bundle for the same `piece_id`. On `qa_failed` (`qa.pass` false), fix the cause and resubmit, at most 2 retries.

Never read or write Dan's database, bucket, Postiz workspace or skills from James' engine.
