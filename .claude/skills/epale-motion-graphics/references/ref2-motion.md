# REF2 motion forensics: text motion, surface, mapping, background

Source: `References/videos/ref2-DeZ4uvdTtn3.mp4`. 1080x1920, 29.97 fps, 743 frames, 24.79 s.
Frames F4 to F642 were viewed in labelled tiles at 138 to 330 px per frame (F45 to F49 and F109 only partly), with full-res crops of the letter surfaces; the end card (F643+) was only checked on the 4 fps sheets. Colour hexes marked "sampled" are 6x6 px averages from frames. Values marked "measured" come from thresholded bounding boxes. **Every other number in this file is an estimate read off tiles or crops**, including the per-frame scale and opacity tables (typical error: 1 to 2 frames in timing, 10 to 15% in scale).

**Frame numbering in this file:** `F` = 1-based frame number. `t = (F-1)/29.97`. F5 = 0.13 s, F60 = 1.97 s, F300 = 9.98 s, F600 = 19.99 s.

**Corrections to `ref2-breakdown.md`** (verified from frames):
- "start buying" never resolves. It stays blurred for its whole life (F85 to F112). It is a soft-focus treatment, not a focus pull.
- "CONSISTENCY" has no slice glitch. At F402 to F405 it is cut horizontally and the band opens as a slot for "is what compounds".
- "CONSISTENCY" and "CALENDAR" are built from glowing capsules resolving to letters, not a typewriter.
- "Stop" is not a single-layer 250% slam. It is a per-letter grow along a path (see B1).
- Exit flicker: opening words flash a full neon bloom twice (F54, F56) before vanishing. Not noted before.
- "Take care of" is on screen as "take of" only: "care" does not appear in F560 to F575.
- The page wipe is a vertical plate offset with a white gutter, not a single falling sheet (est., see B17).
- Editor overlays are burned into a few frames (F57, F62, F162 to F167: red letter boxes, green motion paths, thin circle guides). This confirms every letter is animated individually on a path.

---

## A. Text event table

Sizes: cap = cap or x-height as % of frame height (1920). W = word bounding width as % of frame width (1080). Centre as (x%, y%). Rot: + = clockwise. All est. except where noted.

