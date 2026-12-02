---
name: dan-carousel
description: Dan Mejia's Instagram / TikTok carousel recipe (format 4x5, 1080x1350 slides) - 13 storyline templates (monastery lesson, teaching, myth vs truth, signs/checklist, perception shift, quote + unpack, story in 7, analogy, practice/DepthMe, instead-of/try, stance on a trigger, ask a monk, travel lesson) with slide-by-slide jobs and word limits, the slide JSON the swipe app renders (cover/point/story/quote/list/split/cta/mood layouts, *yellow* key words, Storyblocks backgrounds, the Dan and DepthMe themes, 4:5 or 3:4 TikTok size), caption and hashtag rules (max 5), and Server mode for the autopilot planner. Use it whenever the planner adds carousels to a slate, when someone asks for "a carousel", "slides", "a swipe post", "Instagram carousel", "TikTok photo post", "turn this passage into slides", "storyline", or wants to fix a carousel after a swipe-up note, even if the skill is not named. The research behind every rule is deploy/app/research/CAROUSEL_STORYTELLING.md.
---

# dan-carousel

Carousels are the **save and send** format: Reels reach new people, carousels get saved, shared and
followed (research §2.1). The swipe app (lane D) renders the slides itself with the same renderer
Dan previews, licenses Storyblocks images at render time, and publishes Instagram carousels and
TikTok photo posts through Postiz. Nothing posts without Dan's ♥.

Read `deploy/app/research/CAROUSEL_STORYTELLING.md` §0 (one page) before writing slides. The
templates live in code at `deploy/app/lib/storylines.ts` (same ids as below).

## The rules that matter

1. **7-10 slides, never more than 10** (Meta API cap), never padded. 1080x1350.
2. **Slide 1 sells the swipe**: 4-12 words, no payoff on the cover, never a greeting/place/"part 2".
3. **Slide 2 is a second cover**: Instagram re-serves skipped carousels from a later slide, so it
   must re-hook alone ("Sounds crazy? Here's why." / the first point stated strongly).
4. **One idea per slide**: body 15-35 words, 40 max. Too long -> split the slide, never shrink.
5. **Every carousel has a save or a send trigger** (list, practice, checklist / "send this to...").
6. **Payoff on the second-to-last slide, ask on the last** (one action; rotate follow / save /
   comment-the-number / DepthMe). DepthMe CTA only on practice (T9) and overthinking signs (T4).
7. **Dan's words**: build from a passage of his video or book; quote teachers only if verified.
   Never the MIT/AIT instructor training. Monk names as the memories spell them.
