---
name: smoke-test-builder-edits
description: When a plan changes any line of a builder script (mg_build.py, shorts_render.py, render2.py, sb.py), import it and call every function you touched once before submitting the bundle
metadata:
  type: feedback
  formats: [shorts, longform, meditation, book-doc, vlog360, depthme, james]
  added: 2026-12-02
  source: review (Storyblocks re-plan of IMG_4951.MOV)
---

Edit builder scripts as little as possible, and prove every edit runs before `submit-bundle`.

**Why:** A plan switched the giant-word font in `mg_build.py` and wrote
`f.set_variation_by_axes([900, 125])   # Archivo axes: wght, wdth; return f` on one line. The `return f` sat inside
the comment, so `bm()` returned None and every Short crashed 63 s into its GPU render (after the base video was done).

**How to apply:**
- Never put code after a `#` comment on the same line; keep `return` on its own line.
- After editing, run in the bundle's `work/`: `python3 -c "import mg_build as M; print(M.bm(100), M.fit('WORD', 760, 225))"`
  (and the same for any other function or module you changed). Fonts it needs must exist at the paths it uses.
- Prefer passing a different input (font path, spec field) over editing a builder's code.
