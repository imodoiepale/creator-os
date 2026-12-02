# ref1 forensic study: text motion, surface, mapping, background

Source: `References/videos/ref1-DfFQiNCT8Lj.mp4`, VP9, 1080x1920, 24 fps, 1010 frames, 42.08 s.
All coordinates are px at 1080x1920 unless given as %. `f` = frame index (t = f/24). Clock angles: 0 = 12 o'clock, positive clockwise.
Confidence: colour-mask bounding boxes per frame exist only for TRYING, Photos, don't, FILM, HOME, 30, FASTER, Toronto, Marbella, LA (+/- 4 px). Every other size and position in section A was read from full-res crops or tiles (est., +/- 10%). Circle fits come from 3 letter positions (est., +/- 10%). All blur radii, opacities, shadow, glow and transition values are est. from frames unless a table says measured; frame numbers are exact to +/- 1.
Words are quoted to describe the mechanics only. Replace words, brand and red with the project's own.

## A. Text event table

Voices: H = hero (giant, one word), C = connector (small words following speech), A = accent (script / Didone against the hero), O = other (graphic label, sticker).
Font codes:
- UC = ultra-condensed rounded grotesque, counters reduced to slits, letter aspect about 0.2 w/h. Closest free: **Six Caps** (proportions); fallback **Anton** at scaleX 0.55.
- HG = heavy gothic condensed, aspect about 0.33. Closest free: **Anton** / **League Gothic**.
- GS = geometric extra-bold sans, tight. Closest free: **Montserrat ExtraBold** (`Send`, `us`, `million`) or **Outfit Bold** / **Urbanist** (single-storey "a" look in `space`, `Marbella`) (est.).
- GL = geometric light/regular sans. Closest free: **Poppins Regular**.
- GI = bold italic wide sans. Closest free: **Poppins Bold Italic** / **Exo 2 Bold Italic**.
- DI = high-contrast Didone italic. Closest free: **Playfair Display Italic** (900 for "so", "but") / **DM Serif Display Italic**.
- DR = Didone roman, bold, poster ink. Closest free: **Playfair Display Bold**.
- SC = monoline looped signature script. Closest free: **Sacramento** / **Allura** (est.).

