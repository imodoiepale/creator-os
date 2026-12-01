---
name: shorts-captions-centered-synced
description: Dan 2026-11-22 Shorts text rules: every spoken word captioned on its own time, one low position, no repeats under explainers, everything truly centred with 192 px margins
metadata:
  type: feedback
---

Dan's revisions on the book-doc ep 1 Shorts (2026-11-22):
1. **Every spoken word on screen, time-synced.** Caption word times come from large-v3 run on the Short's own cut voice, aligned onto
   the script words (`shorts/build.py` `retime()`); check coverage (every spoken word captioned except under explainers).
2. **No repeated text under explainer graphics** (hedonic etc.): captions hide while a full-frame explainer or the book CTA is up.
   Dividers keep captions.
3. **One text position, low** (caption band y ~1215). No mid-screen dynamic-text overlays; their lines become the yellow key phrases.
   Text "up there" only when truly necessary.
4. **Everything truly centred on x 540** (captions, graphics, outro, CTA) with an even 192 px margin both sides (x 192-888), so the
   right side clears the social engagement buttons. Captions max 690 px wide (split, never shrink). Portrait graphics laid out in
   x 64-888 are re-rendered with `GFX_SAFE_CENTER=1` (kit.page scales 0.8447 about (888, 288)).

**Why:** he saw off-centre text, words missing or early/late, and captions doubling the graphics.
**How to apply:** any Dan vertical piece. Related: [[drive-shorts-naming]], [[clean-cuts-no-repeats]]
