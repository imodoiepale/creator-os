---
name: 360-vlog-framing
description: Dan's 360 (Insta360 selfie-stick) vlog framing - centred, pulled-out ladder WIDE112/MED98/CLOSE86, occasional level full-body shot, straight horizon, no seam lines; plan + sample first
metadata:
  type: feedback
---

For Insta360 travel vlogs (Shanghai, 2026-11-15), Dan asked that the virtual camera feel dynamic:
- he is always centred;
- subtle zoom-ins and zoom-outs between a wide shot (more body) and half-body or closer;
- never skewed or distorted ("my hands don't look big or my head");
- no sudden moves, no visual or sound glitches.

He also asked for a tactical plan of story, editing and sound *before* editing starts.

**Measured on his footage:** the camera is about an arm's length away on a stick. A full body needs a ~130° downward view, which makes the hand and stick grip huge.
- Ladder (flat projection only): WIDE 104° (waist up), MEDIUM 88°, CLOSE 74°.
- Face at 36-40 % from the top.
- Pannini projection and anything above 104° looked distorted.

**Update after the Shanghai sample (2026-11-15):**
- Dan: "the camera is a little too close, pull out a little more". New ladder: WIDE 112 / MEDIUM 98 / CLOSE 86, head .36 -> .39.
- He also wants the whole of him "occasionally". This is the FULL size: about 1 shot in 10, never during graphics or in dark footage.
  - Level stereographic projection with the camera kept level. The frame slides down like a tilt-shift lens, about 2.0 vertical units, with the top 13° above the cap.
  - This shows head to legs, keeps the horizon straight and keeps verticals upright.
  - The hand and stick grip show at the bottom, which is accepted.
  - Tilting a stereographic camera down curved the horizon, and Dan wants it straight.
- **Moving horizontal lines (bug, fixed):** unwrapping the 360 seam per row, relative to column 0, made one row sample the far side of the sphere whenever the frame edge crossed the seam.
  - Fix: compute longitude as `atan2(x, z_pitched) + yaw`, which is continuous over the frame, and wrap only after upsampling (`reframe.py`).
- Dark footage (a tunnel ride): measure face and forward brightness. Cover the dark stretches with the lit view ahead, the real stock clip and his own meditation B-roll, and lift the rest with gamma 1.35.

**Update after the Shanghai full cut (2026-11-16):**
- Dan: "open up the frame so I can almost see my entire body". The full-body level shot is the DEFAULT, about 70-80 % of screen time; WIDE for variety; MEDIUM rare; no CLOSE (close crops of the 5.7K sphere look blurry). Horizon always flat.
- Camera turns must be smooth and fast. The 5-sample synthetic motion blur looked choppy/hazy (ghost copies), so don't use it; the source is 30.000 fps, so render the timeline at 30 fps (converting to 29.97 dropped a frame every 33 s).
- No stock B-roll of places he is not in. Turn the 360 camera to show what he is talking about or where he is (the entrance, the tunnel, the other side). Concept B-roll only when it can't be confused with his location.
- Cut dead time when he is busy (shopping, paying, turning around with the stick); keep the scene, cut the gaps.
- A foreshadow clip goes on a white mesh/grid background in a centred, slightly rounded card with a soft drop shadow, so it reads as a flash-forward.
- Tunnel / vehicle rides: open the frame and show the tunnel; dereverb the voice in echoey spaces.

**Workflow:**
- Dan exports one 2:1 360 project from Insta360 Studio. Settings: FlowState on, Direction Lock off, Denoise off.
- I locate the clips in it by audio cross-correlation, then track his face with YuNet on wrap-padded equirect frames.

**Why:** Dan judges professionalism by centring, natural proportions and smooth motion.

**How to apply:**
- every in-clip splice changes size by one step (it hides the jump cut);
- slow eased push-ins on about one shot in four;
- show a finished 60-90 s sample before the full render.

Related: [[interview-framing-spec]], [[edit-polish-rules]], [[clean-cuts-no-repeats]].

**Update (2026-11-17, round 6):**
- Moments where the camera looks away from Dan (paying at a stall, a view) are better than staying on him. Make each one ONE held shot with no cuts and no glitches.
  - Read the raw continuously, even across audio splices.
  - Aim it on purpose: subject centre-left, with the third under any overlay graphic left open.
  - Lock it on the subject with a smoothed drift track (`shop_track.py`), plus a slow push.
- The opener after the welcome clip is centred on him from frame one, with no reveal pan.

**Vertical Shorts from 360 (Dan, 2026-11-18):** "you should see the entire me in 70-80 % of the time".
- **Full body by duration.** Head-to-feet level stereographic covers about 75 % of his on-camera time. The selfie stick at the bottom is accepted.
  - Sizes: hu 2.62 / 2.40, alternating so jump cuts read.
  - The rest is a head-to-waist shot (hu 1.92, headroom 31°), never two closer shots in a row, never longer than 8 s.
  - `assign_sizes` in `shorts/sb.py` does this.
- **Under a top-band graphic or the giant word**, keep the whole body but smaller, with sky above the head (hu 3.1, headroom 40°).
- **Text never on his face.** YuNet face boxes on the base picture (`faces` stage) move any caption unit below the chin and shrink graphics to fit above the head.
- **Tracking:** use the `tight` raw follow (0.35 s), so he stays centred every frame.
