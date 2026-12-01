---
name: dan-seo
description: Titles, descriptions, hashtags and SEO tags for every Dan Mejia / DepthMe / James piece, in the exact format of the user's ChatGPT "SEO DESCRIPTIONS" chat - the Shorts description (hook line, "In this short, we explore...", 5 key-insight bullets, closing two-liner, CTA to the full video on Dan Free Mind, like/subscribe line, 8-12 hashtags), the DepthMe block, SEO tags under 500 characters, the long-form YouTube description with chapters from the transcript, and titles (15 ideas -> top 3 with reasons -> final pick + monk-style variants). scripts/seo.py assembles and checks the JSON fields the swipe app and the autopilot planner store (title, description, hashtags, tags). Use it whenever a piece needs a title, description, caption, hashtags or tags, when the planner writes a pieces row, when the app's regenerate buttons ask for a new title/description/caption/hashtags/tags, or when someone says "SEO", "description for this short", "best title", "tags for YouTube", "chapters", even if the skill is not named.
---

# dan-seo

Source of truth: `research/seo/CHATGPT_SEO_CHAT.md` (the user's ChatGPT chat). Every description follows it.
Claude writes the words; `scripts/seo.py build draft.json` fixes the layout, appends the fixed lines and fails on
any broken rule. Never post anything (CLAUDE.md): output goes into the pieces row / `out/<date>/pending/`.

## Inputs
The piece's own transcript (the Short's words, or the long-form's word-timed transcript), its brand, its format,
and for Shorts the long-form it was cut from (its YouTube link if posted, for the CTA).

## 1. Titles (every piece)
1. Write **15 title ideas**: second person, permission or challenge, short, plain words, the piece's real idea
   (e.g. "Give Yourself Permission to Do Nothing", "Not Every Moment Needs to Be Productive",
   "Criticism Says More About Them Than You").
2. **Top 3** with a one-line reason each (best overall / more provocative / short and relatable). Reasons come from:
   emotionally powerful, relatable, instantly understandable, curiosity-driven, matches the message.
3. **5 monk-style variants** (calm, aphoristic: "Peace Begins When You Stop Reacting", "Their Words Reveal Their
   Inner World", "Protect Your Peace From Negativity").
4. **Final pick + why** -> `title`. Long-form title <= 70 chars (checked), Shorts <= 100, no clickbait the video
   does not pay off, no "#shorts" in the title. A long-form title may add "| Guided Meditation" style suffixes.
Keep `title_ideas`, `top3`, `monk_titles` in the draft: the app's "regenerate title" shows them as alternatives.

## 2. Shorts / Reels / TikTok description (format "short") - exact order
```
<hook line: the clip's core truth in one sentence>

In this short, we explore <what and why, one sentence>.

Key insights:
• <5 bullets, lower-case start, 4-12 words each, taken from what he actually says>

<closing two-liner: line 1>
<line 2>

👉 Watch the full video on my YouTube channel Dan Free Mind for the complete lesson.   (script adds it)
If this helped you, like, subscribe, comment your thoughts, and share ...              (script adds it)

#8 #to #12 #hashtags   (lower-case, broad + niche: #mindfulness #selfawareness #innerpeace #meditation ...)

[DepthMe block when included]
```
Carousels (4x5) use the same layout but the dan-carousel caption rule (max 5 hashtags) wins there; run `check`
only on short/long pieces.

## 3. The DepthMe block (brand "dan" only)
The fixed text in `seo.py` (`DEPTHME_BLOCK`, verbatim from the chat: "...That's actually why I built DepthMe...
www.depthme.app"). Include it (`"depthme": true`) when the piece is about overthinking, the inner voice / mental
chatter, stress, emotions, self-awareness, habits, journaling or daily practice - the problems DepthMe solves - and
on every guided meditation. Leave it out for travel vlogs, monk-life Q&A, interviews about the monastery, pure
doctrine (samadhi levels, aggregates) and anything sad or about death. At most one piece in three of a slate, so
it never reads like an ad feed. Never on brand depthme (that brand's CTA already is the app) or james.

## 4. SEO tags (every YouTube piece)
Comma list, lower-case, <= 500 characters including separators (checked): the exact topic phrases people search
("how to stop overthinking", "how to deal with hate"), the format ("guided meditation", "mindfulness shorts"),
broad terms (mindfulness, inner peace, meditation for beginners), Buddhist terms used in the piece, and always
"dan free mind". 15-25 tags.

## 5. Long-form YouTube description (format "long")
Same voice, first person, built from the transcript:
```
<hook line>

<2-4 sentence summary: what he explains and who it is for; name the guest (Luang Pi River spelling per memory)>

In this video:
• <3-6 bullets>

Chapters:
0:00 <name>
...                       (>= 3, first 0:00, >= 10 s apart: YouTube's own chapter rules, checked)

If this helped you, like, subscribe, and comment your thoughts...    (script adds it)
#three #to #five           (YouTube shows the first 3 above the title)

[DepthMe block when the topic fits]
```
Chapters: `python3 scripts/seo.py chapters words.json` lists candidate starts (sentence starts after the longest
pauses, >= 60 s apart) with their first words; pick 5-10 at real topic changes and name each in 2-6 words.

## 6. Brands
| brand | voice | CTA | DepthMe block |
|---|---|---|---|
| dan | first person, monk/teacher, "Dan Free Mind" | full video on Dan Free Mind | when the topic fits (above) |
| depthme | second person, product voice, no "I built"; "In this short, we explore" may be skipped | "Try a 5-minute ritual free at www.depthme.app" | never (it is the CTA) |
| james | slot - same structure; channel name and CTA lines are placeholders in `BRANDS["james"]` until the james-engine lane sets them | - | never |

## 7. Output (what the app and planner store)
```bash
python3 .claude/skills/dan-seo/scripts/seo.py build draft.json --out seo.json   # exit 1 + FAIL lines on a broken rule
```
`seo.json` = `{brand, format, title, description, hashtags, tags, title_ideas?, top3?, monk_titles?, chapters?}`;
`hashtags` is the space-joined string `pieces.hashtags` uses, `tags` the comma string for YouTube. Examples:
`examples/short_draft.json` (the chat's Pattern B, verbatim) and `examples/long_draft.json`.

## Hard rules
- Words come from what he says in this piece. Never invent claims, numbers or promises.
- Never mention MIT / AIT instructor training (memory no-mit-content; the script fails on "MIT").
- Monk names as in memory monk-names-spelling.
- Regenerate from the app (via Hermes): rewrite only the field asked for, keep the others, re-run `build`.
