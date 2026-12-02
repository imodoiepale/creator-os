# Ref 3 (ref3-DcW33C-zyaN): text motion, surface, mapping, background

Source: 1080x1920, 30 fps, 970 frames (32.33 s). Studied from frame-numbered tiles at 1-4 frame steps and full-res crops. Frame numbers `fN` = time x 30. All positions are 1080x1920 px or % of frame.

**What is actually measured.** Only these came from pixels: (a) extents given as x/y pixel ranges or bbox (WRONG, ALLOWS, MARKETING, DEAL f515, RECRUITS, VENUES, ROOM, win, BONUS plate), thresholded on colour, so glow or matching pixels can inflate them by 2-20 px; (b) the circle fits, from letter positions on full-res crops; (c) these sampled colours: WIN red/white, WRONG red/cream/bg, win #7E1A17, ROOM #770F0B, RECAP avg #220904, EVENT #E1E1DE, DEAL #800C05, beige #988B7E, white #F1EEED, ALLOWS #7E1815 and pale #6A5C5F, MARKETING #800C09 / #E22322 / #740B0C, NOT and tag #600806-#620806, black #0E0E0E.
**Everything else is est.** even where not labelled: read by eye from tiles at about +/-2% of frame, including all blur radii, shadow offsets, tracking values, font matches, coverage and empty-area percentages and every other hex. Reel is compressed, so texture pitches are approximate. Full-res crops may be one frame later than their label; tiles and bbox runs are frame-accurate.

Corrections to the general breakdown: hero red is much darker than #C8161E (measured fills #7E1815 to #8F1E1A; only the MARKETING flash reaches #E22322). The WIN surface is a woven/knit fabric, not paper. The WRONG fill is dyed newsprint with printed lines, not knit. DEAL also stretches vertically, unlisted before. WIN is not "text on a card": the white card is the letters themselves.

---

## A. Text event table

Voice: H hero, C connector, A accent, O other. Tracking: 0 = font default. Cap = cap height % of frame height. W = width % of frame width. Centre = (x%, y%).

