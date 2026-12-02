# Fast edit strategies

The fast planner (`tools/fastedit/plan.py`) decides a slate in seconds from two cheap inputs, then the
existing builders render it. It never replaces the lessons; it front-loads the decisions the Claude planner
used to spend 10-30 minutes on (IMG_4951: four plan jobs of 5, 10, 19 and 31 min).

Inputs
- **Transcript**: the server's word-timed `sources/<id>/transcript.json` (faster-whisper, `[{s,e,t,w:[[s,e,word,p]]}]`)
  or the ai-editor `cut/scripts/transcribe.py` output (`[{text,start,end,type}]`). Never re-transcribed here.
- **Frame snapshots**: one 48x27 frame every `--every` s (default 2), keyframes only, one ffmpeg pass.
  Per frame: `luma`, `motion` (diff to previous), `skin` (centre skin-tone share, the face proxy),
  `saffron` (monk robe, same band as `library/dan-text/outfit.py`), `screen` (flat bright low-saturation share).

Output: `slate.json` for `autopilot.py slate` (contract: `deploy/CONTRACTS.md`), every piece carrying
`meta.strategy`, `meta.spans` (source seconds in play order), `meta.cuts`, `meta.broll`, `meta.params` and
`meta.score`. `meta.strategy` is what the learner reads back.

## Hard gates (every piece, from `library/lessons/`)

- Source window 70-100 s, so the Short lands at 60-90 s with the 3.73 s outro (`shorts-length-and-curiosity`).
- Starts on a sentence start, ends on a sentence end followed by a pause (never mid-story).
- Never contains MIT / AIT / Meditation Instructor Training or "Luang Pi Duke" (`no-mit-content`, `monk-names-spelling`).
- Cuts only silences over `cut_gap` s and nothing else (`clean-cuts-no-repeats`); no shot under 12 frames.
- Pieces never overlap; fewer good ones beat filler (cap `max_pieces`, minimum score).

## Strategies

| Strategy | Picked when (signals) | Defaults |
|---|---|---|
| `hook-first` | the window's strongest hook sentence is not its first sentence (hook score >= 2 and > opening score + 1) | pull that sentence (<= 8 s) to the front, then play from the window start; first caption = the hook |
| `talking-head-hold` | face share (skin) >= 0.12, motion low (< 6), not a screen | held framing, two fixed scales (1.0 / 1.12) switched only on cuts, holds 3-6 s, never a zoom ladder (`held-framing-clean-switches`) |
| `broll-on-silence` | pause share >= 0.18 or face share < 0.05 (nothing to look at) | keep pauses under 1.2 s, cover the 1-2 longest remaining gaps / filler runs with Storyblocks B-roll 3.5-5 s (`shorts-broll-covers`), first B-roll at 5-6 s |
| `walk-and-talk` | motion >= 6 (moving camera, vlog, 360) | whole-body framing, Dan 45-55 % across, no punch-ins, B-roll only on named places (`360-vlog-framing`) |
| `screen-split` | screen share >= 0.25 or a paired screen track (James) | camera top / screen bottom, captions in the gap, cut on screen changes (`james-shorts`) |

Every piece also gets: captions by outfit (saffron >= 0.08 monk, else civilian v5), 1-2 Storyblocks B-roll,
music through the outro. The renderer recipe stays `dan-shorts-chop` (or `james-shorts` for brand james).

## Scoring

`score = weight[strategy] * (hook + close + density + visual)` where
- hook: question / "you" / numbers / contrast words in the opening sentence (`qa-shorts-question-opener`);
- close: ends on a takeaway or sign-off ("so yeah", "thank you", "remember", "that's why") and a pause;
- density: words per minute near 150, filler ("um", "uh", "like") ratio low;
- visual: face present and lit (luma 60-200).

## Learning (`plan.py learn`)

Reads approved / posted / scheduled versus rejected / fix_requested pieces (from Postgres or a JSON export).
Per strategy: `weight = 0.5 + (approved + 1) / (approved + rejected + 2)` (Laplace, 0.5-1.5).
Rejects whose reason says "superseded" are ignored (re-plans, not taste). Notes nudge params:
"too long / shorter" -> window max -3 s, "too short / longer" -> min +3 s, "hook" -> hook weight +0.1,
"b-roll" -> broll count +-1. Everything lands in `tools/fastedit/weights.json`; the planner reads it each run.

## James (brand `james`)

Same planner with `BRAND_PARAMS["james"]`: 20-60 s stretches plus the 2.6 s EPALE end card, at most 10 pieces,
pauses over 0.6 s cut, no B-roll. With a paired source (`sources.pair` from james-intake `pair.py`) windows stay
inside `span.camera_in..camera_out` of the camera transcript and each piece gets `meta.camera_spans`
(for `build_plan.py --spans`), `meta.lag_s` and `meta.layout`: per stretch `face` (hook, opinion),
`split_top` (names or taps something on screen), `split_bottom` (keyboard, Save, Send, bottom bar) or `screen`
(silent 2 s or more, max 5 s), with screen times = camera time - lag_s. Strategy: `screen-split` when 25 % or
more of the sentences name UI, else `face-opinion`. A camera-only source plans like a Dan talking head.
Weights are learned per brand: `weights.json` (dan), `weights-<brand>.json` (others), from that brand's pieces only.