8. **House look**: black/yellow/white, Archivo Expanded Black headlines (static instance cut from
   `library/fonts/Archivo.ttf` at wdth 125 / wght 900, same font as the videos' giant word), Inter
   Tight body (`library/fonts/intertight`); YU-Helvetica and Bodoni-H stay video-caption fonts; `*word*`
   marks 1-3 yellow key words per slide (never a whole paragraph); series tag + n/N counter +
   handle on every slide (the renderer does it).
9. **Caption**: first line = the hook with a search keyword; 3-6 short lines that add to the
   slides; one CTA. **3-5 hashtags** (Instagram allows 5; the publisher keeps the first 5 there).
10. TikTok photo mode gets the same slides; TikTok title = `hook` (max 90), a sound is auto-added.
    A TikTok-only carousel may set `"aspect": "3x4"` (1080x1440, TikTok's common photo size).

## Themes (pieces.slides.theme)

`theme` = `"dan"` (the house look above) or `"depthme"`; omitted = from `pieces.brand`. DepthMe's theme
follows `.claude/skills/depthme-daily-10/templates/dm-carousel-mood`: midnight `#050814`, gold `#F2CC66`
key words (`*word*` turns gold), violet `#8B6BFF` glow, Outfit headlines and body (static 500/600/700 cut
from the template's variable font), JetBrains Mono counter / series / handle ("03/07  @depthme.app"),
SWIPE → in lavender text (no yellow pill), midnight CTA slide with a gold follow pill. A DepthMe slide with no
Storyblocks image gets DepthMe's own guide art (`deploy/app/assets/depthme/art/`, cycling, or pin one with
`"art": "night_reflection" | "shadow_work" | "inner_journal" | "vision_quest" | "splash-first-page-sunset-moon" | "morning_intention"`).

`theme: "james"` (EPALE, brand `james`): ink `#0B0F1A`, cobalt key words (`*word*` → `#4D86FF`), Archivo
headlines (not uppercased), Inter body, JetBrains Mono labels, cobalt SWIPE pill, a solid cobalt `#1F5BFF` CTA
slide with white text and an ink follow pill. No image needed. James' storylines are tech only: `tech-howto`,
`tech-list`, `tech-fix` (built from the topic of his session; see dan-autopilot "Brand james").

**`mood` layout** (DepthMe's carousel device; works in both themes): the image full-bleed (brightness ~0.74,
soft edge veil), ONE plain sentence centred at x 120-960 (cover 68 px bold, middle slides 50 px, the last
"ask" slide 54 px semi-bold), white with a soft shadow, no box, no rule; counter + handle centred at the
bottom, "SWIPE →" on the cover. Write mood carousels as one sentence per slide: cover (≤ 12 words), 4-7
prompts / signs / ideas (≤ 20 words, open questions for prompts), last slide = the ask + the guide.
Storyline id `depthme-mood` (in the Studio); DepthMe slots 2, 5 and 8 of `depthme-daily-10` use it
(slot 5 is TikTok: `"aspect": "3x4"`).

## Templates (id -> shape)

| id | name | slides |
|---|---|---|
| `monastery-lesson` | T1 What the monastery taught me | cover, scene, belief, teacher quote, lesson, apply, cta |
| `teaching` | T2 hook → problem → reframe → 3 lessons | cover, problem, mechanism, reframe, lesson x3, cta |
| `myth-truth` | T3 Myth vs truth | cover, the myth, myth→truth x3, reframe quote, cta |
| `signs-checklist` | T4 Signs / checklist | cover, why it matters, sign x5, cta |
| `perception-shift` | T5 Before / after perception (book) | cover, situation, untrained, cost, trained, shift question, cta |
| `quote-unpack` | T6 Quote + unpack | cover (the quote), meaning, daily life, try this, cta |
| `story-7` | T7 Story in 7 slides | cover mid-action, setup, conflict, turn, next, lesson, cta |
| `analogy` | T8 Analogy | cover, picture it, shake, stop, "same with the mind", apply, cta |
| `practice` | T9 Practice / how-to (DepthMe) | cover, when to use, step x4, what you'll notice, cta |
| `instead-of` | T10 Instead of ___, try ___ | cover, why words matter, split x5, cta |
| `stance` | T11 Stance on a trigger | cover, re-hook, what most do, what I do, reason, try it, cta |
| `ask-a-monk` | T12 Big question | cover, common answer, monk's answer, meaning x3, your turn, cta |
| `travel-lesson` | Travel scene → lesson | cover, scene, what happened, lesson, at home, cta |

Choosing (research §3 "planner logic"): a numbered list in the passage -> `signs-checklist` or
`teaching`; a personal moment -> `monastery-lesson` / `story-7`; a metaphor -> `analogy`; a
breathing or sitting instruction -> `practice`; a reaction to people -> `stance`; a quotable line
-> `quote-unpack`; a book idea about seeing differently -> `perception-shift`.

## Slide JSON (pieces.slides, CONTRACTS)

```json
{"storyline": "teaching", "series": "Lessons from the monastery",
 "slides": [
   {"n": 1, "layout": "cover", "text": "If you don't train your mind, your mind will *train you*.", "image_query": "monk meditating"},
   {"n": 2, "layout": "story", "text": "You reach for the phone before a *single breath*.", "sub": "That is training too.", "image_query": "morning silhouette"},
   {"n": 4, "layout": "point", "text": "Attention is the *muscle*", "sub": "Not willpower.", "storyblocks_id": 533700},
   {"n": 6, "layout": "split", "text": "I am angry", "sub": "Anger is here, and I can watch it"},
   {"n": 5, "layout": "list", "text": "Save this", "sub": "One breath before the phone\nFeet on the floor\nName the first thought"},
   {"n": 3, "layout": "quote", "text": "Your mind is gonna *train you*.", "sub": "Dan Mejia"},
   {"n": 8, "layout": "cta", "text": "Save this", "sub": "Follow for more from the monastery."}]}
```
DepthMe mood carousel (slot 5, TikTok):
```json
{"storyline": "depthme-mood", "theme": "depthme", "aspect": "3x4",
 "slides": [
   {"n": 1, "layout": "mood", "text": "Why your inner voice sounds like *someone else*", "art": "night_reflection"},
   {"n": 2, "layout": "mood", "text": "Most of your self-talk was learned before you could question it."},
   {"n": 6, "layout": "mood", "text": "Hear your own voice say the new line. That is the whole idea of *DepthMe*."}]}
```
Layouts: `cover` (big headline at the bottom over the photo), `point` (numbered 01, 02...),
`story` (sentence over a darker photo), `quote` (big yellow quote mark; `sub` = attribution),
`list` (`sub` = one item per line, ticked), `split` ("INSTEAD OF" `text` / "TRY" `sub`),
`cta` (solid yellow, follow pill; DepthMe: midnight with a gold pill), `mood` (one centred sentence on a
full-bleed image, see Themes). `image_query` = 2-5 words for a Storyblocks photo (no
text in it, no famous faces, no smiling-model cliché, one consistent grade per carousel).
Optional `storyblocks_id` pins an exact image. `png_key` is set by the renderer.

## Server mode (autopilot planner, MODE=plan)

1. Add 2-4 carousels when the source has list- or lesson-shaped passages (dan-autopilot step 3).
2. Write each into the slate with `"format": "4x5", "recipe": "dan-carousel"`, `title`, `hook`,
   `caption`, `hashtags` (3-5), `platforms: ["instagram","tiktok"]` (DepthMe slots: the slot's platforms,
   plus `slot` and `meta`), and `slides` as above (no
   `png_key`, no `duration_s`). **Images via the Storyblocks MCP (the server has no API keys):** for
   every slide that shows a photo (all but a Dan `cta`), search with `mcp__storyblocks__search_images`
   (portrait, 2-5 word query matching the slide's mood; prefer one consistent light across the set:
   all warm golden-hour or all cool blue-hour, no busy text-heavy images, space for the text), then
   `mcp__storyblocks__get_download_url` for the chosen id and store it:
   `python3 .claude/skills/dan-autopilot/scripts/autopilot.py sb-fetch --kind image --id <id> --url '<link>'`
   (stores `storyblocks/image/<id>.jpg` in R2; a cached id costs nothing). Then set `storyblocks_id`
   on the slide. The renderer uses that R2 copy first. Only if the MCP is unavailable, give a good
   `image_query` and leave the id out (Studio "Auto-pick images" or Dan picks one).
3. **Do not submit a render bundle for 4x5 pieces** (CONTRACTS). The swipe app renders them: it picks
   up `planned` 4x5 pieces with slides (15 s after `updated_at`), licenses each Storyblocks image
   once (uses `storyblocks/image/<id>.jpg` from sb-fetch if present, else the API copy `storyblocks/images/<id>.jpg`, reused by every carousel and re-render), writes
   `pieces/<id>/slide-<n>.png` + `thumb.jpg`, runs QA and sets `ready` or `qa_failed`.
   A render error is in `pieces.qa.render_error` and is retried every 10 min.
   **QA** (`pieces.qa`, `{pass, renderer:"app", issues[], slides:[{n, ok, issues, box, contrast, dim}]}`):
   each slide is rendered twice (with / without the main text) and the pixel difference gives
   the exact text box and the photo behind it. Fails on: empty slide (or list/split without its
   second part), text box outside x 56-1024 / y 120-(H-120) (H 1350, or 1440 for 3x4), contrast under 4.5:1 (the app first
   darkens the photo by 0.25 then 0.45 and re-measures), cover over 16 words, any slide over 45
   words. `qa_failed` carousels show in the app (Create tab, Profile → Queue "Needs attention")
   and send a WhatsApp alert; fix and "Send to review" re-renders them.
4. Refix (swipe-up note on a carousel): rewrite `slides` / caption per the note, set `planned`;
   the app re-renders.

## In the app

- **Create** tab = Carousel Studio: pick a storyline, type a topic or paste a passage,
  "Write with Claude" (needs `ANTHROPIC_API_KEY`) or a blank template; edit slides with live
  previews, swap images from Storyblocks search, "Send to review". The editor has a Look switch
  (Dan / DepthMe theme), a Size switch (4:5 / 3:4 TikTok) and the Mood layout.
- Home feed shows carousels as swipeable posts; double-tap = approve to Instagram + TikTok.