| # | Frames (time) | Words | Voice | Font look (closest free) | Case | Track | Cap % | W % | Centre | Rot | Path |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | f4-85 (0.13-2.83) | You / thought / the | A | Formal high-contrast script (Playball, or Petit Formal Script, est.) | Sentence | 0 | You 4.2; thought 1.8; the 0.9 | 14 | (26, 29) | -3 | none, stacked left of head |
| 2 | f20-85 | WIN | H | Ultra-condensed heavy grotesque with round n shoulder (Anton scaleY about 1.8) | Caps | tight, bars 125 px, gaps 23 px | 55 (135-1190) | 80 (110-970) | (50, 34) | -12 to 0 | none |
| 3 | f43-85 | was / filling / the Room | A | as #1 | Sentence | 0 | was 2.1; filling 3.1; Room 3.4 | 24 | (67, 31) | -3 | none, stacked right of head |
| 4 | f174-193 (5.8-6.43) | WRONG | H | Ultra-condensed grotesque, rough cut (Anton, scaleY 2.0) | Caps | tight | 39.5 (y 170-928) | 91 (x 22-1006) | (47.6, 28.6) | 0 | none |
| 5 | f195-288 | The | C | Geometric sans bold (Poppins Bold) | Sentence | 0 | 3.0 | 8 | (28, 32) | -72 | arc 1 |
| 6 | f203-288 | win | H (small) | Geometric heavy (Poppins Black) | lower | 0 | x-ht 7.5 | 34 (330-702) | (48, 24) | arc | arc 1 |
| 7 | f217-288 | is | C | Poppins SemiBold | lower | 0 | 2.0 | 5 | (69, 29.5) | +54 | arc 1 |
| 8 | f226/232-288 | what / the | C | Poppins Medium (what larger) | lower | 0 | what 2.7; the 1.5 | 25 | (41, 52) | 0 | none |
| 9 | f238-288 | ROOM | H | Brush/script caps (Yellowtail or Kaushan Script, est.) | Caps | 0 | 11 (1038-1248) | 49 (298-826) | (52, 59.5) | -4 | none |
| 10 | f244/252/258-288 | does / for / you | C | Poppins SemiBold; you is dark red, small | lower | 0 | 2.2 / 3.0 / 1.8 | 8 each | (74, 52) / (80, 59) / (72, 65) | +60 / +90 / +180 | arc 2 tail |
| 11 | f265-288 | AFTER | A | Italic brush caps (Kaushan Script, est.) | Caps | +60 | 6.5 (1215-1340) | 44 (230-705) | (43, 66.5) | -4 | none |
| 12 | f290-366 | The | C | Poppins Regular | Sentence | 0 | 2.2 | 9 | (9, 29) | -2 | none |
| 13 | f294-366 | RECAP | H | Ultra-condensed heavy (Anton scaleY 2.2, tight) | Caps | tight | 13.7 visible, about 21 before card mask (est.) | 50 (265-810) | (49, 24) | 0 | none |
| 14 | f314/327/323-366 | is / sells / what | C / A / C | is, what: light sans italic (Montserrat Light Italic); sells: red script | lower | 0 | 2.0 / 2.2 / 2.3 | 14 | (81, 28.5) | -3 | none |
| 15 | f338/342-366 | the next | C | Poppins Medium Italic | lower | 0 | 2.3 | 22 | (73, 37.5) | -6 | none |
| 16 | f339-366 | EVENT | A | Heavy italic sans (Poppins ExtraBold Italic) | Caps | 0 | 3.6 | 31 (660-1000) | (77, 40) | -10 | none |
| 17 | f367-389 | It | C | Poppins Medium | Sentence | 0 | 2.4 | 4 | (15, 31.5) | -40 | start of arc 3 |
| 18 | f374-389 | RECRUITS | H (mid) | Geometric black (Poppins Black) | Caps | 0 | 3.4 | 48 (352-866) | (56, 32) | -50 to -5 along word | arc 3 |
| 19 | f392-419 | SPON / SORS | H | Geometric bold rendered as LED dots (Poppins Bold) | Caps | 0 | 9 per line | 68 (150-880) | (47, 58) | P tilted -25 | panel 2 lines |
| 20 | f424-476 | It | C | Humanist/geometric sans (Hanken Grotesk SemiBold) | Sentence | 0 | 5.7 | 9 | (19, 14) | -2 | line path |
| 21 | f430-476 | convinces | C | Poppins SemiBold | lower | 0 | 2.3 | 47 (x 90-590) | (32, 25) | -3 | line path |
| 22 | f450-476 | VENUES | H (mid) | Geometric black (Poppins Black) | Caps | 0 | 5.0 | 33 (402-758) | (54, 31) | -3 | line path |
| 23 | f479-527 | to give you | C, you heavier | Poppins SemiBold | lower | +40 | to 2.2; give 2.8; you 3.8 | 35 | (42, 9) | -40 / -2 / +40 | arc 4 |
| 24 | f499-527 | a better | C | Poppins Medium | lower | 0 | 1.6 | 20 | (50, 12) | 0 | none |
| 25 | f504-527 | DEAL | H | Ultra-condensed heavy with round D and A (Anton scaleY 2.2) | Caps | tight | 28 (160-698) at f515 | 54 (452-1038) | (69, 22.5) | 0 | none |
| 26 | f531-593 | The | C on tag | Poppins Medium | Sentence | 0 | 2.2 | 9 | (50, 13.7) | 0 | column |
| 27 | f538-593 | RECAP | H on plate | Poppins Black | Caps | 0 | 2.4 | 27 plate | (71, 22) | -8 | column |
| 28 | f552 / 558 / 568 | is / not / a | C on tags | Poppins Medium; a is wide | lower | 0 | 2.2 | 6-13 | (72, 31.5) / (71, 41) / (58, 49) | -5 / +12 / 0 | column |
| 29 | f573-593 | BONUS | H on plate | Poppins Black | Caps | 0 | 4.2 | 53 (176-746) plate | (44, 57.5) | +5 | column end |
| 30 | f598-633 | It's | C | Poppins Medium | Sentence | 0 | 3.2 | 15 (345-497) | (39, 20.5) | -1 | none |
| 31 | f600-633 | NOT | A | Poppins Black | Caps | 0 | 3.9 | 23 (530-780) | (61, 20) | -1 | none |
| 32 | f610 / 624-633 | if / budget | C | Poppins Medium | lower | 0 | 2.6 | 5 / 22 | (19, 30) / (28, 34) | 0 | none |
| 33 | f614-633 | EXTRA | A | Poppins Black Italic | Caps | 0 | 6.3 | 45 est. | (27, 35) | 0 | none |
| 34 | f634-658 | ALLOWS | H | Ultra-condensed grotesque with round O, S (Anton scaleY 2.4) | Caps | tight | 45 (132-998) | 73 (136-922) | (49, 29) | 0 | none |
| 35 | f660 / 667 / 678-707 | It / is / the, later It is the | C | Poppins Medium | Sentence | +20 | 2.2 | 3-30 | (50, 21) for the final line | 0 | none |
| 36 | f685-706 | MARKETING | H | Ultra-condensed italic, geometric (Big Shoulders Display Black Italic, skew 11 deg) | Caps | tight | 17.7 (428-768) | 65 (184-890) | (49.6, 31) | 0 skew +11 | none |
| 37 | f708-732 | Everything | C | Poppins SemiBold | Sentence | settles from about +350 to +100 | 3.0 | 44 | (41, 24) | -70 to +18 | circle |
| 38 | f719-732 | else | C, heavier | Poppins Bold | lower | +120 | 4.5 | 22 | (64, 27) | +18 to +85 | circle 2 |
| 39 | f733-763 | was / just | C | Poppins Medium, just is lowered | lower | 0 | 2.4 | 25 | (34, 66) / (53, 66.5) | -3 / -8 | none |
| 40 | f747-763 | production | H (mid) | Geometric black italic (Poppins Black Italic) | lower | 0 | x-ht 3.2 | 66 est. | (50, 72) | -3 | none |
| 41 | f767-790 | Next | C | Montserrat Medium, outlined | Sentence | 0 | 3.0 | 17 | (26, 45) | +60 | arc 5 |
| 42 | f770-790 | EVENT | A | Montserrat ExtraBold | Caps | +60 | 4.8 | 30 (505-824) | (61, 52) | +18 to -17 | arc 5 |
| 43 | f794-850 | we're / in / the / room / Dm us | C | Poppins Medium | lower | 0 | 1.8 | 8-16 | (50, 49) | 0 | none |
| 44 | f847-870 | to date | C emph | Poppins Bold | lower | 0 | 2.0 | 19 | (50, 52) | 0 | none |

