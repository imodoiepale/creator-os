# ref5 (DcCIAkTTdJ1): text motion, texture, mapping, background

Source: 1080x1920, 30 fps, 1227 frames. `f` = frame index (t = f/30). All x%/y% are of frame width/height (origin top-left). "bbox" values were measured with a colour mask on frames downscaled to 540x960. "est." = judged by eye from tiles. Pixel values are at 1080 wide.

Corrections to `ref5-breakdown.md`, verified from frames:
- The stacks at 10-14 s and 17-19.7 s do NOT scroll up. New words spawn ABOVE the old ones and the whole stack scales up and sinks DOWN off the bottom.
- EVENT / A FULL SERVICE / THE BILL do NOT do a tracking collapse. Letters pop in shuffled order at (almost) final positions.
- "Type has constant 1-3 deg float" is false. Holds are locked (bbox change under 0.1%/frame) except in the two growing stacks.
- ATTENTION is black fill plus a white offset outline on a scanlined card, not outline-only.
- Graphic-only moves are often animated on twos (15 fps): Hook, marquee and scribbles repeat each value for 2 frames, footage stays at 30.

## A. Text event table

Voices: H hero, C connector, A accent. Fonts: S1 = wide rounded geometric heavy (closest Poppins ExtraBold/Black; the a, e, t are Gilroy-like). S2 = ultra-condensed high-waist display caps (closest Anton, or Bebas Neue stretched to ~135% height; narrower than either). S3 = heavy brush script (closest Yellowtail; Kaushan Script for fatter strokes). S4 = thin monoline hand script, wide tracking (closest Caveat Medium; Kalam Light). Cap h = % of frame height (bbox where straight, est. where on an arc).