| # | Frames | Time s | Words | Voice | Font | Case / tracking | Cap or x-height, % H | Width % W | Centre (x%, y%) | Rotation / path |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 6-32 | 0.25-1.33 | so | A | DI | lower, wide tracking (+150 est.) | x-h 2.7 | 7 | (17, 17) | flat |
| 2 | 16-32 | 0.67-1.33 | you're | A | DI 900 | lower, tight | x-h 2.9 | 23 | (24, 20) | flat |
| 3 | 14-32 | 0.58-1.33 | TRYING | H | UC | caps, 0 | 31.8 | 66.5 | (48.8, 23.8) | flat, behind head |
| 4 | 22-32 | 0.92-1.33 | to sell | A | DI | lower, 2 lines, tight | x-h 2.5 | 9 | (73.6, 31.8) | flat |
| 5 | 33-63 | 1.38-2.63 | 2000000$ | H (poster) | UC | digits | 16.6 | 56 | (35, 21) | flat |
| 6 | 40-63 | 1.67-2.63 | creating also means putting yourself at | O | GS, small, red ink | lower | 1.5 | 22 | (49, 33) | flat, over tile |
| 7 | 38-63 | 1.58-2.63 | million | H2 | GS | lower, tight | x-h 7 | 53 | (61, 63) | flat |
| 8 | 42-63 | 1.75-2.63 | DOLLAR | H3 | UC | caps | 9 | 25 | (41, 78) | flat |
| 9 | 45-63 | 1.88-2.63 | listing | A | SC | lower | x-h 2.5 | 32 | (69, 78) | flat |
| 10 | 65-79 | 2.71-3.29 | with | C | GS | lower | x-h 3.6 | 4 | (31, 24) | about -75 deg, near vertical, slight arc left of head |
| 11 | 80-105 | 3.33-4.38 | 40 | H | HG | digits | 22 (long axis) | n/a | (43, 86) | about -72 deg, on tilted plane |
| 12 | 85-105 | 3.54-4.38 | PHOTOS | H | HG | caps, tight | 9 thick x 26 long | n/a | (36, 31) | about -72 deg, on plane |
| 13 | 91-105 | 3.79-4.38 | ON A / FLOOR / PLAN | C | HG | caps | 2.5 | n/a | (51, 12) | about -72 deg, on plane |
| 14 | 111-133 | 4.63-5.54 | but | A (red) | GS | lower | x-h 5.2 | 15 thick | (12, 27) | +95 deg, stacked down left edge |
| 15 | 118-135 | 4.92-5.63 | buyers | C | GS | lower, tight | x-h 3.8 | 42 | (42, 46) | +30 deg at "b" to +10 deg at "s", arc |
| 16 | 137-155 | 5.71-6.46 | don't | C | GS | lower | x-h 7.8 | 65 | (41, 86) | circle, see geometry table |
| 17 | 139-158 | 5.79-6.58 | feel | A (red) | GS | lower | x-h 5.2 | n/a | (81, 60) | same circle, near vertical |
| 18 | 167-178 | 6.96-7.42 | photos | C | GS | lower | x-h 2.5 | 18 | (52, 46) | slight arc, -10 deg, on chest |
| 19 | 181-207 | 7.54-8.63 | a / buyer / decides | C | GS | lower | x-h 3.4 | n/a | path | circle, see geometry table |
| 20 | 211-243 | 8.79-10.13 | in the | A | DI 900 | lower, tight | x-h 1.9 | 18 | (41, 46.5) | flat |
| 21 | 212-243 | 8.83-10.13 | First | A | SC | title | x-h 1.5 | 16 | (39, 50.5) | flat |
| 22 | 220-243 | 9.17-10.13 | 30 | H | UC | digits | 33.0 | 24.8 | (51.3, 62) | flat |
| 23 | 227-243 | 9.46-10.13 | seconds | A | SC | lower | x-h 1.6 | 24 | (51, 76.6) | flat, overlaps bottom of digits |
| 24 | 253-265 | 10.54-11.04 | see | H | GS | lower | x-h 12 (rotated) | n/a | (32, 49) | +90 deg |
| 25 | 255-265 | 10.63-11.04 | themselves | A | DI | lower | x-h 3 | n/a | (18, 49) | +90 deg |
| 26 | 245-265 | 10.2-11.04 | stacked ghost word in UC | graphic | UC | caps | fills card | 90 | (50, 49) | +90 deg, red |
| 27 | 267-279 | 11.13-11.63 | living there | C / A | GS white and red | lower | x-h 3 | n/a | (45, 40) | arc over photo couple |
| 28 | 285-312 | 11.88-13 | Photos | C | GS | title | cap 8.6 | 87 | (54, 18.4) | circle, see table |
| 29 | 314-341 | 13.08-14.21 | show | C | GS | lower | x-h 5.3 | 58 | (62, 18) | shallow arc |
| 30 | 340-365 | 14.17-15.21 | the / space | C + A (red) | GS | lower | x-h 3.6 | n/a | (59, 37) | halo circle |
| 31 | 367-395 | 15.29-16.46 | but | A | DI 900 | lower | x-h 5 | 20 | (32, 16.8) | -8 deg |
| 32 | 372-392 | 15.5-16.33 | FILM | H | UC | caps | 31.8 | 44.3 | (50.5, 31.3) | flat, behind head |
| 33 | 386-404 | 16.08-16.83 | sells | C | GS | lower | x-h 4 | n/a | (25, 38.5) | -75 deg |
| 34 | 393-404 | 16.38-16.83 | The | A | SC | title | 3.5 | 18 | (40, 34) | flat |
| 35 | 395-404 | 16.46-16.83 | FEELING | H | UC | caps | 22.7 | 49.5 | (50, 47) | flat, behind head |
| 36 | 414-452 | 17.25-18.83 | the light in the morning | O (paper strip) | DR | lower, baseline wanders | x-h 2 | 51 | (67, 53) | -2 deg, wavy |
| 37 | 453-504 | 18.88-21 | the (script, top) | A | SC | lower | 4 | 15 | (19, 39) | flat |
| 38 | 454-504 | 18.92-21 | WALK | H | UC | caps | 9 | 23 | (31, 30) | flat, sits on card top edge |
| 39 | 457-504 | 19.04-21 | from | C | GL | lower, ghost overlay | x-h 3 | 28 | (29, 45) | flat |
| 40 | 472-504 | 19.67-21 | kitchen | C | GL | lower, alpha fades L to R | x-h 3 | 41 | (71, 62) | flat |
| 41 | 470-504 | 19.58-21 | the (bottom) + to the | A | SC | lower | 3 | 15 | (53, 63) | flat |
| 42 | 486-504 | 20.25-21 | terrace | H | UC, lower-case forms | lower | 9 | 35 | (68, 70) | flat |
| 43 | 505-530 | 21.04-22.08 | What | C | GS | title, tight | cap 3.8 | 34 | (43, 25) | -6 to +20 deg arc, over blurred face |
| 44 | 513-530 | 21.38-22.08 | it's | C | GS | lower | x-h 4 | 25 | (54, 33) | wavy baseline |
| 45 | 522-531 | 21.75-22.13 | like | A (red) | GS with 3D extrude | lower | x-h 2.5 | 26 | (42, 39) | -30 to +5 deg |
| 46 | 533-558 | 22.21-23.25 | to / arrive / at | C | GS | lower, tight | x-h 1.7 | 45 (row) | (50, 10) | flat |
| 47 | 547-558 | 22.79-23.25 | HOME | H | UC | caps | 24.2 | 44.8 | (52.6, 25.3) | flat, behind head |
| 48 | 560-580 | 23.33-24.17 | The | A | SC | title | 4 | 15 | (19, 11) | flat |
| 49 | 563-580 | 23.46-24.17 | AGENTS | H | HG | caps, 0 | 24 | 72 | (50, 19) | flat |
| 50 | 565-578 | 23.54-24.08 | Are | A | SC | title | 4 | 13 | (47, 75) | flat, dark shadow |
| 51 | 566-580 | 23.58-24.17 | USING | H | HG | caps | 24 | 72 | (50, 83) | flat |
| 52 | 587-636 | 24.46-26.5 | using film | C | GL | lower | x-h 1.3 | 26 | (47, 69) | flat, "film" 5 px lower at entry |
| 53 | 606-637 | 25.25-26.54 | arent | O sticker | GS | lower | x-h 2.3 | 22 (with pill) | (27, 53) | -10 deg |
| 54 | 613-637 | 25.54-26.54 | spending | O sticker | GS | lower | x-h 1.9 | 26 (with pill) | (30, 58) | +9 deg |
| 55 | 619-637 | 25.79-26.54 | more.. | O sticker | GS | lower | x-h 1.7 | 22 (with pill) | (61, 62) | -9 deg |
| 56 | 643-660 | 26.79-27.5 | they're | C | GS | lower, letters on path | x-h 3.3 | n/a | (43, 21) | halo circle |
| 57 | 646-661 | 26.92-27.54 | closing | C (smaller) | GS | lower, +10 tracking | x-h 2.3 | n/a | (70, 21) | same circle |
| 58 | 660-676 | 27.5-28.17 | FASTER | H (neon) | UC | caps | 12.4 | 28.7 | (59.3, 46.7) | flat, on chest, in front |
| 59 | 678-689 | 28.25-28.71 | We | C | GS | title | 3.2 | n/a | (33, 26) | -85 deg, soft motion smear |
| 60 | 683-690 | 28.46-28.75 | shoot | A (red) | GS | lower | x-h 2.9 | n/a | (60, 21) | halo circle, r 198 |
| 61 | 690-706 | 28.75-29.42 | properties | C | GS | lower | x-h 2.2 | n/a | (47, 22) | halo circle |
| 62 | 709-725 | 29.54-30.21 | Toronto | H (city) | GI | title | 5.1 | 58.3 | (50.6, 11.1) | flat, italic |
| 63 | 708-768 | 29.5-32 | Canada / Spain / Us chips | O | flag pill + GI label | title | 1.3 label | 10 pill | (34, 70), (50, 70), (78, 70) | flat, appended |
| 64 | 728-750 | 30.33-31.25 | Marbella | H (city) | GI | title | 4.9 | 62 | (52.4, 14.4) | flat |
| 65 | 751-768 | 31.29-32 | LA | H (city) | GI | caps | 7.1 | 26.1 | (51.9, 13) | flat |
| 66 | 771-821 | 32.13-34.21 | same | A | SC | lower, wide | x-h 1.9 | 25 | (64, 7) | flat |
| 67 | 775-821 | 32.29-34.21 | STANDARD | H | UC | caps, 0 | 11.2 | 38.7 | (71, 14.7) | flat |
| 68 | 796-821 | 33.17-34.21 | all the | A | SC | lower | x-h 1.8 | 21 | (23, 66) | flat |
| 69 | 800-821 | 33.33-34.21 | CONTINENTS | H | UC | caps | 27.6 long (22 W thick) | n/a | (23, 82.6) | -90 deg, reads upward |
| 70 | 825-855 | 34.38-35.63 | Your / next / listing | C | GL | title / lower | x-h 2.5 | 18-35 | (48, 45) | flat, on chest |
| 71 | 858-892 | 35.75-37.17 | Send | A (red) | GS | title | cap 4.2 | 30 | (25, 17) | flat |
| 72 | 864-892 | 36-37.17 | us | H | GS | lower, tight | x-h 6.8 | 23.6 | (33.5, 22.4) | flat, on top of Send |
| 73 | 873-892 | 36.38-37.17 | the | A (red) | GS | lower | x-h 3.9 | 20 | (22, 26.6) | flat |
| 74 | 879-892 | 36.63-37.17 | address | A | DI 900 | lower, rising baseline | x-h 3.4 | 33 | (24.5, 30.5) | -10 deg |
| 75 | 897-929 | 37.38-38.71 | We are / Barsol media | C | GL | sentence | x-h 1.8 | 18-35 | (50, 50) | flat, on chest |
| 76 | 928-1010 | 38.67-42.08 | Logo + 2 contact lines | O | condensed display + GL italic | caps | 3.6 | 46 | (50, 40) | flat, soft glow |

