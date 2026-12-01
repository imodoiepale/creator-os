---
name: asset-globs-pick-files
description: Any glob that picks an asset (SFX, music, outro, B-roll) must keep FILES with a media extension only; never take the first match blindly
metadata:
  type: feedback
  formats: [shorts, longform, meditation, book-doc, vlog360, depthme, james]
  added: 2026-12-02
  source: review (autopilot render of IMG_4951.MOV)
---

When a render script finds an asset by pattern (`glob("/assets/hub/**/*RISER*")`), filter the matches to real files
with the right extension before choosing, and fail with a clear message when nothing is left.

**Why:** A planned build.py picked its riser with `glob("/assets/hub/**/*RISER*")` and took `m[0]`. The HUB has a
folder named `RISERS` (`DAN SFX/1000+UR.FASTEDITOR SFX/336 SFX/RISERS/...`), so the "sound" was a directory: ffprobe
failed ("Is a directory") and every piece of the slate stopped 18 s into its render on the GPU.

**How to apply:**
- Use one helper for every asset pick:
  `[p for p in glob.glob(g, recursive=True) if os.path.isfile(p) and p.lower().endswith(EXTS)]`
  with `EXTS = (".wav", ".mp3", ".m4a", ".aif", ".aiff")` for sound, `(".mp4", ".mov")` for video.
- Prefer the exact files listed in `/assets/edits/lumpi-river/sfx_paths.json` (names -> paths; map
  `/Users/.../DAN FREE MIND HUB/` to `/assets/hub/`) over broad globs.
- If nothing matches, print which pattern found nothing and exit non-zero, never pass `None` or a folder on.