| # | F in to out | t (s) | Words | Voice | Font look / closest free | Case, tracking | Cap | W | Centre | Rot | Path |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 5 to 56 | 0.13-1.84 | Stop | hero | heavy geometric grotesque, double-storey a / Poppins Bold | Title, tight | x-h 3.9%, peak 2.3x at F10-12 | 26 | (31, 39) | +38 mean | yes: descending arc |
| 2 | 18 to 57 | 0.57-1.87 | buying | connector | same, white / Poppins ExtraBold | lower, tight | x-h 3.1% | 24 | (63, 55) | +28 to +88 | yes: continues Stop's arc clockwise |
| 3 | 40 to 60 | 1.30-1.97 | videos | hero | same, red | lower | x-h 5.5% grows to 7.5% | 70 | (60, 88) | +150 to +200 (upside down) | yes: same ring, bottom arc |
| 4 | 59 to 79 | 1.94-2.60 | instead | connector | heavy geometric / Poppins Bold | lower, tight | x-h 2.6% | 44 | (50, 32) | -30 to +30 | yes: frown arc over collar |
| 5 | 82 to 112 | 2.70-3.70 | SYSTEM | hero | ultra-condensed flared grotesque with slab-like terminals / Big Shoulders Display ExtraBold scaleY 1.8 | CAPS, tight | 28.1 (after stretch) | 82.5 | (50, 28.5) | 0 | none |
| 6 | 85 to 112 | 2.80-3.70 | start / buying (2 lines) | connector | wide extended serif, anamorphic / Playfair Display stretched X 1.35 | lower, wide | x-h 2.4 | 62 / 83 | (50, 71) | 0 | none |
| 7 | 87 to 112 | 2.87-3.70 | Less noise. More meaning | texture | serif italic / Cormorant Italic | sentence | 0.9 | 25 | (24, 8) | 0 | none |
| 8 | 117 to 163 | 3.87-5.40 | one | accent | high-contrast italic serif / Playfair Display Italic, on red speech-bubble pill | lower | x-h 1.9 | 18 | (11 to 32, 31) | -16 | none |
| 9 | 120 to 163 | 3.97-5.40 | good | connector | heavy geometric, double outlines read as bold rings / Poppins Black | lower, negative tracking | x-h 3.1 | 36 | (52, 39) | arc -28 to +30 | yes: smile arc |
| 10 | 131 to 163 | 4.34-5.40 | Video | accent | geometric sans on orange plate / Poppins SemiBold | Title | 2.0 | 30 | (52, 44.5) | 0 | none |
| 11 | 135 to 163 | 4.47-5.40 | is | connector | heavy geometric / Poppins Black | lower | x-h 2.6 | 13 | (38, 49) | -12 | none |
| 12 | 137 to 163 | 4.54-5.40 | a | connector | same | lower | x-h 2.3 | 7 | (58, 50) | -15 | none |
| 13 | 142 to 163 | 4.70-5.40 | SPIKE | hero | Didone serif caps / Abril Fatface, on crimson plate | CAPS with lowercase e, tight | 4.4 | 42 to 34 shrink | (58, 56) | 0 | none |
| 14 | 170 to 209 | 5.64-6.94 | It Gets | accent | thin monoline script / Mrs Saint Delafield | Title | 3.0 | 25 | (47, 25) | -3 | none |
| 15 | 174 to 209 | 5.77-6.94 | views | hero | wide heavy grotesque, dark ghost / Archivo Black | lower | x-h 4.3 | 52 | (49, 30.5) | 0 | none |
| 16 | 215 to 240 | 7.14-7.98 | but | hero | heavy geometric, red / Poppins Bold | lower, tight | x-h 5.4 growing | 18 | (8, 62) | +97 | yes: left arc |
| 17 | 219 to 240 | 7.27-7.98 | then | connector | same, white | lower | grows 3.2 to 4.8 | 25 to 52 | (74, 52) | +85 to +100 | yes: right arc |
| 18 | 227 to 244 | 7.54-8.11 | your | hero | same, red | lower | grows to 7 | 30 to off | (70, 17) | +35 to +90 | yes: top right arc |
| 19 | 233 to 247 | 7.74-8.21 | page | connector | same, white | lower | grows 2.2 to 7 | 14 to off | (9, 31) | -83 to -60 | yes: left arc, moves up and off |
| 20 | 240 to 263 | 7.98-8.74 | goes | connector | same, white, hard black offset | lower | x-h 1.4 | 13 | (49, 40.5) | -8 | shallow arc on chest |
| 21 | 247 to 263 | 8.21-8.74 | quiet | accent | same, red, hard white offset | lower, loose | x-h 1.3 | 14 | (49, 27) | arc -35 to +30 | yes: over head |
| 22 | 264 to 282 | 8.78-9.38 | and | connector | wide geometric, single-storey a / Outfit SemiBold | lower | x-h 2.7 | 27.5 | (17, 26) | arc 200 to 250 | head orbit |
| 23 | 270 to 288 | 8.98-9.58 | the | connector | same | lower | x-h 2.2 | 18 | (64, 28) | arc 45 to 90 | head orbit |
| 24 | 283 to 301 | 9.41-10.00 | algorithm | hero | same | lower | x-h 2.4 | 32 | (31, 32) | arc 235 to 357 | head orbit |
| 25 | 301 to 321 | 10.0-10.67 | forgets | hero | same | lower | x-h 2.1 | 43 | (66, 21) | arc 0 to 62 | head orbit |
| 26 | 323 to 338 | 10.74-11.24 | that | connector | same, heavier | lower | x-h 3.2 | 33 | (17, 26) | arc 200 to 250 | head orbit |
| 27 | 327 to 345 | 10.87-11.47 | you | connector | same | lower | x-h 2.0 | 31 | (70, 23) | arc 20 to 62 | head orbit |
| 28 | 347 to 361 | 11.54-12.01 | even | connector | same | lower | x-h 3.1 | 31.5 | (22, 24) | arc 205 to 250 | head orbit |
| 29 | 355 to 368 | 11.81-12.25 | EXIST | hero | ultra-condensed flat-top grotesque / Big Shoulders Display Black scaleY 1.6, or Oswald 700 scaleY 2.2 | CAPS, tight | 40.9 (measured) | 66 (measured) | (51.5, 23.2) | 0 | none, behind head |
| 30 | 373 to 430 | 12.42-14.31 | CONSISTENCY | hero | ultra-condensed rounded grotesque / Big Shoulders Display Black | CAPS, tight | 16.1 | 54 then 66 | (48.6, 48.5) | 0 | none |
| 31 | 407 to 430 | 13.55-14.31 | is what compounds | connector | wide italic geometric / Sora Bold Italic | lower | x-h 1.8 | 62 | (48, 48.7) | 0 | none |
| 32 | 436 to 487 | 14.51-16.22 | The brands | connector | neutral grotesque / Inter SemiBold | Title | 2.9 | 41 | (45, 15.5) | 0 | none |
| 33 | 447 to 487 | 14.88-16.22 | that post | accent | geometric bold red, double layer / Poppins Bold | lower | x-h 2.7 | 52 | (49, 20) | 0 | none, bracket stroke |
| 34 | 480 to 494 | 15.98-16.45 | every | connector | geometric, white, slanted / Outfit SemiBold | lower | x-h 1.4 | 13 | (16, 30) | -60 | head orbit |
| 35 | 494 to 510 | 16.45-16.99 | week | connector | same | lower | x-h 1.4 | 11 | (20, 28) | -60 | head orbit |
| 36 | 500 to 545 | 16.65-18.15 | stop | connector | geometric bold, bronze plane / Outfit Bold | lower | x-h 3.5 (on plane) | 29 | (50, 87) | +30 plane | floor plane |
| 37 | 509 to 545 | 16.95-18.15 | CHASING | hero | ultra-condensed rounded, bronze plane / Big Shoulders Display Black | CAPS | stems ~620 px long | word 620x520 px | (66, 68) | -55 word axis, stems +33 | floor plane |
| 38 | 522 to 545 | 17.38-18.15 | clients | accent | same as stop, small | lower | x-h 1.7 | 28 | (79, 48) | +17 | floor plane |
| 39 | 548 to 574 | 18.25-19.12 | We | hero | heavy geometric / Poppins ExtraBold | Title | x-h 15 growing | 90 | (52, 74) | -24 | ring |
| 40 | 551 to 572 | 18.35-19.05 | will | connector | same, white | lower | x-h 3 | 25 | (92, 30) | +60 | ring |
| 41 | 560 to 573 | 18.65-19.09 | take | connector | same, white, upside down | lower | x-h 4 | 34 | (69, 6) | +148 to +185 | ring top |
| 42 | 562 to 574 | 18.72-19.12 | of | connector | same | lower | x-h 3.5 | 15 | (25, 11) | +148 | ring top |
| 43 | 565 to 577 | 18.82-19.22 | your | connector | same, red | lower | x-h 3.5 | 21 | (5, 25) | -80 | ring left |
| 44 | 574 to 602 | 19.12-20.05 | content | connector | chunky soft serif with black hard offset / DM Serif Display | lower | x-h 2.4 | 41 | (50, 41) | smile arc | smile arc on collar |
| 45 | 585 to 602 | 19.49-20.05 | CALENDAR | hero | ultra-condensed rounded grotesque with neon-pink rim / Big Shoulders Display Black | CAPS | 20 (head covers lower half) | 85 | (49, 13) | 0 | none, behind head |
| 46 | 603 to 642 | 20.08-21.38 | Shoot, Shoot us, a, a massage | caption | neutral heavy sans / Inter Bold | sentence | 2.5 | 26 to 41 | (45, 65.5) | 0 | none |
| 47 | 630 onward | 21.0+ | BARSOL MEDIA + 2 contact lines | end card | condensed bold + small sans | CAPS | 2.4 | 42 | (50, 33 to 47) | 0 | none |