Arc circles (centre, radius):

| Path | Centre | Radius | Span (0 = top, clockwise +) | Notes |
|---|---|---|---|---|
| arc 1 "The win is" | (539, 713) = (50%, 37%) | 254 (23.5% W) | -67 (The) to +54 (is) | Centre sits on face centre |
| arc 2 "does for you" | spiral, not a circle | r grows 388 to 534 | passes (795,1005) (860,1140) (775,1245) | Continues arc 1 down the right side |
| arc 3 "It RECRUITS" | rising bezier | none | (165,600) to (866,474) | Tangent -50 to -5 deg |
| arc 4 "to give you" | head-hugging, est. | about 300 | -40 to +40 | Over the head in profile |
| arc 5 "Next EVENT" | (640, 640) = (59%, 33%) | 378 (35% W) | 249 down to 151 | Smile shape under the chin, text reads along bottom of circle |
| circle "Everything" | (561, 711) = (52%, 37%) | 345 (32% W) | -70 to +18 | Measured from letters |
| circle 2 "else" | about (520, 700) est. | about 270 | +18 to +85 | Inner, smaller, bolder |

---

## B. Motion frame by frame (30 fps)

### B1. Shot-start digital settle (read at f0-12; other whip landings look similar but were not measured)
| f | scale | blur px | notes |
|---|---|---|---|
| 0 | 1.20 | 18 (radial) | head high |
| 2 | 1.10 | 10 | |
| 4 | 1.05 | 4 | |
| 8 | 1.01 | 0 | |
| 12+ | 1.00 | 0 | locked. Easing expo-out |

### B2. WIN: cursor-dragged card, then colour flood
Layers (back to front): set plate, WIN letters, script words, subject matte. Handles and cursor sit on top of everything.

| f | Card width px | Rot | Centre | Blur | Notes |
|---|---|---|---|---|---|
| 20 | 135 | -12 | (148, 731) | 2 | First visible frame; a tiny card, not seen arriving from off-screen. A cursor speck is near it |
| 26 | 113 | 0 | (288, 728) | 1 | Rest position, 1-2 frames of wobble |
| 30 | 120 | 0 | (300, 728) | 0 | Slow creep, script words beside it |
| 36 | 171 | -3 | (310, 720) | 0 | Scaling begins |
| 38 | 175 | +3 | (340, 695) | 3 | |
| 39 | 209 | +4 | (330, 670) | 6 | |
| 40 | 528 | +3 | (461, 640) | 12 | Jump, radial blur, this is the snap |
| 42 | 600 | +2.5 | (511, 630) | 4 | |
| 44 | 725 | +1.8 | (525, 690) | 2 | handles visible |
| 46 | 730 | +1 | (533, 700) | 0 | |
| 50 | 802 | +0.5 | (540, 690) | 0 | |
| 56 | 854 | 0 | (545, 670) | 0 | |
| 70 | 891 | 0 | (537, 661) | 0 | measured handles (92,123)-(983,1200) |
| 85 | 926 | 0 | (537, 655) est. | 0 | Hold is NOT still: +0.27%/frame linear drift to the cut |

Colour flood (white version to red version), f48-58, mask rises from bottom, wavy leading edge:

| f | Edge y px | Wave amp px | Feather px |
|---|---|---|---|
| 48 | 840 | 35 | 40 |
| 50 | 700 | 40 | 40 |
| 52 | 620 | 40 | 40 |
| 54 | 450 | 45 | 40 |
| 56 | 330 | 45 | 35 |
| 58 | 135 (done) | 0 | 0 |

White WIN #EBE8E9 replaced by red WIN #820D04. Red version is also darker at the gaps. Wave period about 1.3 x letter width, slow horizontal phase drift (est.).

Script words: from f4 they already sit on the wall at (336, 637) as dark red multiply at low opacity, resolving by f14 and sharpening. Then they move outward with the card: (336,637) f20, (317,592) f44, (283,548) f70, that is, a +25% scale about the head centre while the card scales 7x, so the card zooms past the words. On white they are near-black, on red they invert to white with a soft shadow. Room reveal is 1 letter per 2 frames: R f62, o f64, o f66, m f68. Colour: white, each word has one letter tinted rose #C58A8A, static.

Fake editor UI (f42-85): 1 px white rect, 4 corner handles 14x14 #D01818, cursor arrow 30 px with soft dark shadow, top-right.

### B3. WRONG: torn-paper blob reveal (the money shot)
Preceded by light flash:

