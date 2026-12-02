# Tools Needed + Implementation Plan (Phase 2 onward)

## A. Folder layout (James Workspace)
```
James Workspace/
├─ References/            ← study material (done)  00-MASTER-STYLE-GUIDE.md, analysis/, videos/
├─ Raw Footage/           ← you drop raw videos here
├─ Exported Media/        ← final MP4s land here
├─ Assets/ (to create)    sfx/ (your pack + index.json), music/ (licensed tracks + index.json), fonts/, luts/, brand/ (logo, end card)
├─ Projects/ (to create)  one HyperFrames project per reel: <date>-<slug>/ (composition HTML, edl.json, transcript.json, renders)
└─ Pipeline/ (to create)  scripts: ingest, transcribe, select, matte, mix, qa
```

## B. Tools needed

### Already on this Mac ✅
| Tool | Version | Use |
|---|---|---|
| Node.js / npm / npx | 22.12 / 10.9 | HyperFrames requires Node ≥ 22 ✔ |
| FFmpeg + ffprobe | 7.1.1 (has drawtext, subtitles, zoompan, minterpolate) | cutting, loudness, ducking, LUTs, frame extraction, final encode |
| Python | 3.12 | pipeline scripts |
| Homebrew | yes | install the rest |
| Apple M1 Pro | | fast local rendering / whisper.cpp with Metal |

### To install / set up 🔧
| # | Tool | Why | Install |
|---|---|---|---|
| 1 | **HyperFrames** (CLI + skills: `/hyperframes`, `/hyperframes-cli`, `/hyperframes-registry` ~450 ready-made blocks/transitions/kinetic type, `/media-use`) | Motion graphics, kinetic captions, transitions, deterministic HTML→MP4 render. Free, Apache-2.0 | `claude plugin marketplace add heygen-com/hyperframes` then `claude plugin install hyperframes@hyperframes` (or `npx hyperframes skills update`); project: `npx hyperframes init <name>` → `preview` → `render` |
| 2 | **Word-level transcription** (whisper.cpp via Homebrew, or `/media-use` transcripts) | Every caption must be synced to ±2 frames; also drives clip selection | `brew install whisper-cpp` + a `large-v3-turbo` ggml model (~1.5 GB download) — alternative: `faster-whisper` in a venv |
| 3 | **Person matting** (text-behind-subject) | Hero words behind speaker needs a clean alpha for every frame. Candidates: HyperFrames `remove-background` (via `/media-use`), `rembg` (u2net_human_seg), Robust Video Matting (PyTorch/MPS), MediaPipe selfie segmentation | Start with HyperFrames' built-in; fall back to RVM in a Python venv for hair-edge quality. I'll benchmark on your first clip |
| 4 | **Shot/scene + silence detection** | Find usable takes, cut dead air, find sentence boundaries for punch-ins | ffmpeg `silencedetect` (have) + `pip install scenedetect` |
| 5 | **Face tracking / smart reframe** | If raw footage is 16:9 → crop to 9:16 following the face; keep subject in centre third | MediaPipe or OpenCV face detector (Python); crop expression exported to ffmpeg/HyperFrames |
| 6 | **Fonts** (Anton, Bebas Neue, League Gothic, Poppins, Montserrat, Outfit, Allura, Playfair Display Italic, Caveat, Yellowtail) | Three-voice type system | Google Fonts (OFL licence) → `Assets/fonts/` and `@font-face` in compositions |
| 7 | **Music library** (licensed) | Background tracks | See §C. I will shortlist; you approve before anything is downloaded/paid |
| 8 | **SFX pack index** | Auto-place whooshes/hits on transitions | Your SFX folder + a script that reads each file's duration/loudness and tags it (whoosh, hit, riser, glitch, paper, shutter, pop, shatter…) → `sfx/index.json` |
| 9 | **LUTs / grade** | Cool "Cobalt Cinema" look | ffmpeg `lut3d` with a `.cube` I'll author, or `/media-use` grade presets |
| 10 | **QA harness** | Self-review every render | The contact-sheet script I used on the references (4 fps tiles) + `ffmpeg loudnorm` measurement + HyperFrames `lint` |
| 11 | *(optional)* **yt-dlp** | Add more references later (currently only in a temp venv — not installed permanently) | `brew install yt-dlp` |
| 12 | *(optional)* **Image/video generation** (Higgsfield tools already connected here) | 3D props (folder/cash/clock icons), stylised b-roll, textures, when stock isn't enough. Costs credits | Use only on request / after you approve |
| 13 | *(optional)* **Virality / hook scoring** (Higgsfield `virality_predictor` is connected) | Sanity-check hooks/clips before export | Costs credits; I'd ask first |
| 14 | *(optional)* **Trending-audio check** (Higgsfield `tiktok_music_trending`) | See what's trending to inform track choice | Read-only look |