---

## B. Motion, frame by frame

**B1. Ring word grow-on (opening, "Stop").** Per-letter stagger, S first. Letters grow in place on the path, overlap at peak, then the whole word settles.

| F | S scale | t | o | p | notes |
|---|---|---|---|---|---|
| 5 | 0.28 | - | - | - | S alone at (16, 33), opacity 1 |
| 6 | 0.7 | 0.25 | - | - | |
| 7 | 1.6 | 1.1 | 0.3 | 0.1 | t visible, o and p tiny |
| 8 | 2.1 | 2.0 | 1.5 | 0.9 | |
| 9 | 2.3 | 2.3 | 2.1 | 2.0 | peak, letters overlap heavily |
| 10-12 | 2.3 | 2.3 | 2.3 | 2.3 | peak hold, word cap 21% tall, covers lower left of jaw |
| 13 | 1.9 | 1.9 | 1.9 | 1.9 | |
| 15 | 1.45 | 1.4 | 1.4 | 1.4 | |
| 17 | 1.15 | 1.1 | 1.1 | 1.1 | |
| 19 | 1.04 | 1.0 | 1.0 | 1.0 | |
| 21 | 1.0 | 1.0 | 1.0 | 1.0 | settled |

Scale is the only transform. No fade (opacity 1 throughout), no blur on letters. Stagger 1 frame per letter. Rotation stays tangent to the path at each letter (tangent fixed, no spin). Ease shape: fast expo-in to peak over 4 to 5 f, slow expo-out decay over 9 f, no overshoot past 2.3. Hold (F22 to F53): visually static, only the footage push moves behind.

