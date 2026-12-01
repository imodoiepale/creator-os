# STATUS

Updated by the danmejia-factory skill after every phase. Newest first.

## 2026-11-20 - Book doc ep 1: chapters removed, then V2 with hook montage

- Chapter cards replaced by section dividers that use only spoken words (gfx/g_divider.py). The invented title card and the early "Hedonic Adaptation" card are gone, 8 overlays reworded to Dan's exact words, NEWER/BIGGER/BETTER re-timed.
- V2 = hook montage + muted welcome clip + film (intro.py). 27,409 frames, -16 LUFS, peak -1.4 dB, body sync verified.
- Drive: DAN MEJIA/YOUTUBE LONG VIDEOS/WHY YOUR MIND ALWAYS WANTS MORE - BOOK DOC EP 1 holds the V1 4K and V2 4K. An older copy is still in SHORT CONTENT (not deleted).

## 2026-11-20 - Book doc ep 1 v2 delivered (native 4K, unique B-roll)

- Dan's review fixes (memory faceless-doc-broll-rules):
  - 1:44 compose drift fixed.
  - 173 B-roll shots, every one a unique 4K clip: 69 kept and re-downloaded, 20 HD replaced, 80 new plus 1 fix.
  - ~1 s lead-in on each shot; chapter cards >= 4 s.
- Pipeline: plan.py -> shots.py -> render.py (4K) -> normalize.py -> compose.py (frame-exact slices) -> qa_sync.py.
- Result: 26764 frames, -16 LUFS, no black or frozen frames. Drive "WHY YOUR MIND ALWAYS WANTS MORE - BOOK DOC EP 1" has 4K + 1080p only.
- Shanghai Shorts S1-S6: corrected joins plus "just rot" caption, all six on Drive.
- Voice: Fish Audio connected. Dan to record clean narration and sign edits/voice-dataset/VOICE_CLONE_CONSENT.txt for a Professional Voice Clone, then regenerate the VO.

## 2026-11-19 - Shanghai Shorts S1-S6 final + Book doc ep 1 delivered

- Shanghai Shorts S1-S6 (edits/shanghai-wisdom/work/shorts, `sb.py N stages`, `qa2.py N`): rebuilt with only real repeats and long silences cut. QA: no black, flash or frozen frames (S3 tunnel and S5 night car are dark B-roll, not black), -14.6 to -15.4 LUFS, TP at or below -1.4. Drive: SHORT CONTENT/SHANGAI WISDOM SHORTS.
- Book documentary ep 1 "Why Your Mind Always Wants More" (edits/book-doc, see memory book-documentary-project): 14:52, 1080p + 4K masters, -16 LUFS / -1.5 peak, no black or frozen frames. Drive: SHORT CONTENT/WHY YOUR MIND ALWAYS WANTS MORE - BOOK DOC EP 1 (masters + UPLOAD_NOTES.md).
- Local copies: out/2026-11-19/pending/{SHANGHAI-SHORTS,BOOK-DOC-EP1}.
- Open: Dan's OK to spend Higgsfield credits on custom music beds (currently DAN SOUNDTRAX tracks); BMW badge visible on 2 stock clips (feed_life, car).

## 2026-10-18 - Dan's rules applied; 10 Shorts (60-90 s) done

- Dan's rules (also in memory): monk footage gets the Public Sans Italic rail plus a rare caps hook and 1-2 big words. Civilian footage gets YU-Helvetica plus BodoniH italic dynamic text. Every Short is 60-90 s, hooks hard and ends on curiosity.
- Exact fonts: library/fonts/dan-exact/. Text system v3: library/dan-text (make.cjs --mode monk|civilian), library/TEXT_BLUEPRINT.md.
- 10 Shorts from 4K (slate.json "shorts60"; edits/img5277-s1..s10), 62-70 s each, plus 2 long-forms, in out/2026-10-11/pending/. Older pieces are in superseded-under-60s/.
- Tools now live in tools/ (the scratchpad was wiped Oct 16): build_slate.py, set_hook.py, finish_short.sh (locks, one at a time), bin/ffprobe wrapper.
- ROUTE civilian pieces: only route-clip2 is rebuilt in v3; the rest need civilian mode and must reach 60-90 s (source is only 108 s).
- Next: civilian-mode Shorts once there is civilian footage of Dan; @danfreemind uploads analysis is done (outfit split: data/outfit_scores.json).

## 2026-10-11 (later) - IMG_5277 batch + Dan text system

- IMG_5277 (Dan, temple, 9:50 4K): 28 shorts + 10 arcs (40s+ target; 5 came out 29-37s, to extend) + 2 long-form 16:9 (img5277-long-teaching 2:43, long-full 8:01; loudnorm -> render-loud.mp4).
- Dan text system built with HyperFrames: library/TEXT_BLUEPRINT.md, library/fonts/, library/dan-text/build.sh <edit> (tiers A rail / B punch / C yellow serif / D slam behind head via matte). Output final-dan-loud.mp4 (-14 LUFS).
- v2 pass running (bigger rail, denser B/C/D). Then collect: python3 scratchpad collect.py -> out/2026-10-11/pending/.
- Mac setup: Node 22 in ~/.local/bin (HyperFrames needs it); ffprobe trailing-comma wrapper in session scratchpad/bin.
- Learnings: whisper small misses words -> medium; silent gaps -> insert dummy 'hmm' word + span; white captions need backing over bright sky/map; clip-editors skip music unless told it is required.

## 2026-10-11 - first edits (ROUTE.mp4)

- ROUTE.mp4 (1:48, 16:9 4K, dive guide at Komodo map). Whisper small missed words -> use AI_EDITOR_WHISPER_MODEL=medium for cuts.
- edits/route: cut approved (54.9 s); style to 9:16 reel running in an agent.
- edits/route-clip1..4 (route, manta rays, day one, yellow snapper): clip-editor agents, bold zoom arrangements A-D, music none.
- IMG_5277.MOV is corrupt (moov index broken, no video decodes, ~33 s audio). Waiting for a clean copy from the user.
- YouTube refill: Shorts 101/101, long 32/33.

## 2026-10-11 - Phase 1 learn done

- `engine.py all` finished: 263 posts (129 IG reels, 101 Shorts, 33 long), 4048 B-roll clips (untagged), mind/ built.
- IG reel links scraped from user's Chrome (130 of profile; Instagram throttled further scrolling). Grid views -> data/instagram_insights.csv; `stats` re-run.
- 12 beat maps (8 IG winners, 4 controls) -> library/STYLE_BIBLE.md written.
- Blend `danmejia-mine` from danmejia3d; editor profile: instagram 9:16, creator danmejia-mine.
- Done 2026-10-11: B-roll tags (4008/4048 -> library/broll/tags.json), mind/hooks + mind/topics notes, bible updated, report Artifact https://claude.ai/artifact/GFeQbvntdYDjzxUFNMNu64 (source out/dan-mejia-playbook.html).
- Shorts now 101/101; long 29/33 refill running (data/yt_fill.log).
- Instagram profile has 553 posts; we have 130. Waiting on ~/Downloads/dan_reels.txt from the user's console snippet.
- Not done: /graphify, teardown.md per source, YouTube beat maps.
- Next: Raul's raw footage -> inbox/ and edit (needs drive reconnected or path).

## 2026-10-10 - Mac setup done, proof run started

- Mac (arm64), no Homebrew: Python 3.12 (uv), Node 20, ffmpeg 7.1 installed in ~/.local/bin
  (PATH added to ~/.zprofile). Editor doctor: Ready. Engine doctor: Ready. Use `python3`, not `py`.
