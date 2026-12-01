---
name: great-wall-shorts-pipeline-v6
description: Approved v6 recipe for Dan's non-monk travel Shorts (Great Wall I) - the pipeline in edits/great-wall that he called "exactly like what I do"; reuse for every new raw clip
metadata:
  type: feedback
---

Approved ("absolutely amazing, looks exactly like what I do"). Reuse edits/great-wall as the template for every new Short from CLAUDE EDIT RAW FILES (II-V and later).

- Body + 3.7 s outro < 90 s; cut only filler/repeats/pauses (Whisper words, build_cut.py DROPT), never information; all speech audible.
- 16:9 source -> 9:16 via reframe.py: Viterbi face tracker, per-shot interpolation split at every B-roll window edge, drop tiny/edge-straddling samples; he stays at 45-55% across. B-roll window edges must be frame-exact from source scene cuts (diff spikes in cut_wide.mkv), else the person flashes inside the card.
- B-roll = rounded cards (CWID 1037, radius 48, black bg); add stock "supporting" cards from ALL BROLLS on whole-passage meaning where he talks without visuals.
- Text: YU white + BodoniH Bold Italic yellow, alternating with **Bodoni 72 Book Italic** (macOS /System/Library/Fonts/Supplemental/Bodoni 72.ttc face 1, saved as fonts/Bodoni72BookItalic.ttf; NOT Bodoni Moda) at 124px -0.03em, stroke 1px, SOFT shadow `2px 3px 5px rgba(20,18,0,.62),0 0 14px rgba(0,0,0,.4)`. BodoniH keeps its hard shadow.
- Entrances: wipe/type/blur/softrise/rise only. NO glitch entrance. No video glitches: scan base for diff spikes outside source cuts.
- He also wants premium Apple-like 3D icons/elements (never cartoonish), clean cinematic backgrounds.
- Leave the "the Rome" caption in Great Wall I as is (he likes it).

**Why:** he approved v6 of Great Wall I after glitch, font and B-roll corrections.
**How to apply:** copy edits/great-wall to a new folder, adapt build_cut/units/WIN/music, verify with spike scan + centering check. See [[civilian-caption-spec-measured]], [[broll-context-and-sound-design]].

**v7 additions (2026-11-05, Dan: "glitch at cuts", Short V ~18 s, Short III 3-5 s out of frame):**
- Snap EVERY cut span to whole frames in build_cut.py (`a=round(a*30)/30; b=round(b*30)/30`); fractional spans make concat/fps duplicate or drop a frame at the cut = visible micro-glitch.
- Every cut-timeline span start is a hard shot edge in reframe.py (no crop smoothing across a cut), first frame must already be centred; read frames in order for face tracking (cv2 seeking on mkv is inaccurate).
- After any re-cut, remap all hard-coded cut-timeline times (windows, ICONS, zoom beats, SFX cuts) and re-snap baked B-roll edges to source scene spikes; regenerate voice.wav and face_cands.
- Check with `tools/clean_cuts_check.py edits/<proj>`; if he is out of frame (camera turned) cover it with a fitting stock card.
- Baked East/West End title clip: show as rounded card (60 px margins) on full-screen grunge mesh (ALL BROLLS white-grunge-wall...), never include the baked tile band.

**v8 additions (2026-11-05, Dan: "even" glitches in IV ~81 s, V ~18 s picture jerks, "frames different for milliseconds = network glitch"):**
- ROOT CAUSES found: (1) joins landing INSIDE speech (clipped phoneme + jump), (2) facetrack.py using cap.set() seeking on cut_wide.mkv = stale face samples after every cut => crop whips/jerks (read frames sequentially). Both are what he perceives as "network glitch".
- Tools: `tools/cut_energy_check.py` (joins inside speech), `tools/quiet_snap.py` (move every join to the quietest frame; call refine() in build_cut.py), `tools/remap_cut.py` (re-time windows/ICONS/SFX cuts through source time after any re-cut), `tools/jerk_scan.py` (face jumps >0.035/frame, duplicate frames), `tools/clean_cuts_check.py`. Run all before delivering.
- If a join can't be fixed (continuous speech) cover it SMARTLY (Dan: Apple-level, never a random clip pasted for a few frames): extend the neighbouring B-roll card or put a semantically fitting card across the whole phrase, or place the join on his own camera cut; 20-30 ms audio fades.