**B2. Ring word slide-on (buying, videos, will, take, of, your).** Letters come in from the far end of the arc, largest first. Each letter starts tiny at its own arc position and scales up. F18 to F25 for "buying": b appears F18 at 0.3, next letter +1.2 f, last letter g arrives F23 at 0.3, all at 1.0 by F31. Stagger 1.2 f. Trailing letters are smaller while travelling, so the word reads as a comet with a growing head. "videos" same but starts from the right end of the bottom arc, F40 to F47.

**B3. Double neon flicker exit (opening group).** No easing, a two-state strobe:

| F | State |
|---|---|
| 53 | normal |
| 54 | every letter replaced by white core + pink outer bloom (white words become solid white capsule mass), all words |
| 55 | normal |
| 56 | bloom again |
| 57 | Stop gone, others normal |
| 58 | buying gone |
| 59-60 | videos slides off bottom; instead starts |

Build as: duplicate layer, Levels to white, gaussian blur 18 px and 40 px, add. Opacity 100% on F54 and F56 only.

**B4. Bloom-resolve (instead).** F59 to F61: solid white blob following the arc with 30 px soft glow, no legible letters. F62 hard swap to crisp white text. Hold F62 to F78 static.

**B5. Halftone poster letters (SYSTEM).** Left-to-right letter reveal then a vertical snap.

| F | SYSTEM state |
|---|---|
| 82 | S at 30% opacity |
| 83-87 | S Y S T reveal at 30 to 100%, 1 letter per 1.5 f |
| 87-92 | E M reveal; white rim glint on left letter edges F87, F95, F97, F103 |
| 96 | cap height 298 px (15.5%), baseline hidden behind badges |
| 97 | 395 px |
| 98 | 470 px |
| 99 | 500 px |
| 100 | 520 px |
| 101-103 | 540 px, stops (scaleY 1.81 total) |

Stretch anchor: bottom. Expo-out over 6 f. No horizontal change. Baseline stays hidden behind badge row. Hold F104 to F112 static.

