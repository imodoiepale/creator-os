# ref6 motion forensics (DcytmYFzR8Q)

Text motion, surface, mapping and background only. Coordinates are % of frame unless noted: (x% of width, y% of height), origin top-left.
Source: 1440x1080 (4:3), 40.57 s. Container 30 fps, but the edit is 24 fps pulled up: every 5th frame is an exact duplicate (frames 246, 251, 256, ... YDIF about 0). All frame counts below are at 30 fps; multiply by 0.8 for 24 fps. Blur px are quoted at 1080 wide.
Measured = pixel bounding boxes, luma curves or 10% grid reads from frames. "est." = judged by eye. Sizes read off the grid are accurate to about +-1%.
Corrections to ref6-breakdown.md: the CRT panel is 79% wide, not 55%, and it rises rather than scales. The arc font has a single-storey "a", so it is Outfit, not Poppins. Side panels are a moving horizontal filmstrip, not a panel sliding over the shot. Text is mostly locked to the plate, not to the screen.

## A. Text event table

Voice: H hero, C connector, A accent. Rotation: degrees, positive clockwise. Clock angle on arcs: 0 = 12 o'clock, positive clockwise.

| # | In-out (s) | Words | Voice | Look, closest Google font | Case, tracking | Cap H %H | W %W | Centre (x,y) | Rot | Path |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 0.90-1.63 | Hello | C | Geometric sans, single-storey a: Outfit Regular | Sentence, 0 | 7.3 | 27.6 along baseline | 27, 31.5 | -42 | Slight arc, settles flatter |
| 2 | 1.83-3.87 | Ring | C | Outfit Regular | Sentence, 0 | 8 | 20 along baseline | 32.7, 22.5 (at 2.5 s) | -33 | Circle A, clock -34 |
| 3 | 2.13-3.87 | Ring | A | Outfit ExtraBold, red | Sentence, 0 | 13.5 | 26 | 76.5, 38 | +35 to +100 tangent | Circle A, clock 24 to 92 |
| 4 | 2.63-3.87 | Oh | A | Outfit ExtraBold, red | Sentence | 10 est. | 8 | 29, 53 (at 3.0 s) | +30 est. | Left side of circle A |
| 5 | 3.30-3.87 | yeah | C | Outfit Regular, overlaps Oh | Lower | 6 est. | 20 | 24.4, 26.5 (at 3.55) | +20 | Circle A scaled 0.65 by zoom |
| 6 | 4.1-5.97 | It's / your / marketing / team / calling... | H marketing, others C | LED dot-matrix over Outfit: Black for marketing, Light for rest, italic team | Lower | x-height 7, ascender 12.5 (marketing) | marketing 57; 27 to 84 | marketing 56, 44 | 0 | None. 5 weights in one lockup |
| 7 | 6.03-6.23 / 6.23-6.53 | They / don't | C | Outfit Light, cream #E2D6C5 | Sentence | x-height 3.5 | 16.6 (don't) | 50, 50 | 0 | None |
| 8 | 6.57-7.03 | EXIST | H | Flared ultra-condensed grotesque: Anton (or League Gothic) | Caps, 0 | 81.0 | 81.0 | 50.5, 49.9 | 0 | None |
| 9 | 7.17-8.57 | So you're selling a product | C, product A | Outfit Regular with amber glow; product ExtraBold red | Lower | x-height 3.5; product 5 est. | So 4 to product 19 | see path | follows tangent | Circle B smile under chin: centre 55.2, 3.1 r 48.4%W; clock -130 to +153 |
| 10 | 8.77-11.6 | a service maybe you're doing events | C, service/events A | Outfit Regular / ExtraBold | Lower | x-height 4; accent 6 | full arc | - | tangent | Circle C halo: centre 48.5, 42.7, r 22.8%W, clock -102 to +65, then continues down right |
| 11 | 11.07-13.56 | and / it / all / feels | C | Outfit Medium, cream on red tiles | Lower | tile H 7.5, x-height 3 | tiles 5 to 14 | 26, 20 / 30, 32 / 33.5, 41 / 39, 54 (at 12.1) | +12, 0, -2, +8 | None. Stair down-right along head left edge |
| 12 | 12.27-13.56 / 12.90-13.56 | premium / in / person | H pills | Outfit Black, dark-brown on orange pill | Lower | pill H 15 | 32 | premium 40, 76; person 75, 69; in 61, 79 | +3 to +4 | None |
| 13 | 13.67-14.97 | but | C large | Outfit Regular | Lower | 15.6 ascender | 40.6%H long | 26.5, 49 | -90 (reads upward) | Left side, vertical |
| 14 | 13.77-14.97 | falls | C | Outfit Regular | Lower | 8 | 21 | 42.4, 19.4 | +5 | Top of head |
| 15 | 14.30-15.07 | average | A | Outfit ExtraBold red | Lower | x-height 4 | arc | 70, 45 | tangent | Right arc, clock 40 to 100 est. |
| 16 | 15.73-16.43 | ONLINE | H | 3D italic ultra-condensed, stadium O: Big Shoulders Display Black, skew -13 | Caps, 0 | 71 left, 66 right | 81.8 (7.7 to 89.5) | 48.6, 44.5 | Skew 13, Y-turn | None |
| 17 | 16.5-19.2 | Your next | C | Outfit Regular | Sentence | 3.5 | 17 | 21, 13 | 0 | None |
| 18 | 16.87-19.2 | CUSTOMER | H | Condensed caps, chrome edge: League Gothic | Caps | 14.6 | 19.4 | 21, 23 | 0 | None |
| 19 | 17.33-19.2 | isn't gonna walk by your | C | Outfit; walk italic, sizes vary | Lower | x-height 2.5 to 3.5 | - | scattered 38 to 75, 10 to 22 | -4 to +8 | None. Bouncing baseline |
| 20 | 18.53-19.2 | front | C bold | Outfit Bold | Lower | 5 | 15 | 80, 19.5 | 0 | None |
| 21 | 18.63-19.2 | DOOR | H | League Gothic red with chrome edge | Caps | 20.9 | 15.2 | 80, 34 | 0 | None |
| 22 | 19.5-21.13 | They're / gonna / walk by / your | C | Outfit Regular | Sentence | x-height 3.3; lead 5.7 | 15 to 18 | 62, 32 / 64, 37 / 69, 43 / 75, 48.5 | 0 | Right-staggered staircase |
| 23 | 20.73-21.13 | feed | A | Fat soft Didone: Abril Fatface / Fraunces Black | Lower | x-height 7 | 17.5 | 72.8, 55.6 | 0 | None |
| 24 | 21.27-22.77 | That's / their / first | C | Formal brush script, black: Playball or Yesteryear est. | Sentence | x-height 3.5, ascender 7 | 10 to 13 | 57, 26 / 54, 34 / 50, 42 | 0 | Stair down-left along throat |
| 25 | 21.97-22.77 | IMPRESSION | H | Extended techno caps: Michroma | Caps | 3.75 | 41.1 (41.9 to 83) | 62.5, 51 | 0 | None |
| 26 | 23.23-24.47 | That's / what / they | C | Same script | Sentence | same | - | 59, 24 / 53, 34 / 48, 44 | 0 | Stair down-left |
| 27 | 23.77-24.47 | JUDGE | H | Michroma | Caps | 5.4 | 39.3 (41.3 to 80.6) | 61, 62 | 0 | None |
| 28 | 24.5-25.7 | At | C | Outfit Regular | Sentence | 5.5 | 5.3 | 7, 37 (rides to 8 %H) | 0 | Rides top of hero |
| 29 | 24.63-25.70 | BARSOL MEDIA | H | League Gothic: BARSOL white chrome, MEDIA red | Caps | 23.3 then 53 | 91.4 (3.9 to 95.3) | 49.6, 53 | 0 | Baseline y=64.5, sine warp |
| 30 | 25.73-27.8 | we have proven / time and time / again that | C, proven/time A | Outfit Medium / ExtraBold | Lower | x-height 5; accent 6 | arc | - | tangent | Circle D halo, centre 49.6 to 50, 40.6 to 43.6, r 16 to 18.8%W, clock -79 to +125 |
| 31 | 27.8-29.2, 29.2-31.9 | we are capable of turning your events into a beautiful product | C | Outfit Regular with soft shadow | Lower | x-height 3.4 | single word | 50.5, 71.5 then 71, 73.5 | 0 | None |
| 32 | 31.97-32.3 | SERIOUS | H | League Gothic Heavy est., S white chrome, rest red | Caps | 70 | 80.5 (6.5 to 87) | 46.7, 49.5 | 0 | None |
| 33 | 32.33-33.1 | A MESSAGE | H | Same; A white chrome, MESSAGE red | Caps | 60 | 80 (8.1 to 88) | 48, 47.5 | 0 | None |
| 34 | 33.13-34.37 | One / shoot | C | Outfit Regular | Sentence | x-height 3.4 | - | 46, 74.6 | 0 | Rides subject drift |
| 35 | 34.40-34.73 | WE WILL / SHOW | H | League Gothic; white / red | Caps | 44 | 45 and 33 | 32, 33 / 76, 33 | 0 | None |
| 36 | 34.77-35.07 | YOU / THE | H | Same, white, heavy bloom | Caps | 40 | 21.8 / 19.5 | 31.6, 31 / 62, 31 | 0 | None |
| 37 | 35.10-35.7 | DIFFERENCE | H | Same, dark red, fades | Caps | 46 | 74 (13 to 87) | 50, 35 | 0 | None |
| 38 | 37.1-end | BARSOL MEDIA + monogram + 2 lines | H | Stencil-cut condensed caps: Big Shoulders Stencil | Caps | 7.9 | 37.6 | 50.6, 56.7 | 0 | None |

