---
name: giant-word-font-archivo
description: "Client 2026-11-14 - the tall stretched Bodoni giant yellow word was unreadable; use Archivo Expanded Black (wdth 125, wght 900), unstretched, two-word phrases stacked"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-11-14T09:51:59.496Z
---

Dan's client could not read the giant yellow print word (hook question word and mid-video posters) set in Bodoni Moda stretched vertically. The reference they sent was "THE UNSHAKEABLE EXPERIENCE": a wide, heavy, extended grotesk with a soft glow.

- The giant word is now **Archivo Expanded Black** (`mg/fonts/Archivo.ttf`, Google Fonts OFL, variable `wght 900` / `wdth 125`). It is not stretched, has letter-spacing -.01em, and is up to 960 px wide on 1080 vertical.
- Phrases with a space and more than 9 characters stack on two lines ("ANOTHER / MONTH", "BEST / FRIEND").
- Everything else stays: yellow #FFE300, ink texture mask, blur glow, the white-to-yellow wipe, shine, streak, and the Bodoni-H italic set-up line above.

**Why:** readability on phones beats the condensed print look; the client judged the stretched Bodoni hard to read.

**How to apply:** in `edits/night-shorts/vmg.py` this is `fit()`/`gh()`/the `.gx` class. Use the same font for any new giant word in Shorts and long-form (`mg_build.py` in lumpi-river still has Bodoni; switch it there on the next long-form). Related: [[shorts-graphics-restraint]], [[motion-graphics-references]].