**B6. Sticker words ("one", "Video", "SPIKE").** Plates pop as one unit, no per-letter.
- "one": F117 small (0.35), F118 0.6, F119 0.8, F120 1.05, F121 1.0. Rotation -16, fixed.
- "Video": F130 blurred 2 px plus F131 smear, F132 scale 0.95, F133 1.05, F134 1.0.
- "SPIKE": enters from below (y 90%) with vertical motion blur, F142 to F146 (5 f), lands F147, then slow scale decay 1.05 to 0.76 over F147 to F160 (roughly 2% per frame, linear).

**B7. Per-letter ghost then solid (white arc words).** Each letter fades from grey ghost at ~35% opacity to solid white over 3 to 4 f, stagger 2 f, left to right ("good" F120 to F126, "content" F574 to F584). No blur.

**B8. Whole composition zoom-out carries type.** F143 to F149: frame pulls back from ~1.35 to 1.0 with 2 to 3 px motion blur on all layers; "one", "good", "Video", "is", "a" all scale with the footage because they sit in the same precomp as the footage. Text is not screen-locked during this move.

**B9. Calendar group.** Script "It Gets" write-on left to right F170 to F195, stroke order. "views" per-letter: new letter is white at F174 / 184 / 186 / 190, then falls to dark multiply-red within 3 f. Number sheet flip: top sheet swings around a right-side hinge, curls and exits right over 5 f (F193 to F197), new numeral on sheet below. Stagger 4 f between flips. Exit F209 to F210: radial spin blur, 2 f, then hard cut.

**B10. Ring expansion (theatre, and CTA).** The signature. A word appears at its ring position then the whole ring scales up from a centre on the subject, pushing words off frame instead of animating an exit.

| F | "then" bbox height (px, measured) | scale vs F222 | notes |
|---|---|---|---|
| 222 | 687 | 1.00 | |
| 228 | 742 | 1.08 | |
| 232 | 810 | 1.18 | |
| 236 | 1032 | 1.50 | reaches right frame edge |

Entry: 3 f (F219 to F222), ghost from 30% to 100%. Growth accelerates from about +1.3% per frame to about +6% per frame near the end, ease-in only. CTA ring identical: "We" enters F548, ghost F547 to F549, solid F550, then grows and slides down-right off frame by F574. Direction of each word's escape is away from the subject.

**B11. Head-orbit words (silhouette scene).** Blurred sweep along a circle, then still.

Circle centre (513, 715) = (47.5%, 37.2%), radius 385 px = 35.6% of width (measured from "algorithm").

| Phase | Frames | Values |
|---|---|---|
| Entry | 3 f (F264-266 for "and") | word starts near neck (arc ~200 deg clockwise from 12) and rotates clockwise along circle to parked arc, 8 to 10 stacked echo copies at ~16% opacity each, no scale change |
| Hold | 13 to 18 f | dead still |
| Exit | 3 f | continues rotating same direction with same echo smear, opacity 100 to 45 to 15 to 0 |

Echo copies are 3 to 4 deg apart; overlap of copies reads as streaks across the white. Next word starts on the frame the current word begins its exit, so both are visible on 3 f. Left side and right side alternate. Words on the back of the head enter from the neck moving up, words in front enter from the head top moving down.

**B12. EXIST slam.** F355 to F361 letters stagger L to R, each letter goes in from the top as a vertical bar at 30% opacity for 2 f then 100%.

| F | E | X | I | S | T |
|---|---|---|---|---|---|
| 355 | 30% | - | - | - | - |
| 356 | 60 | 25 | - | - | - |
| 357 | 100 | 50 | 20 | - | - |
| 358 | 100 | 80 | 50 | 30 | - |
| 359 | 100 | 100 | 80 | 60 | 25 |
| 360 | 100 | 100 | 100 | 90 | 60 |
| 361 | 100 | 100 | 100 | 100 | 100 |

Hold F361 to F367 with slow scale +1% per frame (bbox left edge moves 193 to 163 px between F362 and F366). Exit: F368 grey frame (50% washed), F369 full invert: white figure, black ground, text teal #51D8B9 (sampled), F370 washed crossfade to next shot, F371 onward normal.

**B13. CONSISTENCY capsule build and slot.**

