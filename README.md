# Creator OS

**Drop a raw video in Google Drive. Swipe through finished Shorts, Reels, TikToks, carousels and long-forms on your phone. Swipe right and it's scheduled.**

Creator OS is a self-hosted content studio for creators and brands. It learns a creator's real editing style from their own catalogue, edits new footage in that style on rented GPUs, and puts every piece in a swipe feed for approval. Nothing is ever posted without a human swipe.

It runs today for three brands: **Dan Mejia** (monk wisdom, meditation, travel), **DepthMe** (the inner-work app) and **James**. Adding another is one entry in `deploy/brands.json`.

---

## What happens to a video

```
 Google Drive inbox (one per brand)          phone app: record / upload
              │                                        │
              └───────────────┬────────────────────────┘
                              ▼
   watcher ──► R2 storage ──► GPU: transcribe (Whisper large-v3, word timings)
                              ▼
   planner ──► Claude Opus 5.5 reads the transcript + the creator's style bible
              │  + every past swipe (what was rejected and why) and plans 20-30 pieces:
              │  Shorts 9:16 · long-form 16:9 · carousels 4:5 · titles, captions, hashtags
              ▼
   GPU farm ──► RunPod RTX 5090s render every piece in parallel (scale to zero when idle)
              │  captions, zooms, cut-outs, B-roll, SFX, music, Fish Audio narration
              ▼
   QA ───────► black / frozen frames, loudness, caption fit, safe zones ──► fail = re-edit
              ▼
   swipe app ► right = schedule · left = reject (reason saved) · up = "fix this" note
              ▼
   Postiz ───► YouTube · Instagram · TikTok, spread into time slots
              ▼
   WhatsApp ─► "batch ready", publish alerts, daily 08:00 calendar, ask "hermes status"
```

A "fix this" note goes straight back to the planner, which re-edits that one piece and returns it to the feed. Rejections and their reasons become part of the creator's taste, so the next batch starts closer to right.

---

## What's inside

| Part | Where | What it does |
|---|---|---|
| **Swipe app** | `deploy/app` | Next.js PWA: feed, queue with live render ETAs, calendar, carousel studio, recorder, insights, Hermes chat, regenerate title/caption/tags |
| **Planner** | `deploy/vps/orchestrator` | Job loop + headless Claude Code with the edit skills; plans, re-edits, retries failed QA |
| **Drive watcher** | `deploy/watcher` | One inbox per brand → R2 → a `sources` row |
| **GPU worker** | `deploy/runpod` | RunPod serverless handler: transcribe, narrate (Fish Audio `drama-3`), render a bundle, QA |
| **Hermes** | `deploy/vps/hermes` | Operator agent on free models (OpenRouter → Groq fallback) with Storyblocks + Fish Audio MCP tools; answers on WhatsApp |
| **WhatsApp bridge** | `deploy/vps/wa-bridge` | Evolution API ⇄ Hermes: alerts into groups, answers allowed people, creates groups |
| **Postiz** | VPS compose | Self-hosted scheduler holding the social accounts; the app is its only caller |
| **The engine** | `.claude/skills`, `tools/`, `vendor/` | The editing brain: style bible, recipes (Shorts chop, cinematic long-form, guided meditation, book documentary, carousels, 360 angles), SEO and thumbnails |
| **AttentionOS** | `modules/attentionos` | Research → strategy → analytics module (outlier scoring, deterministic guardrails), vendored for the next phase |

### The edit recipes

Each one was built and approved on a real video, then turned into a skill the planner routes to:

- **Shorts chop**: 20-30 vertical pieces from one long video, 60-90 s, measured captions, cut-out giant words behind the speaker
- **Cinematic long-form**: word-level dialogue edit, print-style type, sticker chips, drum-free music beds
- **Guided meditation**: hook montage, one-word negative captions, every pause kept
- **Book documentary**: faceless episodes from a script + voice-over, one unique 4K B-roll clip per beat
- **Carousels**: 13 storyline templates, brand themes, licensed Storyblocks backgrounds
- **DepthMe 10-a-day**: a fixed daily slate of 10 pieces from five HyperFrames templates
- **SEO + thumbnails**: titles, descriptions, chapters and tags in the house format, thumbnails from real cut-outs

---

## Running costs, roughly

| | |
|---|---|
| VPS (Hostinger KVM, shared with other apps) | already owned |
| Planning | your Claude Pro/Max subscription, no API billing |
| GPU | per second of RTX 5090, zero when idle; daily budget cap in `.env` |
| Asset volume (fonts, SFX, music, models; 20 GB) | about $1.40 / month |
| Storage | R2 keeps raw files 7 days; finals live in your Google Drive |
| Hermes | free OpenRouter model, Groq fallback |

---

## Add a brand

1. Add an entry to `deploy/brands.json` (id, name, handle, platforms, Postiz customer name).
2. Make a Drive inbox folder and set `DRIVE_INBOX_FOLDER_ID_<ID>` in the server's `deploy/.env`.
3. In Postiz, connect its channels under a customer with the same name.
4. Rebuild the app. The brand shows up in the switcher, calendar, studio and publisher.

---

## Set it up

- **The step-by-step manual** (DNS, keys, server, accounts, WhatsApp, first run): `docs/setup-manual.html`
- **Server stack**: `deploy/vps/README.md`. Fill keys with `bash deploy/vps/fill-env.sh` (hidden input).
- **Social accounts**: `deploy/app/POSTIZ_SETUP.md`
- **GPU worker**: `deploy/runpod/README.md`. Upload the asset library with `deploy/runpod/upload_library.sh`; build from `deploy/runpod/Dockerfile.volume`.
- **Contracts every part codes against**: `deploy/CONTRACTS.md` and `deploy/schema.sql`

Keys never go in the repo or in a chat: they live only in the server's `deploy/.env` (mode 600) and as RunPod endpoint secrets.

---

## Ground rules baked into the code

- **Nothing posts without a swipe right.** Postiz only receives what the app sends after approval.
- **Untrusted input stays boxed.** Render bundles run with every key stripped from their environment; the planner runs as a least-privilege database role; Hermes is read-only and can't touch the server.
- **Measured, not guessed.** Styles, pacing, caption sizes and thumbnail rules come from measuring the creator's own catalogue (`library/STYLE_BIBLE.md`, the thumbnail bible).

Built from [danmejia-engine](https://github.com/AlexKalama/danmejia-engine) and [AttentionOS](https://github.com/evanbaker315/AttentionOS) (MIT).
