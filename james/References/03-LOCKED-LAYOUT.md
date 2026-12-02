# EPALE locked layout for 9:16 IG/TikTok shorts (camera + screen)

This is the layout James' approved EPALE videos use now. It is the default for every short. Change it only when James asks.
The numbers come from `Pipeline/build_card.mjs` (the function that sets the vertical layout), and I checked them on frames of `Exported Media/epale-adblock-final/v1-print-poster-vertical.mp4` at 1.2 s, 11 s, 20.5 s, 26 s and 47 s.
Everything is measured on a canvas of 1080×1920 at 30 fps. Where the motion rules disagree, `02-EDIT-BIBLE.md` and the `epale-motion-graphics` skill win.

## 1. The three states

| State | When | Cards (x, y, w×h, corner radius) | Caption band (centre y, w×h) |
|---|---|---|---|
| **FACE** | Talking, hook, payoff, CTA | Speaker card 60, 245, 960×640, r 40 | y 1075, 900×350 |
| **SPLIT, screen top** (default for steps) | He talks about something on screen | Screen stage 60, 235, 960×480, r 36. Speaker 60, 945, 960×540, r 36 | y 830, 900×205 (between the cards) |
| **SPLIT, screen bottom** | The active UI row reads better low (y 980–1320) | Speaker 60, 235, 960×540, r 36. Screen stage 60, 1005, 960×480, r 36 | y 890, 900×205 |
| **SCREEN** *(new, for full screen recordings)* | A long UI move where his face adds nothing (typing, scrolling) for 2–5 s | Screen stage 60, 235, 960×900, r 40 | y 1250, 900×205 |

- Background is always the grey grunge tile wall (`mesh_v.mp4`, a slow drift). It is never a flat colour or a gradient.
- Every card has 60 px side margins and a soft real shadow (about 0 18 40 rgba(0,0,0,.35)). Cards have no outline and no glow.
- The lower part of the frame below y 1490 stays empty: platform buttons and captions cover it. Readable text stays in **y 230–1250**.
- The camera is a 1920×1080 webcam. On the FACE card it is scaled 0.72 around source point (1080, 445). On the split speaker card it is scaled 0.55 around (1080, 480), which is almost the full frame. The head ends up about 25% of the frame width on FACE.
- The camera's brick wall is graded **cobalt** while the skin stays natural. That is `card_src.mp4`, made with a person matte. The wall is blue and the white sweater stays white.

## 2. The screen stage

- **Phone recording:** the dark printed stage (navy print texture, grain) shows the phone screen as a tall panel 410 px wide on one side. One rotated condensed word sits on the other side: Inter Tight 900 caps, −2% tracking, turned −90°, with a hard 6 px shadow. That word names the step (SETTINGS, MORE, PRIVATE DNS, AUTOMATIC, ADGUARD, SAVE). The phone alternates left and right from step to step.
- **Zoom on what he talks about:** the stage shows a crop of the recording centred on the tap, the cursor or the UI row he names. The active row is framed at the **same height every step** (Bible §7), so the eye never hunts. The zoom eases in over 8–10 frames, holds still, then cuts to the next step. Nothing drifts.
- **Desktop recording:** a 2:1 crop of the screen around the cursor or the named UI element fills the stage. The zoom runs between 1.0× and 3.0× of a 1920-wide screen.
- The UI stays native and photographed. It is never restyled, outlined or glowing.

## 3. Captions (on the mesh, between or below the cards)

- Every spoken word is on screen, in lines of 2–4 words. Each line ends on one **bold key word**, so the small words lead into it.
- Small words: **Inter Tight 700**, 64 px (56 px at the least), −2% tracking, near-black ink `#0B0F1A` on the light wall.
- Key word: about 1.8× the small size, scaleY 1.3. It rotates through **Gloock**, **Elsie Swash Caps Black** and **Inter Tight 900**. It is filled with cobalt `#1F5BFF` print texture and has a hard offset shadow (6 px right, 7 px down, `#060A18`).
- Words enter 1–3 frames before they are spoken. The entrances rotate (letter write-on, rise, blur-resolve, tracking settle) and exits are fast (1–2 frames, cut, lift or wipe). Text never sits on another piece of text and never covers his face.
- Key words are the nouns and verbs of the step: Settings, Connections, More, Private, DNS, Save, AdGuard, ads, disable.

## 4. Hook, pace and ending

- **Hook (0–1 s):** he is already talking on frame 0. The FACE card zooms in from 120% to 100% over 1.05 s. An anamorphic flare sweeps the top of the frame, with a riser that peaks on the first bold word at about 1 s. The first caption appears by 0.25 s.
- **Pace:** the frame changes every 1.5–2.5 s (37 changes in 62 s on the approved v1). On a phrase change the FACE card punches in to 110% and back to 100%. A designed transition comes every second or third change, always with a sound: invert half-flash, bloom, light leak, torn wipe. Everything else is a hard cut.
- **End screen:** 2.6 s. The Epale wordmark, the two end emails from `Assets/brand/brand.json` and the partner logos on the dark textured wall (`Projects/epale-adblock/card/end-v/renders/end.mp4`). Contact details appear only here.

## 5. Sound

- His voice is cleaned (`Pipeline/prep_voice.sh`) and leads. The master is −14 LUFS integrated, with true peak at or below −1 dBTP.
- SFX: a whoosh on motion, a glitch on the invert, a soft click on every on-screen tap, typing under typed text and a low hit on the hook word. SFX stay under the voice (whoosh −21, click −28, typing −34 dB).
- Music: the original bed `Assets/music/epale-cobalt-arp.wav`, ducked under the voice, or a licensed track. Each short also gets a **no-music** export, so a trending sound can be added inside the app. Trending sounds are never baked in.

## 6. Switching rules (camera + screen session)

| What is happening | State |
|---|---|
| Hook line, opinion, result, "thank me later" CTA | FACE |
| He names a menu, a button or a field, or taps or clicks it | SPLIT (screen top unless the row sits low) |
| Typing or a long scroll with no talking for 2 s or more | SCREEN |
| The screen hasn't changed for 3 s and he keeps explaining | back to FACE |
| Never hold one state longer than 2.5–3.3 s | punch-in, change the zoom or swap the side |