| ID | Frames | Words | Voice / font / colour | Case, tracking | Cap h % | W % | Centre (x,y) % | Rot | Path |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 5-32 | We are | C, S1 white | Title, 0 | 5.4 est | column | (29,63) | -85 | polyline below |
| 1b | 12-32 | not | C, S1 white, larger | lower | 7.5 est | column | (19,36) | -75 to -60 | same path |
| 1c | 16-32 | just | A, S1 red | lower, +3% | 7.8 | 45.0 | (43.6,22.6) | -55 to +30 per letter | arc over head |
| 2 | 36-63 | Video / graphers | A, S3 black + bevel, B&W beat | Title, 0 | 6 / 5 est | 45 | (60,24) | +20 to +55 | head arc, 2 lines |
| 3 | 68-134 | Video | A, S1 red | Title, +5% | 8.5 est | 35.6 | (62,22) | -25 to +60 | arc: centre (53,28), R 300 est |
| 3b | 74-134 | graphers | C, S1 white | lower | 4 est | 31.7 | (54,27) | -30 to +45 | concentric, R 220 est |
| 4 | 96-134 | Hand / YOU | C, S1 white | Title / CAPS | 4 / 4 est | 14 | (14,56) | -55 | rising arc, left edge |
| 5 | 110-134 | Files | A, S1 red, ultra-bold | Title, +8% | 12 est | 58.1 | (61,50) | -5 to +45 | arc R 300 est; hand-drawn black scribble over |
| 6 | 135-170 | We / Get / You | H, S1 black on red card | Title, 0 | 11 est | conveyor | y 58 | 0 | straight, 1-word view |
| 7 | 169-193 | We Get You | C, S1 black | Title, -2% | 5 est | 85 | (50,40) | 0 | straight |
| 7b | 169-193 | ATTENTION | H, S2 black + white offset line, warped | CAPS, 0 | 22 est | 85 | (50,59) | 0 | mesh wave, see B10 |
| 8 | 196-231 | ANYONE (head covers Y and first O) | H, S2 red | CAPS, +22% | 22.8 | 84.8 | (50.6,16.4) | 0 | straight, BEHIND head |
| 9 | 211-231 | With | C, S1 white | Title, +4% | 12.0 | 72.8 | (48.4,46.6) | 0 | straight |
| 10 | 219-231 | Camera | A, S1 red | lower, +12% | 4.5 est | 72.4 | (48.4,60.6) | -14 to +14 | smile arc: centre (50.8,45.5) R 361 |
| 11 | 233-266 | Can film | A, S1 red | Title, +10% | 5 est | 87.0 | (48,21.5) | -5 to +5, passes BEHIND man's head | shallow arc |
| 12 | 244-266 | Your | C, S1 white | Title | 4 est | 34.8 | (29,42.7) | 0 | straight |
| 13 | 249-266 | EVENT | H, S2 red + white side | CAPS, +8% | 28.9 | 71.1 | (47.6,65.6) | 0 | straight |
| 14 | 266-298 | That's | C, S1 white | Title | 4.5 est | 41.5 | (46,19) | -40 to +10 | arc over head, centre (51,25) R 214 |
| 15 | 272-298 | not the | C, S1 white | lower | 4.5 est | 48.1 | (64,47) | -28 | arc, centre (60,41) R 224 |
| 16 | 281-298 | Job! | H, S1 red, flicker to S3 white | Title | 17 | 78.9 | (46.5,52) | 0, warp | bulge warp over lap |
| 17 | 300-420 | The job is | A, S1 red | Title | 5 at start | 68.1 at f300 | (52.6,69) at f300 | -9 | shallow rising arc |
| 18 | 322-420 | Knowing | C, S1 white | Title | 4.5 est | 40 est | (50,62) | -8 | arc |
| 19 | 332-420 | What / Stops | C, S1 white | Title | 3.2 est | 40 est | (52,50) | -7 | arc |
| 20 | 346-420 | a Thumb | A, S1 red | lower, +3% | 5 est | 62 at f370 | (53,67) at f370 | -10 to +10 | arc |
| 21 | 355-420 | on / Instagram / At 11 pm | C/A, S1 white + red | lower | on 8, Instagram 3 est | 25-40 | top-left, 11 pm centre-right | 0 | straight; line-outline clock icon (animated) top-right |
| 22 | 421-458 | What / Makes a | C, S1 white | Title | 3.5 / 7.6 | 25.7 / 84.8 | (20,9.3) / (50,16.4) | 0 | straight; crosses forehead as outline |
| 23 | 435-458 | Hook | H, S3 red + white rim | Title, 0 | 16.8 | 74-77 | (45-51, 45-51) | -8 | straight, hops |
| 24 | 460-498 | What | C, S1 white | Title | 6 est | 38.5 | (71.5,35.5) | +25 | arc |
| 24b | 470-498 | Makes | C, S1 white | Title | 6 est | 49.4 | (35,49) | -35 | arc, centre (27,44.5) R 270 |
| 25 | 478-498 | Someone | A, S1 red | lower, +5% | 5.5 est | 71.9 | (52,69) | +8 | arch: centre (46,91.5) R 518 |
| 26 | 500-595 | Who's / Never | A + C, S1 | Title | 10 / 5 est | 62.8 at f511 | (52.7,70) | +12 | stacked, growing |
| 26b | 519-595 | Heard / Of You / Before | C/A, S1 | Title | 4.5 est | 62 combined | (50,47) | -3 | Before on downward arc |
| 26c | 551-595 | Decide / in / 2 / seconds | A/C, S1; 2 huge white | Title | 4 / 4 / 12 / 1.2 | 60 combined | (58,31) | -15 | arc; seconds tiny under 2 |
| 27 | 600-633 | That you're the | C, S1 white with travelling red | Title | 3.2 est | 82 | (50,14) | 0 | straight, above card |
| 27b | 610-633 | REAL | H, S2 red gradient + white back | CAPS, 0 | 22.9 | 24.8 | (32.4,30.4) | 0 | straight, on card |
| 27c | 615-633 | thing. | A, S3 dark teal/red | lower | 3 est | 15 est | (40,37) | -5 | overlaps REAL base |
| 28 | 634-680 | We | H, S1 white | Title, 0 | 18.6 | 81.7 | (50,19.4) | 0 | straight, BEHIND head |
| 29 | 642-680 | Offer | C, S4 white | Title, +22% | 3.8 est | 42 est | (35,54) | 0 | straight, slight bend |
| 30 | 660-680 | A FULL SERVICE | H, S2 red + grey bevel | CAPS | 10.3 | 77.6 | (49.7,65.2) | 0 | straight |
| 31 | 684-740 | To Cover | A, S1 red + soft shadow | Title | 5.8 | 74.8 | (50.4,20.1) | 0 | straight, plate-locked |
| 31b | 694-740 | every aspect of your | C, S1 white | lower, +8% | 1.9 est | 70 est | (50,24.5) | 0 | straight |
| 32 | 750-780 | Marketing | Other: carved into hillside (in plate) | Title | 8 est | 88 est | (50,48) | 0 | see C |
| 33 | 784-814 | Cheap | C, S1 white | Title | 4.2 | 38 | (38,25.8) | 0 | straight |
| 33b | 795-814 | Content | A, S3 red + white rim | Title | 7.2 | 52 | (41.5,33.2) | 0 | straight |
| 34 | 818-869 | Will cost you | C+A, S1 (Will red, rest white) | lower, +6% | 3.2 est | 46.7+ | (58,14) | -20 to +8 | arc |
| 34b | 834-869 | More / Than | A / C, S1 | Title | 3.8 / 3.8 | 36 / 40 | (74,22.5) / (76,34) | +15 / +25 | arcs right of head |
| 34c | 850-869 | we do | H, S3 red + hard white offset | lower, +8% | 12.9 | 70.9 | (57.7,64.2) | -6 | straight over thighs |
| 35 | 871-934 | But / it | C, S1 white | Title | 5 / 4 est | 26.5 | (73,14) | +30 / +55 | hugging head arc |
| 35b | 879-934 | Sends | C, S4 white | Title, +15% | 4.1 | 34 | (34,48) | 0 | straight |
| 35c | 890-934 | THE BILL | H, S2 red + black/white double edge | CAPS, 0 | 19.4 | 48.3 | (39.7,62.3) | 0 | straight |
| 35d | 908-934 | To your / Reputation | C, S1 white | Title | 3 / 3.8 | 42 / 48 | (62,70) / (54,76) | 0 | straight, overlaps BILL base |
| 36 | 941-1034 | If you want | C, S1 black on red gradient | Title, 0 | 4.6 | 73.3 | (49,37) | 0 | straight, conveyor then fixed |
| 36b | 965-1034 | files (centre letters hidden) | H, S1 black + white back-edge | lower | 16 | 73 | (49,52) | 0 | straight |
| 36c | 992-1034 | Hire a Videographer | C, S1 black | Title, 0 | 3 est | 74.8 | (49,63.6) | 0 | straight |
| 37 | 1036-1078 | But / if you want | C, S1 white | Title / lower | 7 / 3.5 est | 36 | (64,33) | +25 to +70 | arc, centre (63.5,33.6) R 200, right of head |
| 37b | 1055-1078 | Results | H, S1 red + white bottom rim | Title, +3% | 9 est | 79.6 | (49.8,68.7) | -8 to +30 | arch: centre (43.5,84.7) R 443 |
| 38 | 1082-1110 | you know | A, S1 red | lower, +8% | 5.5 | 69.8 | (49.7,53.5) | 0 | straight, sits at chest |
| 38b | 1090-1121 | where to | C, S3 white | lower | 7 est | 62 est | (50,60) | -3 | straight |
| 38c | 1098-1121 | find us | A, S1 white on red tag | lower, +4% | 3.9 | tag 55 | (64,65) | +5.5 | tag 595 x 178 px rectangle |