- Running: `catalogue --only danfreemind --limit 20` (log data/proof.log).
- Gemini key saved (new AQ. format; setup's AIza check flags it but API returns 200).
- Proof run done: 19 Shorts measured, look.md written (179 wpm, cut every 4.9 s, punch x2.0, Montserrat lower-case captions).
- Mac quirk: run the engine as `~/.ai-video-editor/venv/bin/python engine.py ...` (auto re-launch misses on this Mac). Added opencv-python-headless + instaloader to the venv.
- Running: `engine.py all` (log data/all.log).
- Waiting on user: Instagram username for instaloader.

## 2026-10-10 - built and packaged (first PC)

- Engine built, NextWork ai-video-editor vendored at commit 3efeb61 (2026-10-08).
- Access proven: @danfreemind lists 33 long-form videos + 100 Shorts (no live streams). 100 Shorts
  exactly may be a listing cap - the catalogue stage's `list --limit 1000` will show the true count.
- Nothing downloaded or measured yet in this folder: the first PC had 15 GB free.
- Instagram: instaloader route added (config `instagram.login` + one interactive `py engine.py
  instagram` in your own terminal). Not yet run against the live profile.

## Next

1. Phase 0 on the new PC: `setup.ps1`, `py engine.py doctor`, Gemini key.
2. Quick proof: `py engine.py catalogue --only danfreemind --limit 20`, then read
   `creator-teardowns/danfreemind/look.md`.
3. Full run: `py engine.py all` (background), then Phase 1 steps 2-8 of the skill.

## 2026-11-01
- Dan's structure rules added to library/STYLE_BIBLE.md and memory (Shorts no montage; long-form montage + welcome; continuous music with soft fade over outros).
- Test renders only: out/2026-10-29/review/TEST-short-montage-v5.mp4 (outdated: has a montage, which Shorts must not have), out/2026-11-01/review/TEST-longform-montage-v5.mp4 (not yet reviewed).
- Open: study references for sound design and B-roll habits; rebuild Short without montage; long-form with CTA, whole-passage Storyblocks B-roll.

## 2026-11-02 first non-monk Short (Claude Vid, 5 AGGREGATES)
- Source: /Users/aktorking/Desktop/DAN RAW FOOTAGE/CLAUDE VID RAW/5 AGGREGATES.mp4 (2560x1440 selfie, Uluwatu, shirtless). Edit folder edits/claude-vid-5agg/ (transcript.json, build_cut.py, facetrack.py, reframe.py, make_dyn.py, broll.json, assemble_final.py).
- Output: out/2026-11-02/review/TEST-short-5aggregates-v1.mp4, 64.0 s total incl. 3.7 s outro, -16.2 LUFS, music Celestial Beings from frame 0 to the end.
- Pipeline learned: Whisper word times smear into pauses (clamp word ends); face-tracked 9:16 crop 780 px wide, face at 40 % height; Storyblocks 4K clips downloaded to library/storyblocks/video/; HyperFrames overlay front/back/neg (neg = difference-blend text); composite ffmpeg must bound every color source (d=) or it encodes forever.
- Not done: audio not heard by me; music/SFX picked by name + measurement.

## 2026-11-03 - 5 AGGREGATES v3
Dan: captions missing in places, text spacing/size/line gap not like his refs. Measured his Shorts (see TEXT_BLUEPRINT "MEASURED civilian-Short caption spec") and rebuilt make_dyn.py: continuous captions on all 167 words, 85/120 px scale, tight tracking, 94 px pitch, chest-anchored text. Output out/2026-11-03/review/TEST-short-5aggregates-v3.mp4. Audio still unheard by me.

## 2026-11-04 - v4: text -10%, in/out transitions copied from his 5 AGGREGATES edits. out/2026-11-04/review/TEST-short-5aggregates-v4.mp4

## 2026-11-04 - GREAT WALL Short I (non-monk, from 16:9 raw with baked-in B-roll) - v1
- Folder `edits/great-wall` (copy of the 5agg pipeline: tr.py -> build_cut.py -> facetrack.py -> reframe.py -> make_dyn.py -> hyperframes front render -> comp -> assemble_final.py).
- Source is 1920x1080, so reframe crops full height (607 px wide). B-roll windows are hard-coded in `reframe.py` (fill / framed card on dark blurred backdrop / box for the East-West End title cards). Tower shot swapped for the 4K original.
- Cut 95.6 s -> 82.1 s body (+3.7 s outro = 85.8 s). Removed only: "probably", repeated "This is the Great Wall... so long ago", "but you know", stray "so"/"just".
- Whisper VAD dropped "going to just carry all these materials? We're in the top of the" (26.9-29.8 s): restored by re-transcribing without VAD.
- Open question for Dan: "the Rome" at ~16 s is whisper's guess for what he says before the Colosseum B-roll.
- Music: Glass Current (picked by name/loudness stats, unheard). Output `out/2026-11-04/review/TEST-short-greatwall-v1.mp4`.
- B-roll: 123 Storyblocks clips + his hike clip + AI Great Wall clips moved from ~/Downloads to `DAN FREE MIND HUB/ALL BROLLS` (7 duplicates left in Downloads).

## 2026-11-04 GREAT WALL Short II - v1 (edits/great-wall-2)
- Source 102.7 s -> body 82.8 s + 3.7 s outro = 86.5 s; out/2026-11-04/review/TEST-short-greatwall-II-v1.mp4. Cut by audio-energy pause removal + dropped filler/repeats (word-index DROPI in build_cut.py).
- Frame-exact spans; baked B-roll windows computed from source scene cuts (mtn 3.37-7.57, titles 9.27-15.5, summit 23.17-27.1, hologram 70.07-74.63, man 78.33-end) + 5 stock cards (hike, solo walker, lost tourists, calm man, woods silhouette) from ALL BROLLS.
- 4 premium 3D icons (Higgsfield gpt_image_2_5 + remove_background, assets3d/): stopwatch, phone no-signal, target, light bulb; ~2 credits total.
- Music Warm Arpeggio; face x 0.45-0.54; no glitch spikes outside source cuts; -16 LUFS. Awaiting Dan's feedback.

## 2026-11-04 GREAT WALL Short III - v2 (edits/great-wall-3)
- Source 99.5 s -> body 79.3 s + 3.7 s outro = 83.1 s; out/2026-11-04/review/TEST-short-greatwall-III-v2.mp4. Removed only: "Hopefully, let's see, almost. We got more.", repeated "to go to school", "like I said", repeated "just by putting one foot in front of the others". Spans snapped to whole frames (no A/V drift).
- Baked B-roll (girl with money 7.63-11.67, runner feet 37.73-43.37, globe 74.7-end) frame-exact from source cuts; girl + globe swapped for the 4K/original clips from ALL BROLLS (frame-matched, offset -7.5 s / -74.67 s); runner has no original in ALL BROLLS, kept baked. 8 supporting stock cards (neurons, solo walker, idea, lost tourists x2, Great Wall route, Beijing street, tunnel light); 2 Storyblocks clips downloaded (Beijing street, GPS phone - phone unused).
- 4 premium 3D icons (Higgsfield gpt_image_2_5 + remove_background, icons/): gold coins, red location pin, light bulb, running sneaker. Keynote-style beat: bg dim + vignette, halo, spring, sheen, slow float, 1.0->1.08 push-in on the picture (zoom_beats.py -> base_z.mp4); beat ends by its caption unit's end (beats.json).
- Caption exits finish before the next unit starts (make_dyn.py END = t1-0.03). Face x 0.35-0.65 on every sampled frame; no glitch spikes outside planned card edges. Music Warm Arpeggio (unheard).
- Open: 3.4-4.5 s the raw footage shows the tunnel wall (he is out of shot in the source); "Which one/way is this viewpoint" decoded as "one".

## 2026-11-04 GREAT WALL Short V (edits/great-wall-5) - v2 delivered
- `out/2026-11-04/review/TEST-short-greatwall-V-v2.mp4` (v1 = first pass): 69.7 s body + 3.7 s outro = 73.4 s, -16.1 LUFS.
- Cut: 82.6 s source -> removed the 3.3 s silence after "Look at this", the repeat "For so long I wanted to come to China", the false start "Now it's", "and you know"; restored "I gotta enjoy here because this present moment is melting away" (Whisper missed it); dropped the 0.23 s black tail.
- Music Organlight Silence (chosen from stats: lowest onset density, warm). Voice via the clean_voice chain.
- B-roll: his baked hourglass card (frame-exact 44.57-51.07) + 6 stock cards (brain, traveller, thinker, street, anxiety, window). 3D icons (Higgsfield gpt_image_2_5 + remove_background, ~2 credits): loop, bulb, hourglass; dim 40% + vignette + glow + sheen + push-in 1.08 per beat; icons end at their caption unit.
- His baked 16:9 subscribe banner was cut by the vertical crop: patched out and replaced by a native vertical pill with the 3D bell.
- Exits finish before the next caption starts. Centring 44-54 % across (mean 50 %), no spikes outside cuts.

## 2026-11-04 GREAT WALL SHORT IV (edits/great-wall-4) - v2
- Source 113.3 s -> body 83.8 s + 3.7 s outro = 87.5 s; out/2026-11-04/review/TEST-short-greatwall-IV-v2.mp4. Whisper medium (no-VAD, words_novad.json); build_cut.py keeps word-index ranges (KEEP). Removed only: second "You don't have to think all the time", duplicate "if you're going to use your mind for something productive", "I always ask this to myself", "you know like I have a problem", "just cut", "Once you become aware it's just easier to catch yourself", "Because that's the other thing I have realized", "Just think about it. It's like sometimes", "but we gotta take a bus", repeated "you're already tired", plus pauses. Transcript fixes: gray wall -> Great Wall, ego -> goal.
- Baked B-roll (monk 0-6.07, sunbed silhouette 23.2-28.73, beach yoga woman 30.87-35.33, river man 39.97-45.9, worried man 70.4-73.33) frame-exact from source cuts; silhouette/yoga/river swapped for the ALL BROLLS originals (frame-matched offsets, 4K for the yoga clip). White mountain-silhouette baked clip (15.37-18.0, unreadable under captions) replaced by "student tearing his hair" stock. 6 supporting stock cards (blue eyes, man thinking, tower aerial, tourists walking, airplane wing (new download SBV-347448293), hourglass).
- 4 premium 3D icons (Higgsfield gpt_image_2_5 + remove_background, assets3d/): brain, target, battery full, battery low. Keynote beat: bg dim + vignette, glow, spring, sheen, slow float, 1.0->1.08 push-in; icon/dim/zoom END with the caption unit that carries the idea.
- Caption exits finish before the next unit starts. Music Organlight Silence (unheard). Face x 0.47-0.54 (5-95 pct) on every sampled frame.
- Short II v2 (2026-11-04): icons now keynote-style (dim+vignette, big spring, glow, light sweep, slow float, 1.0->1.08 face push-in) and live exactly inside their caption unit(s); captions exit before the next unit's t0 (asserted); East/West End = clean "greatwall ai.mp4" as a rounded card (60 px margins, shadow, 4.5% push-in, crop 1250/1080 so the subtitle fits) on a full-screen darkened grunge mesh; summit hiker card now the 4K original (aligned 1:1). out/2026-11-04/review/TEST-short-greatwall-II-v2.mp4
- Short II v4 (2026-11-05): every speech cut is a hard shot edge (no crop glide), clean_cuts_check: no blips, no face-less stretches, 2 minor head-motion flags; shared SFX plan. Copied to pending/GREAT-WALL-SHORTS/GREAT WALL SHORT II.mp4
- III v4 (2026-11-05): added viewpoint stock card 3.4-4.47 s (he was out of shot), every span start is a hard crop edge (no glide after cuts); tools/clean_cuts_check.py: no blips, no no-face stretches; two "sliding" flags (1.9 s, 70.13 s) are him moving in shot, shot starts framed 0.51/0.49. Copied to pending/GREAT-WALL-SHORTS/GREAT WALL SHORT III.mp4.

## 2026-11-05 GREAT WALL Short V v4 (edits/great-wall-5)
- `out/2026-11-04/review/TEST-short-greatwall-V-v4.mp4` (also copied over `pending/GREAT-WALL-SHORTS/GREAT WALL SHORT V.mp4`): 70.27 s body + 3.7 s outro = 73.9 s, -16.1 LUFS.
- Clean cuts: every span snapped to whole frames in build_cut.py (no dup/dropped frame at cuts), every span start is a hard shot edge in reframe.py, face track recomputed, all cut-timeline times remapped, baked card edges re-snapped to source scene cuts (45.033-51.567).
- Caption fix: Whisper's "Now it's" was really "(Now) it used to happen": only the stray "Now" is cut, "It used to happen / a lot to me" is on screen. All 218 spoken words are captioned.
- 8.77-9.83 s (he was out of frame, view shot) now a Great Wall stock card. clean_cuts_check: no blips, no off-centre stretches.
- IV v4 (clean cuts): cut spans snapped to whole frames in build_cut.py (old cut kept as cut_v2.json; dur 83.87 s), voice.wav regenerated, all card windows frame-snapped to the new cut's scene-change spikes, facetrack.py now reads sequentially (seeking misaligned frames and caused the crop slide after cuts), reframe splits at every span start. tools/clean_cuts_check.py: no sliding, no blips, no faceless stretches; spikes only at card edges. Delivered 87.5 s to out/2026-11-04/pending/GREAT-WALL-SHORTS/GREAT WALL SHORT IV.mp4.
- Short II v5 (2026-11-05): sequential face tracker, every join on a quiet frame (cut_energy_check 0 inside speech), 25 ms audio fades, all times remapped, source camera cuts = shot edges; jerk_scan/clean_cuts_check clean; 88.7 s. Copied to pending/GREAT-WALL-SHORTS/GREAT WALL SHORT II.mp4
- III v5 (2026-11-05): ROOT-CAUSE audio fix: build_cut.py now trims by integer frame/sample (video span = audio span exactly; before, cut_wide.mkv audio drifted up to 165 ms late via silence padding); quiet_snap joins (1 left inside speech -> 37.73 covered by a frustrated-student card, 5.77 got a longer fade); sequential facetrack.py; remap_cut re-timed everything; body 84.1 s + outro = 87.8 s. cut_energy_check 0, clean_cuts_check clean, jerk_scan flags are real body motion (tunnel 2-3 s, head turn 69.2 s).
- IV v5 (joins in silence, A/V locked): cut.json/cut_wide.mkv now frame-exact (video trimmed by start_frame/end_frame; %.3f-second trims kept an extra frame per cut and drifted the picture up to ~0.4 s from cut.json / the audio). Joins placed on quiet frames (quiet_snap, with a corrected end-side measure) + word onsets fixed against the audio envelope (before|even filler, 'and' before "I'm trying", 'you', 'but'). cut_audio.wav (20 ms in / 50 ms out fades, sample-exact vs source: 0 lag at every join) -> voice.wav with 35 ms processing delay removed. tools/cut_energy_check: 0 joins inside speech; clean_cuts_check clean; jerk_scan only 23.1 s (0.037, a jolt in his own footage). Body 85.0 s + 3.7 s outro = 88.8 s. Extra trims for length: "I'm like, okay", "so just", the filler before "and I'm trying".
- Open: voice chain (arnndn/afftdn) delays audio ~35 ms in every earlier Short's voice.wav too; remap_cut.py snaps stock windows named 'hourglass'/'girl' etc. as baked ones; I did not re-run reframe with the SPKF/median addendum (no card ends sit within 0.15 s before a source cut in IV; all checks clean).
- Short II v6 (2026-11-05): cut_wide.mkv now trimmed by exact frames AND samples (audio lag 0 ms at joins; was drifting behind picture); voice regenerated. Same picture as v5.

## 2026-11-05 GREAT WALL Short V v5 (edits/great-wall-5)
- `out/2026-11-04/review/TEST-short-greatwall-V-v5.mp4` (copied over `pending/GREAT-WALL-SHORTS/GREAT WALL SHORT V.mp4`): 73.8 s body + 3.7 s outro = 77.5 s, -16.1 LUFS.
- Root causes fixed: (1) facetrack.py now sequential-read (cap.set on the mkv gave stale first samples after cuts); (2) joins on the quietest frame via tools/quiet_snap.py, joins with <0.15 s removed or still inside speech are merged (no cut at all); the abandoned "Now" is cut at the 70 ms silence before "it"; (3) trims by integer frames/samples (audio no longer drifts: 2216 frames = 73.87 s picture = audio), 25 ms audio fades; (4) his own camera cuts (SPKF) are hard shot edges, rolling-median(5) + gaussian sigma 6/12 on the track.
- The one remaining join inside speech (41.57 s) sits inside a waterfront stock card; the "window" card now ends on his source cut (65.13). 65.13-65.57 is a stylised transition baked in his own footage.
- Checks: jerk_scan only flags that baked transition; clean_cuts_check: no blips/off-centre; cut_energy_check: 1 join (covered).
- III v6 (2026-11-05): reframe.py now treats his own source cuts as hard shot edges (SPKF = diff>25 on cut_wide), snaps stock card ends to a source cut within 0.15 s (lost-tourists card 34.133 -> 34.067), rolling-median(5) + sigma 6 on the raw track; viewpoint card starts on his cut at 3.5 s (no out-of-frame frames before it). jerk_scan: only real motion (tunnel walk, head turn 69.2 s); clean_cuts_check clean; cut_energy_check 0.

- 2026-11-05 (late): III v8 = caption "boss" -> "bus" (make_dyn.py patches the word; run_bus.sh). V v7 = stray second "it's over" (source 24.7-25.3) cut out in build_cut.py, "it" starts at source 25.76; body 73.2 s, voice regenerated, WIN/BROLL/SFX cuts/banner re-timed (-0.633 s after 18.9 s); output TEST-short-greatwall-V-v7.mp4 (76.9 s). Both copied to pending/GREAT-WALL-SHORTS/.
- V v9 (2026-11-05): raw footage has a 2-frame wrong-picture glitch at source frames 1240-1241 (41.33-41.40 s, out 34.40 s): tools/fix_glitch_frames.py replaces them with optical-flow in-betweens (a plain blend ghosted); tools/glitch_scan.py found none in I-IV. TEST-short-greatwall-V-v9.mp4 copied to pending.

## 2026-11-06 Come to Awareness guided meditation (edits/awareness)
- Raw: CLAUDE EDIT RAW FILES/Come to Awareness Guided Meditation (4K wide, Dan small in frame): proxy = 2560x1440 crop at 717,610 scaled to 1080p. References studied: library/GUIDED_MEDITATION_SPEC.md (MONK LIFE, 20 MIN sub/root, PHANGAN LATEST VERSION = newest format: ~87% B-roll, one huge negative word at a time, yellow Bodoni cue cards).
- Build: build_cut.py (17.8 s lead trimmed, only fully silent stretches >12 s shortened to 12 s + a quarter of the excess: 10 cuts; every other pause kept) -> body 887.4 s; plan_shots.py (44 B-roll shots, 609 s = 69 %, Dan 279 s = 31 % at greeting, neck/posture, 'nature of the mind', 'everything is subjective', smile, blessing + goodbye); captions_build.py (every word, Metropolis Extra Bold 150 px, difference-blend negative via mask + alphamerge; yellow BodoniH cards for Breathe in/Hold/Breathe out, mantra, key lines); montage_text.py (approved non-monk Shorts text style); assemble.py (montage 11.6 + welcome INTRO MEDITATION TABLE 4.5 + body + THANKS FOR WATCHING 2 12.8 = 916.3 s, 15.27 min). Music: CHERUBIM for montage+welcome; Organlight Silence > Glass Current > Marble Vowel > CELESTIAL BEINGS crossfaded for the body. -18.8 LUFS, peak -0.9.
- Output: out/2026-11-06/pending/COME-TO-AWARENESS/Come to Awareness Guided Meditation.mp4. Not watched/listened to by me; music chosen by stats.
- v2 (2026-11-06): colour fixed (raw is HLG/Dolby Vision BT.2020: proxy now tone-mapped zscale npl=600 mobius 0.3 + hue 8 / sat .88 / gamma .98, matched to Apple's QuickLook rendition; proxy built in 100 s chunks: proxy frame = source frame f + f//3000, build_cut.py maps that); B-roll frame-rate conversion by temporal blending (plain fps=30 duplicated frames of 24/25 fps stock: dup 17-30% -> ~0%), shaky/choppy/black-background clips removed (body-scan CGI, dew leaves, cumulus timelapse, broken waterfall file); montage re-picked (one less morning / fastest we go / awareness big-problems small), Bangkok day-to-night timelapse, supersampled push-in (no jitter); Metropolis tracking -7 at 150 px, y 585 (Dan 640); Bodoni cards only for breath cues + blessing (two-line YU lead + Bodoni word). Output out/2026-11-06/pending/COME-TO-AWARENESS/Come to Awareness Guided Meditation.mp4 (-18.8 LUFS, 916.3 s).
- v3 (2026-11-06, Dan's change list): block-wise Whisper re-transcription (retranscribe.py -> words_prepare.py: hallucinations dropped, word fixes e.g. "death will come", onsets snapped to energy) so every spoken word is captioned and timed to the voice; fast words grouped as a two-word line, never overlaid (captions_build.py); voice = rnnoise + afftdn + word gate (make_voice.py, 37 % of the track muted, only music in gaps); ONE music piece (Organlight Silence, steady 10-250 s middle looped with 2 s crossfades because the mp3 fades itself in/out and dipped to silence at the joins; fade over the last 3 s only, runs through the end screen); face-wipe pause cut (src 927.0-940.3); smile section (776-819 s) now smiling-people B-roll; 5 Dan windows, 4 very slow smooth zooms (10-14 %, pieces rendered frame-exact with cv2, needs `-fps_mode passthrough` on the mkv reader); body 869.5 s, total 898.3 s (14.97 min), -19.2 LUFS, peak -2.2 dB. Checked: no black/freeze (end screen static only), no silent seconds, spot frames. Not listened to end to end.
- v4 (2026-11-06): (1) the "colour glitch" at 1:12 was 5 frames (body 56.47-56.60) where the negative-caption stage inverted the whole picture in the full-length render only (short test renders were clean; libass/alphamerge race): body stage now runs with `-filter_complex_threads 1` and the body was re-scanned frame by frame against body_plain.mp4 (only the icon beat differs); the B-roll cut there is a plain hard cut. (2) 3D comment icon (Higgsfield gpt_image_2_5 + remove_background, golden speech bubble with three dots + red heart, edits/awareness/assets3d/comment.png) animated by icon_comment.py (dim+vignette, glow, spring+tilt, light sweep, float) on the right of Dan at body 862.0-864.15 ("put it in your comments"), overlaid under the captions in assemble.py body stage.
- v5 (2026-11-07): (1) welcome clip's own audio removed from the mix (music only under it); (2) three unintended bits cut from the finished body (trim_v4.py/trim_video.py, frame-exact, all in silence, verified by re-transcribing): the mispronounced first "So today," (0:38), a stray spoken "of" before "that you have", and an audible uncaptioned "like" in "just like illuminating" (cut from 695.80 s: starting later left a fragment Whisper still heard); body 867.7 s, total 896.6 s; (3) comment icon replaced by a HyperFrames call-to-action (dyn_cta/index.html -> cta_comment.mov, 5.45 s): comment composer ("What did you notice today?") -> subscribe card with Dan's channel avatar from DAN FREE MIND BLK END SUBSCRIBE.mp4, "Dan Free Mind / Master your mind. Live free.", cursor click -> Subscribed + ringing bell -> Like and Share chips with burst; timed to "put it in your comments / please subscribe / send this to your family"; UI sounds (button, click, notification, whooshes). Note: ffmpeg `select`/`-r` on body_plain_v3.mp4 dropped/dup'd frames (drift) - cut by decode->pipe instead. Filler scan: Whisper drops um/uh, so fillers were hunted via energy in word gaps + diffing raw vs final transcript; no other unintended repeats found (repeats like "Deep breath together" are intentional).
- Shorts (2026-11-07): 5 vertical Shorts from the finished long video, edits/awareness/shorts_build.py -> out/2026-11-07/pending/COME-TO-AWARENESS-SHORTS/ (70.0-87.1 s incl. the 3.7 s Shorts outro, -17 LUFS). Same caption look as the long-form (Metropolis Extra Bold negative one word/pair at a time, yellow Bodoni blessing cards), pauses tightened (gaps >2.6/4.5 s -> 1.8/3.0 s), Dan cropped 9:16 straight from the 4K raw (crop 1012x1800 at 1470,360 -> 1080x1920), B-roll re-cropped by subject_x (overrides SX; FACE shots get captions at y=1500), Short 5 has a sunrise cutaway. Music: Organlight Silence for 2-5, CELESTIAL BEINGS for Short 1 (the section before the meditation). Spots: S1 3.9-92.1 s, S2 217-303, S3 304-381, S4 692-783, S5 796-866 (long-form final body time). Verified: frame counts, no glitch frames, loudness; not watched end to end.
- Shorts v2 (2026-11-07): Short 1 now includes its first word "One" (window started 0.05 s too late: a 3.9 -> 3.8); Short 5 has the same HyperFrames CTA as the long video, re-laid for 1080x1920 (dyn_cta_v -> cta_vertical.mov, top of the frame above Dan's head, timed to "put it in your comments", same UI sounds); files renamed "SHORT n GUIDED MEDITATION <TOPIC>.mp4" (capitals). Folder: out/2026-11-07/pending/COME-TO-AWARENESS-SHORTS/.

## 2026-11-08 - Lumpi River interview, part 3 "The 3 Levels of Samadhi" (monk interview long-form)
- Raw: `CLAUDE EDIT RAW FILES/IMG_5375 ✅.MOV` (34:28, locked wide two-shot, HLG 4K). Dan's two earlier edits (WISDOM V4, NIMITTAS LATEST, downloaded to `edits/lumpi-river/`) cover raw 0:00-17:58; matched by Whisper n-gram mapping (`match.py`). Unedited = raw 17:58 -> 34:28 (about 16:30).
- Build (all in `edits/lumpi-river/`): `proxy_chunks.py` (tone-mapped 2560x1440 proxy of raw 1076-2070 s) -> `cut_plan.py` (frame-exact cuts, only pauses > 0.85 s trimmed) -> `plan_shots.py` (framing ladder + B-roll slots; spec in memory `interview-framing-spec`) -> `render_body.py talk|broll|concat` -> `captions_build.py` (Public Sans Italic phrase subtitles, yellow question cards, level/key cards) -> `montage_plan` + `montage_text.py` (HyperFrames) -> `assemble.py` (montage, muted welcome `DAN FREE MIND OUTSIDE WALK INTRO` (reads depthme.app), body, THANKS FOR WATCHING 2, audio, 64 SFX, CTA from `dyn_cta`).
- Audio: voice cleaned (rnnoise chain), compressor + dynaudnorm + loudnorm; final -17.4 LUFS, LRA 5.1; music: MOONLIGHT (hook) -> Glass Current looped (30-250 s, 2 s crossfades) to the end, picked drum-free by spectrogram + beat periodicity (`music_scan*.py`).
- B-roll: 25 Storyblocks 4K clips downloaded by a helper agent into `edits/lumpi-river/broll/` (manifest.json), 22 used in the body (~20 %), 2 in the hook.
- Output: `out/2026-11-08/pending/LUMPI-RIVER-LEVELS-OF-SAMADHI/LUMPI RIVER THE 3 LEVELS OF SAMADHI.mp4` (16:24) + `SEO AND UPLOAD NOTES.md` (titles, description, chapters, tags). Thumbnail not made yet. Nothing posted.
- Lessons: ffmpeg `-t` AFTER `-i` is an OUTPUT limit (cut the delayed music short): use atrim inside the filter; rawvideo pipes need `-fps_mode passthrough` or frames are dropped; overlay with `-itsoffset` can add trailing frames: force `-frames:v`.
- Cleanup 2026-11-08: deleted old exports/drafts in `out/`, 44 GB of finished work folders (`edits/img5277-*`, `edits/great-wall*`), the Storyblocks stock in ALL BROLLS/Downloads. The Awareness long-form (v5) was rebuilt from `edits/awareness/mix/` after being deleted.

## 2026-11-08 - Luang Pi River "Levels of Samadhi" v2 (the name is Luang Pi River, not Lumpi)
- Output: `out/2026-11-08/pending/LUANG-PI-RIVER-LEVELS-OF-SAMADHI/LUANG PI RIVER THE 3 LEVELS OF SAMADHI.mp4` (13:07, 1.49 GB, -18.0 LUFS, peak -0.8). Thumbnail not made. Nothing posted.
- Build in `edits/lumpi-river/`: `cut2_plan.py` + `extra_cuts.json` (word-level edit), `voice2.py` / `voice2_cutonly.py` / `mute_fillers.py` (dereverb, phrase levelling), `textures.py` + `mg_build.py` (print-texture motion graphics, spec from `plan2_shots.py`), `render2.py` (pieces4), `captions2.py`, `hook2.py`, `assemble2.py` (mix2). Caption QA: `transcribe2.py`, `capcheck.py`, `capvote.py`.
- Whisper silently drops fillers: check a finished cut with a second transcript and short-clip votes. "from a nap" was really "from an app" (cut, Dan's product).

## 2026-11-09 - Luang Pi River v3
New intro (`hook3.py`, Dan's text placement + giant word behind speaker, every word animated, sunset flash + camera click, flare riser into welcome), dark SFX palette, CTA restyled on print textures and moved above the heads, tags updated, cut-outs cleaned (`matte_tools.py`). Output replaced in place: 13:07, 1.50 GB, -18.0 LUFS, peak -1.3. Nothing posted; thumbnail still not made.

## 2026-11-09 - Luang Pi River v4, style locked in
Final: `out/2026-11-08/pending/LUANG-PI-RIVER-LEVELS-OF-SAMADHI/LUANG PI RIVER THE 3 LEVELS OF SAMADHI.mp4` (14:45, 1.65 GB, -18.0 LUFS, peak -1.3). Thumbnail not made; nothing posted.
- Music: generated drum-free 10-minute instrumental (ElevenLabs Music v2.5 via Higgsfield, 87 credits) `edits/lumpi-river/music_body.mp3`, joined once with an 8 s crossfade. Storyblocks plan does not include music downloads.
- Cuts: relevant lines restored, "Is it still level one?" removed, natural joins, big-type beats land together, captions on every word including list and NIRVANA cards, 37 caption corrections after a second transcript and three-model vote.
- Style locked: skill `.claude/skills/dan-cinematic-edit/`, toolkit `tools/cinematic/`, summary in `library/STYLE_BIBLE.md`, pointer in `CLAUDE.md`.

## 2026-11-09 - Luang Pi River v5 (audio pass)
Dan flagged glitches and silences (5:27, 7:07, 7:25, 11:32). Cause: Whisper's word times smear, so long silences stayed inside sentences and some cuts hit real speech. `cut2_plan.py` now cuts on speech regions measured from the cleaned voice; where no clean silence exists the word stays (some "you know"/"like" kept and captioned). Clear 0.55 s beat at speaker changes. Body music -2 dB (generated track kept; Dan accepted it; Cascading Raindrops is not on our Storyblocks plan). Same output file.

## 2026-11-09 - Luang Pi River v6 (last two notes: montage SFX, cut-outs)
Final: `out/2026-11-08/pending/LUANG-PI-RIVER-LEVELS-OF-SAMADHI/LUANG PI RIVER THE 3 LEVELS OF SAMADHI.mp4` (14:40, -18.0 LUFS, peak -1.3). Waiting for Dan's approval; nothing posted; thumbnail after approval.
- Hook montage: repeated HUD effect down to one per segment (three total), emphasis glitches removed.
- Cut-outs: BiRefNet portrait at 1024 on every third frame, flow between keys, no exclusion zones. Six body beats plus the hook's two giant-word shots re-rendered. Key mattes cached in `edits/lumpi-river/matte_cache/`, safe to clear once approved.
- A first attempt failed on the model's fixed input size and overwrote the final with a 3.5-minute build. `chain11.sh` now aborts on errors and only replaces the final after a length check.

## 2026-11-09 - Luang Pi River Shorts (six) and long-form Media Offline fix
Shorts: `out/2026-11-09/pending/LUANG-PI-RIVER-SHORTS/` (six .mp4 + caption .txt, 69-86 s, about -17 LUFS, every frame scanned, big-word margins 93-133 px). Long-form replaced in place after removing two baked-in Media Offline frames at 0:39 (880.3 s, -18.0 LUFS). Waiting for Dan's approval; nothing posted; long-form thumbnail after approval.
- Toolkit: `edits/lumpi-river/shorts_*.py`, copied to `tools/cinematic/`; recipe in the `dan-cinematic-edit` skill. `matte_cache/` and `shorts/s*/p*.mp4` are safe to clear once approved.

## 2026-11-09 - Luang Pi River Shorts round 2 and quieter SFX
All six Shorts replaced in `out/2026-11-09/pending/LUANG-PI-RIVER-SHORTS/`: print-style opening question held 6-7 s, subtitles 56 px, subscribe card on Dan's chest at "YouTube channel", SFX -5 dB plus per-effect cap (`sfx_tame.py`). Long-form audio remixed the same way and replaced in place with the picture stream-copied (880.3 s, -18.0 LUFS). Waiting for Dan's approval; nothing posted.

## 2026-11-09 Come to Awareness Short 3: blue captions on the cherry-blossom shot
- Dan could not read the negative text over the blossom river shot (11.9-20.5 s). Words on that shot only are now see-through blue (`edits/awareness/shorts/s3_blue.py`); B-roll, timing, audio and every other caption unchanged. Output: `out/2026-11-09/pending/COME-TO-AWARENESS-SHORTS/SHORT 3 GUIDED MEDITATION YOUR ONLY JOB.mp4`. Long-form has the same shot with the same faint negative text (body 5:16-5:24); not changed, offered to Dan.
- Same day: Short 3 captions set to one size (140 px, `WORD_SIZE` in `edits/awareness/shorts_build.py`; was 170 single words / 128 pairs). Two pairs too wide for one line stack at the same size. Blue section kept. Shorts 1, 2, 4, 5 still have the mixed sizes; offered to Dan.
- Same day, round 2: all five Awareness Shorts re-burned at one caption size (120 px), two-word captions always side by side, none stacked (`edits/awareness/shorts_recap.py`; "human experience" in Short 4 plays as two single words because it would not fit). Picture, cards, CTA, outro and audio unchanged. Short 3 keeps blue on the blossom shot. Long-form: same blue on the same shot (body frames 9474-9731) by re-encoding only keyframe range 9469-9922 (`edits/awareness/lf_blue/patch.sh`), audio identical, 26,896 frames as before. Finals in `out/2026-11-09/pending/COME-TO-AWARENESS-SHORTS/` and `.../COME-TO-AWARENESS/`; the 2026-11-06 long-form is left in place until Dan approves.

## 2026-11-10 Voice-only WAVs for training a voice model
- `edits/voice-dataset/make_voice_dataset.py` -> `out/2026-11-10/pending/DAN-VOICE-TRAINING/`: GREAT WALL (the five unedited recordings through the approved clean_voice chain, joined in order, 7:35) and COME TO AWARENESS (finished cleaned body voice, 7:32). Pauses over 0.4 s shortened to 0.3 s, no words cut (`verify.py`: Whisper word counts before/after 1479/1481 and 1259/1253, differences are Whisper wording). 48 kHz 24-bit mono; -16.0 / -17.1 LUFS, peaks -3.6 / -1.5 dBFS, no limiter.

## Voice clips for Fish Audio (2026-11-10)
- 17 WAV clips, 45-60 s each, 14:40 total (01-06 hand-picked best 5:09; 07-17 the rest of both files, Dan asked for ~15 min; 09 joins two Great Wall passages) + matching .txt transcripts in `out/2026-11-10/pending/DAN-VOICE-TRAINING/CLIPS 45-60s/`: 4 Great Wall (teaching/talk), 2 Come to Awareness (welcome + teaching, normal voice). Cut on the quietest point of a pause, edges re-transcribed clean, -16 to -17.6 LUFS. Scripts: `edits/voice-dataset/transcribe_words.py`, `pick_clips.py`, `cut_clips.py`.

## Night monk interview voice, CLV2 (2026-11-11)
- Dan's two pro-camera night monk videos moved from Downloads to `CLAUDE EDIT RAW FILES/NIGHT MONK FOOTAGE (pro camera)/` (CLV2-2112.MP4 51 min, ireA2226.MP4 52 min; 1080p25, PCM 48 kHz).
- CLV2 voice for Fish Audio: `edits/voice-dataset/clv2/build_clv2.py` (declip + highpass + light denoise, Dan only, pauses to 0.3 s, -16 LUFS with a gentle -1.5 dB limiter). 51.3 min raw -> 40.2 min of Dan; 46 clips of 45-60 s + .txt each and the whole file in `out/2026-11-11/pending/DAN-VOICE-TRAINING/CLV2 NIGHT MONK INTERVIEW/`. Off-camera questions (20-40 dB quieter), crew chatter and the end chatter removed.
- Night interview Shorts audit (2026-11-11): the 17 finished Shorts (3 Drive folders, downloaded to `edits/night-shorts/done_shorts/`) were matched to the CLV2 transcript (`match_shorts.py`, `gaps.py` -> `coverage.md`). ~19 min unused; 8 new Short picks (nothing MIT-related, Dan 2026-11-11) in `edits/night-shorts/PLAN.md`.
- Night monk Shorts built (2026-11-12): 7, not 8 (the 8th would be under 60 s). `edits/night-shorts/` slate.py (spans) -> prep.py -> transcribe_cut.py -> beats.py (graphics, B-roll, music) -> build.py <sid> plan|base|mg|words|final; replan.py keeps unchanged pieces. Audio from CLV2 only (ireA muted). Close/wide camera alternation on every splice; every top graphic (key, chips, timer, chain, calendar, reframe) sits over the wide shot, with the wide zoom alternating at a splice (1.0/1.12/1.22, top-anchored); calendar is compact in the headroom. Public Sans Italic 56 captions, giant Bodoni words behind Dan (BiRefNet), B-roll in rounded cards, outro. 62-80 s each, about -17 LUFS. Delivered to `out/2026-11-11/pending/NIGHT-MONK-SHORTS-NEW/` with SHORTS CAPTIONS.txt.

## Night monk Shorts v2 delivered (2026-11-12)
Dan's notes on v1: a frozen screen in Short 1, a doubled "so" in Short 2, cuts must be clean, no dead pauses.
- Cause of the doubles: the planner replayed up to 0.3 s of audio where two kept passages touched. `slate.py` now joins them at one quiet point and asserts no audio is played twice.
- Every spoken repeat/stutter is cut on the voice energy (hand edges in SLATE tuples: raw cut-in/out), checked with `repeat_check.py`. Pauses tightened (`tighten()`: 0.12 s lead, 0.14 s tail, gaps > 0.30 s become ~0.26 s).
- Picture: every voice splice is a picture cut (`build.py plan`); giant-word shots punch in at an inner splice (`zc`); top graphics are clipped to their wide shots in `final()`.
- Frozen B-roll replaced (n1_monk_walk, Storyblocks 353093841); near-still clips get a stronger push; the outro end card gets a slow push.
- Four Shorts extended with unused lines to stay at 60 s or more. Lengths 1:01-1:09.
- Captions: chunked Whisper with a completeness check and a mishearing fix list (`transcribe_cut.py`).
- Delivered to `out/2026-11-11/pending/NIGHT-MONK-SHORTS-NEW/`; v1 kept in `edits/night-shorts/work/v1_delivered/`.

## Posted-files cleanup (2026-11-12)
- Matched every local video against today's @danfreemind uploads (by transcript and length). Report: `work/posted_audit/POSTED_FILES.md`.
- Moved 273 files (14.4 GB) to the macOS Trash (Finder "Put Back" works); the list is in `work/posted_audit/trash_list.txt`:
  - posted finished videos;
  - IMG_5277 and DA NANG WISDOM FULL raw;
  - the teardown mp4 downloads. The teardown analysis json files are kept.
- Kept on purpose:
  - `IMG_5375 ✅.MOV`, the raw for the unposted Luang Pi River long-form and Shorts;
  - `edits/night-shorts/done_shorts`, at Dan's request (night Shorts);
  - all of the night monk raw and v2 Shorts.
- Instagram posts after 11 Oct could not be checked (no IG login).

## Night monk Shorts v3 (2026-11-12)
- Dan's feedback: too much angle/zoom switching, use his subtitle style, keep the message whole, never cover his face.
- Framing study of his 17 night Shorts (`edits/night-shorts/framing_study.py`, `study2/`; memory `night-shorts-framing-measured`): one fixed size per camera, 3-6 s holds, same-framing jump cuts.
- `build.py` plan rewritten (DP shot planner, fixed framing), subtitles Public Sans Italic 56 #FDF0CE bottom, graphics moved into the headroom (`vmg.py`: hook, timer, calendar, chips, chain, reframe), `facecheck.py` added (all clear on all 7).
- Restored lines in n5, n6, n7 (`slate.py`). Loudness -16.2 to -17.0 LUFS, no frozen frames, every spoken word captioned.
- Delivered to `out/2026-11-11/pending/NIGHT-MONK-SHORTS-NEW/` (v2 moved to `edits/night-shorts/work/v2_delivered/`). Nothing posted.

### Night Short 1 revision 2 (2026-11-12, Dan's second review)
- Restored the cut-out story after "you're just like sitting" ("...it looks like you're doing anything... lazy people, just like this. But then I realized it was deeper than that."), CLV2 17:08-17:26. The same lines are also in the older posted "WHY DO YOU MEDITATE" quickfire Short. "So yeah" now starts whole; the old cut landed on "yeah".
- First B-roll (brain) now 6 s, through "let it go". SILENT held until "really profound teacher", sub-line on "really".
- New B-roll: n1_healthy (Storyblocks 349077837, man jogging toward camera), n1_grateful_arms (353065888, arms raised in joy), n1_monks_sit (Dan's own A0010039, monks sitting still). Key card "But then I realized it was *deeper* than that."
- 82.4 s, level 4.2, 13.4 Mbps, -16.7 LUFS, 0 freezes, face check clear. Previous version: edits/night-shorts/work/v3b_delivered/. Shorts 2-7 untouched, waiting on Dan.

### Night Shorts 2-7 revision 2 (2026-11-12): Dan's Short 1 notes applied to all
- Every Short: B-roll checked against the line it covers (literal, positive, centred); Dan's own Drive footage for his personal/meditation moments (one or two per Short, steadiest windows); giant words held through their line (`until`/`sub_at`); all digits Metropolis (timer, calendars, 2019).
- n2: cut-in no longer lands mid-"external"; n2_sit -> n2_mind_city (head with city), + n2_smile_med. n3: n3_alms -> his own foreign-monks line; n3_simple dropped (he looks at his robe on "they just wear these"). n4: his dark hall (4 am), his eyes-down sitting, him with a fellow monk (brotherhood); chips moved up off the card. n5: his golden hall meditation, n5_deep_med for "observing these thoughts", n5_city_crowd for "millions of people". n6: n6_crowd_walk -> n6_happy_sit. n7: his own meditation for "I want to meditate more".
- All: level 4.2, ~13.3 Mbps, -16.2 to -17.0 LUFS, 0 freezes, face check clear. Previous versions in edits/night-shorts/work/v3b_delivered/.

## Night monk Shorts - revision 3 (2026-11-13)
Dan's notes on all 7 applied and delivered to `out/2026-11-11/pending/NIGHT-MONK-SHORTS-NEW/` (rev 2 backed up in `edits/night-shorts/work/v3c_delivered/`).
- All skewed yellow sticker chips removed; at most 2 top key lines per Short; n4 compare bars replaced by course B-roll; n3 2019 route card shortened; n7 calendar removed.
- n4 brotherhood ending restored; n5 "my my my" -> one "my"; n7 "so- so" stutter cut, B-roll starts at "That's why" (covers lean-out), ends on "So yeah, thank you guys."
- Facing camera re-centred per shot; pauses tightened to 0.42 s max.
- QA: level 4.2 / ~13 Mb/s, no freezes, -16.2 to -16.9 LUFS, face check clear on all 7. Nothing posted.

## Night monk Shorts - revision 4 (2026-11-14)
Client feedback: the giant yellow word (opening questions + mid-video posters, WAKE UP, REFRAME) was hard to read in stretched Bodoni.
- Now Archivo Expanded Black (Google Fonts OFL, `mg/fonts/Archivo.ttf`, wdth 125 / wght 900), unstretched; two-word phrases stacked. Same yellow, ink texture, glow, wipe, shine and motion. Code: `vmg.py` `fit()/gh()/.gx`.
- Short 2: gym B-roll replaced with Dan's own footage (`~/DAN FREE MIND HUB/DAN BROLL (Drive)/GYM B-ROLL/MVI_3849.MP4` 14.0-19.2 crunches, 49.5-56.3 dumbbell curls; tripod, steadiest windows). MVI_3850 barbell curls and MVI_7878 treadmill were handheld/shaky, not used.
- Rev 3 files backed up in `edits/night-shorts/work/v3d_delivered/`. QA: level 4.2 / ~13 Mb/s, no freezes, -16.2 to -16.9 LUFS, face check clear. Nothing posted.

## Disk cleanup (2026-11-14)
With Dan's approval, permanently deleted ~120 GB (disk 99% -> 71%, 127 GB free). List: `work/cleanup_2026-11-14.txt`.
- Luang Pi River + Come to Awareness render leftovers (mp4/mov/mkv/f32/npy, big wavs, matte caches). Scripts, json, notes, models kept; finished videos in out/ kept.
- Night Shorts old backups (v1, v2, v3b, v3c delivered, n1/n2 backups, mg_rev3). Current + v3d kept.
- edits/route, route-clip1-4, claude-vid-5agg removed entirely.
- CapCut cache cleared (projects untouched).
Raw moved out of Downloads: meditation -> `DAN FREE MIND HUB/CLAUDE EDIT RAW FILES/Monk Life Guided Meditation/`, gym clips -> `DAN FREE MIND HUB/DAN BROLL (Drive)/GYM B-ROLL/`.

## Guided Meditation Monk Life v2 (2026-11-14) - edits/meditation-v2
Reordered the posted edit (no rebuild): hook+welcome (0-23.633) -> meditation (215.267-551.267) -> talk (23.633-215.267) -> outro/end card (551.267-end). Frame cuts at 30 fps: 709 / 6458 / 16538.
- Note card (HyperFrames, `mg/note`), black paper + yellow Archivo, top-right 3.0-8.0 s (Dan's head is top-right 1-3 s).
- Audio: fades at joins; meditation music fades out over the 1.3 s after "focusing on your breathing"; outro music J-cut fades in under the last second of the talk. Whisper check of all three joins clean. -18.5 LUFS like v1.
- Warm light flash (screen blend) added at meditation -> talk to match his own flashes at the other two joins.
- Demucs install was refused by the permission check, so music was not separated; joins use fades instead.
- Delivered: `out/2026-11-14/pending/GUIDED-MEDITATION-MONK-LIFE-V2/` with chapters in UPLOAD NOTES.md. Scripts: `render_v2.sh`, `flash_v2.sh`.

## Guided Meditation Monk Life v3 (2026-11-15)
Client: intro -> meditation join not natural, audio cleanliness/levels mismatched. Intro line (12.5-23.6 s) rebuilt from raw IMG_5277 (offset +0.06669 s) through `edits/meditation-v2/work/voicematch.py` (EQ + expander learned from v1 meditation head, raw offset +10.20043 s); per-phrase level ride to -15.5 dB p90; meditation now starts at v1 frame 6452 with 8-frame dissolve into v1's flash peak (6460). Talk head (to 34.95 s) also clean raw; v1 music bed fades in at the "every day." pause. Whole-mix limiter -1.6 dBFS. Scripts: `render_v3.sh`, `work/build_audio_v3.py`, `work/limit_final.py`. Delivered `out/2026-11-15/pending/GUIDED-MEDITATION-MONK-LIFE-V3/` (570.5 s, -18.5 LUFS, -1.2 dBTP, no freezes, joins Whisper-checked). v2 in 2026-11-14 is superseded.

## Guided Meditation Monk Life v4 (2026-11-15)
Client: the 6:00 join (meditation -> message) still not natural; start on a clean "Remember". Talk now starts at v1 frame 714 ("But" ends 23.80 s); "but" painted out of the burned caption (wall plate `work/plate_a.png` at 388,898, frames 714-830); meditation-end music fades linearly in dB from 549.62 with clean raw room air (raw offset +28.00107, rumble high-passed, at talk-pause level) carrying into "Remember". Scripts `render_v4b.sh`, `work/build_audio_v4.py`, `work/limit_v4.py`. Delivered `out/2026-11-15/pending/GUIDED-MEDITATION-MONK-LIFE-V4/` (570.33 s, -18.5 LUFS, -1.2 dBTP, no freezes, Whisper: "...focusing on your breathing. Remember, the goal here..."). v3 superseded.

## Shanghai Wisdom - Yuyuan Garden and the Bund (2026-11-15, planning)
13 Insta360 .insv clips (23 min) extracted to `Documents/DAN FREE MIND HUB/CLAUDE EDIT RAW FILES/Shanghai Wisdom - Yuyuan Garden and The Bund/RAW 360 insv/`, renamed NN_D1/D2_<local time>_<orig> (RENAME_LOG.txt); zips moved to Trash. Transcripts + contact sheets in `edits/shanghai-wisdom/work/`. Plan `edits/shanghai-wisdom/PLAN.md` (story order Bund -> tunnel -> Pudong -> Yuyuan night; 7 Shorts; 5 decisions pending from Dan). Day clips have wind rumble (<150 Hz, ~6 dB SNR); Dan on back lens (stream 1).

## Shanghai Wisdom long-form: started (2026-11-15)
- Dan's decisions:
  - story order is my call;
  - clip 04 short and balanced;
  - fix slips via meaning;
  - FlowState export from Insta360 Studio;
  - long-form first.
- `edits/shanghai-wisdom/STORY.md`: paper edit. Hook (12 / 07 / 05) → Bund 05 → 06 → bridge 07 → pay 08 → tunnel 09-12 → Pudong 13 → night 01 / 03 / 02 / 01 → honest take 04 (balanced) → CTA → callback "everything has a checkout date" (05 96.8-103.6).
- Running:
  - 48 kHz 24-bit audio extraction (`work/audio48/`);
  - large-v3 transcripts (`work/tx2/`);
  - Storyblocks B-roll agent (`broll/manifest.json`).
- Waiting on: Dan's FlowState 360 MP4 exports into `.../Shanghai Wisdom - Yuyuan Garden and The Bund/FLOWSTATE 360 MP4/`.
- 2026-11-15 Shanghai: FlowState 360 export located (audio xcorr), face track done, renderer `work/reframe.py` (adaptive smoothing, headroom, motion blur on pans). **Checkpoint A sample** (77.8 s, Bund opening -> walk to Pudong) in `out/2026-11-15/pending/SHANGHAI-WISDOM-SAMPLE/` awaiting Dan's approval before the full edit.

## 2026-11-16 - Shanghai "Everything Has a Checkout Date" (360 vlog) - FULL BUILD DONE
- Final 4K + 1080p preview in `out/2026-11-15/pending/SHANGHAI-WISDOM/` (17:07, 30,767 frames exact, -15.7 LUFS, peak -1.5 dBFS, no black/freeze).
- Built from `edits/shanghai-wisdom/work/` (full_edl -> full_voice -> full_tx -> full_plan -> full_shots -> render_full -> full_gfx/hook/caps/audio -> full_assemble -> finish.sh).
- Dan's sample notes applied: pulled-out ladder, seam-line fix, occasional level full-body shot, straight horizon.
- Render lesson: run `caffeinate` for long encodes (idle sleep froze them); graphics load via `movie=` in the filter graph, max 2 encoders at 4K.
- Next: Dan's review of the preview.

## 2026-11-16 (later) - Shanghai v2 in progress (Dan's review of v1)
- Edit: "futuristic" finishes before the skyline beat; "I can walk, I can breathe, I can just be free" restored; 8 information passages restored
  (see full/removed_audit.txt); strategic dead-air squeeze (busy scenes only, word-guarded, tx_local precise timings); 16:18 body.
- Voice: per-clip dereverb (clean2/, stronger in tunnel/vehicle), 30 ms crossfades at joins, gentle expander, phrase levelling.
- Camera: 30 fps native; FULL body ~73 % of Dan time, no CLOSE; glide path (<=28 deg lag); ghost blur replaced by directional pan blur;
  robust face-track (stranger faces at 15:52 / vehicle no longer spin the camera); stock of other places replaced by real 360 turns.
- Foreshadow card on white mesh (reframe.render_card); montage rebuilt (hook4.py: giant Archivo word behind cut-out Dan + word captions).
- Graphics: new black/yellow animated explainers being built by a helper into full/mg2/ (manifest.json).
- Next: 90-140 s sample for Dan, then full render (render_full.py, full_assemble chunks, finish.sh).
- Blocked/optional: DeepFilterNet install for stronger voice cleaning was denied by the permission check; ask Dan.

## 2026-11-17 cleanup (Dan asked to free space)
- Deleted: Shanghai v1 film + samples (out/2026-11-15), frozen v2 files (out/2026-11-16, replaced by v2c), old work intermediates, 98 unused shot renders; edits/night-shorts and edits/meditation-v2 work folders (their finished videos stay in out/).
- Kept/moved: shared fonts -> library/fonts (scripts repointed), Dan's 17 finished Night/Monk/Meditation Shorts -> library/reference_shorts, night-shorts SFX lists -> library/sound/.

## 2026-11-17 Shanghai v2 FINAL delivered
- out/2026-11-16/pending/SHANGHAI-WISDOM-V2/: 4K master + 1080p preview, 16:47, -15.8 LUFS / -1.7 dBTP, 30218 frames, black/freeze scan clean.
- QA fixes after the first v2 build: 16 stale 29.97 fps B-roll shots (caused long freezes) re-rendered at 30; stutter cut "the... the subway";
  14 caption doubles fixed; black tunnel-car shots covered with real tunnel light show + Dan's own meditation B-roll; shots < 12 frames merged;
  17 turn shots get a tighter follow (lag 12/8) so Dan stays in frame; giant montage words sit in front of Dan (FUTURE was hidden by his head).
- Pipeline now asserts every shot is 30/1 with the planned frame count before assembly (finish_v2c.sh).

## 2026-11-17 - Shanghai v2 FINAL (Dan's notes round 3) - delivered
- Fixed: montage giant words now behind Dan's head; "future" no longer clipped (was cut mid-word); 1:10 glitch; 4:07 "superstitious" whole;
  7:15 "this is how it looks" = clean escalator view; tunnel voice: lighter dereverb + level ride on the entry; tunnel ride light show
  centred (optical-flow tunnel axis), Dan 54% / light show 44% / B-roll 2%; 16:16 "so beautiful" whole + mall view; also cut the
  "so if you guys, if you guys" and "the... the amount" stutters at the close.
- QA: every shot 30 fps / planned frames, 0 freezes, 0 black, -15.8 LUFS, peak -1.7 dBFS, full large-v3 doubled-word scan
  (remaining repeats are Dan's own natural speech inside single takes: pudong pudong, complaining complaining, or or, is is, you you,
  these these, beautiful beautiful, and and, but but, for for).
- Final: out/2026-11-16/pending/SHANGHAI-WISDOM-V2/ (4K + 1080p preview), 16:45.
- Cleanup: deleted work copies of final/preview, video.mp4, 47 unused shots. Kept body chunks + current shots so a tail fix
  rebuilds in ~25 min (finish_v2f.sh pattern: edit -> caps -> plan -> shots -> rebuild only changed chunks).
- 2026-11-17 v2h (Dan round 4): intro opens on "These people, they're living in the future" (no "because", no empty arcade frame);
  "through traveling" insert = walking_free traveller, ~1.6 s (was the tunnel); 16:16 "so beautiful" + 0.78 s breath, mall view held;
  16:19 "China" rings out 0.9 s, soft white flash + click into the morning; tunnel voice: clip 12 is now raw + highpass + afftdn
  (no dereverb), underwater lines +16 dB with strong denoise, the +12 dB entry ride removed (was "trashy"), +3.5 dB on the first second
  only; music +9 dB through the light-show beat. Levels: underwater -17, entry -20, ride -18.6, body -18.4. Final 16:46 in pending.

## 2026-11-17 Shanghai v2i (round 5, Dan)
- Intro line 2 "they will say oh this is witchcraft" -> "You don't have to do things. You get to do things." (07 203.40-206.45), giant word GET TO, captions "You GET TO" / "do things."; plane insert dropped. Hook 10.23 s, PRE 18.3.
- Body opener (05 0.62) centred on Dan from frame one: reveal pan removed, light-smoothed raw track (`tight` in reframe.py).
- Alipay counter (08 40-62): POV cutaways removed; level full-body on Dan with extra headroom (hu +1.0, hroom 40). Graphics unchanged.
- QA: 30124 frames, 0 freeze/black, -15.8 LUFS, peak -1.8; hook lines within 1.5 dB. Old v2 files in pending replaced; work copies deleted.

## 2026-11-18 Shanghai v2j (round 6, Dan) + master skill
- Alipay payment (08 39.72-61.58, ~5:25-5:42): back to looking away from Dan, as ONE held shot with no cuts (picture read continuously across the audio splices).
  - Aimed with the seller centre-left and the right third open for the unchanged Alipay phone graphic, slow push 98->90.
  - Locked on the stall with a smoothed drift track (`shop_track.py` -> `full/qa/shop_track.json`, `trk` in `reframe.py`).
  - The 0.4 s and 0.6 s Dan slivers before it are gone.
- 12:37 "So crazy, bro." restored after "Everything is clean." (`full_edl.py` 02); the repeat "So crazy." stays out. Every other join near 12:39 sits in silence.
- QA: 30186 frames, 0 black/freeze, -15.8 LUFS, peak -1.7 dBFS; shop contact sheet and 12:30-12:50 re-transcription checked. Pending v2 files replaced.
- Docs and skill:
  - `library/WORKFLOW_360_VLOG.md` is the full raw .insv -> film process.
  - STYLE_BIBLE has a "360 travel vlog" section; START_HERE and CLAUDE.md point to them.
  - New master skill `.claude/skills/dan-masterpiece-edit/`: SKILL.md, references (workflow-360, style-system, assets), and scripts (template toolkit with `project.json` paths, `new_project.sh`, `doctor.py`). Also installed in `~/.claude/skills/` and zipped at `library/dan-masterpiece-edit-skill.zip`.
- Disk: about 23 GB free. A new project needs space cleared first (`doctor.py` flags it).

## 2026-11-18 Long-form caption fix (v2k) + Shanghai Shorts started
- **Long-form v2k:**
  - v2j had skipped `full_caps.py`, so every caption after 12:37 showed 2 s early and "So crazy, bro." had no caption.
  - Captions regenerated with the restored words injected; chunks 6-9 rebuilt (the chunk layout changed with the captions); pending replaced.
  - QA: 30186 frames, 0 black/freeze, -15.8 LUFS. The rule is now in the workflow doc and the skill's finish template.
- **Shorts:**
  - Dan picked 1-6: checkout date, you get to, own best friend, how to pay, apps for China, 24 hours in Shanghai.
  - Pipeline: `edits/shanghai-wisdom/work/shorts/` (`sdefs.py` definitions, `sb.py` stages, `run_s.sh`, `stills.py`). Each Short is cut from the approved long-form segments.
  - Vertical framing: head-to-torso level stereographic with sky above, `tight` follow so Dan is centred. Head-to-feet puts the selfie stick across the bottom half.
  - Long-form black/yellow beats are re-timed and cropped into the top band over a soft shade. The giant Archivo word sits behind the BiRefNet cut-out.
  - Captions are the non-monk dynamic ASS style (YU-Helvetica 85 white + BodoniH 120 / Bodoni 72 yellow emphasis, blur rise, glow).
  - Sound: one DAN SOUNDTRAX track through the Shorts outro, plus 12-16 tamed dark SFX.
- **S1 sample:** `out/2026-11-18/pending/SHANGHAI-SHORTS/`, 74.5 s, -15.2 LUFS, 0 black/freeze. Waiting for Dan's approval before S2-S6.

## 2026-11-18 Shanghai Shorts 1-6 delivered + long-form v2l
- `out/2026-11-18/pending/SHANGHAI-SHORTS/`, 67-88 s each with the Shorts outro:
  - S1 Checkout Date
  - S2 You Get To
  - S3 Own Best Friend
  - S4 How to Pay
  - S5 Apps for China
  - S6 24 Hours
- **Dan's notes applied:**
  - YU-Helvetica lighter (no synthetic bold) and tighter (-7 px).
  - Rotating premium caption in/out effects: sci-fi scan box, RGB glitch with HUD rule, yellow frame, typed + caret, yellow marker out.
- **QA (`shorts/qa2.py`):**
  - Picture: 0 flash or held frames, 0 black outside the dim tunnel light show (S3) and the night-car B-roll (S5).
  - Audio: -14.6 to -15.4 LUFS, TP ≤ -1.4, 0 clipped samples, no voice gaps over 1.1 s.
  - Joins: every join re-transcribed (S2 opener, S3 "these these", S5 stutter fixed).
  - Captions: an automatic soft dark backing wherever the picture behind them is bright; duplicate-token guard.
- **Long-form v2l:** caption "this is This the entrance" (6:58) fixed (`full_caps.py` dedupe), chunk 2 rebuilt, pending replaced. 30186 frames, 0 black/freeze, -15.8 LUFS.
- **Cleanup:** freed about 12 GB (the join intermediate, 37 unused shots, temp audio, 4 superseded drafts in `out/`). About 25 GB free.

## 2026-11-18 (afternoon) Shanghai Shorts round 2 (Dan's notes) - delivered
- **Full body:** 74-87 % of Dan's on-camera time per Short, assigned by duration.
  - Every face position is pinned with `face_at` in `reframe.py`.
  - Under graphics and giant words: full body smaller, with sky above.
  - The tunnel car uses a wide face-pinned view.
- **Text never on the face:**
  - A YuNet `faces` stage moves caption units below the chin.
  - Graphics fit above the head.
  - Giant-word moments are always full body. The automatic check plus a visual sheet are clean; the remaining flags are strangers, hands or the tunnel.
- **Caption effects:** no glitch effects. Smooth blur-zoom in and blur-dissolve out, plus the scan box, yellow frame, typed text and marker.
- **Endings:** S5 now ends on "So yeah, you just need Alipay... so easy and it's cheap"; its "wow" was trimmed.
- **QA:** no flash or held frames, -14.6 to -15.4 LUFS, TP ≤ -1.4, no clipping, no voice gaps. The dark flags are the S3 tunnel light show and the S5 night-car B-roll only.
- **Cleanup:** removed 212 superseded Shorts shot renders (5.1 GB). About 24 GB free.

## 2026-11-18 (late) Shanghai Shorts round 3 - delivered (Dan: "words not on time, text shifting, Helvetica wrong")
- **Captions re-measured** against his Da Nang / Kite Shorts (libass side-by-side renders):
  - YU-Helvetica 106 px, ScaleX 92, spacing -14, word spaces 62 %.
  - BodoniH 150 px; lines nearly touching (y 1185 / 1272).
  - ONE fixed position.
  - Every word revealed on its own spoken time, using word times from a large-v3 pass on each Short's own voice, aligned to the corrected text (skipped phrases keep their edit times).
  - Units never cross sentences.
- **S6:** "city" no longer clipped (the tunnel hum hid its tail; ends 27.72). Tunnel entrance = an eased tilt from the 外滩观光隧道 sign to the 入口 pillar, 1.8 s, ending before the dark hall. "So, we got it" corrected.
- **QA:** 0 flash or held frames on all six, -14.6 to -15.4 LUFS, no clipping or gaps. Dark only in the S3 light show and the S5 night car.
- **Next:** book documentary (`edits/book-doc/PLAN.md`; research in `edits/book-doc/research/`); waiting for Dan's voice-over. Dan will share a Google Drive folder for uploads.

## 2026-11-21 - Book doc ep 1 Shorts, S1 + S2 (continued in a new session after the weekly limit)
- Built `edits/book-doc/shorts/build.py 1 2` with the vertical graphics (v_hedonic, v_hedonic2, v_phone) and the vertical text overlays the agents finished before the limit.
- S1 "The Thing Nobody Warns You About" 79.8 s; S2 "Why Your New Phone Feels Boring Now" 76.0 s. Both: frames exact, -15.0 LUFS, TP -1.4, H.264 High 4.2, no black; only freeze is the outro logo hold. S1 join transcribed clean.
- Finals in `out/2026-11-21/pending/BOOK-DOC-EP1-SHORTS/`. Not uploaded to Drive yet. S3-S10 still to build (vertical graphics for equation, loop, missing, finish, agreement, nochange, dividers exist; check each before use).
- Later the same day: cleared ~22 GB (Dan's OK): book-doc V1 4K, Shanghai v2 1080p preview, book-doc seg/ + body.mp4, Shanghai full/shots cache, old Shorts test builds. 24 GB free.
- Built S5 "They Didn't Change. Your Attention Did." 72.0 s and S6 "The Insanity of Comparison" 76.1 s: frames exact, -15.0 LUFS, TP -1.5, no black, freeze only in the outro, single passages (no joins). In the same pending folder. Remaining: S3 (needs a v_money vertical graphic), S4, S7-S10. Not uploaded.
- Uploaded S1, S2, S5, S6 to Drive "DAN MEJIA/SHORT CONTENT/WHY YOUR MIND ALWAYS WANTS MORE SHORTS" (sizes verified).
- Built S8 "You Once Prayed For This" 67.3 s and S10 "This Is Your Life" 77.9 s (QA clean, -15 LUFS) and uploaded both to the same Drive folder (sizes verified). Six Shorts on Drive: S1, S2, S5, S6, S8, S10. Remaining: S3 (v_money), S4, S7 (v_fork), S9 (v_calendar).

## 2026-11-22 - Book doc ep 1 Shorts v2 (six, Drive names 1-6)
- New outros: three print-style variations (gfx/v_outro.py a CARD, b HERO, c KINETIC; Dan's avatar, real YouTube mark, subscribe/like press), 4.0 s, replacing the black SHORTS OUTRO FOOTAGE. Per Short in slate.py.
- Book ending (film's own VO line, 859.95-872.20, cut in the voice silence) with vertical gfx/v_bookcta.py (cover, title, AVAILABLE ON AMAZON, LINK IN THE DESCRIPTION) on S2, S5, S6, S8 (S1/S10 would pass 1:30). No Amazon URL was ever given: Dan adds it to the descriptions.
- Captions re-timed from each Short's own voice (large-v3), every word covered; mid-screen text overlays dropped; captions hide under explainers; everything centred x 540, margins 192 px (kit GFX_SAFE_CENTER, dyncaps 540/690). S6 caption fixed "a car". S1 park_car shot lifted (it tripped blackdetect).
- Drive: DAN MEJIA/SHORT CONTENT/WHY YOUR MIND ALWAYS WANTS MORE SHORTS = "1 ...".."6 ..." (1=S1 2=S2 3=S5 4=S6 5=S8 6=S10). Local: out/2026-11-22/pending/BOOK-DOC-EP1-SHORTS/.
- 2026-11-22 later: caption timing v2 on all six (word starts snapped to the voice onset after real pauses, phrases split on pauses/"…", captions shown under icon/chart graphics; hidden only under hedonic/missing/equation + book CTA). All six re-uploaded to Drive as 1-6, sizes verified.
- Short 6 (S10) captions hand-set as sense units (slate phrases); re-uploaded as "6 This Is Your Life", size verified.

## 2026-11-22 Monk Q&A (CLV2-2110 + ireA2223) new Shorts
- Mapped all 13 Drive Shorts onto the raw (edits/monk-qa/PLAN.md); 7 unclipped Shorts planned (N1-N7). No MIT content, no Luang Pi Duke line.
- N1 "My Mind Told Me Don't Go" built for Dan's audit: edits/monk-qa/build.py n1 (two cameras synced, ire = clv + 3.04 s; CLV audio only;
  joins in pauses; monk captions Public Sans Italic re-timed on the cut voice; chatter graphic; Dan's own + Storyblocks B-roll; outro a).
  78.5 s, -15.0 LUFS, peak -1.4, no black/freeze. Copy in out/2026-11-22/pending/MONK-QA-SHORTS/. N2-N7 wait for Dan's OK on N1.
- N1 v2 (Dan's notes): cut "Because when I got, you know" (join in the real gap before "even", 723.77); the second "This is not reality.
  It's just illusions in your mind." moved to the end as the closing line; cinematic opener (giant.py: kicker, then DON'T / GO. slam,
  darkened cooled world behind his BiRefNet cut-out, light streak, punch-in); BAM hits as a graphic (bam.py). 74.2 s, -15.0 LUFS, no black/freeze.
- 2026-11-22 night: Monk Q&A N1-N7 built (edits/monk-qa: build.py, giant.py exact-words opener, gfx/gen.py graphics, bam.py).
  Dan's rules applied: on-screen text = his exact words on their onsets; every Short closes on a full thought; same outro "a" on all.
  Lengths 62-87 s, all -15.0 LUFS / peak -1.4..-1.5, no black frames; N7 has a 1.3 s still hold inside its timeline graphic.
  Captions got a soft dark glow for bright B-roll. Finals in out/2026-11-22/pending/MONK-QA-SHORTS/ (not uploaded).

## 2026-11-23 Monk Q&A Shorts v2 (Dan's full review applied to all 7)
- Question opening scene on every Short like his night monk Shorts (`edits/monk-qa/qscene.py`): wide shot of him listening, dark world, lowercase BodoniH question + yellow rule + giant Archivo words behind his crown, warm light-leak into the answer (2.8 s pre-roll).
- Every uh/um/stutter/false start cut surgically: verbatim probes + `work/autocut.py` (frame-edge dips, each splice re-transcribed), `work/final_tx.py` on every final. Cutter bug fixed (a cut overlapping a pause trim was dropped). Starts: N2 "As we learn the journey", N4 "Most of people are living in illusions", N6 "The root of all evil", N7 "My goal in life is to enjoy existence"; N5 interviewer gap removed; N6 extended with his "becoming my own friend ... don't take everything as facts" close (CLV 1571-1583).
- Caption glow removed. Opener text held 2-3 s before the first cut.
- Animated story explainers (`gfx/scenes.py`, alpha over a blurred live shot): N1 chatter head, N2 desire/greed -> suffer, N3 simple life tiles + 15 people, N4 thoughts -> FACTS stamp, N5 45-day counter + calendar, N6 evil thought / mental program terminal, N7 inner-critic bubbles + life timeline + live kinetic words (ENJOY THE TIME, WHAT'S MY PURPOSE HERE?).
- New Storyblocks B-roll (forest rays, singing bird, window man, angry man, crowd, bench at night, worried man, arms at sunset, journal); N5 gym now MVI_3849 (tripod) in a card; B-roll held ~3 s+.
- Finals: out/2026-11-23/pending/MONK-QA-SHORTS/ (N1 75.0 s, N2 73.5, N3 73.7, N4 74.8, N5 76.8, N6 66.2, N7 65.9). All -15 LUFS, peak <= -1.3, no black/freeze, H.264 High 4.2. Not uploaded.

## 2026-11-23 Monk Q&A Shorts v3 (Dan's 2nd review) - IN PROGRESS, hand-off
Done in code (edits/monk-qa):
- Clean steady cut-out: mq.clean_alphas (BiRefNet on the 1080 top square, keys every 2 frames + 3-frame median, full-frame matte blended below y 1000) used by qscene.py, giant.py, bam.py.
- No clipped word endings: work/cut.py keeps 0.26 s after the last word (thr p85-33). Fixed cuts: N2 "focusing on" (867.57-867.83), N4 "anybody" (1079.7-1080.2), N6 end extended to 1525.6, N3 start 874.43.
- Explainers rebuilt in the BOOK-DOC style: gfx/scenes2.py (opaque paper, yellow labels + rule, YU caps + BodoniH accents, ring icons, tick panels). Plans use "gfx" shots with gfx/out/<name>.mp4; work/syncgfx.py syncs GFXS t0/t1 to the shots.
- build.py: B-roll >= 2.5 s, graphics >= 4 s (asserts), B-roll never runs past its clip end, full-screen B-roll face-centred (broll_center), CAP_AT caption start overrides (N3 "the birds chirping.").
- New high-CTR questions: N1 "did your mind try to / STOP YOU?", N4 "what's really behind / OVER- THINKING?", N5 "what did 45 days as a monk / DO TO YOUR MIND?", N6 "what is the root of / ALL EVIL?" (N6 opener now "...is being / UNCONSCIOUS.").
- Book-doc Shorts: shorts/build.py merges any film-shot sliver < 1 s into its B-roll neighbour; S1, S5, S6, S8 rebuilt -> out/2026-11-23/pending/BOOK-DOC-EP1-SHORTS-FIXED/ (Drive names 1, 3, 4, 5). QA clean. Not uploaded.
State at hand-off: work/full.sh chain (log work/full_v3.log) finished N2 (79.8 s), N3 (76.3), N4 (76.3), N5; still running N6, N7, N1 in the background.
Finished so far copied to out/2026-11-23/pending/MONK-QA-SHORTS-V3/ (N2-N5). N2, N3, N4 stutter-checked clean (work/final_tx.py).
Next steps (new session):
1. Wait for "FULL-DONE" in edits/monk-qa/work/full_v3.log (if it died, re-run: zsh work/full.sh n6 n7 n1).
2. Review contact sheets (work/sheet.sh) of N5, N6, N7 (check N7 ~0:57 own B-roll is face-centred), N1.
3. QA: zsh work/qa.sh n1 n2 n3 n4 n5 n6 n7 ; ~/.ai-video-editor/venv/bin/python work/final_tx.py n5/N5*.mp4 n6/N6*.mp4 n7/N7*.mp4 n1/N1*.mp4
4. Copy N1, N6, N7 into out/2026-11-23/pending/MONK-QA-SHORTS-V3/. Nothing uploaded to Drive.

## 2026-11-23 (later) Monk Q&A v3 finished + book-doc Shorts V2 - DONE, uploaded
- Monk Q&A N1-N7 final QA: all -15.0 LUFS, peak <= -1.2, 0 black/freeze, frame counts OK, transcripts clean (no-prompt pass).
  Fixes this round:
  - N1: the doubled "you're gonna, you're gonna" is cut (745.97-746.17), and "sleep on the floor" is restored (it had been clipped at 747.0). The caption says "on the floor".
  - N5: "for hundreds" is intact (only the 0.7 s pause cut), and "mentor" is no longer clipped (span end 1133.07 -> 1133.27).
  - N6: the "I think I think" cut was wrong; the source has one "I think", so it is reverted to the uncut audio.
  - ROOT BUG: voice.npy and words_out.json were stale after the re-cuts (N1, N5, N6 played old audio over the new picture). build.py caps/mix now refuse to run if they are older than spans.json; run work/voices.py nN after any spans change.
  - Whisper's stutter prompt invents doubles (zero-length words). Confirm every flag with work/noprompt.py and work/judge.py (long-context splice tests) before cutting.
- Book-doc Shorts: build.py now folds any sub-second sliver into its neighbour even when that neighbour is a graphic (it holds the graphic's first frame), and asserts no piece is under 1 s.
  - #3 (S5) and #5 (S8) are rebuilt; their openings had a 3-frame flash.
  - #1, #4, #2 and #6 checked clean.
- Drive (Dan: new files in a subfolder, names end in V2, originals untouched):
  - gdrive:DAN MEJIA/SHORT CONTENT/DAY MONK LIFE Q&A SHORTS/DAY MONK LIFE Q&A SHORTS V2/ "<n> <Title> V2.mp4" (7 files)
  - gdrive:DAN MEJIA/SHORT CONTENT/WHY YOUR MIND ALWAYS WANTS MORE SHORTS/WHY YOUR MIND ALWAYS WANTS MORE SHORTS V2/ (6 files)
  - Original #1 in the book-doc folder was briefly overwritten, then restored from out/2026-11-22/pending/BOOK-DOC-EP1-SHORTS.
- Local: out/2026-11-23/pending/MONK-QA-SHORTS-V3/ (N1-N7), out/2026-11-23/pending/BOOK-DOC-EP1-SHORTS-FIXED/ (1-6).

## 2026-11-23 (night) N1 graphic v2, caption fix, book Short 7 - DONE, uploaded
- N1 "mental chatter" graphic redone (Dan: v1 "cartoonish and childish"): kind `chatter2` in edits/monk-qa/gfx/scenes2.py (canvas point-cloud head, orbiting doubts, signal static, ghost copies, implosion + shockwave). v1 backup gfx/scenes2_v1_backup.py, out/n1_chatter_v1.mp4.
- Found: build.py caps had been failing silently (PHRASES vs re-cut words) and pic/asm reused an old caps.ass -> N1 "in the floor", N5 captions up to 0.7 s late. Fixed PHRASES in n1/n5 plan.py; asm now refuses a caps.ass older than words_out.json. N2-N4, N6, N7 regenerated identical.
- N1 + N5 rebuilt, QA clean, replaced on Drive (DAY MONK LIFE Q&A SHORTS V2/1 and /5).
- Book doc: new Short S11 "Why Something Always Feels Missing" (slate n=11: "Why can we finally" -> "in their circumstances." + book CTA, 83.5 s, includes "Hey, I'm Dan Mejía"). Uploaded as "7 Why Something Always Feels Missing.mp4" in WHY YOUR MIND ALWAYS WANTS MORE SHORTS (main folder, new file).

## 2026-11-24 - The Temple of Truth (360 conversation with Ash): intake started
- Drive source: shared "Dan Free Mind Content/After monk/Temple of truth- anxiety conversation with Ash/" (14 files, 18.2 GB). Shot 2026-07-30.
- Local raw: `Documents/DAN FREE MIND HUB/CLAUDE EDIT RAW FILES/Temple of Truth - Anxiety Conversation with Ash/`
  - `RAW 360 insv/`: b roll (20 s), outro (30 s), the 5 truths 1 (61 s), the 5 truths 2 (77 s). Drive download named them .3gp; they are Insta360 dual-fisheye 2880x2880 HEVC (renamed .insv, RENAME_LOG.txt).
  - `IPHONE MOV/`: 6 iPhone 4K clips (IMG_0219/0234/0238/0248/0249/0256, 3-22 s, B-roll).
  - `ZIPS (downloaded parts)/`: zips 005-011 (moved from Downloads, not deleted).
- MISSING locally (zips 001-004): intro with ash 5.8 GB, nto facing anxiety 3.6 GB, panick attack..compassion to little kid.. 3.7 GB, the 5 truths 3 2.4 GB.
- Waiting on Dan: OK to pull the 4 missing files from Drive; FlowState 360 export (FlowState on, Direction Lock off, Denoise off, one 2:1 project of all clips).
- Recipe: dan-masterpiece-edit (360) with dan-cinematic-edit conversation rules. Disk 42 GB free.
- 2026-11-24: all 4 missing parts found in Downloads (sizes = Drive), moved in. 8 clips numbered by recording start (RENAME_LOG.txt): 01 b roll 20 s, 02-04 the 5 truths 1-3 (61/77/245 s), 05 intro with ash 563 s, 06 panic attack 365 s, 07 facing anxiety 370 s, 08 outro 30 s (~29 min).
- Project `edits/temple-of-truth/work/` created from the masterpiece template; tx2 prompt set; audio48 + audio done; tx2 running (tx2.log). Export path expected: `.../Temple of Truth - Anxiety Conversation with Ash/FLOWSTATE 360 MP4/TEMPLE OF TRUTH 360.mp4`.
- Disk cleanup (Dan's OK, permanent): app caches, Temple zips, lumpi-river matte_cache, Shanghai Shorts logs, **Shanghai FlowState export** (re-export from RAW 360 insv before the 5 held Shanghai Shorts), Downloads: 3 channels surfing raw+zip, HELA/MI CASA/UPEPO zips, installers, VID_20260609 insv. Freed 59 GB -> 97 GB free.
- 2026-11-24: tx2 done (all 8). Plan v1 written: edits/temple-of-truth/PLAN.md (five truths as chapters, shooting order, 70% two-shot, 12 graphics, Shorts list, 5 questions). Waiting: Dan's OK + answers, FlowState export (Dan exporting now). Next: prep_audio export_8k -> align_export -> clean/dereverb -> track_all (two faces) -> full_edl.
- 2026-11-24 cleanup 2 (Dan: delete drafts/rebuildable, keep >= 50 GB free): deleted render media (>5 MB mp4/mov/wav/png) in shanghai work/full/mg2 (rebuild: mg2_build.py --render), book-doc gfx/out (rebuild: scenes render), book-doc shorts/work, book-doc intro/clips (licensed stock, re-download); superseded deliveries out/2026-11-18 SHANGHAI-SHORTS, 2026-11-21 BOOK-DOC-EP1-SHORTS, 2026-11-22 MONK-QA-SHORTS (newer versions in later out/ folders + Drive). Kept: monk-qa gfx/out + n*/work (recent, fast fixes), all finals, library, models.
- 2026-11-24 (Temple) Dan's answers: keep swearing; KEEP the health lines + premium "Not medical advice" line; keep Nellie/Steph; place = Sanctuary of Truth, Pattaya (iPhone GPS 12.972N 100.889E); title "HOW TO STOP RUNNING FROM ANXIETY". New house rules saved (memory + STYLE_BIBLE + skill): white Public Sans captions, book-doc graphics kit for all videos.
- Temple build so far (edits/temple-of-truth/work): export aligned (whole-export xcorr, order 01-08); spk.py = per-word speaker from the two mics (Dan left mic -5..-18 dB, Ash right +6..+21 dB); ident2.py + ident.py = Dan/Ash identity from a beard score (Ash bearded) -> track_dan/ash/pair.json, verified qa/idcheck.jpg; reframe.py takes who= (all|dan|ash|pair); full_shots.py two-person framing (pair FULL ~58 %, full-body singles, speaker turns, max ~13 s shots; 86 % full body, Dan/Ash 21 % each). Paper edit full_edl.py: body 22:01, five truths inserted (T1 Dan's own line, T2-T5 from 02/03), splice fixes from splice_check. Graphics in edits/temple-of-truth/gfx (book-doc kit copy): future, place, title. Music: drum-free beds by pulse scan (Organlight Silences, Velvet Circuit, Marble Vowels, Wings to Fry, Sky Daddy). Sample (body 0-106.6 s) rendering for Checkpoint A.
- NOTE: rerun full_tx.py before the full build (its words_cut is valid only up to body 463 s).
- 2026-11-24 Dan's notes on sample A: no stretched person at the frame edge (1:14 was a wide Ash single with Dan stretched), headroom + a little wider, more explainers + dynamic text, hook montage with 3D graphics, cut starter words, clean joins.
  - full_shots.py: centred two-shot default (pair_ok: gap p90 <= 68 deg, both tracked reliably = target_ok), clean singles only (other man fully out: fov = 2*(gap-15), Dan's single needs >= 64 deg), fallback = speaker full body at hu 1.95; FULL hu 2.26/2.40 with hroom 22. qa/framecheck.jpg.
  - full_edl.py: STARTERS stripped at piece starts (so/yeah/like/uh/um/okay/you know); body 21:49.
  - 24 graphic beats in full_plan.beats() (cues ../gfx/cues.json via make_cues.py); 3 subagents building them in gfx/.
  - Hook: Ash "punish themselves" / Dan "anxiety is arising, and this will pass" / Ash "stop... get wet" (pair framing, giant PUNISH / THIS WILL PASS / GET WET); storm-graphic beat to add. Title = gfx title.mov over iPhone IMG_0249. Beds set in full_audio.py.
  - B-roll: iPhone IMG_0219/0234/0256/0238/0248 + Dan's E0010017 as cutaways. Full 4K shot render started (render_full_0/1.log).
- 2026-11-24 20:10 (Temple) **Round 2 full film delivered** to `out/2026-11-24/pending/TEMPLE-OF-TRUTH/` (4K 10.0 GB + 1080p preview 2.2 GB), 22:20, 40204/40204 frames. Changes: pair centred with headroom/zoomed out, no edge-stretched singles, starter words cut, more explainers + dynamic text, hook montage rebuilt (caption order + unit out times). QA: -16.0 LUFS, peak -1.6 dBFS, 0 black, 0 freeze, sheet full/qa/sheet.jpg. Known: hook line 0 (0:01-0:03) Ash close at the lens (source too close; options: other moment or re-matte ~2 h); "And" capitalised after "arising,"; Truth 4 solo (~13:30) is a close selfie that drifts. Kept full/shots (20 GB) for round 3; 32 GB free. Chain: finish_temple2.sh. Next: Dan's notes, then Temple Shorts.
- 2026-11-25 12:43 (Temple) **Round 3 delivered** to `out/2026-11-25/pending/TEMPLE-OF-TRUTH/` (4K 10.0 GB + 1080p preview 2.2 GB), 22:14, 40026/40026 frames. Dan's r3 notes done: held 360 framing (lock block in full_shots.py, no follow-pans, OVR 05 544-557 yaw 134), pair centred + zoomed out (hu 2.4-2.62), ocean line no longer clipped, Ash card top-right, truth2+3 grouped after "bike" ending on "give you the peace", truth4 after "surrendering to the experience", "100%" camera swing cut, branded flare + timed whoosh on 9 solo<->conversation switches (make_flare.py), no subtitles over graphics, no subtitle shadow/halo, montage rebuilt (full body, no audio bleed, flare transitions, one HUD + swooshes), 16:48 "hold over us" + 4 caption line fixes. QA: -16.0 LUFS, peak -1.7 dBFS, 0 black, 0 freeze, stills qa/r3final_sheet.jpg + qa/r3final_map.jpg. Risks told to Dan: white no-shadow subs faint on bright sand; wider 360 framing bends pillars at the edges. Disk 21 GB free (full/shots 21 GB kept for round 4; r2 delivery 11 GB deletable on Dan's OK). Chain: finish_temple3.sh. Next: Dan's review, then Temple Shorts (on hold).
- 2026-11-25 17:39 (Temple) **Round 4 delivered** to `out/2026-11-25/pending/TEMPLE-OF-TRUTH-R4/` (4K 10.0 GB + 1080p preview 2.2 GB), 22:17, 40112/40112 frames. Dan's r4 notes done: thin dark subtitle outline (bord 1.6, black ~80 %), intro-montage mattes keyed by line pixels (stale cut-outs gone, hook4.py + skill template), 3:48 stick whip covered by a held shrine shot (IMG_0249) with the pair held before/after, 5:17 tighter stereo two-shot (hu 2.08) both heads in, solo selfie truths follow Dan centred (SOLO_DAN block, stereo FULL hu 2.3/2.48, lag 5), truths 4+5 back to back at 15:36-16:13 (temple -> garden scene change) so Ash's flow (old 18:56) runs uncut, 20:12 Ash line restored ("it's powerful because it's the core... with what I do for work"), black/yellow LIKE + SUBSCRIBE card with cursor clicks at 21:57-22:15 (gfx/g_cta.py). QA: -16.1 LUFS, peak -1.7 dBFS, 0 black, 0 freeze, stills qa/r4final_sheet.jpg. Join now single-pass with progressive chunk deletion (full_assemble.py) for disk. Disk 9.6 GB free; r2 (11 GB, out/2026-11-24) + r3 (12 GB, out/2026-11-25/pending/TEMPLE-OF-TRUTH) deliveries deletable on Dan's OK. Chain: finish_temple4.sh. Next: Dan's review.
- 2026-11-25 19:12 (Temple) **Round 5 delivered** to `out/2026-11-25/pending/TEMPLE-OF-TRUTH-R5/` (4K 10.0 GB + 1080p preview 2.2 GB), 22:20, 40206/40206 frames. Dan's only note: 8:50 truth 3 cut him off. Fixed: the hand-set fb=7.80 clipped the tail of "connected" (voice ran to 7.85). Truth 3 now ends after "So this is the third truth of the temple" (fb 10.9333, +94 frames). Only body frames 9952-16665 were re-rendered (full_assemble range) and spliced into the R4 master at its chunk IDR bounds (r5_splice.py, finish_temple5b.sh), then the new mix was muxed. full_caps.py now breaks caption lines at every conversation<->solo switch, using word midpoints. QA: -16.1 LUFS, peak -1.7 dBFS, 0 black, 0 freeze, both seams decode, sync checked by whisper at 15:39 ("The fourth truth" matches picture + captions), stills qa/r5_sheet.jpg. Rounds 2+3 deleted on Dan's word ("CLEAR ROUND 2 AND 3"). R4 kept in pending until Dan approves R5. Disk 19 GB free.
- 2026-11-26 05:30 (Temple) **Round 6 delivered** to `out/2026-11-26/pending/TEMPLE-OF-TRUTH-R6/` (4K 10.0 GB + 1080p preview 2.2 GB), 22:20, 40206/40206 frames. Dan's r6 notes done: no close singles anywhere (zoom = two-shot hu 2.2, odd pieces capped 2.62), outro 21:40-21:47 wider two-shot, half faces at 5:39/12:46/13:42 fixed by a forced two-hold split (YSHIFT), YuNet edge scan (qa/r6/edgecheck.py); iPhone roof shots (IMG_0248/0249/0256) lifted with ROOF curves (title stays dark); 1:40 now a held rect-98 single on Ash (yaw -46) plus an IMG_0219 cutaway over the stick whip at 1:43; 8:20 solo turn without synthetic pan blur (reframe nb, sharpness 870-1030 vs 117-200); 21 caption fixes in full_caps PH (breathwork, breathing, Nellie, anxious, etc.). QA: -16.1 LUFS, peak -1.7 dBFS, 0 black, 0 freeze, stills qa/r6/final_fix_sheet.jpg. First join hit a full disk (progressive delete lags one chunk); re-rendered chunks 0-1 (finish_temple6b.sh, free-space check before join). Deleted rebuildable shots baked into chunk 3 (51 files, 5.6 GB; re-render on the next round). Disk 11 GB free. R4 (11 GB) + R5 (11 GB) deletable on Dan's OK.
- 2026-11-26 (Temple) R4 + R5 deliveries deleted on Dan's word ("remove r4 and r5"), 24.5 GB freed. Only R6 remains in pending.
- 2026-11-26 11:48 (Temple) **Round 7 delivered** to `out/2026-11-26/pending/TEMPLE-OF-TRUTH-R7/` (4K 10.0 GB + 1080p preview 2.2 GB), 40212/40212 frames. Dan: first montage line looked unnatural (Ash not facing the lens) -> replaced by Dan's "I'm having a panic attack. I'm having so much anxiety." (clip 06 1.07-5.06, energy-cut, voice ends 4.95), giant PANIC ATTACK, pair centred (lock +6 deg, hu 2.55, no split). Only the hook was re-rendered (hook4.py; stale hook2/mg/*.mov must be deleted when the lines change) and spliced onto R6 at the welcome-clip IDR (r7_splice.py, finish_temple7.sh), new mix. QA: -16.1 LUFS, peak -1.9 dBFS, 0 black, 0 freeze, seam decodes clean, whisper re-listen of the hook + body sync at 5:00/15:39/19:10 OK. R6 kept until Dan approves R7. Disk 10 GB free.
- 2026-11-27 (Temple) **Shorts round started** (Dan: "complete everything until it's all done"). 16 Shorts planned from the approved R7 body (slate `work/shorts/tdefs.py`, builder `work/shorts/tb.py` = sb.py stages adapted to the 360 pair): vertical pair framing from the long-form locks + speaker tracks, 10 explainers ported to 9:16 (`gfx/g_*_p.py`, `gfx/out/*_p.*`, brief `gfx/PORTRAIT_BRIEF.md`), truth cards / notice as top-band overlays, giant Archivo word behind both heads, captions YU/Bodoni centred x 540. Chains: `shorts/picA.log`, `picB.log` (picture), `fixC.log`/`fixD.log` (re-frames). Fixes so far: card fade-up from black skipped (gf_leads.json), captions end before a card, crowd shots whose trackers jumped to strangers hold the long-form lock ("LF" size), singles wider (half 40). Disk: deleted `full/shots` (15 GB, rebuildable long-form shot renders) under the standing OK. Finals will go to `out/2026-11-27/pending/TEMPLE-OF-TRUTH-SHORTS/`.

### 2026-11-27 evening (Temple) — all 16 Shorts delivered + on Drive
- Builder `edits/temple-of-truth/work/shorts/tb.py` + slate `tdefs.py`. Dan's notes this round:
  - **Framing:** zoomed out (W +27 / T +22 deg margins, min hu 2.45). Swing shots use `follow`, crowds `yawfix`. Wide pairs use `hufix`. One continuous follow where cuts kept re-framing (`merge`, S4 6.3-11.7 s). S3 0:19 pans right (yaw 215).
  - **Outro:** replaced with the book-doc black/yellow outro `edits/book-doc/gfx/out/v_outro_a.mp4` (4.0 s, silent) plus its own whoosh/HUD/flare hits. No book mention.
  - **S4:** ARISING now lands on "arising".
  - **S2:** starts on "The only thing" (dropped the "again" tail and Ash's stray "good").
  - **Builder fixes:**
    - The voice stage now clears the stale `tx_voice.json` (S2 captions had been 1.2 s late).
    - Card leads (`gf_leads.json`) and overlay leads (`ov_leads.json`) skip dark intros.
    - Slivers under 12 frames are absorbed.
    - The asm input index is fixed for flare `movie=` sources.
- QA, all 16: -14.8 to -15.4 LUFS, TP <= -1.3, 0 clipped, no held frames or flashes. The only dark frames are the black/yellow cards. 62-81 s each.
- Finals: `out/2026-11-27/pending/TEMPLE-OF-TRUTH-SHORTS/` "<n> <Title>.mp4". Uploaded to Drive `DAN MEJIA/SHORT CONTENT/THE SANCTUARY OF TRUTH WITH ASH SHORTS` (Dan uploaded 1/4/5 himself; same files). Sizes verified.
- R6 long-form delivery (12 GB) still waiting for Dan's OK to remove.

### 2026-11-28 - Shanghai S4 caption overlap; R6 removed
- Dan flagged Shanghai S4 "How to Pay in China" ~0:56-0:59: captions piled up. Cause: stale s4/tx_voice.json (Nov 18) vs voice re-cut Nov 19 that added "I mean you're somewhere else, it's pretty rigid about the payments" (~5 s); captions after ~0:55 run up to 5 s early. S1, S2, S6 show small slips too (same stale cache, all six tx_voice.json predate their voice.wav).
- Fix blocked: FLOWSTATE 360 MP4/SHANGHAI WISDOM 360.mp4 was deleted Nov 24 and base.mp4/giant.mp4 are gone. Waiting on Dan to re-export from Insta360 Studio (project "SHANGHAI WISDOM 360", FlowState on, Direction Lock off, Denoise off). Then: re-align, patch sb.py voice_tx() to drop the cache when voice.wav is newer, delete all six tx_voice.json, rebuild shots,render,caps,giant,brands,mix,asm for affected Shorts, QA.
- Dan OK'd deleting TEMPLE-OF-TRUTH-R6 (12 GB): done. Free disk now 24 GB. R7 kept.

### 2026-11-28 - Temple of Truth Shorts V2 (Dan's revision list)
- Caption v5 (all videos, memory `captions-premium-v5`):
  - No outline; a soft blurred shadow only.
  - Each word blurs in on its own spoken onset; phrases are planned by meaning (`sN/phrases.json`, checked with `phcheck.py`).
  - Breathing scale, blur-out exit, no glitch.
  - Onsets: dip refine, plus a new rule that moves 249 words out of silence onto the voice. The card filter keeps using the time from before this move.
- B-roll: 31 licensed Storyblocks covers, 1-2 per Short (memory `shorts-broll-covers`), files in `edits/temple-of-truth/broll_sb/`.
- Per-Short fixes:
  - S15: "right now" said once, the caption reads "from switching", ends on Ash.
  - S13: starts on "The thing is" (889.333); Dan's solo truth clip is fixed (shot-lookup +.02).
  - S12: ends on Ash's "100%".
  - S11: meditation cover over 0:48-0:53.
  - S9: the rumble at the switch is cut; "hold over us. Dude, too many people"; "Most people," is under the storm card.
  - S6 and S8: caption overlaps gone.
  - S2: roof shot comes earlier.
  - S7: starts "I was having...", 0:10-0:13 held centred.
  - S5: cover while Ash readjusts; PUNISH lands on "punishing".
- Pitfalls caught this round:
  - In `tdefs.py`, settings written after a `#` comment on the same line are silently ignored. This happened to S12 `cover=` and to S15 `ranges`/`ovl` (the disclaimer).
  - zsh `$n:caps` is read as a path modifier; write `${n}:caps`.
- New tools: `capadd`, `phremap.py`.
- QA, all 16:
  - 61-82 s, -14.8 to -15.5 LUFS, TP <= -1.4, 0 clipped, no flashes or holds.
  - The only dark frames are the black/yellow cards.
  - Joins re-transcribed.
- Residual: inside fast run-together speech, Whisper word times can still be up to ~0.25 s early (e.g. S13 "is" at 0:00.3). The full fix is a forced aligner, a new model download that needs Dan's yes.
- Finals: `out/2026-11-28/pending/TEMPLE-OF-TRUTH-SHORTS-V2/` "<n> <Title> V2.mp4", uploading to Drive `.../THE SANCTUARY OF TRUTH WITH ASH SHORTS/THE SANCTUARY OF TRUTH WITH ASH SHORTS V2/`.
- Next: Shanghai (waiting on the re-export), then caption v5 for Shanghai too.

### 2026-11-28 - Disk cleanup (Dan approved each group)
- Deleted:
  - `out/2026-11-04` to `out/2026-11-23` pending deliveries.
  - Temple R7 long-form: the 4K master (both hard-linked names, `out/2026-11-26` + `work/full/asm/FINAL_4K.mp4`) and the 1080p preview.
  - Temple `RAW 360 insv` (re-downloadable from Drive).
  - Monk Q&A raw `~/Downloads/CLV2-2110.MP4` + `ireA2223.MP4`.
- Kept: the Temple FlowState export (40 GB), the Temple Shorts work files, the V1/V2 Shorts and the Temple sample.
- Free space went from 15 GB to 46 GB.

### 2026-11-28 - New: "Expand Your Mind" monk conversation Shorts (`edits/expand-mind/`)
- Raw: `raw/IMG_4949.MOV`, moved from Downloads. iPhone 4K 30 fps, 11:52, 2026-04-18, a locked wide of Dan + a teacher seated among stupas at sunset.
- Dan's 7 existing Shorts (Drive folder `1vtaLw5rsdOpsJUjQEwPgCF-uhLg-_zkK`) are downloaded to `existing/`.
- Task: find the sections not yet clipped, plan new Shorts (or 5 fresh + ~3 revamps) in the new premium monk style, and show the plan first.

## 2026-11-30 Luang Pi Peem wisdom Shorts (edits/expand-mind) - DELIVERED
- 6 Shorts (61-87 s) in `out/2026-11-30/pending/LUANG-PI-PEEM-WISDOM-SHORTS/`, uploaded to Drive `SHORT CONTENT/LUANG PI PEEM WISDOM SHORTS/`
  (1 What Happens When You Die, 2 Is Hell Real, 3 If You're Not Your Thoughts Who Are You, 4 The Core Teaching of Buddhism Let Go,
  5 Your Thoughts Are the Thief of Your Happiness, 6 Why Is the Mind So Negative).
- Final QA: black/freeze 0, -15.1..-15.3 LUFS, TP <= -1.6, 1-s video peak <= 13.3 Mb/s (encode now maxrate 10M / bufsize 6M),
  `work/timing_audit.py` on every final (voice sync 0 ms, captions vs voice onsets, giant words vs splice-tested onsets).
- Giant words were up to 0.4 s early (Whisper compresses phrase starts): now pinned with `GIANT t=[...]` (giant.py) from 5 ms energy + prefix/splice tests.
- Left in the audio on purpose: micro-stutters with no silence to cut in (S1 "you, you", S2 "if, if", S4 "something something",
  S5 "the, the", S6 "trying, trying"); captions show each word once. A trial cut in S6 removed "always" instead (caught by prefix test, reverted).

### 2026-11-30 Luang Pi Peem wisdom Shorts V2 (Dan's revision round)
- 6 Shorts (62-82 s) in `out/2026-11-30/pending/LUANG-PI-PEEM-WISDOM-SHORTS-V2/` as "<n> <Title> V2.mp4", uploaded to Drive
  `SHORT CONTENT/LUANG PI PEEM WISDOM SHORTS/LUANG PI PEEM WISDOM SHORTS V2/` (V1 untouched).
- Changes (build in `edits/expand-mind/`): rounded SQUARE two-shot card held still (`card_sq`), whole-phrase captions, no black/fade/bloom
  at the start, one riser peaking on the key word, `level_voice` per-line levelling, every join re-cut and splice-tested
  (`work/joins.py`, `work/remap.py`), S2 "*hell" note (`P.NOTES`), S3 B-roll ends before the camera lifts, S6 starts at the second
  "When you are having something" (caption "suffering").
- Cut-out fix: S1 opener matte cache was from an older crop (32 px off = pale halo); shifted the cached mattes (backup
  `edits/lumpi-river/matte_cache/bak_s1_q_stale/`). S2-S6 measured 0 px.
- S3 bright statue B-roll: new `low=` option in `broll_piece` darkens the lower frame so the caption reads.
- S4 first render failed (remap moved shot 0 to 0.067 s) - fixed to 0.000; re-check shot 0 after any remap.
- QA: `work/v2qa.sh sN` (timing audit, joins, level 4.2, 1-s peak <= 12 Mb/s, loudness per 5 s -13.5..-17.4 body), -15.1..-15.2 LUFS, TP <= -1.6.
- Whisper invents a word over the opener riser (~2.5 s, "Goal"/"Please") - check voice-only `voice.npy` before chasing it.

### 2026-12-01 Luang Pi Peem V2: Dan's fix round on S3/S4/S5 (replaced in the V2 Drive folder, same names)
- S3: start moved past the tail of "this" (was heard as "is"), now opens on "You're not your thoughts"; LP's false start
  "So who we are, at a deeper level, who we are" removed, answer starts on "At the deeper level"; a quiet "okay" before
  "there are many deeper self" removed (it was in V2 too). 60.2 s.
- S4: half-cut "thoughts" at 0:38 removed, starts clean on "Don't go with your thoughts". 77.7 s.
- S5: "thoughts" at 0:44 had its final "s" clipped (span ended before the sibilant) - restored; "thinking" tail and the "s" of
  the following "So" restored too. 62.5 s.
- Spans backed up in sN/bak_v3/; previous V2 files in out/2026-11-30/pending/LUANG-PI-PEEM-WISDOM-SHORTS-V2/_before_v3/.
- Lesson: Whisper word ends sit 0.1-0.3 s early on "-s"/"-ing" tails; place join edges with the 10 ms energy + high-frequency
  (sibilance) profile, not Whisper times, and re-transcribe the FINAL around every join (a quiet "okay" only showed there).