| F | Event |
|---|---|
| 373 | C as grey capsule at 40% |
| 374 | C capsule pink-white, 25 px bloom |
| 375 | C resolves to red letter |
| 377 | O capsule, F378 N, F380 S, F382 I, F384 S, F385 T, F387 E, F389 N, F391 C, F392 Y |
| 394 | all solid |

Per-letter capsule life 3 f, then letter. Stagger mean 1.9 f. Newest letter glows white-pink while the rest stays flat red. F398 to F404: word scales 1.0 to 1.18 (with footage). F402 to F405: word splits. Slot opens in the mid-height, 0 to 76 px over 4 f; letters are cut, halves do not separate outward by more than the slot. Slot y 896 to 972. "is" F407, "what" F410 to F413, "compounds" F413 to F416: each word fades from 40% to 100% over 3 f with a 1 px horizontal shift. Hold still to F430 hard cut.

**B14. The brands + bracket stroke.**

| F | Event |
|---|---|
| 436 | "T" at 40% with 2 px blur, shifts up 8 px |
| 437-447 | letters T h e b r a n d s each 1 f apart, each rising 6 to 8 px, fade 40 to 100% over 3 f |
| 439-445 | thin 3 px white rule draws right to left across y 15.3% |
| 445-447 | rule bends 90 deg with 14 px radius into a downward stroke at x 21% |
| 447-455 | stroke continues down, corner, then runs right along y 22.5% underlining "that post" to x 56% |
| 447-458 | "that post" letters fade on, red fill over white offset copy (see C) |
| 485-488 | block fades out as a white comet arcs over it |

**B15. Comet into phones.** F484 to F488: a tapered white arc (thin ends, 18 px middle, 40 px bloom, length ~45% frame width) sweeps clockwise over the top of the text. F488 to F491 it dives down-right along the floor light and becomes the phone fan. Each phone scales 0.3 to 1.0 in 3 to 4 f with a white flare at its feet.

**B16. Floor-plane type (3D bronze).** "stop" per letter F500 to F506, stagger 1.5 f, opacity 0 to 100 over 3 f, plus a 4 px rise. CHASING F509 to F520: letter strips appear one at a time from the C (lower-left, near "stop") towards G (upper-right), each ghosted at 30% for 2 f. "clients" F522 to F530, each letter fades in. Static hold.

**B17. Page offset wipe.** F539 to F541: white plate covers bottom 56%, then 60, 61%. F542: white sliver bottom 15% and thin strip at top. F543 white top 37%, F544 to F545 top 58%, F546 top 20% with CTA below, F547 gone. Top and bottom edges of the white are tilted about 3.5 deg. Read as a vertical wrap-offset of the plate with a white gutter band (est.).

**B18. Caption swap (CTA).** "Shoot" F603 appears opaque, "us" fades 40 to 100 over 4 f F605 to F609. Whole phrase cuts on word change ("a" F617, "massage" F622 fades over 4 f). Fades out with dip to black from F640 on.

---

## C. Textures and surfaces