Path polyline for event 1 (est.): (29,71)-(28,57)-(18,38)-(22,27)-(40,19)-(58,18)-(66,22). One continuous text-on-path from thigh up the left of the torso and over the head. Letter rotation follows the tangent.

## B. Motion, frame by frame (30 fps)

**B1. Letter blur-resolve on path (default connector entry)**. Events 1, 3, 3b, 4, 10, 14, 37. Order: reading order. No translate, no scale.

| Letter-local frame | opacity | blur px | note |
|---|---|---|---|
| 0 | 0.30 | 8 est. | in place on the path |
| 1 | 0.65 | 3 | |
| 2 | 1.00 | 0 | sharp |

Stagger: 1.5-2 f/letter (We are not just: W5 e6 a8 r9 e10 n12 o13 t14 j16 u18 s20 t21; Video graphers: V68 i70 d71 e72 o74 g74 r76 a77 p78 h80 e82 r84 s86). Gap between words: +1 f. Hold: no drift. Exit: rides the shot transition.

**B2. Scan-shred pop (white connector, straight words)**. Events 9, 12, 18, 19, 29, 33, 34. Letters may enter out of order: With = t(211) h(212-213) W(214) i(215).

| Local frame | look |
|---|---|
| 0 | letter(s) drawn with horizontal line displacement: alternate 4-6 px rows shifted +/-30-40 px, 60% opacity (or a grey 50% ghost) |
| 1 | sharp, 100% |