Particles that act as type companions: 6-8 dollar bills (f14-32), orange comet (f147-170), white orb (f893-927), orbs and red dot (f930-960).

### Path geometry (circle fits through letter mid-heights)
| Text | Frame | Centre px (x, y) | Radius | Start to end clock angle | Reads | Relation to speaker |
|---|---|---|---|---|---|---|
| they're closing | 655 | (584, 490) | 285 | -96 to +104 | clockwise, tops outward | halo, centre about 90 px above face centre, about 45 px clearance over hair |
| the space | 352 | (640, 710) | 240 | -90 to +100 | clockwise, tops outward | halo centred on face centre, clearance about 110 px over hair |
| We shoot | 688 | (564, 572) | 198 | -80 to +75 | clockwise, tops outward | halo over head |
| Photos | 298 | (334, 884) | 679 | -12 to +67 | clockwise, tops outward | big dome off-centre, word over head and down the right |
| a buyer decides | 198 | (970, 578) | 903 | -85 to -180, moving counter-clockwise | tops toward centre | bowl, sweeps left edge then along lap |
| don't feel | 145 | (150, 1076) | 704 | 180 to 74, counter-clockwise | tops toward centre | bowl around the lower-right body |
| progress gauge | 238 | (592, 2010) | 864 | -43 to +37 | n/a | rainbow over chest, centre below frame |