Circle A (Ring, 2.5 s): centre 51.1, 58.8, r 33%W = 44%H. Circle fits are least-squares on word positions, +-2%.

Aspect adaptation. Express every size in head heights (HH = hair top to chin), not % of frame. Measured HH: 31 to 53 %H.
- Arc radius = 0.7 to 1.1 HH (Circle D 0.69, E 0.80, C 0.78, A 1.1). Connector cap = 0.2 HH, accent cap = 0.34 HH. Hero cap = 1.2 to 1.5 HH.
- 9:16: keep the head at 45 to 55% of width and put the arc on the head, radius in HH. Hero words must fit 90% of W: stack two lines (SERI / OUS) with cap about 0.9 HH each, or keep one line with cap 0.8 HH. Filmstrip becomes vertical: speaker slides down, b-roll comes from top, panel height 40 to 45%. Side stairs (and/it/all/feels) move above the head.
- 16:9: heroes stop being width-limited. Keep cap at 1.2 to 1.5 HH and let the word span 60 to 70% of W, centred behind the head. Filmstrip stays horizontal, panel 35% W.

## B. Motion frame by frame

Global: text and footage share one camera. On arcs, the text group inherits the shot's move (Hello moves with the pendant lamp, -16%W in 18f while the head stays put; Ring group is pushed by the same 0.65 zoom-out at 3.2 s as the subject). Build as: footage + text in one precomp, camera move on the precomp.