"Knowing" f322 is a single shredded frame, sharp from f323. Build: displace rows by noise for 1 frame.

**B3. Vertical-smear letter drop (S2 heroes: A FULL SERVICE, THE BILL)**. Letters arrive shuffled, 1-2 new letters per frame (f660 starts at the right; f666 almost full; f670 complete).

| Local frame | opacity | motion blur | y offset |
|---|---|---|---|
| 0 | 0.5 | vertical box blur 20-30 px | -2% H est. |
| 1 | 0.85 | 8 px | -0.5% |
| 2 | 1.0 | 0 | 0 |

Total 10-11 frames for the word. Hold still (BILL bbox within 0.5% f900-916). Last 15 f: slow growth with footage, w 44.4 to 49.4% (+11%).

**B4. Shuffled opaque letter pop (EVENT)**

| Frame | EVENT state |
|---|---|
| 249 | first E, 70% opacity |
| 250 | third E and T, 80-100%; first E gone (flicker) |
| 251 | first E 50%, third E, T |
| 252 | E, V 40%, E, T |
| 253 | E, V, E, N 30%, T |
| 254 | all, full |
| 255-264 | per-frame jitter of letters and of the white layer, +/-5-8 px, stepped; word itself stays in place |

Each letter fades 1-2 f with no motion. Tracking at f251 is about 2% wider than final, settling by f254.

**B5. Horizontal conveyor (card and red gradient)**. Word enters from the right, stops, then shoots left when the next word comes in. On twos. "We" left edge x%:

| f | 136 | 137-8 | 139-40 | 141-2 | 143-4 | 145-6 | 147-8 | 149-50 | 151-2 |
|---|---|---|---|---|---|---|---|---|---|
| x% | 65.4 | 48.3 | 38.7 | 33.3 | 30.4 | 29.4 | 28.5 | 23.5 | 9.4 |

Deceleration ratio about 0.56 per 2-frame step, 6-frame settle, 3-step hold, then acceleration out. Next word chases 25-30% behind. Directional motion blur (horizontal) 15-30 px while moving, 0 at rest. Same recipe "If you want" (f941-962) with stronger blur (40-60 px on the fastest frames).