## B. Motion frame by frame (24 fps)

Global facts:
- Almost every text piece is **camera-locked**: it scales and moves with the footage during digital zooms (f131-136, f204-212, f386-392, f720-725, f763-768). Build text in the same pre-comp as the footage, then apply the camera to the pre-comp.
- Letter order is always reading order, first letter first. No random or centre-out stagger anywhere.
- No opacity-only word fades. Every reveal is letter-staggered, or a blur / glow resolve.

### R1. Hero blur-scale pop (TRYING, whole word)
Measured widths normalised to final 718 px. Anchor at word centre. Peak is reached at frame 8 of the move and takes 10 more frames to settle.
| Local f (abs) | Scale | Opacity | Blur px | Note |
|---|---|---|---|---|
| 0 (14) | 0.47 | 0.35 | 14 est. | pale pink tint, red plus white extrude blurred together |
| 1 (15) | 0.72 | 0.55 | 12 est. | |
| 2 (16) | 0.99 | 0.75 | 8 est. | |
| 3 (17) | 1.07 | 0.92 | 3 est. | |
| 4 (18) | 1.14 | 1 | 0 | corner ticks arrive |
| 5 (19) | 1.17 | 1 | 0 | |
| 8 (22) | 1.18 | 1 | 0 | peak |
| 10 (24) | 1.12 | 1 | 0 | |
| 12 (26) | 1.05 | 1 | 0 | |
| 14 (28) | 1.01 | 1 | 0 | |
| 18 (32) | 1.00 | 1 | 0 | hold, cut by flash |
Easing: fast expo-out to overshoot, then a slow 10-frame sine-out return. No bounce. Exit: none, it is cut by the flash at f29. The word lives 18 frames.
Corner ticks: 4 small white triangles at the word's bounding-box corners, about 18 px, appear at local f3 and scale with the word.

### R2. Per-letter path reveal (arc captions: buyers, but, a buyer decides, they're closing, Send)
| Letter-local f | Opacity | Blur px | Offset normal to baseline | Rotation about letter | Scale |
|---|---|---|---|---|---|
| 0 | 0.40 | 2 est. | +14 px below baseline | +10 deg | 0.95 |
| 1 | 0.75 | 1 est. | +5 px | +3 deg | 0.98 |
| 2 | 1.00 | 0 | 0 | 0 | 1 |
Stagger 1 frame per letter (measured: "buyers" 6 letters, f118-124; "FASTER" 6 letters, f660-667; "with" f66-70). Word complete in letters+2 frames. Next word starts 0-3 frames before the previous finishes, which makes speech-sync feel continuous.
"us" (big word): letter 0 starts +70 px down and +8 deg, 40% opacity; second letter lags 1-2 frames; settles at local f4 (f864-868).
Hold: the word holds, often with path-offset creep. "don't" rises 100 px over f138-151 while the speed falls from 8 to 1 px/frame.
Exit options seen: cut with shot; camera zoom shrink; R7 glow pop; R9 refractive smear.

### R3. Hero letter fade (FILM, FEELING, 30, terrace)
| Letter-local f | Opacity | Fill | Blur |
|---|---|---|---|
| 0 | 0.45 | pinkish, no extrude | 0 |
| 1 | 0.75 | red, extrude ghost | 0 |
| 2 | 1 | solid | 0 |
Stagger 1-1.3 frames per letter, L to R. "FILM": F f372, I f373, L f374, M f375, full f377. "30": 3 at f220, 0 at f221, full f223. No scale, no position change. Hold still, then it rides the camera.
The ghost outline stroke of each letter appears with its letter, in the layer above the person (see C).