### B1. Arc letter reveal (service, maybe, you're, doing, events, proven, time)
Letters are already at their final place on the path; only opacity and blur change. First letter in reading order goes first. Stagger 1.3 to 1.8f (maybe: 5 letters, 7f total. service: 7 letters, 8f. events: 6 letters, 8f).

| f from letter start | 0 | 1 | 2 | 3 |
|---|---|---|---|---|
| opacity | 0.15 | 0.45 | 0.80 | 1 |
| blur px | 8 | 5 | 2 | 0 |
| offset, scale, rotation | 0 | 0 | 0 | 0 |

Ease linear. Hold: no animation, static in plate. No individual exit.

### B2. Arc word pop (So, you're, selling, a, product, Ring white, have, and)

| f | 0 | 1 | 2 | 3 |
|---|---|---|---|---|
| opacity | 0.6 | 0.9 | 1 | 1 |
| blur px | 5 | 2 | 0 | 0 |
| slide along path | 3% of arc | 1% | 0 | 0 |

Hello special: whole word arrives at -62 deg and settles to -42 deg over 6f, ease-out, while tracking closes from about +8% to 0 (est.).

### B3. Comet entry for red accent (Ring, 1.67-2.13)
Dip to black 3f (1.67-1.77) with footage blur 20 px on the outgoing frame. A blurred white word and a red curl ride a white beam around the head. By 1.8 two red curled blobs with long white light tails leave 12 o'clock and travel both ways along the circle. Left one exits the frame by 1.97; right one holds near clock 60 with radial blur (2.0-2.07), then resolves into letters at 2.13 in 1f. Beam length about 45%W, width 2.5%W, tapered, additive (est.). The Oh entry repeats this without beam: slides in from the left edge in 3f (2.60 ghost at frame edge, 2.67 settled). yeah enters from the chest as a smoke-like vertical streak (3.27-3.37), then moves up-left along the arc, resolving at 3.43 (6f total, motion blur 12 to 0).