**B6. ANYONE slide-settle behind head**. Left edge x%: f196 0.0, f199 3.7, f202 6.1, f205 7.4, f208 8.0, f211+ 8.1 (hold). "ANY" visible from f196, "ONE" pops at f201. Opacity 1, blur 0. y top 3.1 to 5.0 over the same span. Hold f208-219 still. Exit from f220: 7.6, 5.2, then wraps into mirror-tile whip (B9).

**B7. Hook hop (S3 hero, on twos)**. y bbox per 2-frame step:

| f | 435-6 | 437-8 | 439-42 | 443-4 | 445-6 | 447-8 | 449-50 | 451-2 | 453-4 | 455-6 | 457-8 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| y top | 34.4 | 41.6 | 42.8 | 41.4 | 35.2 | 33.0 | 32.4 | 32.6 | 33.3 | 34.9 | shred |
| blur | yes 10 px | no | no | yes 8 px | no | no | no | no | no | yes | exit |

Drop in from above with overshoot, hold 4 f, yank up 10% with blur (a 2 px white curved line from the top of the frame to the "k" appears at f443 and stays, a literal fishing line), settle, tiny drop, exit as horizontal shred in 2 f.

**B8. Growing stack**. New words spawn above older ones. The whole text group scales up continuously and sinks.

| f | 300 | 306 | 312 | 318 | 324 | 330 | 336 | 342 |
|---|---|---|---|---|---|---|---|---|
| "The job is" width % | 68.1 | 69.4 | 73.0 | 75.9 | 79.3 | 84.6 | 88.9 | 91.1 |
| y centre % | 69.0 | 70.7 | 73.0 | 75.3 | 78.1 | 82.3 | 85.5 | 89.2 |

Per frame: +0.7% scale, +0.48% y. Pivot of the scale at this stage (72%, 10%) est. Second stage ("a Thumb", f370-394): +1.3%/frame, pivot (52%, 28%) est. Who's stack: +1.05%/frame, pivot (50%, 44%) est. Linear for the first 2 s, then accelerating. The group is one 2D layer; no perspective. Words already placed keep their slant. Ends with a zoom-blur transition.

**B9. Shot exits**: every shot end has 4-8 frames of acceleration, then a transition. Text rides the transition.

| Type | Frames | Recipe |
|---|---|---|
| Mirror-tile whip | 225-233, 936-939 | Footage + text translate left accelerating (With x 12.0, 8.0, 5.0 at f222/225/228), directional blur 0 to 200 px, edges mirror-tiled so the text duplicates reversed; next shot arrives the same way |
| Zoom blur | 32-34, 596-598 | Radial blur from frame centre, 0 to about 80 px in 2 f on footage AND text; peak frame warm-overexposed |
| White flash | 64 (white), 65 (70%), 66 (35%), 67 (10%); 1035-1037 same | Hard cut under the flash |
| Block mosaic | 261-266 | White squares on a grid of about 180 px est. appear in a pattern over the old shot, next shot revealed in non-white tiles; 5 frames |
| Invert strobe | 121 on, 122 off, 123 on, 124 off | Full-frame negative, text included; folder cracks f122, shatter f123; second instance f937 (invert), f939 (cyan solid), f940 red |
| Bloom flash | 633 (peak), 634-637 decay; 1079-1082 | Overexposed glow (blur 40 px, screen) peaking in 1 f, warm orange tint |
| Bokeh orb | 1084-1120 | Single white orb, about 30 px radius est., travels (50,54) up to (57,15), right to (90,25), then back toward centre (path est.); stretches into the horizontal streak that reveals the logo at f1120-1123 |

**B10. ATTENTION warp**. Enters f169-172 sliding from the right with the card text. Mesh wave across the word: each letter's top/bottom edges bow +/-1.5% H est.; the wave visibly travels but its speed was not measured (start with 25% W per 6 f, est.). Starburst (red, about 10 points) grows f175-190 from 0 to 24% W est., ease-out, sits on the centre letters; rotation not confirmed. Exit f192-193: card shrinks to about 96% est., cut.

