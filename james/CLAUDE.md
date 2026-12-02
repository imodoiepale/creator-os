# James Workspace (EPALE)

James' short-form video work for Instagram and TikTok. Brand **EPALE**, palette Cobalt Cinema. Edits are code (ffmpeg, libass, HyperFrames), never a GUI editor.
James is a separate client from Dan Mejia (`~/Downloads/danmejia-engine`). Never read his footage into Dan's engine, never write James' data to Dan's database, bucket, Drive or Postiz workspace, and never edit Dan's repo from here.

## Routing
| The user wants… | Use |
|---|---|
| To pair a camera take with a screen recording, sort uploads, or fix an offset | skill `james-intake` |
| Shorts, reels or TikToks from a camera + screen session (tutorials, how-tos) | skill `james-shorts` (layout: `References/03-LOCKED-LAYOUT.md`) |
| Any other EPALE edit: a single talking-head reel, a story/motivational cut, horizontal YouTube, the end screen | skill `epale-video-pipeline` |
| Type, motion, captions, transitions, "match the references" | skill `epale-motion-graphics` + `References/02-EDIT-BIBLE.md` |
| HTML-to-video building blocks | skills `hyperframes`, `hyperframes-cli`, `hyperframes-registry`, `media-use` |
| James Autopilot (Drive inboxes, RunPod, swipe app, Postiz) | `deploy/README.md`, contracts in `deploy/CONTRACTS.md`. Nothing is deployed yet. |

## Standing rules
- Classify every video first, then edit it to fit (`Pipeline/classify_video.py`; roles via `james-intake`).
- Keep the speaker's full content. "Under a minute" means machine time for editing and rendering, never video length.
- Before a batch, show one short test beside his approved export and get approval whenever the look changes.
- Contact details appear only on the 2.6 s end screen. Trending sounds are added in the app: always export a no-music version.
- Nothing is ever posted without James' swipe-approve.

## Folders
- `Raw Footage/`: sources. `Raw Footage/_synthetic-pair-test/` is synthetic test material.
- `Exported Media/`: finals.
- `Projects/`: one folder per edit.
- `Assets/`: fonts, textures, SFX index, music, brand. `Assets/james-kit/` is built by `make_kit.sh`.
- `Pipeline/`: older EPALE scripts and the Python venv.
- `References/`: the style guide, the Edit Bible and the locked layout.
- `deploy/`: the autopilot plan.

Footage, renders, the kit and secrets stay out of git (`.gitignore`).