### B4. Slot replacement (25.73-27.6)
The arc has 3 to 5 fixed slots. A new word fades into the slot of an old word and overlaps for 2 to 3f:

| Slot (clock) | First word | Replaced at | New word |
|---|---|---|---|
| -79 | we (25.73) | 26.53 | time |
| -17 | have (25.83) | 26.73 | and |
| +45 | proven (26.0, B1) | 26.87 | time (red, B1) |
| +100 | - | 27.2 | again |
| +125 | - | 27.57 | that |

Old word opacity 1, 0.6, 0.2, 0 over 3f with blur 0, 3, 6, 8.

### B5. Label tile pop (and / it / all / feels), pill pop (premium / person)

| f | 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| scale (premium, measured) | 0.06 | 0.44 | 0.72 | 0.96 | 0.98 | 1.00 |
| directional blur px | 2 | 16 | 10 | 2 | 0 | 0 |
| rotation deg | +8 | +7 | +5 | +4 | +3 | +3 |

Stagger: tiles 0.33 s apart, except feels 11.77 (late, on the word). Pills on their spoken word. Then a slow shrink after landing: premium width 37%W at 12.4 falls to 30%W at 12.7. Person: 98/320 at 13.1, 77/320 at 13.27. Model: scale 1.0 to 0.82 over 11f ease-out starting 3f after landing. The tiles do not shrink. Exit: whip with the shot at 13.47.

### B6. Hero word behind head (SERIOUS, A MESSAGE, WE WILL, SHOW, YOU, THE, DIFFERENCE)
Hard cut on, no fade, opacity 1 from f0, no scale. It rises and then floats.

| Frame | 0 | 1 | 2 | 3 | 4 to end |
|---|---|---|---|---|---|
| y offset %H (WE, measured top) | +3.7 | +1.5 | +0.6 | 0 | float +-1, period about 12f est. |
| glow radius px (est.) | 60 | 40 | 25 | 12 | 8 (YOU/THE: pulses to 45 at 34.93-35.0) |
| glow opacity (est.) | 0.9 | 0.6 | 0.4 | 0.2 | 0.15 |

A: top 20.6 to 17.0 in 3f (the same rise). SERIOUS: top 14.3, 12.8, 15.0, 16.5 across 9f (jitter). YOU: 12.2, 10.7, 12.0 over 10f. Word cadence inside a phrase: WE 34.40, WILL 34.50, SHOW 34.63, then new line YOU 34.77, THE 34.93, DIFFERENCE 35.10. Interval 3 to 5f. Colour-red words (MESSAGE) start at 60% brightness and reach full in 3f. Exit is a hard cut to the next word, except the final word: opacity 1 to 0 from 35.40 to 35.70 linear, together with footage fading to black until 35.9.

### B7. Liquid stretch (BARSOL MEDIA)

| t | 24.63 | 24.70 | 25.10 | 25.13 | 25.23 | 25.30 | 25.40 | 25.47+ |
|---|---|---|---|---|---|---|---|---|
| Baseline y | 71 | 69 | 65 | 64.8 | 64.6 | 64.4 | 64.4 | 64.4 |
| Top y (At included) | 54 | 41 | 31 | 28.5 | 21.7 | 16 | 8 | 6.3 |
| Wave amplitude %W | 0 | 0 | 0 | 0.3 | 1 | 1.5 | 1.8 | 1.8 |

Baseline stays pinned; the top is pulled up, the letters stretch to 2.3x and a sine ripples horizontally. Wave: x offset = A sin(2 pi y / lambda + phase), A 1.8%W, lambda 40.8%H, phase drift about 90 deg over 0.3 s est. The At follows the top edge. Ends with a hard cut at 25.73.

