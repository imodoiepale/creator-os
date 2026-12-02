# James house look: "EPALE Noir" (2026-12-02)

Our own look, built from principles in `research/2026-12-02/aslaniedits/FINDINGS.md`, not his style.
Everything you can swap is in `../house.json` (palette, fonts, caption size and height, graphic budget, grade).
James will send exact fonts: drop the .ttf files into the kit `fonts/` folder and change `fonts.*.family` there.

## Palette (every video)
| Name | Hex | Use |
|---|---|---|
| ink | `#0D0E11` | caption shadow, deepest tone |
| stage | `#15171B` | the stage around the card (with a soft vignette) |
| bone | `#F4F0E8` | all text (warm white, never pure white) |
| accent | `#C9A86A` | champagne: only the key word and the graphic extrude |
| muted | `#8A919C` | reserved for small labels |

One neutral base and one accent. The accent never covers more than one word at a time.

## Fonts
- Display: **Gloock** (classical high-contrast serif) for key words and payoff words.
- Text: **Inter Tight** Bold for caption words and setup lines.

## Two styles, chosen per source
`render_short.py` measures the global frame motion: phase correlation of edge images 0.25 s apart. If half or more
of the steps move 1-25 px (at 160 px wide) the source is **handheld**, otherwise **studio**.
Override with plan `"style": "studio" | "handheld"` (`build_plan.py --style`, fastedit `meta.style`).

| | Studio / tripod | Handheld phone |
|---|---|---|
| Framing | James fills the 9:16 frame | James fills the 9:16 frame |
| Captions | 1-3 words, lower third (y 70%), Inter Tight bone, key word in Gloock champagne, each group resolves from a soft blur in 0.2 s, words appear as spoken | none |
| Point graphics | up to 30% of runtime: James moves into a rounded card (rises 70 px, 0.4 s ease) on the stage; above him a small setup line and one big payoff word that tilts up into place (3D `\frx` 55 -> 0) over a champagne extrude | numbers only, as a lower third over the full frame, no card switch |
| Flare / mesh wall | off | off |

## What a graphic is about
`house.pick_graphics` reads the caption words at that moment: numbers first (10, 24/7, ten...), then strong
claims (never, every, free, first, engine, agent...). The payoff is the word he says, the setup line is the
few words just before it, so every graphic is what he is saying right then. Never on the first 1.2 s (his face
sells the hook), at least 4 s apart, 1.8-3.6 s each. Write `plan["graphics"]` by hand to override.

## Grade (every video, light)
Mean luma of the source -> gamma lift toward 0.46 (max +0.35); an over-exposed source (luma > 0.62) gets its mid-tones eased down instead (gamma >= 0.88); contrast 1.04, saturation 1.03, a hair of
warm/blue balance. No hue shifts, so skin stays his. `plan["grade"] = "off"` or a custom ffmpeg chain overrides.

## Old look
`plan["look"] = "locked"` keeps the cobalt mesh wall and speaker cards (`03-LOCKED-LAYOUT.md`).