**B11. Job! font flicker**. f281-284 red S1 sliding in, vertically blurred; 285-287 white S3; 288-290 red S1; 291-293 white S3; 294-298 red S1. Period 3 f. Rotational camera blur is on the footage and text throughout. Black scribble lines (2-3 px, redrawn each 2 f) orbit the word as an ellipse.

**B12. We (behind head) scale-in**. Width: f636 72.6, f640 76.1, f644 78.0, f648 79.4, f652 80.6, f656 81.3, f660 81.7, then fixed. Ease-out, 24 f, 0.89 to 1.0. Hold still, exit via B9.

**B13. Results arch pop**. Width: f1058 88.9 (blurred, horizontal smear 20 px), f1062 81.5, f1066 79.3, f1070 79.6, f1074 81.1, f1078 86.7 (bloom). Overshoot in: 1.12 to 1.0 in 8 f; hold 8 f; grows 1.09 on the bloom.

**B14. Plate-locked text (mountain)**. "To Cover" y centre: f690 14.8, f694 17.3, f698 19.0, f702 20.0, f706 20.6, f710 20.7, f714 20.3, f718 19.4, f722 17.7, f726 15.0, f730 10.4, f734 5.0. Fully parented to the plate during the camera's down-then-up boomerang tilt.

**B15. Colour-wave text**. "That you're the": red moves left to right across otherwise white letters, red band about 3 letters wide, 1 letter per 1.5 f: "That" red at f612, "you" f616, "'re" f620, "the" f624. Soft gradient edge. Stays red at the tail (f628-633).

**B16. REAL slam + thing blur-in**. REAL at f610-611 with vertical smear 40 px, sharp at f612. "thing." f615 horizontal blur 30 px, sharp f617.

**B17. Tag slam ("find us")**. f1098 horizontal smear, red tag + white text together; f1099 75%; f1100 sharp. Tag and word move as one. Script "where to" resolves as B1 but stays 60% grey on letters with soft edge for f1096-1103, the last letters reaching full white at f1104.

**B18. End-card fade order**. Footage to black f1109-1114 (red tag fades with footage). White script and "find us" fade later, f1114-1121.

## C. Textures and surface