### B8. Neon strike-on (ONLINE, 15.73-16.43)
Background first: black 2f (15.67-15.70, Y 52 to 41), then per letter. Y curve 41, 90, 74, 59, 51, 51, 66, 70, 60, 64.

| Frame t | State |
|---|---|
| 15.73 | O white-hot, halo fills left third, wall flashes grey |
| 15.77 | O solid white, bg black |
| 15.80 | O and N red, thin peach edges, next letter glowing white; bg red for 1f (original plate) |
| 15.83-15.87 | O N L red, I warm-white with halo radius about 120 px |
| 15.90 | N (5th) white-hot, the rest red |
| 15.93 | E white-hot, N cooling orange |
| 15.97 | All red, white edges thick, E cools |
| 16.00-16.10 | Thick white on left walls of O and N, right letters dim |
| 16.13-16.37 | White edge thins to about 3 px, moves to top and right of letters |
| 16.40 | All letters solid white, blurred bloom |
| 16.43 | White background, letters red with black walls on right side |

Per-letter cooling: white (2f) to peach (1f) to red. Stagger 1f (24 fps grid), O holds 2f longer. Hold has no scale or translation of the word: left edge stays at 7.7% while her head moves down; only the rim light changes. Y-rotation est. 10 deg over the hold (wall thickness shifts left to right).

### B9. Glitch bar reveal (silhouette words, 21.17-23.97)
Word stays still; a solid bar in the word's colour covers it, snapping between two states. Animated on twos (holds repeat for 2f). Bar height = word cap height + 2%H.

| f | IMPRESSION sample | Bar left edge | Bar right edge |
|---|---|---|---|
| 0 | none | word start | frame right (100%) |
| 2 | stub | word start | word start + 13%W |
| 3 | I M P visible | after P | frame right |
| 4 | IMPRE | after E | +20%W |
| 5 | IM (jumps back) | after M | word end + 8% |
| 6-7 | IMPRESSIO | after O | frame right |
| 8 | IMPRESSIO | after O | word end |
| 9 | full word | none | none |

Script words use the same bar in black, 5 to 7f each, 0.2 to 0.3 s apart. Bar direction flips on some: 23.23 and 23.5 bars come from the left, crossing behind the silhouette.