### R4. Glow-blast resolve (HOME)
| Abs f | State |
|---|---|
| 547 | red rectangle block, Gaussian blur about 40 px, colour pure R255 G0 B0, boosted (screen), head masked in front |
| 548 | same, slightly less bright |
| 549 | sharp word, final size, 0 scale change |
| 549-558 | zero drift (mask box identical to 2 px over 10 frames) |
| 553-554 | connector row "to arrive at" returns above with white flash, sharp at 555 |
| 559 | hard cut |

### R5. Neon letter-on (FASTER)
| Letter-local f | Look |
|---|---|
| 0 | pale ghost at 35% (grey-pink), 4 px blur |
| 1 | white-hot pink, glow radius 25 px (add) |
| 2 | red-pink final with edge bevel, glow radius falls to 6 px |
Stagger 1 frame per letter, f660-667. Hold flat f668-675, no visible flicker, box edges move under 8 px. Exit f676: full-frame bloom flash (R10).

### R6. Typed city with glow (Toronto, Marbella)
Letters appear hard, one per frame, L to R, each letter 100 px wide step. Toronto: T f709, full f715 (7 letters, 7 frames). Marbella: M f728, full f735. Each new letter lands with soft 6 px blur and is sharp the next frame.
Dot-matrix silhouette and its light rays bloom in over the same frames from the word's position (R13).
Hold: y-drift +1.6 to +2 px/frame (camera). LA enters as whole word through a glow flash, f749-751, L first.
Exit: f720-725 the word accelerates down with footage; f749 and f751 glow-pop replace.

### R7. White pill flash (What, it's, arrive; also exits of they're, don't)
Entry:
| Local f | State |
|---|---|
| 0-2 | word shape is a solid white blob, 18-30 px blur, added glow radius 30-40 px, bloom on nearby background |
| 3 | sharp word, final position |
Exit pop (f155 don't, f156 feel pink, f658-661 they're / closing): 1-2 frames at glow radius 35 px, then removed. No fade tail.

### R8. Sticker pop (arent, spending, more)
| Local f | Scale | Rotation |
|---|---|---|
| 0 | 0.3 | target -6 deg |
| 2 | 0.55 | |
| 4 | 0.85 | |
| 5 | 1.08 (spending only, est.) | |
| 6 | 1.0 | target |
Stagger between stickers 6-7 frames (f606, f613, f619). Sticker layer sits over the object. A glow burst on the camera screen (f613-615) masks the second sticker's start.

### R9. Refractive word swap (Photos to show, and properties entering)
| Abs f | State |
|---|---|
| 309 | outgoing word begins 4 px directional blur |
| 310-312 | blur 8-15 px, translate +60 px along path, letters still legible |
| 313 | word becomes pure displacement: no white fill, only warped background inside letter shapes |
| 314-315 | incoming word appears as curved glassy band, white at 60-70%, warped background inside |
| 316-317 | white fills, 3-4 px blur |
| 318 | sharp |
Build: displacement map from a blurred text matte, amount about 60 px peak, on 3 frames each side.

### R10. Transitions that carry text
| Name | Frames | Recipe |
|---|---|---|
| Subject invert flash | f104-108, f280-284, f637-641 | 2 frames: subject matte inverted, old background remains. 2 frames: subject normal, background white / blown. 1 frame: new background with subject settling |
| Band invert | f29-33, f822-828 | Frame split at 42-50% H: one band inverted, the other normal, for 2-3 frames. Bands swap, then cut |
| Bloom double-pulse | f676-680, f854-858 | f+0 exposure +3 stops, 40 px bloom. f+1 half. f+2 normal. f+3 repeat. f+4 half |
| Radial whip | f284-285 | Radial blur 80 px decaying over 2 frames, with text entering blurred |
| Zoom-blur whip | f505-507 | Footage blurred 25 px, scale 1.2 falling to 1.0 over 6 frames, white pill text on top |
| Pixel + torn wedge | f681-689 | See R12 |
| Card swap crack | f439-443 | White crack line grows across card, 3 frames, then card swaps |
| Fade to logo | f928-935 | Text smears to blob at f927-928, RGB-sliced logo type on black f929-935 |

### R11. Progress gauge (30 seconds)
| Abs f | State |
|---|---|
| 223 | white stroke starts at left frame edge, 30 px thick, rounded |
| 224-226 | white stroke extends to about x=290; digits sit over it |
| 226-232 | right side extends from x=740 to right edge |
| 228-240 | red stroke (22 px) grows on top from left end to about x=290 with rounded head; orange triangle (40 px, 30 px glow) rides 40 px ahead of the tip |
| 241-243 | whole comp shrinks with camera |
Layer order: footage < white arc < red arc < "30" and scripts.