| Element | Surface | How to build |
|---|---|---|
| Stop, buying, videos, We, your | flat crimson #C71D43 (Stop sampled), #AE0327 (We sampled); hairline white rim visible only on lower edges and top of counters | white copy behind, offset (+3 px, +3 px) in screen space, plus 8 px red soft glow at 35% |
| Stop glow state | white core + pink bloom | duplicate + Levels to white + 2 gaussian layers, add mode |
| Quiet, goes, content | flat fill + hard offset copy with no blur: white text gets black offset, red text gets white offset (+4, +4 px) | duplicate behind, no blur |
| SYSTEM | crimson fill #CC253B, 45 deg halftone of pink dots, 3 px dot on 12 px pitch; thin white-grey bevel on one side; deep black drop shadow right and down, 25 px soft | Halftone pattern inside text mask, Screen; bevel via 1 px white layer offset |
| Poster background and badges | same halftone at 11 to 12 px pitch over the whole frame, fading out by luminance | full-frame dot layer, Overlay at 35%, masked by a soft vignette |
| start buying | white text, halftone, permanent 10 px blur, dark shadow +8 +8 px 15 px blur | gaussian blur fixed, multiply shadow |
| Video plate | #E8892B est., rounded 10 px, letters white, 2 px blur | plain plate |
| SPIKE plate | crimson rounded 16 px, soft 1 px pale rim, white Didone | plain plate |
| one pill | crimson with speech-bubble tail, white italic with grey inner edge | shape layer + text |
| CONSISTENCY, CALENDAR | fill #C0183C (sampled), inner pink-white bevel on top edges and counters; soft 1 to 2 px outer glow pink | Inner glow, or Bevel Emboss with white highlight, small soft outer glow |
| EXIST | flat #AD0A27 (sampled), 1 px feather on edges | none |
| Silhouette words | flat red, no stroke, no shadow | none |
| The brands | white, soft drop shadow +5 +5 15 px at 40% | |
| that post | crimson over white offset copy (-3 px, +1 px) reading as a double layer | |
| Stroke bracket | 3 px white, round cap, 6 px soft glow | trim path |
| Floor type | bronze #9E5A15 (sampled) to #E09A4A lit edge, very thin dark contact shadow, gradient along stems; depth about 8 px | 3D layer in perspective, or Bevel + gradient on a corner-pin plane |
| Sparks on shirt | 3 white dashes orbiting a centre on the chest with bloom, F20 to F60 | shape layers, radial Add |
| Bokeh discs | 3 hard white discs grow from 20 to 90 px F69 to F77, then go grey with dark centres F78 to F79 (a blur dissolve converting to a lens donut) | circle + fast blur |
| Target ring | white dot + 2 thin rings, pulses every 15 to 20 f at (47, 10.7) | |
| Footage dot and sheen overlays | white 18 px disc drifting over the face area F603 to F637 | shape layer with 4 px glow |

No chromatic aberration, paper fibre or film grain was seen in any crop viewed. Sharpness is clean digital except for the deliberate blur treatments.

---

## D. Mapping and layering

- Ring centre is on the torso, at about (48, 62). Radius about 40% of frame width. Words live on the ring; the head stays outside the ring on top.
- Face clear rule: nothing on eyes, nose, or mouth. Peak "Stop" touches the jaw edge for 3 frames only.
- Silhouette: ring wraps the head at radius 35.6% of frame width, words kept outside the head silhouette, never crossing the face.
- Text behind head: EXIST and CALENDAR. Head covers about 45% of the visible letter area of EXIST (X, I, S lower halves). CALENDAR loses lower 40% in the centre letters. Both words remain readable from their top halves.
- Text in front of body: CONSISTENCY, Video, SPIKE, instead, good, content sit on the chest band, y 30 to 58%.
- Empty frame: on talking-head shots about 55% of frame area has no text at any time. In the silhouette shot text is on about 20 to 25% of the frame. Calendar scene is full.
- Multiple-text composition F150 (accumulated sentence, all coordinates est.): one (32%, 33%) rot -16, good (52%, 39%) arc, Video (52%, 44.5%), is (38%, 49%), a (58%, 50%), SPIKE plate (58%, 56%), chart line rising to target ring (47%, 10.7%). Words are stacked vertically down the torso like a list.
- Composition F410 (CONSISTENCY + slot): word centred (48.6%, 48.5%), top half y 777 to 896 px, slot 896 to 972 px, bottom half 972 to 1086 px. Small line fills the slot, 62% wide.
- Composition F365 (behind-head): EXIST x 193 to 908, y 54 to 839 px. Head silhouette from y 460 down.

---

## E. Background and cinematography