| f | What is on screen |
|---|---|
| 168 | Close-up, normal |
| 169 | Same frame, exposure down 3 stops (near black) |
| 170-171 | Blooms to overexposed, lamp 3x bigger, white fringe on subject |
| 172 | Close-up, zoom blur 25 px |
| 173 | Cut to wide, background black, lamp white-out bloom radius 120 px, frame blur 8 px |
| 174 | Sharp, blob visible |

Two-mask reveal. Word layer = white paper letters, red newsprint letters on top. Mask A (outer torn blob) reveals both; Mask B (inner red blob) reveals the red layer. Both have ragged edges.

Extent columns are measured bright-pixel extents (white or red). The top y and x are real; bottoms below y 700 were not measured.

| f | x extent | top y | Mask B state (visual) | Word scale (from counter spacing) |
|---|---|---|---|---|
| 174 | 90-872 (blob bottom y 632) | 126 | Inner red blob about 60% of A, centred on head | 1.15 est. |
| 175-176 | 0-982 at f176, frames look identical | 92 | Red through centre 3 letters | 1.13 (f175) |
| 178 | 4-1028 | 124 | Red through W-R-O-N, G still white | 1.06 est. |
| 179 | | | Red through part of G | 1.05 |
| 180 | 18-1034 | 144 | G red except sliver | 1.03 |
| 182 | 26-1028 | 152 | Done, white only at torn edges | 1.016 |
| 184 | 32-1020 | 164 | | 1.003 |
| 186 | 32-1018 | 170 | Word bottom y 928 | 1.00 |
| 188 | 22-1006 | 174 | Starts moving left | 1.00 |
| 190 | 2-978 | 178 | Left about 30 px, slight h-blur | |
| 192 | 0-948 | 180 | Left about 60 px | |
| 193 | Whip, heavy h-blur | | | |
| 194 | Next shot already in, heavy blur | | | |

Mask timing: opens in about 6 frames (f174-180). f175-176 is a held pair, otherwise it changes every frame. No overshoot. Scale settles from 1.13 to 1.00 over 11 frames, a fast exponential drop, and the word also slides down about 90 px (top 78 at f175 to 170 at f186, 174 at f188 then 180). The word then starts its exit at f188 with no true static hold. Subject (with cup) stays in front the whole time, matte edge clean.

### B4. Arc word entry (The / win / is / what / does / for)
Measured on "win", the only one tracked per frame (thresholded red, so the left edge can be affected by the red-tinted photo card behind it):

| f | x0 | x1 | width | top y |
|---|---|---|---|---|
| 203 | 300 | 650 | 350 | 446 |
| 204 | 324 | 670 | 346 | 440 |
| 205 | 344 | 690 | 346 | 436 |
| 206 | 344 | 690 | 346 | 436 |
| 207 | 340 | 710 | 370 | 434 |
| 208 | 338 | 714 | 376 | 432 |
| 210 | 334 | 718 | 384 | 430 |
| 212 | 332 | 714 | 382 | 428 |

Motion: slides clockwise along the arc about +68 px x and -16 px y in 7 frames, then still by f210. Width rises from 350 to about 382 with no overshoot, and the 205-206 values are equal, so the move has a small stutter. No fade: it is at 100% on frame 1, with slight directional blur on the first two frames. "win" is the only word verified. Smaller words enter the same way as far as tiles show.

"The" first frames (eyeballed): f197 centre (423,697) rot -80, f199 (398,665) rot -68, f201 (391,653) rot -60, then settles and creeps to about rot -72 by f262. Shadow: hard dark offset (+8,+8) blur 4, 45% on beige.

Words after the first arrive at 8-14 frame gaps following speech.

Photo card pop (same shot):
| f rel | What |
|---|---|
| 0 | Pure white rounded rect, same size as card, shadow on |
| 1 | Photo in, sharp, no scale |
| 2 | Occasional white repeat of the same card (seen at f204 for the f202 card) |
| Hold | Inner photo swaps roughly every 12-16 frames (not resolved exactly, 4-frame sampling) |

White-frame card arrivals seen: f202, f207, f209, f214, f217, f219, f222. So intervals are 2-7 frames during the build. Cards added after f222 were only seen at 4-frame sampling, about 8 cards total by f232-f250 est. Photos inside cards change at around f230, f242, f250, f262, f270 (not synced to card arrivals).

### B5. Letter-by-letter pale reveal (ROOM, VENUES, ALLOWS, convinces)
Each letter: first frame at 35% opacity (pink tint on red words), full on frame +2. Word grows L to R.

| Word | Frames per letter | Notes |
|---|---|---|
| convinces | 3 | f430 c, 433 o, 436 n, 439 v, 442 i, 445 n, 448 c, 451 e, 454 s |
| VENUES | 3-4 | V f450; E pale f453, full f454; N pale f455, full f457; U pale f458, full f460; E pale f462, full f463; S pale f464, full f467 |
| ROOM | about 2 | R f238 (at 30%, slightly blurred), O f239 (pale), O f240 (pale), M f243 (pale), all full by f245 |
| ALLOWS | about 1 bar per frame | A f634, more bars each frame, S in by f640, then pale #6A5C5F fades to red by f645. Colour fade 5 frames. Reveal is L to R across the whole word |
| AFTER | whole word | f265 in, full height, heavy directional blur 12 px, sharp by f268 |

