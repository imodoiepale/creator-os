# DanMejia engine

Any request in this folder about Dan Mejia's content, his style, "what scaled", making content,
chopping, editing, DepthMe pieces, thumbnails or "continue": use the `danmejia-factory` skill
(`.claude/skills/danmejia-factory/SKILL.md`). It reads `STATUS.md` to know where things stand.

- Masterplan and runbook: `START_HERE.md`. Commands: `py engine.py --help`.
- All video measuring and editing is NextWork's ai-video-editor in `vendor/` (plugins `ai-editor`
  and `creator-teardown`, loaded by `.claude/settings.json`). Never edit `vendor/`; never
  re-implement what its skills do. If the plugins did not load (folder not trusted), say so and
  ask the user to trust the folder and run `/reload-plugins`.
- Python runs as `py` on Windows. `engine.py` re-launches itself in the editor's venv.
- Never paste or ask for API keys in the chat; the user saves them in their own terminal.
- Nothing is ever posted automatically; finished pieces wait in `out/<date>/pending/`.

Any long-form, interview, podcast or monk conversation edit, or "our style" / "the Luang Pi River style": use the `dan-cinematic-edit` skill (`.claude/skills/dan-cinematic-edit/SKILL.md`), toolkit in `tools/cinematic/`.

From a folder of raw clips (Insta360 .insv / 360 travel vlog, or any "make a masterpiece from these raw videos") to a finished long-form, or any change to one: use the `dan-masterpiece-edit` skill (`.claude/skills/dan-masterpiece-edit/SKILL.md`). It is the master recipe: it routes interviews to `dan-cinematic-edit` and guided meditations to their memory recipe. The process is in `library/WORKFLOW_360_VLOG.md`; the worked example is `edits/shanghai-wisdom/work/`.

Shorts / Reels / TikToks chopped from any long Dan video ("chop this", "20-30 pieces", "Shorts like Shanghai", a fix on one Short): use the `dan-shorts-chop` skill (`.claude/skills/dan-shorts-chop/SKILL.md`); worked example `edits/shanghai-wisdom/work/shorts/` (S1).
A guided meditation (long-form or its Shorts, "like Phangan", "Come to Awareness"): use the `dan-guided-meditation` skill (`.claude/skills/dan-guided-meditation/SKILL.md`); worked example `edits/awareness/`.
Lyric videos ("lyric video for this song", Studio -> Song, the five templates, word timing on music): use the `kinetic-lyric-video` skill (`.claude/skills/kinetic-lyric-video/SKILL.md`); the five 9:16 templates need no planning, and `deploy/CONTRACTS.md` "Songs" has the Creator OS lane.
The faceless book documentary series (Dan's book script + voice-over, a new episode): use the `dan-book-doc` skill (`.claude/skills/dan-book-doc/SKILL.md`); worked example `edits/book-doc/` (ep 1).
Researching the niche (top creators, what's working, their hooks, transitions and soundtracks, "study the competition"): use the `dan-niche-research` skill (`.claude/skills/dan-niche-research/SKILL.md`); it builds on the creator-teardown plugin and writes `research/<date>/`.
When Dan names a brand or app (Uber, DiDi, Alipay...) or any graphic / text placement for TikTok, Reels or Shorts ("safe zone", "keep the top and right empty", "logos"): use the `dan-brand-callouts` skill (`.claude/skills/dan-brand-callouts/SKILL.md`).

More angles, livelier 360 framing, "show what he's looking at", tiny planet / whip / swing shots, choosing and switching 360 angles live, or trying many edit styles/recipes on one video (the Angle Studio): use the `dan-360-angles` skill (`.claude/skills/dan-360-angles/SKILL.md`); it plugs into `dan-masterpiece-edit`'s shots.

Titles, descriptions, captions, hashtags, SEO tags or chapters for any piece (Dan, DepthMe or James; "SEO", "best title", the app's regenerate buttons): use the `dan-seo` skill (`.claude/skills/dan-seo/SKILL.md`); formats from `research/seo/CHATGPT_SEO_CHAT.md`, checks in `scripts/seo.py`.
YouTube thumbnails ("thumbnail for this", "thumbnail options", every finished long-form): use the `dan-thumbnails` skill (`.claude/skills/dan-thumbnails/SKILL.md`); measured bible in its `references/`, builder in `PROCESSED THUMBNAILS/_studio`. Never spend Higgsfield credits without showing the estimate and getting a yes.

Before planning any edit, read `library/lessons/` (every rule learned from Dan's corrections) and `library/REFERENCES.md` (approved finals per format); check the result against them before finishing.
