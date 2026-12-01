# Dan Free Mind thumbnail bible (measured)

Source: the 28 finished thumbnails in `~/Documents/DAN FREE MIND HUB/PROCESSED THUMBNAILS` (14 top-level references
+ 14 in `NEW THUMBNAILS/`, PNG preferred over its JPG twin), measured 30 Nov 2026 by `scripts/measure_thumbs.py`
on a 1920x1080 canvas (face = YuNet, the editor's model). Raw rows: `measurements.json`. The brand rules Dan
already approved live in `_studio/BRAND_STYLE_GUIDE.md`; this file adds the numbers and the generator flow.

## Golden rule
Dan's real face is never generated or altered. He is cut out of a real frame (BiRefNet / rembg in `_studio`) and
composited untouched. Higgsfield only makes backgrounds and concept elements, and never a person.

## Canvas
1920x1080 PNG + JPG under 2 MB. Keep the bottom-right 12 % (x > 0.82, y > 0.86) free: YouTube's duration stamp.

## Layout (numbers = medians, [min-max])
| Measure | Value |
|---|---|
| Text block left edge | x = 0.069 W (132 px) [0.046-0.075]; every thumbnail starts text here |
| Text block right edge | x = 0.536 W (1030 px); text never crosses the middle by more than ~4 % |
| Text block top | y = 0.13 H [0.006-0.25]; bottom y = 0.79 H |
| Face centre x | 0.67 W [0.40-0.85]; Dan always sits right of centre (only the retired EXPECTATIONS has him left) |
| Face centre y | 0.28 H [0.19-0.49]; eyes in the upper third |
| Face height | 0.19 H median; chest-up close-ups 0.30-0.37 H (DAILY INVOCATIONS, PERSONALLY, EMOTIONS, MONK LIFE, MIND., HINDRANCES); seated/full-body and two-shots 0.09-0.16 H |
| Face area | 1.4 % of frame median, 5.2 % max (close-ups) |

Two compositions only:
1. **Close-up**: chest-up, face height 0.30-0.37 H, centre x 0.63-0.73, head near the top (cy 0.26-0.31), body cut by
   the bottom edge. Default for teachings.
2. **Scene**: Dan (or Dan + guest) seated/standing in a real place, face 0.09-0.25 H, centre x 0.60-0.85. Vlogs,
   guided meditations, interviews (two monks seated, text above).

## Headline
- Font: **Bebas Neue** (`_studio/fonts/BebasNeue-Regular.ttf`), ALL CAPS, tight leading (~0.18 of size). The book
  series is the one exception: Cormorant Garamond caps (episode thumbnails only).
- 2-5 words on 2-4 lines; the key line ends with a period (`EMOTIONS.`, `MIND.`, `SAMADHI.`). Line one is often a
  small set-up (`THE 5`, `HOW TO HANDLE`, `STOP`), the key word line is the biggest (scale 1.0 vs 0.75-0.8).
- Colours: white #FFFFFF + ONE key line in metallic gold (gradient #F6C85C -> #DEA02A -> #AC7018). Measured gold
  text covers 4.4 % of the frame (median) [1.3-17 %]. Problem/solution only: problem word deep red #9B1C1C above
  (OVERTHINKERS / LET YOUR MIND REST.).
- Subline (optional, 60 % of the thumbnails): 2-5 words, Bebas at 0.35-0.5 scale, white or gold, ends with a period
  (`SAY THIS EVERY MORNING.`, `THE RIGHT WAY.`, `WITH LUANG PI RIVER.`, `GUIDED MEDITATION.`, `MY LAST DAY IN CHINA.`).
- Shadow: soft black, blur ~20 px, ~60 % opacity. No outline, no box, no sticker.
- Never more than 9 words on the whole thumbnail. It must read at 320x180.

## Light, colour, contrast
| Measure | Value |
|---|---|
| Mean luminance, left / middle / right third | 62 / 84 / 84 (0-255): the text third is ~25 % darker |
| RMS contrast (grey std) | 58 [45-72] |
| Mean saturation (HSV, 0-255) | 125 [77-203]; newer ones (2026) run 145-200, warmer and richer |
| Dominant palette | near-black #0E1314 / #19110C, dark brown #5C3E25, burnt orange #C76A19 / #E07212 (robe and sunset) |

- Left third: black-to-clear gradient (strength ~0.85) behind the text; a faint teal at the bottom-left is allowed.
- Grade: warm highlights, deep shadows, teal-shadow / gold-highlight split, haze and god rays on dramatic topics.
- Robe orange, sunset orange and the gold text are the only saturated hues; avoid blue-dominant frames unless the
  concept needs it (STOP THE STORIES lightning).

## Backgrounds (from the set)
1. Real temple / ruin / stupa, blurred or graded (HINDRANCES, MONK LIFE, EMOTIONS, IDENTITY). Default for monk talks.
2. Concept scene that shows the message, with Dan composited in front (war = PERSONALLY, hourglass = CHECKOUT DATE /
   STOP WAITING, muddy vs clear glass = REST, lightning brain = STORIES, golden aura = AGGREGATES, sunset over
   wonders = OVERTHINKING, pills vs Buddha = CANNOT BE YOURSELF). This is where Higgsfield is used.
3. Golden-hour landscape (CALM YOUR MIND, 5 MINUTES, THE 3 CHANNELS).

## Subject
Monk robe: eyes closed or looking slightly up, calm. Civilian vlogs: cap, black tee, direct to camera, mid-gesture
(pointing, 3 fingers for "THE 3"), smiling. Tattoos visible. Never a half face at an edge.

## Retired / do not copy
Yellow distressed font (EXPECTATIONS), flat amber #FDB022, Impact, the Gemini sparkle watermark (MONK LIFE II),
smoothed or AI-changed faces.