### B10. Other word entries
Card (16.87-17.33): CUSTOMER and DOOR reveal by letters left to right, 1 letter every 2f, each letter opening horizontally (scaleX 0.2 to 1 in 2f, est.). DOOR 18.63-18.77, 5f. Small white words type on letter by letter, 2f per letter (isn't, gonna), no fade.
They're block (19.5-20.7): B1 reveal, letters at 25% opacity first, tinted.
Caption (27.8+): hard swap on the spoken word, no fade. Hold 3 to 9f. Only blur when the footage is whipped.

### B11. Group exits
| Exit | Frames | Values |
|---|---|---|
| Zoom-through (14.73-15.0) | 8 | Scale 1 to about 1.5, ease-in, motion blur 0 to 15, centre 50, 45. Lands on the next framing, which is also the tighter shot |
| Whip (8.57-8.73; 13.47-13.63; 31.87-31.93) | 3 to 5 | Directional blur 30 to 60, darkened to Y -40%, next plate lands while blur decays |
| Blur-dip (1.60-1.77) | 2 + 3 black | Footage and text blur to 20 px, then black |
| Red wipe (3.57-3.97) | 12 | Soft-edged red #C4000A blob from bottom-left, sweeps up and right, tail curls around subject, edge blur 25 px |
| Flash-dip with text glow (20.33-20.47; 27.67-27.80) | 5 | Footage to 45% luma with text white-hot + glow 2f, 1f bloom (Y 113, soft white from torso), 1f blurred plate, 2f dark |

### B12. Filmstrip panels
Three items side by side move left as one strip: speaker 1 | white keyline | b-roll 45%W | white keyline | speaker 2. Keyline width 1%W, white #FFF; a square corner shows at top (13.33). Measured left keyline: 62.6 at 10.26, 55.5 at 10.53, 50.5 at 10.80, 46.6 at 11.06, 42.5 at 11.26. Second phase: right keyline 31.2 at 11.8 decays to 3.2 at 13.4.
Phase 1: x = 100 at 9.94 to 62.6 at 10.26 (fast), then about -18%W/s. Phase 2: x(t) = 3 + 28.2 exp(-(t - 11.8) / 0.42). Between them a whip 11.46 to 11.73. Speaker 2 is pre-attached with its text already animating, so and/it/all appear while still at 90%W.
Solution panel (29.13-31.9): panel opens from the left, right edge measured 21.6 at 29.30, 37 at 29.50, 45.8 at 29.75, 50.2 at 30.0, 52.3 at 30.25, 53.3 at 31.75. Model: x(t) = 53.3 (1 - exp(-(t - 29.13) / 0.33)). Keyline: red bar 1.5%W with a black gap. Left bar creeps 2.5 to 0 by 31.4. Speaker head is pushed from x 53 to 70 (about 0.38 of panel travel), caption moves with her. b-roll cuts every 15 to 22f.

## C. Textures and surfaces

Colours marked #RRGGBB in this section were sampled from frames unless noted; shadow, glow and bevel values are est.
Connector white (Outfit): fill #F4F4F4 to #FFFFFF. Soft shadow offset (+4,+4) px, blur 8 px, black 50%. Some letters show a top-lit bevel: grey #C8C8C8 on the lower half of strokes. Build: Bevel Alpha 1 px, angle 315, plus drop shadow.
7.2-8.6 words have amber neon: white core, glow radius 12 px, #FFD08A at 70%. Text-on-dip gets the same glow at 3x.
Red accent: #A21312 to #C01112 flat, tight black shadow offset (+6,+7), blur 3 px, 85%. Reads as a raised sticker.
Tiles (and/it/all/feels): rect radius 18% of height, fill #8D2030 est. with lighter 1 px top edge, shadow (+3,+4) blur 6 at 60%. Text cream #F2E3D0.
Pills: fill #F6AC73 at top to #FAA96A mid, slightly darker at edges, 2 px lighter top bevel, outer warm glow radius 20 px #FF7A1A at 50%. Text #5A1A0A heavy with a darker 1 px inner shadow. Build: rounded rect, Bevel & Emboss 3 px, Outer Glow.
LED screen (4.0-6.0): dot pitch 8 px at 1440 wide (measured by autocorrelation), dot about 5 to 6 px square, gap 2 to 3 px. Everything inside (bg, text, phone) is sampled by this grid. Colour dots on dark #1A0000, text dots almost #FFF. Screen fill red #9E1B1B with diagonal lighter band, soft edges 12 px, rounded corner 6%W, slight red glow to the black. Build: Mosaic at 8 px then multiply by a tiled dot mask; CC Ball Action-style grid works too.
EXIST: flat. Red #C01112 on peach #F9B06E. No grain, no shadow, hard edge.
ONLINE (the signature):
- Fill: red #742F31 to #8E3433 multiplied with horizontal fractal bands (band height 10 to 15%H, about 25% darker), and a gloss top. Inside the fill, the bands read like brushed metal. On white flash the fill shows #801418 darker.
- 3D extrude: 18 to 22 px at 1440w, side walls emissive white during the hold (solid #F8FCFA), not a stroke: it shows on the left only at 16.0, then thins and moves right at 16.3. On the white frame (16.43) the walls are black, offset right.
- Halo: 2 layers. Tight bloom 15 px, wide bloom 120 px warm #FFE7B8 while hot; during the hold a neutral 30 px grey-white at 25%.
- Letters are built with an emissive rim plus animated opacity. Likely Element 3D or Saber on a shear layer; to fake: stacked offset copies (20 at 1 px each), top fill textured, walls white, then Glow, and 2 alternating rim masks.
Chrome-bevel condensed (SERIOUS S, A, WE WILL, YOU, THE, BARSOL): white #FBF9F8 with a soft diagonal grey band #A9A9A9 across the upper-middle at about -20 deg, band softness 80 px, 1 to 2 px dark edge line (reads as a tiny inner bevel or Stroke Inside black 60%). No hard extrude. Build: gradient overlay with 3 stops (white, grey, white), then 1 px inner dark stroke. Bloom varies per word (B6).
Red condensed (MESSAGE, SHOW, DIFFERENCE, MEDIA): #A12523 to #7C0E0C. Same noise-band multiply as ONLINE, plus a short black extrude to the right and down, 6 to 10 px, and a lit left edge in peach-red 2 px (bevel lit from left). DIFFERENCE: 25% darker, more band contrast. Sits into the wall via Multiply-like opacity.
BARSOL wave: same chrome as above, Wave Warp vertical plus a Y-stretch. Chrome band stretches with it.
CUSTOMER/DOOR: red #C8202A with a white/grey metallic edge on the right of letters 2 to 3 px (thin white-hot stroke at right, like a bevel).
Script: pure black #0A0A0A, no effect, hard edge. IMPRESSION/JUDGE: red #870A01, flat, thin stencil hairlines. Silhouette and red/black UI stay vector-clean.
Grain and chromatic aberration: no text has CA; light CA and softness on the whole frame in dips. The footage is sharpened and shows mild compression.

## D. Mapping and layering

Layer stack, bottom to top: plate (or blackout) / text / subject cut-out / captions on chest. Arc text, hero words and the They're block go behind the matte. Chest captions, tiles and pills go in front. Coverage figures below are grid reads (est. +-3%).
- Halo arcs: centre at head centre, 10 to 13% above the nose. They touch hair at the top and pass in front of shoulders on the right (service, maybe).
- Heroes: subject covers the middle 30 to 44% of the word width: ONLINE 33 to 72 (N, L, I); SERIOUS 36 to 65 (R, I, O); A MESSAGE 30 to 62 (E, S, S); BARSOL 28 to 62 (S, O, L, M). First and last letters are always visible, so the word is guessed. They're: head hides the T entirely.
- Face is never overlapped by text. The closest pass is hair and the temple. Tiles/pills sit in front only at chin and below.
- Colour blocks and shapes stop at the matte edge, never bleed. Matte is clean AI roto with 2 to 4 px hair halo.
- Empty space: heroes use about 50% of frame in letters; caption scenes leave 90%+ clear. Arc scenes 75%.

Composition 1 (32.8 s, 4:3): A cap 17 to 77 %H, x 8.1 to 17.4. MESSAGE x 20.5 to 88, same y. Head x 34 to 62, hair top y 8%, chin y 62%, shoulders y 64+. Head in front.
Composition 2 (13.2 s): and/it/all/feels tiles at (26,20)/(30,32)/(33.5,41)/(39,54); premium (40,76, w 32, rot +3); in (61,79); person (75,69, w 32, rot +4); face centre (55,35) untouched; hands in front of premium.
Composition 3 (14.2 s): but at (26.5,49) rot -90, falls at (42.4,19.4), then average on the right arc (70,45), three pieces forming a C-frame around the head.

## E. Background and cinematography per shot type

| Shot | Set and light | Depth, framing, grade | Move | How changed |
|---|---|---|---|---|
| Hook wide (0-3.9) | Orange velvet chair, dark maroon wall, chevron poster top-right, 2 warm pendant globes top-left, blue gel shaft from upper left, soft warm key from camera-right | Very shallow, low angle, face 41%H, mid red, blue only in shaft. Y about 50/255 | Slow orbit, background slides left, digital zoom out 0.65 at 3.2 | Blur dip to black, then a tighter crop |
| Halo MCU (8.7-14.97, 25.7-29, 33.2+) | Wall panels: navy, maroon, beige column, red with soft diagonal light rake from upper right. Red #510400 lit, #160001 dark | Eye-level, HH 31 to 40%, f/1.8 look | Static or micro-drift. Stepped digital crops | Whip or zoom-through |
| Red room CU (24.5, 31.9-33) | Same with green-gold side panels | HH 45 to 53%, closest | Static | Hard cut |
| Pendant (19.3-21) | Pendant lamps top-left, red wall, dark green side | Low angle | Micro drift | Flash-dip at 20.4 |
| Blackout (15.67-16.4) | Plate removed behind matte, near black #131313, hair and skin remain | - | Static | Plate dropped to black |
| Card (16.5-19.2) | Black room with faint vertical panel shadows; rounded card (10.2 to 90 x, 10 to 89.6 y), drop shadow (+8,+10) blur 24 | Night shop, tungsten, reflective street, taxi crossing | Card zoom 100 to 108% in steps, jumps at 18.43 with radial blur 2f | White wall with window-light shadows 16.47 to 16.53; then red-negative and white-negative 1f each |
| Silhouette (21.27-24.47) | Off-white #F4F4F2, subtle grey ambient shadow behind red swoosh vectors. Swoosh stroke 1.3%W with drop shadow, growing from corners over 1 s | Stills, profile pose, x-ray overlay from 23.0 | None; frame flicker | Luma-flip frames (below) |
| End (35.9-40.6) | Pure black, orb 3%W | - | Orb path | Fade |

Luma-flip vocabulary (each 1 to 3f): dark red rim (21.13), black-on-white to white-on-black (21.33-21.40), black outline frame (22.63, 24.27), red glow on the accent word only (22.73), cyan-inverted (22.77, 24.43), grey x-ray with red (22.8-22.87), pink bg (22.9-22.93). Red negative (16.57) then white negative (16.60) at card entry.
Grade: red-weighted, crushed shadows, skin kept natural, highlights bloomed. Cut-to-cut digital zoom steps change HH: 41, 25, 43, 39, 41, 27, 46, 32, 45, 31, 40, 36, 53, 38. Rule: never two adjacent shots with the same HH.

## F. Replication rules

1. Render at 24 fps cadence and animate letters on the 24 grid; on twos for bars and glitch.
2. Put arc words on a circle with radius 0.7 to 0.8 HH, centred on the head centre. Never set them straight on a talking-head shot.
3. Use 3 to 5 named slots at clock -79, -17, +45, +100, +125. New words overlap old by 2 to 3f.
4. Reveal accent words by letter: 4f per letter, 1.5f stagger, opacity 15 to 100, blur 8 to 0, no translation.
5. Accent word = ExtraBold, red #C01112, 1.7x connector size, shadow (+6,+7) blur 3 at 85%.
6. Hero word: cap 1.2 to 1.5 HH, hard cut on, rise 3.7%H to 0 in 3f, bloom radius 60 to 12 px in 4f, float +-1%H.
7. Hero word cycles every 3 to 5f within a phrase; the phrase itself lasts 10 to 14f.
8. Place heroes behind the matte so the subject covers the middle 30 to 44% of word width, first and last letters visible.
9. Alternate chrome-white (SERIOUS start, A, WE WILL, YOU, THE) with noise-banded dark red (MESSAGE, SHOW, DIFFERENCE).
10. Chrome = white with a 3-stop diagonal grey band -20 deg, 1 px inner dark stroke. Red = base #A12523, fractal band multiply, 6 to 10 px black extrude down-right.
11. ONLINE treatment: blackout plate 2f, strike letters 1f apart, each white-hot 2f, peach 1f, red. Rim emissive 20 px left, then thinning over 12f; flash solid white 1f, invert to white bg 1f.
12. Pill pop: scale 0.06, 0.44, 0.72, 0.96, 1 over 5f with directional blur 16 px, then shrink to 0.82 over 11f.
13. Liquid stretch once only for the brand: pin baseline, top up 2.3x over 11f, sine A 1.8%W, lambda 40.8%H.
14. Transition menu: blur-dip, whip, zoom-through, red wipe, flash-dip; avoid the same one twice in a row.
15. Flash-dip: 45% luma with text white-hot 2f, bloom 1f at +100% luma, blurred plate 1f, dark 2f.
16. Filmstrip panel: b-roll 45%W, white keyline 1%W, strip eases with x(t) = x_end + A exp(-t / 0.42). Speaker 2 pre-attached so its text is already animating when it enters.
17. Bar reveal: full-width to frame edge on f0, stub on f2, on twos, 9f total, in the word colour.
18. Keep captions (x-height 3.4%H, y 71 to 75%) as the quiet mode, hard-swap per word, on chest, in front of matte.
19. Step digital crop every shot so HH changes by at least 5 points, zooms carried by the transition.
20. EXIST-style punch once: black card with tiny cream word, hard cut to a flat 2-colour card, type 81 x 81% of frame, 14f still, no easing, no effect.
