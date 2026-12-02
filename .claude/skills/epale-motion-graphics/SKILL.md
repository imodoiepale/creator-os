---
name: epale-motion-graphics
description: The EPALE text-motion and cinematography system, measured frame by frame from six reference reels. Use whenever planning, building, editing, reviewing or rendering any EPALE video, reel, short, YouTube cut, kinetic captions, hero words, end screen, split-screen tutorial or background, in HyperFrames or any other tool, even if the user only says "make it match the references", "cinematic", "text animation" or "edit this video".
---

# EPALE motion graphics

Replicate how the reference reels move, size and place type, then swap colour and words. The numbers below come from six forensic studies in `references/ref1-motion.md` to `ref6-motion.md`. Open the matching file when you need a full frame table, an exact composition or a less common effect.

Measured means pixel extents, sampled colours and arc fits. Blur, glow and easing values are estimates from frames. Treat estimates as starting points and compare against the reference frame before signing off.

**Companion file:** `References/02-EDIT-BIBLE.md` (infographic families and format rules).

## Non-negotiables from the client
- Blue accent, but nothing plain. Every blue surface carries texture, light or motion with a reason.
- No neon, glow-outlined panels, orbs or glassmorphism. They read as generic AI output.
- Bold type uses artsy high-contrast display faces; connectors use a tight Helvetica-style grotesque; tracking is **-2% (−0.02em)**.
- Text is never cut off and never covers the eyes or mouth.
- Contact details appear only on a brief end screen. Tutorials run as a split screen.
- Keep the speaker in the real room most of the time. Show one short test beside the references before any batch render.

## Client direction (latest, overrides anything below that conflicts)
- **Captions are straight and dynamic by default.** Curved text is an occasional accent, used only on b-roll that suits it, about once per video. On a straight-to-camera talking head, curves look unclean.
- **Vary the motion.** Rotate different entrances and exits so no two neighbouring captions move the same way (letter write-on, mask rise, blur-rise, tracking settle, ghost wipe; out: cut, blur, lift, wipe, flicker). Premium and restrained, never bouncy or cartoonish.
- **Every caption line mixes sizes:** small supporting words plus one big bold, textured key word. Pick the meaningful word, never filler.
- **Bold word effects are sci-fi:** in with decode, laser scan, chroma converge, holo flicker or bar snap; out with slice, CRT collapse, decode-out, chroma split or laser wipe. Rotate them.
- **Hook:** an anamorphic flare sweeps the first shot with a riser that peaks on the first bold word, at about 1 s, and the frame zooms in from 120%. Keep the flare off the face.
- **No text over other text**, unless truly necessary. Everything is readable (`gate_text.mjs` now fails on overlaps).
- **Vertical from 16:9 footage:** if the source is high resolution, fill the whole vertical frame. If filling would soften it, use a rounded video card with left and right margins (60 px at 1080 wide) and a real soft shadow, on the background below.
- **Card background:** a cinematic grey, cream or white mesh or wall, with real texture (`mesh_v/h.mp4`, made from the white grunge wall in `DAN FREE MIND HUB/ALL BROLLS`). Look for Apple-level cleanliness.
- **Horizontal:** keep footage full-frame sometimes, but switch framing: card left with graphics right, card right with graphics left.
- Text can sit inside or outside the card; it always stays readable.
- Backgrounds and b-roll come from Storyblocks or real footage, not generated with Higgsfield.

## Fonts
| Voice | Face (all open licence) | Notes |
|---|---|---|
| Hero | **Gloock** | High-contrast display, Title Case, stretch scaleY 1.3–1.45 |
| Swash hero, wordmark | **Elsie Swash Caps Black** | The artsy Aestera/Carevo feel |
| Connector | **Inter Tight 800** | Helvetica-style, −2% |
| Accent | DM Serif Text Italic | Small, over the hero's corner |
| Rotated column | Inter Tight 900 caps | Tight, −2% |

The client's samples (Aestera, Carevo: personal use; Mileast: paid tag) need a commercial licence before use. Drop licensed files in `Assets/fonts/` and swap them in once bought.

## Size and mapping (9:16, % of frame)
| Element | Rule | Seen in |
|---|---|---|
| Speaker head | 15–25% of width | all |
| Hero cap height | 18–33% H (up to 55% on a behind-head slam) | ref1, 3, 4, 5 |
| Hero width | 44–85% W, centre y 5–47% | ref1, 5 |
| Head over hero | Hides 20–37% of the word's width; first and last letters stay clear | ref1, 4, 5, 6 |
| Connector cap | 2–3% H; emphasis 1.7× | ref3, 6 |
| Empty frame | Keep 55–65% free of text | ref5 |

Layer order: plate → hero → person matte → **2 px white hairline copy of the hero (crosses the face, ref1)** → connectors.
Platform safe band for readable text: y 230–1250 at 1080×1920.

## Connector paths
Set letters tangent to a fitted curve and place each glyph individually.
- **Halo:** centre on the head, or up to 90 px above the face; r 240–320 px; about −96° to +104° (ref1, 5).
- **Bowl:** r 700–900 px, tops toward the centre, through the lower body (ref1).
- **Smile:** under the chin, r about 0.35 W (ref3).
- **Clock slots:** −79, −17, +45, +100, +125°, r 0.7–0.8 head heights (ref6).
- **Ring:** chest-centred, r 40% W; exits by scaling up off frame, no fade (ref2, 4).
- Optional glyph taper first to last letter 1.0 → 0.65 on a dome (ref4).