### B6. Stripe wipe (EVENT, f339-353)
Word on a card with a venetian blind leading edge: left to right, about 5-6 horizontal slats with stepped offsets at the edge. Visible progress: a slatted fragment at f339, "EN" through f345-348, "VEN" by f350, full word by about f353. Then EVENT holds. Exit: f359 whip up with v-blur, f363 mostly gone.

Selective photo colour in the same card: each new photo arrives saturated cyan-blue duotone and in 5-6 frames drops to B&W, keeping cyan only on light sources (f303 cyan, f308 B&W with cyan lamp). Swaps at f303, f320, f338, f345.

### B7. Stretch-melt (DEAL, f514-527)
Top edge pinned at y about 146. Each letter's bottom extends individually, D first and longest. Bottom y px, est. from tiles (the D column is the most reliable; E, A, L are rough):

| f | D | E | A | L |
|---|---|---|---|---|
| 514-516 | 790 | 790 | 790 | 790 |
| 517 | 860 | 790 | 790 | 790 |
| 518 | 1010 | 820 | 790 | 790 |
| 519 | 1200 | 900 | 800 | 790 |
| 520 | 1450 | 1000 | 820 | 790 |
| 522 | 1500 | 1200 | 900 | 830 |
| 524 | 1820 | 1300 | 1000 | 880 |
| 526 | 1820 | 1400 | 1020 | 900 |

So D stretches about 2.6x, starts first, and the others follow about 1 frame apart (E f518, A f519, L f522 approx). Scale stems via scaleY with origin top, so the letterform is preserved at the top and elongated at the bottom. Entry before that: f504 D pale (20%) at right edge, f505-506 DEA pale, f507-508 opacity 100%; the whole DEAL is on a layer that drifts left with the camera push (-60 px f513-517).

Companion: blurred gray duplicate (see C) and a straight diagonal red line that slides in from lower right at f515-517.

### B8. Tag and plate pop (The, RECAP, is, not, a, BONUS)
| f rel | scale | notes |
|---|---|---|
| 0 | 0.3 | tiny, sharp, positioned final (a: f568) |
| 1 | 1.0 | full size |
| 2-3 | 1.0 | settle |

The small-tag row was seen on "a" (f568 tiny, f569 full) and "is" (f552 small, f554 full); not measured per frame.

BONUS plate, measured white plate width px (top is clipped by ROI at y 960, so only width is reliable):

| f | 573 | 574 | 575-576 | 577 | 578 | 579 | 580 | 585 |
|---|---|---|---|---|---|---|---|---|
| Width | 358 | 652 | 712 | 734 | 714 | 678 | 636 | 570 |
| Scale vs final | 0.63 | 1.14 | 1.25 | 1.29 | 1.25 | 1.19 | 1.12 | 1.00 |

So BONUS is a real overshoot pop, 1.29 peak then a slow 8-frame settle. At f573 it is squashed and blurred, looking mirrored, consistent with a 3D flip about Y. RECAP plate: slides in from right edge f538-540 clipped by frame, then settles left about 60 px over 10 frames (est.).

All tags track the shot: as the handheld camera drifts, the column moves with it (about +15 px x over f560-582), so words feel attached to the set.

### B9. LED panel (SPONSORS, f392-419)
| f | Panel | Text |
|---|---|---|
| 392 | Blur 12, top of frame | Heavy blur, vertically doubled |
| 393 | Blur 6, y up 80 | Letters readable; S letters dark red |
| 394 | Blur 3 | Sharp by 395 |
| 394-404 | Panel top moves down about 178 px total, ease-out | Text drops about 451 px total to the panel's lower half, faster than the panel |
| 404-417 | Only about +15 px more | Text about +39 px more; P of SPON snaps to about -25 at f404 and stays |
| 418 | Invert: bg white with dot grid, wires dark | Panel unchanged, text unchanged |
| 419 | Bg black, wires glowing white, bloom 15 | |
| 420-421 | Panel overexposed: white, blur 20 | |
| 422-423 | White subject silhouette with bloom 30 | Red letters of next word start |
| 424 | Inverse: white bg, black silhouette | "It" dark and pink It letters |
| 425-426 | Same shot, gray bg #6A6A6A | |
| 427 | White bg, subject in full colour | |

Panel has barrel distortion, about 4% (est.).

### B10. Neon flash (is, the, MARKETING)
| f | opacity | glow radius | brightness |
|---|---|---|---|
| 667 "is" | 100 | 35 px white bloom, 1 frame | 1.4x |
| 668+ | 100 | 0 | 1.0 |

MARKETING: f685-686 fill #E22322, halo radius about 80 px (#740B0C near letters), plus a lit red room haze. f687 fill #800C09, halo about 30 px. The drop is one frame, no fade. Measured width: 686 at f687, 690 at f688, 698 at f689, 706 at f690, so the word is growing about 1% per frame right after the flash (tracking later than f690 not measured). f705-706 exit: white bloom on subject, red bars lifted to pink, large halo; f707 dip to black with a faint ghost of the text.