### R12. Torn wedge pixel reveal (We shoot)
| Abs f | State |
|---|---|
| 681 | V wedge from above head (apex about 30% H at x 54%, opens to full width at frame top); edge is 6 px white plus 22 px red band, with wobbly paper contour |
| 681-684 | inside wedge new image dissolves in via random square blocks, 24 px cells, top-down density |
| 685-690 | residual blocks only along the top 8% of frame, then removed |
| 696 | image inside wedge swaps with a 1-frame vertical smear |
Wedge has person matte in front, so the head and hair overlap the new image.

### R13. Dot-matrix silhouette (city shape)
Grid pitch 15 px, dots 10 px rounded squares, white, opacity 0.85, shape about 500 px wide, above head and behind matte. Rays: 40-50 thin radial lines extending 60-120 px outward from the shape's edge, opacity 0.2, screen. Reveal with letters, f708-712. Shape swaps with the word.

### R14. Other hero reveals
- Poster 2000000$: L to R soft wipe, feather about 2 digits wide, one digit per 1 frame, f33-36.
- million: L to R, one letter per 1.5 frames, f38-45, with 4 px blur on trailing edge. listing: stroke-like fade-in, f45-52.
- STANDARD / CONTINENTS: L to R soft wipe, feather about 2 letters wide (trailing letters render as soft grey), 6-9 frames per word. Stars: 4 spiky 8-point stars, 50 px, spaced 85 px, 2-3 px blur, wobble every 4 frames from spiky to round.
- AGENTS / USING: letter steps L to R, one letter per 2 frames, f563-572, and each letter's fill keeps cycling (see C).
- 40 PHOTOS plane: "4" is on the plane from the first frame, then the plane settles; PHOTOS L to R 1 frame per letter f85-91; ON A / FLOOR / PLAN f91-101.
- the light in the morning: letters step in L to R, f414-426, baseline wobble about 2 px per word.

### Hold summary (measured)
| Word | Behaviour |
|---|---|
| HOME | static, 0 px over 10 frames |
| TRYING | settling scale, then flash |
| FILM | static until f381, then camera zoom-out to 0.75 and down 290 px over f381-392 |
| 30 | x wobble: cx 577 at f223, 542 at f230, 553 at f238 |
| Photos | damped sway: left edge 160, 66, 126, 114 px at f288, 294, 300, 304, period about 12 frames, y +1 px/frame |
| Marbella | y +1.6 px/frame |
| LA | camera push from f763, height 134 to 164 by f768 |

## C. Textures and surface

