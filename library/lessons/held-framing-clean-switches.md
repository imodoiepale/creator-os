---
name: held-framing-clean-switches
description: "Dan's Temple r3 notes - held 360 framing (no follow-pans), centred zoomed-out two-shot, grouped solo inserts with branded flare + timed whoosh, no subtitles over graphics, no subtitle shadow, full-body montage without audio bleed"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-11-25T11:08:35.449Z
---

Dan's round-3 notes on The Temple of Truth (2026-11-25):

- **No follow-pans.** "Why don't you just stabilize the camera right where it was." Every 360 shot holds still on the middle of its subjects' travel; if they drift too far, make a clean picture cut to a new held framing (a different size), not a pan. Pan only when it is truly needed, and rarely.
- **Two people walking or talking:** use the two-shot zoomed out and centred on the midpoint of both. Never a single that cuts the other person at the frame edge, or crops the taller one's head. Face tracks can lock onto statues or strangers, so check the stills.
- **Solo inserts in a conversation (the "truths"):** don't ping-pong. Let the conversation segment finish, then group the inserts (truth 2 + truth 3 back to back). Each clip should be long enough to make sense. Put an insert only in a real pause, never in the middle of someone's sentence.
- **Switching between the conversation and a solo clip:** use a branded transition (a fast yellow/white anamorphic light streak with a bloom that peaks on the cut). Put a whoosh whose peak lands exactly on the cut frame. Keep it clean and fast.
- **Subtitles:** none while a graphic or dynamic text is on screen ("do not overlay the text on each other"). No blurred shadow or halo behind the subtitles.
- **Intro montage:**
  - full body, zoomed out;
  - each line's audio stops on its last word, with no bleed into the next clip;
  - light sun-flare transitions between lines;
  - simple, clean sci-fi sound, not "all over the place".
- **Cuts:** only clean cuts. Exits must land in real silence after the last word ("you cut off some words and did not exit cleanly"). End a solo piece on its strongest complete line ("cut after I say give you the peace").

Round-4 notes (same day, on the r3 film):
- **Dan's solo selfie pieces are the exception to "hold".** He wants himself centred the whole time, even when he turns. Use a smooth follow on him (stereo FULL, hu 2.3-2.5, lag about 5°). Don't hold-lock (the stick turns with him), and avoid the 112° rect "WIDE", which stretches him. Short stutter pieces keep the same size.
- **When the selfie stick whips round mid-conversation** (people leave the frame, then swing in skewed), cover the 1-2 s whip with a held shot of the real place (his iPhone clips). Hold the two-shot before and after it.
- **"Zoom in on them but keep both in frame":** use a tighter stereo two-shot (hu about 2.1). A rect two-shot at fov 96-103 clipped Ash when they stand close.
- **Never cut an insert into someone's flow** ("Ash was in flow state there"). Group the solo truths back to back (4 + 5) at a scene change. If a speaker's restart loop is removed, keep one clean take so they aren't cut off mid-thought ("don't cut off someone unless it's unnecessary stuff").
- **Subtitles:** a thin dark outline (bord 1.6 at 1080p, black at about 80 % opacity), still no blur shadow.
- **CTA:** when he says "subscribe" in a long-form, add the black/yellow subscribe + like card (gfx/g_cta.py in Temple): top band, clicks timed on "like" and "subscribe".
- **Intro-montage cut-outs:** the matte cache must be keyed by the line's pixels. A key by line number reused stale cut-outs after reframing, and Dan noticed.

**Why:** Dan reviewed the round-2 full film and listed these as what made it feel unprofessional. He said overall "Amazing video... love it".

**How to apply:** Apply these in every long-form and interview edit: dan-masterpiece-edit, [[interview-longform-recipe]], [[360-vlog-framing]]. Implementation lives in edits/temple-of-truth/work: the held-framing lock block in full_shots.py, make_flare.py, the subtitle clear_parts in full_assemble.py, and the r3 hook4.py shot_specs.

Round-6 notes (2026-11-26, on the R5 film):
- **Never close on faces.** "When the camera is that close it feels a little low quality." No close singles at all in a 360 conversation (the rect singles at fov 50-72 read as giant faces), the closing remarks included. When you want a zoom, use the two-shot "zoomed in a little but not that much" (stereo hu 2.2; the normal two-shot is 2.25-2.6). Nobody's face may be half out of frame: run a face-at-edge check (YuNet on 5 stills per shot, `qa/r6/edgecheck.py` in Temple) before delivery.
- **Show the speaker, not the listener pulling faces.** At 1:40 the frame held on Dan while Ash talked. A held single of the speaker is fine if it is not close (Temple: rect 98 deg on Ash, Dan's face out). A stick whip right after it gets a held iPhone cutaway.
- **Solo follow turns: no motion blur.** reframe.render_shot added a synthetic horizontal blur on fast virtual pans. On a follow shot it smeared Dan himself. Follows get `nb` (no blur): a fast, centred follow.
- **iPhone HLG clips of dark interiors (carved roofs) decode too dark.** Lift them with curves `0/0 0.12/0.24 0.35/0.55 0.7/0.85 1/1` plus saturation 1.2. The title card over the same shrine stays dark: Dan likes that.