Connector line re-forms in sync with the MARKETING entry: "is" flashes alone at f687, "It" and "the" flash at f688, plain "It is" at f689, "It is the" at f690. Each word takes one glowing frame.

### B11. Arc-word slide (Everything, all values est., only the final span is fitted)
| f | Arc span deg | Tracking | Opacity |
|---|---|---|---|
| 708 | -95 to +40 | +350 | 100 |
| 711 | -80 to +28 | +200 | |
| 714 | -74 to +22 | +130 | |
| 718+ | -70 to +18 | +100 | |

"else" enters at f719 with 3 px blur, ends 25 px further clockwise and sharp by f728 (focus pull 9 frames).

### B12. CTA word swap
Plain cut replacement, no animation, same anchor (540, 945). Timings: we're f794-801, in f802-807, the f808-813, room f814-828, Dm f829-834, Dm us f835-846, to date added f847. Exit: dim with the scene f850-870.

### B13. Exit flicker before a white-card transition (f282-289)
Elements turn white for 1 frame each, sequenced: f282 bg black; f283 bg white, cards white; f284 bg back, cards white; f285-286 subject white silhouette; f287 white bg, single card; f288 black bg, white card with glow; f289 white bg, card. The text layer stays. 1 frame per state, no easing.

### B14. Other transitions
| Frames | Type | Details |
|---|---|---|
| f361-366 | Whip up | Text exits up first f359, then card |
| f367-372 | Vertical blur, resolves | Blur 20 to 0 over 5 frames |
| f466-476 | Slide | Next shot enters from right, blur 30 px, 10 frames |
| f528-533 | Whip left | blur 40 |
| f593-596 | Whip left, blur 50 at f593 | |
| f633-634 | Zoom-ghost | Previous frame at 50% over next, blur 12 radial, 2 frames |
| f655-656 | Invert | Bg white, letters keep red with slanted highlight streak, soft red halo |
| f657-658 | White letters, white silhouette | 1 frame each |
| f659 | Subject shrinks to 40% and centres on white | 1 frame |
| f660-661 | Bloomed white silhouette on black/red | 2 frames |
| f789 | Thin white line sweeps in lower left | Precedes flare |
| f790-793 | Pink-red anamorphic light leak, then white wash | 4 frames |

### B15. Logo card
f852-870 scene dims; lights stay. f860-880 a single white orb travels to centre. f880 orb stretches horizontally. f884 wordmark appears with RGB split, x offset 6-8 px, about 12 frames of jitter settling. Two white orbs and a red orb drift below until about f912. Mark rises and contact lines fade in about f915.

---

## C. Textures and surface