## Reveal recipes (frames at 30 fps)
**Connector, per letter (default, ref1).** Stagger 1 f. Each letter runs 3 f:
| f | opacity | y offset | rotation |
|---|---|---|---|
| 0 | .40 | +14 | +10° |
| 1 | .75 | +5 | +3° |
| 2 | 1 | 0 | 0 |

Alternatives: blur-resolve in place (.3/.65/1, blur 8/3/0, stagger 1.5–2 f, ref5); arc slide about 70 px in 7 f at full opacity, no overshoot (ref3); ring grow 0.3 → 2.3 in 4 f, back to 1.0 in 9 f (ref2).

**Hero reveals, rotate through them:**
- **Pop (ref1):** scale .47 .72 .99 1.07 1.14 1.17 peak 1.18 at f8, settle 1.00 at f18; blur 14 12 8 3 0; opacity .35 .55 .75 .92 1.
- **Ghost wipe (ref1, 4):** letters L→R, stagger 1–1.3 f, opacity .45 .75 1 over 3 f, no movement.
- **Bloom-cut (ref1):** 2 f of solid accent block, blur 40 px, then a hard cut to the sharp word.
- **Shuffle pop (ref5):** 1–2 random letters per frame, 2 f fade, complete in 6–11 f.
- **Rise (ref6):** hard cut on, rise 3.7% H to 0 in 3 f.
- **Color flood (ref3):** white word replaced by a rising wavy mask, 10 f.
- **Torn open (ref3):** two nested ragged masks open in 6 f while scale 1.13 → 1.

**Holds are still.** At most 1% per frame scale on a slam. Heroes hold until the next transition takes them (ref4).

**Exits are fast.** 1–2 f pop or hard cut. Slow fades look wrong in this style (ref1, 3).

**Slot split (ref2, 4):** slice a held hero at 50% height, open a 76–90 px gap over 4–8 f, put a small line inside.

## Surfaces inside the letters
Flat fills only appear with a hard offset. Build depth with hard edges, not blur.
- Hard offset copy: 3–6 px lower right, zero blur, white or black (ref1, 2, 5).
- Hard extrude: 6–10 px lower right in a darker accent (ref1, 4, 6).
- Halftone: dots 3 px on 12 px at 45°, or 9–10 px pitch on posters (ref1, 2).
- Woven or knit fill, about 4 px grid (ref3). Torn paper: dyed newsprint with cream torn edge 12–60 px, jag 5–10 px (ref3).
- Chrome: white with a −20° grey band and 1 px dark inner stroke (ref6).
- Banded dark accent with fractal multiply (ref6).
- Scanlines: 6–8 px pitch, multiply over cards (ref1, 5).
- Ghost copy: 50% grey, blur 12–16 px, offset up-right (ref3).

Project textures live in `Assets/textures/` (`Pipeline/make_textures.py`): `cobalt_print`, `paper_print`, `knit_cobalt`, `brushed_steel`, `plaster_dark`, `film_dust`, `ink_mask`, `grain`. Apply to each letter with `background-clip: text`.

## Backgrounds and cinematography
- Real, dark, low-key rooms with practical lights. Background and grade swap between shots while the speaker stays constant (ref1).
- New world every 0.7–2.5 s. Step the digital crop every shot so head height changes by at least 5 points (ref3, 6).
- Author text with the footage move when a shot has a big digital zoom, so both ride it (ref1, 6).
- Graphic backdrops: LED dot grid (8–12 px dots, 20 px pitch), behind the subject and in front of the wall (ref1, 3, 4).
- Cards land as 1 frame of white, then content (ref3). Grade cards with texture and scanlines, never a flat gradient.

## Transitions (5–6 f, sound on every one)
Subject-only invert 2 f then blown white 2 f (ref1, 4); white flash decay 1/.7/.35/.1 (ref5); invert strobe on/off/on/off (ref5); mirror-tile whip, radial zoom blur (ref5); flash-dip with white-hot text (ref6); rack focus (ref2). Accelerate 4–8 f into each cut; never use the same one twice running.

## Layouts
- **Hook:** speaker talking on frame 0, first word by 0.25 s, first hero under 1 s.
- **CTA:** drop the arcs; plain captions, cap 2.5%, per-word hard swap at y about 65% (ref2, 6).
- **Tutorial:** split screen per the Bible, phone as a product on a dark print stage.
- **End screen, about 2.5 s:** textured dark wall with a slow moving light, wordmark in a textured bold face with a hard offset, contact lines writing on. No glow.

## Workflow
1. Read the Bible and the relevant reference study.
2. Plan one idea per 2–3 s, with one hero per phrase.
3. Build with `Pipeline/build_card.mjs`; run `Pipeline/gate_text.mjs` until zero violations.
4. Render one short test, compare with reference frames side by side, and get approval.
5. Batch render with `Pipeline/render_ref.sh`, then check every file for size, duration and loudness (−14 LUFS).
