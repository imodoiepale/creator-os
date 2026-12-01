---
name: fit-the-source-geometry
description: Every crop, scale and camera position in a render bundle must fit THIS source's frame (after rotation); never reuse another shoot's work/ scripts or hard-coded crops
metadata:
  type: feedback
  formats: [shorts, longform, meditation, book-doc, vlog360, depthme, james]
  added: 2026-12-02
  source: review (first autopilot renders, Dan IMG_4951.MOV)
---

Plan from the source's real geometry, not from a reference edit. The plan job carries `SOURCE GEOMETRY` (ffprobe:
width, height, rotation, display_w x display_h, orientation, HDR transfer). Every `crop=`, `scale=`, face/camera
position and safe zone in the bundle must be computed from those numbers, or written as ffmpeg expressions on
`iw`/`ih`.

**Why:** The first planned slate for IMG_4951.MOV (an iPhone vertical clip: 1920x1080 HEVC stored rotated -90, so
1080x1920 portrait, HLG HDR) copied the expand-mind episode's `work/` scripts. Those assume one locked 4K landscape
camera (`crop=1216:2160:...`, `B.CAM` positions). ffmpeg rejected the crop ("Invalid too big ... size") and every
render of the slate failed on the GPU.

**How to apply:**
- Read `SOURCE GEOMETRY` in the plan prompt (or run `ffprobe` on the raw) before choosing a recipe.
- A reference edit's `work/` folder is an example of the LOOK, not code to copy. Copy logic, then re-derive every
  number from this source. Grep your bundle for literal crop sizes before submitting.
- Portrait sources (display_h > display_w) need no 16:9->9:16 crop: scale to 1080x1920 and reframe only if asked.
- HDR (arib-std-b67 / smpte2084) needs the tone-map chain; SDR must not get it.