| Text | Surface | Build |
|---|---|---|
| WIN | Woven/knit fabric: grid pitch about 4 px at 1080 (est., from a 4x crop), slight specular pixels. Red #820D04, white #EBE8E9, near-black gap bars #1A0607 about 23 px. Letter edge feathered 3-4 px (fibres). Cast soft shadow from subject on the letters | Text layer filled with knit tile texture; shadow on top via subject matte blur |
| You/thought/Room | White fill, 1 rose letter, soft shadow (+14, +14) blur 22 at 55%; On white card dark #1B1B1B | Plain text, duplicated shadow layer |
| WRONG | Two-layer torn paper. Top: red newsprint (avg #8F1E1A) with horizontal rows of dark print at about 20 px line pitch, 30% contrast; large crumple and fold shading. Under: cream paper #F2E4CF, visible as a torn strip 12-60 px wide on the left edge of most strokes. Strokes jagged at 5-10 px wavelength, ragged edge. Tiny pale paper flecks on gaps | Paper scan as fill, displaced letter edge; duplicate in cream shifted left 20-40 px with rough tear mask |
| WRONG background | Crushed plate avg #2A201E with halftone: white dots about 3 px, pitch about 4 px, opacity 15-40%, brighter in a top band and at the bottom corners; visible film/matte dust scratches | Dot pattern layer multiplied/screened on the graded plate |
| win (arc) | Flat #7E1A17; hard drop extrude to lower right 10 px (solid), then soft shadow +12,+14, blur 18 at 35%, offset onto wall and cards | Stacked offset copies, plus blur shadow |
| ROOM | Fill #770F0B, flat, no outline visible at full res (general notes claimed one; not found) | Sits on her dark top, so contrast comes from the shirt |
| AFTER | Off-white, slight vertical gray gradient, soft shadow | |
| The/is arc words | White, solid shadow +6,+8 blur 5 at 45% | |
| RECAP (black scene) | Halftone: red dots 3 px, pitch about 6 px, on #220904 with thin gray edge strip 2-3 px left of each stem, glints (white streak) that appear on different stems at f297, f305, f314 and later | Dotted texture fill plus thin rim bevel, plus a moving specular highlight about every 8-9 frames |
| RECAP mask | Bottom of letters cut by card top with 1 px blue hairline (#101890) | Letters behind card |
| Photo card | Radius about 70 px at 860 px wide (8%), drop shadow +24,+30 blur 40 at 70% | |
| EVENT | White #E1E1DE fill, extruded red 16 px lower right, halftone dots at corners of the red, dark outline, drop shadow | Extrude stack with dot mask |
| RECRUITS | Flat red, visibly brighter than other heroes (not sampled); soft edge, about 1.5 px blur, matching the footage softness | |
| LED | Dots square-round, pitch about 8 px, diameter 5 px; panel lit dots #A02020 and dark gaps; white letters #E0E0E0 dots with slight bloom 4 px; red letters #E0505A. Barrel 4% est. CRT cool ghost | Text mask multiplied by dot grid + bloom + lens distortion |
| Red line | Stroke 8-10 px, #7E0A0A; outer red glow 90 px, 12% (est.) | Bezier with wide blurred duplicate |
| Ghost copy (It convinces VENUES, to give you) | Same word, gray #707070 50% opacity, gaussian blur 12-16 px, offset by world depth: It (+125,-110), convinces (+205,-70), VENUES (+180,-100); reads like a distant parallax plane. Reveals in sync with the sharp text | Separate blurred text layer offset by per-word vector |
| DEAL shadow | Gray copy offset (+40,-30), blur 22 at 50% | Same technique as ghost copy |
| Tags (The, is, not, a) | Rounded rect #620806, radius 8-14, dark bottom-right edge (extrude 8 px), drop shadow +16,+18 blur 22 at 60%, text white with small shadow | 3D layer tilted to tangent plane |
| RECAP/BONUS plate | White #F4F4F4 rounded rect, bevel, gray extrude to lower right 16 px, deep maroon letters extruded 8 px lower right, soft shadow +22,+24 blur 30 at 55% | Stacked offsets, 3D perspective tilt |
| NOT, EXTRA | Maroon #600806, offset extrude dark +6,+8; darkened further and heavily occluded by shadow side | |
| ALLOWS | Fill #7E1815; thin dark gap strokes with faint lens-glint (violet-white streak) at (640..740, 320..420), S letters slightly hidden under shadow | Letter plate with light-beam glint and subject blocks light |
| MARKETING | See B10; hold #800C09 with narrow outer glow | Inner + outer glow |
| Everything | Solid white, 1-2 px vertical bevel, shadow +5,+6 at 40% | |
| production | Fill red with soft dark bevel; drop shadow +4,+6, slight dark stroke | |
| Logo | Letters #EDE8DE with inner bevel, soft white halo 40 px at 50%, mark in rust #A0341E + cream | |

Grain: visible on red-wall dark scenes, about 1-2 px monochrome, 5-8% opacity (est.). None on beige/white.

Blend modes: Script words on wall = multiply (dark red on red) before the card. Halos on MARKETING = screen. Red line glow = screen or normal at low alpha.

---

## D. Mapping and layering

Layer order, general: plate, hero word, subject matte, cards (if in front of the head), connector words, UI. Connectors always in front of subject; hero words almost always behind.

Coverage (est.): WIN head covers about 12% of the word height at centre, WRONG about 10% (head only overlaps the bottom edge). ALLOWS is hidden about 19% horizontally at centre bottom; MARKETING head hides about 25% of the word's mid letters.

Fraction of frame left empty (est.): WIN 25%; WRONG 45% (lower half is the whole seated subject on dark); arc composition 40% (right and lower thirds); MARKETING 50%.

Face rule: no connector sits on the face. Arc 1 hovers 65 px above the hairline; column of tags sits right of the face from eyebrow to chest; the close-up "was just" stays on the chest, never above the collarbone.

Composition 1 (f275): "The win is what the ROOM does for you AFTER" over head (subject head centre (540,720), shoulder line y 950):
- "The" (305,615) rot -72, "win" bbox (330,378)-(702,556), "is" (745,565) rot +54
- "what" + "the" baseline y 1010, x 305-580
- ROOM bbox (298,1038)-(826,1248)
- AFTER bbox (230,1215)-(705,1340), overlapping ROOM bottom by 0-10 px
- "does" (795,1005) +60, "for" (860,1140) +90, "you" (775,1245) +180 (dark red, tail)
- 8 photo cards about 220 x 290 px, in a halo from y 540 to y 1400, x 90 to 1040

Composition 2 (f355): black #0E0E0E. Card x 120-980, y 595-1496, radius about 70. RECAP x 265-810, y 327-590 behind the card top edge. "The" (9%, 29%). "is sells what" at (81%, 28.5%) overlapping card top edge. "the next" (73%, 37.5%). EVENT (77%, 40%) rot -10 straddling card right edge at x about 980 by 5%.

Composition 3 (f690): It is the (50%, 21%); MARKETING x 184-890 y 428-768; head centre (540, 830) with top of head at y 540, face fully in front; subject chair covers the bottom third of the frame. Red floor glow starts y 1500.

---

## E. Background and cinematography per shot type

| Shot | Frames | Set / lighting | DOF | Palette / grade | Camera | Graphics in bg / how changed |
|---|---|---|---|---|---|---|
| Red studio, wide frontal | f0-85, f708-732, f794-850 | Red wall, gray column, gold sofa left, plant right, two cool-white practical spots upper right with bloom, blue spot beam from upper left, orange chair | Deep | Crimson wall, #2C3D5C floor, warm skin | Locked, 6 frame zoom settle | Bg untouched; text on top |
| Teal high wide | f86-114, f367-389, f764-790 | Same set, re-lit teal, gold sofa, softbox edge and c-stand in frame, single spot, BTS look | Mid | Teal/olive, red chair pops | Static high angle, micro zoom | Bg untouched, adds BTS feel |
| Close-up | f115-168, f733-763 | Warm red wall, shallow | Very shallow, wall melts | Red, skin hot, navy shirt | Handheld micro drift | f733+ bg has defocused checker panels |
| Dark wide (WRONG) | f174-193 | Same frontal plate with background near-black, halftone screen | Deep | Crushed, red only in type | Locked | Bg replaced by graded black copy |
| Beige wall | f194-289 | Plain beige #988B7E, soft even light, cast soft shadow | Deep | Warm neutral, red text, photo colours | Static, whip entry | Cards in front of wall |
| Black card scene | f290-366 | Black #0E0E0E, grey vignette | n/a | Black, deep red, cyan accent | Static | Cards with inner swaps |
| Dot LED | f392-419 | Black, red hairline wires, CRT curvature | n/a | Red, white | Slow drift down | Invert frames at end |
| White seamless | f427-476, f477-528 | White #F1EEED, soft red halo around shot, soft contact shadow | Deep | Black shirt, red accents | Slow push-in plus left drift | Red bezier lines on bg |
| Tight 3/4 | f529-592 | Red wall, gold/red checker panels bokeh | Shallow | Red, navy | Dutch tilt, handheld | Tags world-locked |
| Red studio close wide | f594-632 | Red wall, blue spot, gold sofa | Shallow-mid | Warm red | Slow push | NOT/EXTRA behind head |
| Dark wide (ALLOWS) | f634-654 | Studio dark, ground lit, blue star-flare spot, gray wall | Deep | Black, gray, red type | Locked, micro drift | Bg desaturated dark |
| Red floor, black room | f660-704 | Black room, red floor glow, chin on hand | Deep | Black + red | Locked | Bg fully black |

Digital moves: slow pushes are visible on some holds (white profile shot, f505-517 drift about -60 px), but were not measured as a rate. Background changes are hard cuts or designed flashes every 0.7-2.5 s.

---

## F. Replication rules

1. Keep hero fill near #80120A, not bright red. Reserve #E22322 for a 2-frame neon flash.
2. Use a 3-tier size ratio: connector cap 2-3%, mid-hero 3.5-7%, hero 18-55% of frame height.
3. Hero words at 40-55% cap height must sit behind the subject; connector words in front.
4. Arc word entry: no fade, 100% on frame 1, slides along the arc about 70 px in 7 frames (ease-out, no overshoot), slight tangent blur for 2 frames. Keep overshoot (peak 1.29, 8-frame settle) for plate words like BONUS.
5. Letter-by-letter reveal: 2-3 frames per letter, each letter first at 35% opacity then 100% on frame +2.
6. Hold is never frozen: scale drift +0.27%/f on the WIN card, WRONG settling 1.13 to 1.00 over 11 frames, MARKETING growing about 1%/f, or world-lock to a slow push.
7. Colour flood: white version of word replaced by red via a rising wavy mask, 10 frames, 40 px feather, wave amp 40 px.
8. Torn reveal: two nested ragged masks (cream under, red over) opening in about 6 frames from a blob centred on the head, while the word scales 1.15 to 1.00 and slides down about 90 px.
9. Build torn paper as newsprint dyed red, torn cream strip 12-60 px on left edge of strokes, jagged edge 5-10 px wavelength.
10. Arc text centres on the face centre, radius 0.23-0.32 x frame width, tangent rotation, span about -70 to +55 deg.
11. Use a smile arc under the chin (radius 0.35 W) for the payoff phrase.
12. Stretch-melt: pin top, scaleY each letter separately, about 1 frame stagger left to right, longest letter x2.6, over 10 frames.
13. Ghost copy for depth: gray 50%, blur 12-16 px, offset (+125..205, -70..-110), one per word, mirrors the reveal.
14. Card pop: 1 frame pure white rect, then photo. Grid cards land 2-7 frames apart.
15. Photos in cards enter saturated cyan duotone and drop to B&W + cyan accent in 5-6 frames; swap inner photo every 12-16 frames.
16. Hard-edge exit flicker: 1 frame each state, white-out sequence of elements before a white card.
17. Neon word: fill #E22322, halo 80 px for 2 frames, then #800C09 with halo 30 px with no fade.
18. LED word: dot pitch 8 px, diameter 5, alternate white and #E0505A letters, 4 px bloom, barrel 4%.
19. Tags: maroon #620806 rounded chip, extrude 8 px lower right, shadow +16,+18 blur 22 at 60%, tilted per word (-8..+12 deg); pop 0.3 to 1.0 in one frame.
20. Connector column runs eyebrow to chest beside the head, about 155-190 px spacing, never on the face; the final emphasis word sits lowest.