| Shot | Frames | Set | Lighting | DOF | Palette | Move |
|---|---|---|---|---|---|---|
| Wallpaper room | 1-79, 116-161, 371-430, 546-602 | Patterned leaf wallpaper in red, orange, cream, dark grey moulding, red fireplace | Soft key from camera-left and top, warm practicals camera-right, moderate contrast, low-key shadows on walls | Medium, background 30% blurred | Dark, warm wall with bright red accents; jeans cool blue as complement | Slow digital push 2 to 8% per shot, with F143-149 pull-back |
| SYSTEM poster | 80-114 | Red curtain backdrop, glossy floor, 5 silhouette figures | Vertical top spill light columns, deep vignette | Graphic | #7A0D0F to black, peach badge | None |
| Calendar | 166-209 | Crimson flat background with thin white grid, ghost dates | Soft radial highlight from left, drop shadows on paper | Graphic | #7C191E (sampled) | None, sheet flips |
| Empty theatre | 211-263 | Rows of red seats, high angle, subject small, rotoscoped upscale look | Dark, single top light on seats | Rack focus: fully blurred F211 to F236, sharp from F240 | Red and black, teal shirt | Slow 3% zoom out |
| Silhouette | 264-367 | Pure white with black rim-lit figure | Full backlight, hair rim light | Crisp | #FDFDFD / black | Static |
| Studio floor | 431-545 | Warm brown seamless, white light strip with long cast shadow | High key strip, deep vignette | Medium | #8C4F16 top, #643614 edge | Static |
| Punch-in CTA | 603-642 | Same room, tighter, background blurred | Warmer, rim on shoulder | Shallow | Warm red bokeh | Dip to black F635-645 |
| End card | 643-743 | Pure black | Glow on logo | n/a | Black, cream, deep red | Static |

Background changes between shots: mostly hard cut (F264, F431, F603). Light-based wipes: full-white subject matte at F113 and F162 to F165, invert flash at F368-370, grey blur at F79, plate offset at F539-546, dip to black at F635-642.

---

## F. Replication rules (all numbers in frames at 29.97 fps)

1. Ring word entry: per letter, stagger 1 f, scale 0.3 to 2.3 in 4 f, then 2.3 to 1.0 in 9 f, no fade.
2. Ring words sit on circles centred on chest at (48, 62), radius 40% of frame width. Letters stay tangent to the circle at all times.
3. Top of ring text can be upside down at the bottom arc; do not rotate words to keep them upright.
4. Exit ring words by scale: whole ring grows from centre, +1.3% per frame accelerating to +6%, ease-in, words leave the frame. No opacity fade.
5. Word pacing: a new word every 7 to 16 f, three to four words visible at a time.
6. Stroke treatment on crimson or white flow type: hairline white offset (+3, +3) or black hard offset (+4, +4). Never a blurred stroke.
7. Group exit: double neon strobe on F-3 and F-1, then remove words in 1 f steps.
8. Head-orbit scene: circle radius 36% of frame width, centred on head. Sweep entry 3 f with 8 to 10 echo copies at 16% opacity, hold 13 to 18 f, exit 3 f same direction, fading 100 / 45 / 15 / 0.
9. Next orbit word starts on the outgoing word's exit frame. Left, right, left, right alternation.
10. Condensed hero words: cap height 16 to 41% of frame, width 54 to 85%.
11. Letter build for condensed heroes: pink-white capsule at 30% then full, then letter, stagger 2 f left to right. Capsule bloom 25 px.
12. Behind-head hero word: place top third above hair, keep at least 45% of letters visible, use a clean roto.
13. Slot split: on a held hero word, open a horizontal gap of 25% of the cap height in the middle over 4 f, drop a small line inside it.
14. Halftone: 3 px dots on 12 px pitch at 45 deg, on the poster letters and background alike.
15. Vertical snap stretch: scaleY 1.0 to 1.8, expo-out, 6 f, anchored at baseline.
16. Hold is still. Only slow scale decay 2% per frame on stickers, or +1% per frame on behind-head slams.
17. Soft blur text: if a word is blurred it stays blurred for its whole life, do not resolve it.
18. Bracket line: 3 px white, 14 px corner radius, draws in over 15 f.
19. Hard cut between worlds, with white-matte flash (3 f), invert flash (2 f), or plate offset (8 f) only at idea changes.
20. CTA drops the ring system and uses plain captions, cap 2.5%, y 65.5%, words swapped on speech.