| Word(s) | Surface | Build |
|---|---|---|
| All S1 white | Flat #FAFAFA, no stroke, no shadow, very soft compression halo | fill only |
| S1 red (just, Video, Camera, Can film, Someone) | Flat #C90101-#D40201, no stroke; no shadow in most uses | fill only |
| Results | Red + 3-4 px white rim only on bottom/right edge | white copy offset (+3,+4) px behind |
| To Cover | Red + soft dark shadow (blur 8 px, 35%, offset 0,4 px) | drop shadow; adds legibility on sky |
| ANYONE | Flat red #D40000 band, thin bright halo where it meets head (matte edge) | fill + roto |
| EVENT | Red with hard white copy offset about (-12,-7) px; white layer jitters separately +/-6 px each frame | duplicate white text, different wiggle |
| A FULL SERVICE | Red + 3-4 px grey-white inner bevel/outline, slight metallic shading | bevel/stroke style, grey #9A9A9A on the lower edge |
| THE BILL | Red + black edge + white outer line, double offset (about 4 px white, 3 px black) | stacked offset copies |
| ATTENTION, files | Black fill + white hard offset (about 5-8 px left/bottom), visible as slivers | white copy behind |
| Video graphers (B&W beat) | Black script with white inner bevel line (3 px), soft dark shadow | emboss/bevel on black |
| Hook, Content, we do | Red script; 3-5 px white offset down-right, slightly soft | white copy offset, gaussian 1 px |
| REAL | Red-to-pink vertical gradient (#E0102A top to #FF5468), white back plate offset (10,8) px | gradient fill + offset rectangle copy |
| thing. | Dark teal to near black script, red hard shadow | script fill + red copy |
| Makes a over head | Where the word crosses the head the fill becomes a thin 2 px white stroke only (letters a, k, e), face visible through | matte of head: solid outside, stroke inside |
| Marketing | Rock-textured letters carved on the hillside with cast shadows; same treatment as the IG/YT/TikTok glyphs above | generated into the plate (image gen or 3D), no overlay layer visible |
| Files, Job! scribble | Thin black hand-drawn ellipse/loops over the word, 2-3 px, wobbly, redrawn on 2s | hand-drawn stroke on a separate layer |
| Red cards | Red #AB0101 card/#850001-#4D0000 radial gradient with horizontal scanlines: 8 px period, about 4 px dark, amplitude about 10% (R 160-187); folder and hand also striped | black lines multiplied at top of comp |
| Card corners | Rounded, radius about 40 px | shape mask |
| find us tag | Solid #BA0000 rectangle, white type, no stroke | rectangle + text, rotated together |
| End logo | Cream bevelled condensed caps, glow radius about 15 px | outer glow |

Not present: halftone, paper, grain on type, chrome, neon, 3D extrude, chromatic aberration on text (only a brief RGB split on the logo f1125-1132).

## D. Mapping and layering

Rule of thumb in this reel: type orbits the head at a fixed radius, then sits on the torso or lap. It never crosses the eyes-nose-mouth triangle as solid fill (Makes a uses outline there).

- Wide shot (head at about x 42-58, y 28-38): arcs around the head at R 220-320 px; heroes sit on the thighs (y 58-78).
- Close shot (head about x 35-65, y 8-30): hero word 22.8% tall BEHIND the head at the top, with connector in front at chest level (y 41-53) and accent below (y 57-65).
- Head coverage of behind-head heroes: ANYONE loses about 20% of its width (Y and top of O); We loses about 25% (right half of W, left of e). Word stays readable because 4 of 6 or 1.5 of 2 glyphs survive.
- Frame kept text-free: 55-65% at any one time est. In the stack shots it drops to 45%.
- b-roll side-profile: text over dark clothing/bedding (y 55-98), head and phone are kept clear until the end of the stack.
- Hands: no consistent hand matte could be confirmed. Only the head is clearly rotoscoped (ANYONE, We, Makes a); hands near Hook and THE BILL are ambiguous at this compression.

Composition A, f212 (Close shot):
- ANYONE: red, top y 5.0-27.8, x 8.1-93.0, behind head.
- With: white, x 12.0-84.8, y 40.6-52.6 (full width centre).
- Camera: red, x 12-85, y 57-64, smile arc below With.
- Layer order: background, ANYONE, speaker cutout, With, Camera.

Composition B, f925 (medium shot, right-of-centre subject):
- But / it: white, top right, x 60-87, y 5-23, rotated +30.
- Sends: S4 white, x 17-51, y 46-50.
- THE BILL: red S2, x 15.6-63.9, y 52.6-72.0.
- To your: white, x 42-84, y 66-74 (overlaps BILL base).
- Reputation: white, x 30-78, y 74-78.
- Left stack aligned on x 16%, tail words pushed right, 3D dollar bills pass in front of BILL only during f888-914.

## E. Background and cinematography

| Shot type | Set and framing | Light | DOF | Palette / grade | Move |
|---|---|---|---|---|---|
| Talking head wide (f0-31, 65-135, 266-298, 816-869, 1036-1079) | Presenter in orange armchair, retro leaf wallpaper + grey-teal panel wall, low angle from knee height, full body, 45% of frame height | Hard window slats raking diagonally; soft fill; rim on hair | Deep, wall in focus | Teal shadows, orange/red wallpaper, crushed blacks | Slow push, Dutch tilts at f266-298 (8-10 deg) |
| Talking head close (f194-231, 419-458, 634-680) | Chest up, laptop edge foreground black, blurred wall | Warm soft key from camera left | Shallow, wall blurred about 40 px | Same palette, dark lower third keeps type readable | Slight handheld, 2% push |
| Off-axis side (f784-814) | Same set, subject at right edge | Same | Very shallow | Same | Slow slide right |
| Bedroom b-roll (f300-418) | Man in bed with phone, side profile | Warm bedside lamp, tungsten | Shallow, lamp bokeh | Warm amber | Push toward phone, reframes at f385 |
| Event b-roll (f233-266) | Camera operator back to camera, conference stage and LED wall | Stage light, cool LED | Mid | Blue/tan | Slight handheld |
| Editor b-roll (f500-595) | Woman at laptop, editing UI on screen, same wallpaper set | Practical screen plus wall | Mid-shallow | Teal/red | Drift right, small push |
| Nightclub card (f600-633) | Rounded portrait video 79% W, 64% H est. on black; club crowd, sparklers | Colored LED, flash | Mid | Red/green leaks additive at edges | Inner clip cuts at f615 |
| Mountain (f683-780) | AI-looking peak with glyphs in rock, tilts down to meadow | Daylight | Deep | Natural greens/blue | Boomerang tilt |
| Red gradient (f940-1034) | Radial #C80000 centre to #4D0000 top/bottom, scanlines | None | n/a | Red | None |
| Black end (f1122-1227) | Logo centred | Glow | n/a | Black/cream/dark red | Streak reveal |

How the background changes between shots: every cut is covered by one of the B9 devices. Set stays identical for ~60% of runtime, and variety comes from focal length and tilt. Backgrounds are never blurred or dimmed for the type; contrast comes from dark clothing and laptop foregrounds.

## F. Replication rules

1. Set connector words on a path concentric with the head: R 220-320 px, letters tangent to the path, centre on the head centre.
2. Default entry: per-letter blur-resolve, 3 f per letter (opacity 0.3/0.65/1, blur 8/3/0 px), stagger 1.5-2 f, no translate.
3. Hero words use S2 (ultra-condensed caps), red #D40201, cap height 19-29% of frame, width 48-85%.
4. Behind-head hero: place at y 5-28%, cover 20-25% of its width with the head, connector in front at y 41-53%.
5. Red accents and white connectors alternate word by word; every 2nd-3rd word is red.
6. Every S2 hero has a hard white or grey offset copy (7-13 px), no blur.
7. Script heroes get a 3-5 px white offset down-right and are 13-18% cap height.
8. Letters of S2 heroes pop shuffled: 1-2 new letters per frame, fading in 2 f; word complete in 6-11 f; no tracking animation.
9. Holds are static (under 0.1%/f). Exception: stack shots, +0.7-1.3%/f scale.
10. Stack shots: spawn new words above older ones; group grows and slides down until off-screen by f+110.
11. Conveyor word on card: step on 2s, x decay ratio 0.56 per step, 6-frame settle, 6-frame hold, then exit left accelerating.
12. Add 8 px-period horizontal scanlines (4 px dark, 10% amplitude) on red cards, multiplied over everything including stickers.
13. Every shot end: 4-8 f acceleration into one of mirror-tile whip, zoom blur, white flash (1/0.7/0.35/0.1), block mosaic, invert strobe (on/off/on/off), bloom.
14. Mirror-tile whip: directional blur up to 200 px with edges reflected; text is included so it doubles.
15. Font-flicker emphasis: swap between red S1 and white S3 every 3 f for 3 cycles.
16. Hand-drawn black ellipse scribble, 2-3 px, redrawn every 2 f, on 1-2 accent words per reel.
17. Where solid text must cross a face, switch the fill to a 2 px white stroke via the head matte.
18. Keep 55-65% of the frame text-free; no text across eyes/mouth; anchor heroes over dark clothing or laptop areas.
19. Attach text to the plate when the shot has a big camera move (tilt), so it rides off-screen with it.
20. Single colour-wave across a connector line: 3-letter red band moving 1 letter per 1.5 f.