> Not needed: Premiere/After Effects/CapCut — the whole edit is code (HyperFrames + ffmpeg), so every reel is reproducible, diff-able and re-renderable in a different palette with one token change.

## C. Music & SFX — sourcing plan
**Music** (Instagram/TikTok licensing matters if the account is a business/brand account: the platforms' in-app "popular" music is generally *not* cleared for commercial accounts; baked-in tracks must be licensed for it.)
- Safe sources to shortlist from: Pixabay Music (free licence), YouTube Audio Library, Uppbeat, Mixkit; paid options Artlist / Epidemic Sound / Musicbed if you want better quality. I'll confirm each licence's terms before using a track.
- Target character: dark, cinematic, minimal pulse/trap-ambient/electronic, 90–128 BPM, clear kick or pulse for beat-locked cuts, low melodic clutter under voice. Build **6–10 tracks** in `Assets/music/` with BPM/key/mood tags in `index.json`.
- Trending sound can be added *natively inside Instagram/TikTok at upload* (low volume) without us licensing it — a good option for personal accounts.

**SFX** — your pack + gaps filled from CC0/free sources (Freesound CC0, Mixkit, Pixabay). Needed set: 5–8 whooshes (short/long/reverse), 4 impacts/hits, 3 risers, 4 glitch/zaps, paper rip, glass shatter, camera shutter, 6 pops/clicks/ticks, 2 light-leak swells, logo-hit stinger, cloth/air swish.

## D. Architecture: one EDL, one render
```
raw video ──► ingest (probe, proxy, silence/scene detect)
          ──► transcribe (word timestamps)
          ──► clip-select (LLM + rules → candidate 20–45 s moments w/ hook + payoff)
          ──► edit plan  edl.json  (cuts, punch-ins, caption words, hero words, transitions, props, SFX cues, music, end card)
          ──► matte (only the shots that need text-behind-subject)
          ──► HyperFrames project (tokens.css + component library + edl.json → composition.html)
          ──► render 1080×1920 / 30 fps → mix audio (duck, loudnorm −14 LUFS) → mux
          ──► QA (contact sheets + loudness + checklist) ──► Exported Media/
```
**edl.json** is the contract between "thinking" and "rendering": each caption word (text, start, end, voice = connector/hero/accent, path = arc/orbit/line/behind), each transition (type, frame, sfx), each overlay, each music cue. That's what makes this fast and repeatable across dozens of clips.

## E. Phases

| Phase | Deliverable | Done when |
|---|---|---|
| **1. Analysis ✔** | 6 breakdowns + master style guide | complete (this folder) |
| **2. Setup** | Install HyperFrames skills, whisper, scene-detect, fonts; create folder skeleton; `npx hyperframes init`; smoke-test a 5 s render | `hyperframes render` produces a clip with a custom font + palette |
| **3. Style system** | `tokens.css` (Cobalt Cinema), **component library** as HyperFrames blocks: `ArcCaption`, `OrbitRing`, `HeroWordBehind`, `StackScroll`, `NeonTypeOn`, `StickerChip`, `PosterConcept`, `PhotoCardHalo`, `SidePanelBroll`, `StatCard`, `PunchIn`, transitions (`FlashWhite`, `InvertFlash`, `ZoomBlurWhip`, `GhostDissolve`, `PaintWipe`, `TornWipe`, `Shatter`, `LightLeak`, `FadeOrbLogo`), `EndCard` | A 30 s **style demo reel** on placeholder footage looks "as cinematic" as the references but blue; you approve the look before real footage |
| **4. Audio kit** | SFX index, music shortlist (you approve), mix chain (sidechain duck + loudnorm), SFX auto-placement from the EDL | Demo reel's audio has SFX on every transition and clean ducking |
| **5. Ingest + selection pipeline** | Scripts: probe → transcribe → silence/scene → candidate moments ranked by hook strength, self-contained meaning, length 20–45 s | Run on your first raw video → list of 5–15 candidate clips with reasons |
| **6. First real reels** | 3 reels end-to-end; QA each via contact sheets and loudness; you review | You pick what to change (density of FX, type sizes, music) → tune tokens/rules |
| **7. Batch mode** | One command: raw video → N finished reels in `Exported Media/` + caption/hashtag text per reel; platform-specific exports | Repeatable and fast |

**Per-reel edit recipe (what the pipeline does to every clip)**
1. Trim to the strongest hook sentence; remove dead air/fillers (silence >0.35 s) without breaking breath rhythm; start mid-sentence.
2. Reframe to 9:16 (face-tracked), subject in centre third.
3. Build caption stream from word timestamps; classify words → connector / hero / accent (one hero per sentence, prefer nouns/numbers/negations).
4. Auto-schedule visual changes so no state > 2.5 s: punch-ins on sentence boundaries, concept posters on claims/numbers, b-roll/props on nouns, designed transition every 2nd–3rd change.
5. Matte + behind-subject hero words (2–6 per reel), light/dark scene alternation, silence beat before punchline.
6. Music under voice with beat-aligned FX, SFX per EDL cue, end card with logo.
7. Render → QA → export 1080×1920, H.264 High, 30 fps, AAC 48 kHz, ~10–16 Mbps, −14 LUFS; keep duration 20–45 s (sweet spot ≈ 25–35 s); keep UI-safe zones.

## F. Risks / things to know
- **Matting quality** is the make-or-break for the "text behind subject" look; hair edges and fast hands need a good model. Benchmarked early in Phase 2/3.
- **HyperFrames CLI environment:** the hosted HeyGen MCP `compose`/`render_video` are disabled from this CLI; we use the **local skills + CLI** (standalone HTML on disk) — which is the right fit for batch automation anyway.
- **Our footage isn't red-set:** the references got half their look from the physical set and lighting. We compensate with grade + navy gradient + blue light leaks; the quality of *your* lighting/background in raw footage will matter. Tell me about the setup you shoot in.
- **Licensing:** only use music/SFX/fonts with clear commercial terms; I will log the licence of every asset in the index files.
- **Time per reel** will drop sharply once the component library exists (Phase 3 is the real investment).

## G. Decisions I need from you
1. **Accent colour:** OK with *Electric Cobalt `#1F5BFF` + Midnight Navy + Ice Cyan glow*? (Alternatives: electric violet, teal, acid yellow.)
2. **Raw footage:** horizontal (16:9) or vertical already? Single speaker to camera? Language(s)? Typical length?
3. **Brand:** name, logo file and contact lines for the end card (or "no brand card").
4. **Platform/account type:** business or personal? (decides music strategy.)
5. **SFX folder:** drop it in `Assets/sfx/` (or tell me the path).
6. **OK to install** HyperFrames skills + whisper.cpp + scenedetect + fonts (≈2–3 GB incl. whisper model)?
7. Do you want **captions in a hero/connector style always**, or an option for a cleaner "subtitle-only" variant on some reels?