| Element | Fill | Edge | Shadow / glow | Likely build |
|---|---|---|---|---|
| Hero UC on footage (TRYING, FILM, FEELING, HOME, 30) | flat red #C0102C, faint vertical darkening at left of some letters | 3-6 px white/pale-grey extrude on right and top-right of each stem, reads as cut card | none on TRYING; red bloom only during R4 | Text in red, duplicate white layer offset (+4, -3), behind |
| Ghost outline over person (FILM, FEELING, 2 px) | none | 1.5-2 px white hairline of the letter contours drawn **on top of the speaker's face and hair** | none | Stroke-only copy of the word above the person matte, opacity 0.8 |
| Red arc captions (but, feel, space, shoot) | flat red #D0122A | 4-6 px white extrude to lower-right, hard edge | soft dark shadow | Offset duplicate, no blur |
| White arc captions (buyers, Photos, show, they're) | flat white #F6F6F6, no gradient | none | soft shadow offset (+8, +10), blur 20-30, black 0.6-0.7 | Text + drop shadow |
| like (f526) | dark red #B30F24, top lit | visible 3D extrude, white/grey, 8 px to lower-right | none | Layered offset extrude, 6-8 copies |
| Didone italics (so, but, in the, address) | white | thin dark inner side | hard dark shadow +6, +8, blur 8, black 0.8 | Text + tight shadow |
| Script (First, listing, seconds, The, same) | white or black | none | small soft shadow on footage, none on paper | Text |
| Poster numerals (2000000$) | pale concrete paper with typewriter fragments and speckle | none | hard black shadow to the LEFT, offset (-12, +10), 0 blur | Text as matte over paper plate, offset black copy |
| million | concrete texture, grain | none | soft black drop (+6, +10, blur 12) | Same plate |
| DOLLAR | red with white left edge | 2-3 px white left edge | none | Offset duplicate |
| Poster background | oxblood #5A0B12 paper with typewriter ghost text, ink specks | n/a | n/a | Texture plate |
| Halftone house | B&W photo, dots pitch 9-10 px, elliptical at 45 deg | n/a | n/a | Halftone filter on photo |
| AGENTS / USING | black HG fill, per-letter overlay cycles: dense dots, ring mesh, solid. Pitch about 10 px for dots, about 20 px for mesh. Letters shimmer between density every 2-4 frames | none | none | Letter mattes with 3 tiled patterns, stepped per letter |
| Card and page | grey rounded cards, radius 40 px; black page with white micro-dots, pitch 17 px, 2-3 px | card edge soft | none | Tiled dot plate |
| Red silhouettes | red with lighter dot grid, pitch 18 px, halftone black contact shadow | | | |
| Stickers | white text on red rectangle (or red on white) | hard edges, 4 px white border on white pill | soft shadow 8 px | Rotated rectangles |
| Neon FASTER | vertical gradient: hot pink top #FF4A5F to crimson #B80E30, lit bevel edges | 1-2 px light rim | red glow radius 6 px; 25 px while each letter ignites | Gradient + bevel + screen glow |
| Cities (Toronto etc.) | saturated red #E8192C, light upper edge | 4-6 px white outer glow, then 30-40 px red bloom | hard dark shadow (+6, +8) | Text + outer stroke blurred + bloom |
| Flag chips | pill, rounded ends, 3 px white rim, flag texture with slight cloth shading | | soft shadow | Masked flag image |
| Scanlines (collage and card scenes, f409-504) | horizontal lines pitch 6 px, dark 40%, across text and image | | | Pattern overlay, multiply |
| Mesh (camera scene, f582-636) | fine screen grid pitch 5 px, 20% over everything | | | Pattern overlay |
| Chromatic aberration (f244-283) | RGB edge split about 8-10 px horizontal (red/yellow one side, blue/cyan the other), plus 2-3 px blur | | | Channel offset |
| Cyan flash fill | letters swap from red to teal #3DD6B0 in f244-250 at wipe boundary | | | Invert band |
| Film border (poster scenes) | vertical orange edge code "MEMORY PORTRA 400" style, 3% W strips, small orange triangles | | | Overlay plate |
| Torn paper | white ragged fibre edge 8-14 px, photo inside, soft shadow | | | Hand-cut alpha or displaced mask |
| Grain | fine, mild, on footage and posters | | | est. |

No chrome, no inner-stroke gradient, no multi-colour gradient fills.

## D. Mapping and layering

Layer stack, bottom to top:
background plate < particles and graphics < hero word < person matte < ghost hairline stroke < connector and accent text < foreground particles.

- **Hero word position:** behind the head, top edge at 5-15% H, bottom edge at 37-47% H (just above or at the shoulders).
- **Head coverage:** the head covers the lower-middle of the hero. TRYING: about 22% of letter area. FILM: about 25%. FEELING: about 20%. HOME: about 27%. Letter tops and outer letters stay readable. Rule: at least 60% of each outer letter visible.
- **Empty frame:** on talking-head beats at least 50% of the frame is text-free, usually the whole lower body (below 48% H).
- **Face avoidance:** text sits on an arc around the face at r = 1.5 to 2.0 x head half-height, or on the chest (42-50% H), or on the lap (80-90% H). Exception: f505-522, text is placed on the face because the shot is defocused 25 px.
- **Arc side alternates:** left-edge, then lap, then right-edge. Red accent word and white word are placed on opposite sides of the body so the eye sweeps.
- **In front of body:** chest text (FASTER, Your, We are, 30) and arcs across lap are above the person layer. Only hero words go behind.

Composition 1, f26 (hook):
| Element | Box or centre |
|---|---|
| TRYING | x 148-902, y 134-760, behind head |
| so / you're | (260, 365), x 135-385 |
| to sell | (795, 610) |
| corner ticks | (140, 130), (920, 130), (140, 820), (920, 820) |
| bills | about 8, at (610, 110), (335, 290), (810, 290), (860, 620), (860, 700) |
| Head | centre (500, 560), top y 375 |

Composition 2, f400 (FEELING):
| Element | Box or centre |
|---|---|
| FEELING | x 278-808, y 690-1125, behind head |
| The (script) | (430, 655), overlaps top of first letters |
| sells | (272, 740), -75 deg |
| Head | centre (525, 1000) |

Composition 3, f890 (CTA):
| Element | Position |
|---|---|
| Send | (270, 325) red, width 320 |
| us | (362, 430) white, width 255, overlaps Send's lower edge |
| the | (240, 510) red |
| address | (265, 585) white, -10 deg |
| Head | right of stack, x 500+ |

Stack rule: hero and connector overlap by 15-25% of the smaller word's height, script always overlaps the hero's top-left or bottom corner.

## E. Background and cinematography

| Shot | Frames | Location / set | Lighting | DoF | Palette, grade | Camera / digital move | Added graphics | How it changes |
|---|---|---|---|---|---|---|---|---|
| A. Red theatre (main) | 0-32, 108-243, 505-558, 641-706, 726-768, 828-927 | Dark set, oxblood curtained wall with olive vertical columns, orange-red armchair, laptop on lap | Warm practical bulbs top-right (bloom 120 px), soft key front-left, teal rim on hair | Medium, background soft | Crushed black, red dominant #4A0E10, warm skin | Digital: start at 1.25 scale with motion blur settling to 1.0 in 3-4 frames; slow push 100 to 106% over a beat; quick pull-outs f131-136, f204-212 push | Bills, comet, cards, shards, orb | Hard cuts on sentence ends, flash transition on topic shifts |
| B. Teal lounge | 64-79, 708-725 | Same chair, olive tufted sofa and spotlight behind | Cool teal spot, teal background, warm chair | Medium, background soft | Teal and olive, orange chair kept | Slight drift | City dots | Same person pose, background / grade swapped |
| C. Grass top-down | 284-365 | Standing on grass, shot from high angle | Golden hour, side-back | Shallow, grass soft | Green-gold, tan pants, black top | Slow tilt, +1 px/frame | Polaroids floating with parallax, red string line | Radial whip in |
| D. TV wall | 366-408 | Stacked vintage CRTs, smoke, subject with stills camera | Screen glow, haze | Medium | Blue-grey, red only from type | Pull-out and tilt f381-404 reveals white wall top | Footage on screens | Flash cut |
| E. Inserts on posters | 33-63, 80-105, 559-581 | Paper posters | Flat | n/a | Oxblood, or grey and black | Plane 3D swirl on 40 PHOTOS, poster push | Halftone, film edge | Flash in, cut out |
| F. Collage on black | 409-504 | Torn photo strips on red band, card on near black | Flat | n/a | Red plus black, photos desaturated | Slow card drift, f502-504 lift | Scanlines | Blur whip in |
| G. Object macro | 582-636 | Camera on grey table, top down | Hard window flashes | Shallow | Neutral grey, red scribble | Object rotates, flashes at swap points | Mesh, stickers | Pattern burn in |
| H. Three-face slices | 769-821 | Cream paper, three diagonal slices of faces | Soft, even | n/a | Cream #EFEADF, black type, pink scribble | Faces talk in place | Pink curves, stars | Flash |
| I. Black end card | 930-1010 | Black | n/a | n/a | Black, warm white type, red mark | Static | Soft glow, orbs | Fade |

Background practice: background changes every 2-6 s; same chair and clothing keep continuity while the environment and grade swap. Red in the set does the brand work, so hero red reads as part of the room.

## F. Replication rules

1. Render at 24 fps. Author text inside the footage pre-comp so digital zooms move both together.
2. One hero word per beat: ultra-condensed, cap height 22-33% H, width 44-67% W, centre near (50%, 24-47%), red fill.
3. Hero sits behind the person matte, with head covering 20-27% of letter area; keep at least 60% of outer letters visible.
4. Add a 1.5-2 px white hairline copy of the hero above the person, so letter contours cross the face.
5. Give every red letter a hard white offset of 3-6 px to the lower-right, zero blur.
6. Hero pop: scale 0.47, 0.72, 0.99, 1.07, 1.14, 1.17 then peak 1.18 at frame 8, back to 1.00 at frame 18; blur 14, 12, 8, 3, 0; opacity 0.35, 0.55, 0.75, 0.92, 1.
7. Alternative hero reveal: letters L to R, 1-1.3 frame stagger, opacity 0.45, 0.75, 1 over 3 frames, no scale.
8. Third hero reveal: 2 frames of pure red blurred block (blur 40 px) then 1 frame cut to sharp word, zero overshoot.
9. Captions: 1-3 words, geometric extra-bold, on a circle. Halo: centre on or 90 px above face centre, r 240-285 px, -96 to +104 deg, tops outward.
10. Bowl captions: circle r 700-900 px centred off-frame or at frame edge, letters' tops toward the centre, running through the body's lower half.
11. Per-letter caption reveal: stagger 1 frame, each letter 3 frames: opacity 0.40, 0.75, 1; offset +14, +5, 0 px; rotation +10, +3, 0 deg.
12. Next caption word starts 0-3 frames before the previous one finishes.
13. Connector word entry: 3 frames of white blob, blur 18-30, glow 30-40 px, then hard cut to sharp.
14. Exit pop: 1-2 frames at glow radius 35 px then removed. Never a slow fade.
15. Word swap on the same path: 3 frames of displacement refraction each side, peak 60 px.
16. Composition stack: small white connector row above hero with 20-40 px gap; script overlaps the hero's top-left by 15-25% of its height.
17. Flash transition on topic change: 2 frames subject-only invert, 2 frames subject on blown white, then new shot.
18. Poster inserts, 0.5-2.5 s long: halftone photo dots pitch 9-10 px, edge-code film strip, numerals with hard shadow (-12, +10).
19. Scanlines pitch 6 px at 40% multiply over collage inserts; chromatic split 8-10 px on one fast insert only.
20. Particles earn their place: a comet travels the caption's own arc path, then triggers the next graphic.
