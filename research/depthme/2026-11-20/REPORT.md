# DepthMe niche research, 20 Nov 2026: what wins, and the 10-a-day system built from it

DepthMe sells daily mental fitness: tell it about your day, hear personalised affirmations back in your own voice, with four guides (Morning Intentions, Shadow Work, Vision Quest, Night Reflections), a journal and streaks. This study measured who wins attention in that space on TikTok, YouTube Shorts and TikTok/Instagram-style carousels, what their winning posts do that their average posts don't, and turned it into a daily slate and five templates.

All numbers come from code (the `dan-niche-research` scripts and NextWork's `creator-teardown`), public pages only, read on 20 Nov 2026. "Winner" = a post at 2x or more of its own creator's median views; "control" = that creator's posts closest to the median. n is next to every claim; under 5 a side it is a lead, not a finding.

## The short version

1. **Creator pages win; app brand accounts don't.** Brand accounts in the space have small medians (TikTok: Calm 16.5K, Finch 4.2K, Headspace 2.7K, Innertune 2.7K, Rosebud 616, How We Feel 144) while the top creator and faceless pages sit at 60K-422K. DepthMe's organic channels must look and sound like a person or a page, with the app last.
2. **Winners ask the viewer to do one thing, and the comments show them doing it** (answer the prompt, name the person, claim the affirmation, post their score). The biggest comment sections in the 78 videos read are viewers answering a question (top comments 37-59K likes), confessing a shared childhood pattern (6-16K), or typing an affirmation back (58K); average posts get thanks and emojis. Craft hardly separates winners from the same creator's average posts; the topic, the hook and the ask do. The one craft signal: winners use shorter sentences (at 10 of 14 creators; longer at 1).
3. **Calendar moments are the most reliable breakout hook in affirmations.** 3 of Innertune TikTok's 5 winners are date posts at 14-29x its median; 3 of Kiraku's 4 winners are month turns at 11-17x. Their average posts are not dated.
4. **Carousels are big in this niche and look native, not designed.** 163 carousels: median 443K views; the top third (1.8M median) has 3.5-word captions and plain sentences on mood images; designed infographic templates sit low. Journaling and shadow-work prompts are saved 3-4x more than anything else (9.0% and 8.7% of views).
5. **Volume doesn't buy views.** Posts per day and median views are unrelated across 168 TikTok accounts (Spearman ρ = −0.03); the 17 accounts with a median of 50K+ post a median 0.6 times a day (range 0.05-5, Mel Robbins at the top). Innertune posts 1.9 a day on TikTok for a 2.7K median. So DepthMe's 10 a day is spread over three platforms (TikTok 4, Instagram 5, YouTube Shorts 6 incl. cross-posts) and every slot has to earn its place in the numbers.

## How the accounts were found and scored

- **TikTok:** handles collected from TikTok's public search (videos and photo posts) and discover pages for ~30 niche queries (affirmations, I am affirmations, sleep affirmations, subconscious reprogramming, shadow work, inner child, journaling prompts, law of assumption, manifestation, overthinking, self improvement, inner voice, healing era, mental health tips, stoicism, psychology facts, night routine, habits, affirmation app ...) plus the known apps. **198 TikTok accounts probed**, 168 with enough posts to score.
- **YouTube Shorts:** 30 search queries (147 short videos, 112 channels; 40 channels ranked by `discover.py`) plus 47 channels probed by hand (27 with 5+ Shorts).
- **Score** (same formula as `dan-niche-research`): median views of the last 40 posts × (1 + 2 × share of posts at 3x or more of that median). Data: `tiktok_probe.json`, `ytprobe/`, `creators.md`.

### Niche map (median views, breakout share, posts a day)

| Sub-niche | Account | Platform | Median views | Breakouts | Posts/day |
|---|---|---|---|---|---|
| Affirmations, manifestation, law of assumption | @_tristansword | TikTok | 422,300 | 24% | 0.37 |
|  | @newerapostles | TikTok | 153,100 | 10% | 2.14 |
|  | @hothighpriestess | TikTok | 118,700 | 18% | 0.61 |
|  | @assumethefeeling | TikTok | 49,250 | 10% | 0.5 |
|  | @thedispenzaexperience | TikTok | 38,900 | 18% | 0.15 |
|  | @female_power_charge | TikTok | 33,500 | 30% | 0.31 |
|  | @yourfrequencyalchemist | TikTok | 28,300 | 28% | 0.11 |
|  | @learn.the.law7 | TikTok | 16,850 | 35% | 0.89 |
| Journaling, shadow work | @tori_journal | TikTok | 254,150 | 25% | 0.59 |
|  | @gratitudejoural | TikTok | 78,900 | 22% | 0.05 |
|  | @freeyourmiind_ | TikTok | 64,800 | 18% | 0.91 |
|  | @alexieotto | TikTok | 54,750 | 20% | 0.73 |
|  | @witchytipswithvick | TikTok | 49,000 | 33% | 1.64 |
|  | @archivewithcass | TikTok | 20,300 | 25% | 0.11 |
|  | @mymunah.n | TikTok | 17,200 | 25% | 0.97 |
|  | @zenfulnote | TikTok | 874 | 20% | 0.34 |
| Therapy-style mental health, inner child | @therapytothepoint | TikTok | 103,400 | 22% | 0.82 |
|  | @HealthyGamerGG | YT Shorts | 90,500 | 18% | - |
|  | @theholisticpsychologist | TikTok | 60,550 | 28% | 0.49 |
|  | @therapyinanutshell | YT Shorts | 18,500 | 18% | - |
|  | @nedratawwab | TikTok | 6,283 | 12% | 0.03 |
| Faceless quotes, motivation, self-improvement | @risewithpurpose770 | TikTok | 122,000 | 25% | 0.55 |
|  | @kiraku.library | TikTok | 99,450 | 32% | 0.66 |
|  | @elevate799 | TikTok | 48,300 | 26% | 0.38 |
|  | @tenebrix.mn | TikTok | 47,350 | 28% | 0.23 |
|  | @motiversity | YT Shorts | 20,000 | 2% | - |
|  | @_inspirational.stories_ | TikTok | 19,200 | 20% | 0.2 |
|  | @Ascendure | YT Shorts | 19,000 | 8% | - |
| Personalities | @jayshetty | TikTok | 104,250 | 20% | 3.02 |
|  | @annaengelschall | YT Shorts | 87,500 | 25% | - |
|  | @melrobbins | TikTok | 51,450 | 28% | 4.97 |
|  | @JayShetty | YT Shorts | 40,500 | 10% | - |
|  | @MelRobbins | YT Shorts | 33,000 | 12% | - |
|  | @robdial | TikTok | 12,250 | 5% | 4.09 |
| Sleep, meditation (long audio) | @lesterhypnosis | TikTok | 162,700 | 30% | 0.08 |
|  | @soothing.relaxation | TikTok | 80,050 | 15% | 0.08 |
| App brand accounts | @calm | TikTok | 16,450 | 25% | 0.48 |
|  | @DailyStoic | YT Shorts | 7,600 | 8% | - |
|  | @calm | YT Shorts | 6,750 | 0% | - |
|  | @Headspace | YT Shorts | 6,700 | 0% | - |
|  | @finchcare | TikTok | 4,186 | 32% | 0.27 |
|  | @headspace | TikTok | 2,682 | 15% | 0.49 |
|  | @innertune.affirmations | TikTok | 2,665 | 35% | 1.89 |
|  | @betterhelp | TikTok | 2,461 | 15% | 0.3 |
|  | @opal | TikTok | 2,291 | 25% | 0.15 |
|  | @insighttimer | TikTok | 661 | 0% | 0.27 |
|  | @rosebud.ai | TikTok | 616 | 8% | 0.32 |
|  | @iam.affirmations | TikTok | 333 | 5% | 1.02 |
|  | @balance.app | TikTok | 147 | 10% | 0.63 |
|  | @howwefeelapp | TikTok | 144 | 0% | 0.09 |

Breakouts = share of the last 40 posts at 3x or more of the account's median. App brand accounts sit at 144-16K on TikTok and 7K on YouTube Shorts; the creator and faceless pages picked for teardown sit at 48K-422K. Being a creator page is not enough on its own (some score under 1K), but no app account reaches the creator tier.

### The 14 accounts torn down

Picked by score, one or more per sub-niche, plus the two best app accounts as the "brand" comparison. For each: the 4-6 most viewed posts (winners) and 2-3 posts closest to the median (control), downloaded, transcribed and measured with `creator-teardown` (pace, cuts, captions, faces, graphics, sound, Gemini look pass) and this repo's `soundtrack.py` / `transitions.py`. 94 videos: 61 winners (2x+ their creator's median), 33 others. Videos deleted after measuring.

| Account | Sub-niche | Platform | Median | W / C | What the account is |
|---|---|---|---|---|---|
| @_tristansword | affirmations | TikTok | 422K | 6 / 3 | Speech clips about self-talk over abstract line visuals |
| @tori_journal | journaling | TikTok | 254K | 6 / 3 | ASMR themed scrapbook journal, no voice |
| @hothighpriestess | manifestation | TikTok | 119K | 5 / 3 | Face to camera affirmations and manifestation |
| @therapytothepoint | mental health | TikTok | 103K | 5 / 3 | Therapist, "N signs ..." lists |
| @risewithpurpose770 | self-improvement | TikTok | 122K | 4 / 2 | 5 s single-frame fact lists |
| @kiraku.library | quotes | TikTok | 99K | 4 / 2 | Faceless handwritten quotes over calm footage |
| @jayshetty | personality | TikTok | 105K | 4 / 2 | Podcast and talk clips |
| @gratitudejoural | journaling | TikTok | 79K | 2 / 2 | Journaling and wellness lists |
| @freeyourmiind_ | journaling | TikTok | 65K | 4 / 2 | "Day N/50" one-question prompt series |
| @theholisticpsychologist | inner child | TikTok | 61K | 4 / 2 | Psychologist, acted POV scenes and exercises |
| @elevate799 | motivation | TikTok | 48K | 4 / 2 | Faceless motivational speech clips |
| @annaengelschall | glow-up / self-improvement | YouTube Shorts | 88K | 4 / 2 | Fast talking-head lessons |
| @calm | app | TikTok | 16K | 4 / 2 | Sleep and calm sounds |
| @innertune.affirmations | app (direct competitor) | TikTok | 2.7K | 5 / 3 | Its Instagram reels cross-posted |

## Winners vs control

### Pooled (94 videos, medians)

| Measure | Winners (n=61) | Control (n=33) |
|---|---|---|
| Length | 52 s | 60 s |
| Words a minute | 150 | 148 |
| Median sentence | 8.0 words | 9.8 words |
| Pauses over 250 ms a minute | 12.5 | 10.1 |
| First spoken word | 0.0 s | 0.0 s |
| Text on screen in the first frame | 70% | 64% |
| Cuts per 10 s | 1.2 | 1.1 |
| Median shot | 4.1 s | 6.5 s |
| Sound effects a minute | 2.5 | 1.7 |
| Captions burned in | 71% | 66% |
| Words per caption (where measured) | 4 | 4 |
| Caption centre (where measured) | 55% down | 54% down |
| Caption entrance "none" (static) | 79% | 68% |
| Music bed present | 37% | 38% |
| On the creator's own "original sound" | 67% | 67% |

### Within each creator (does the winner beat its own control?)

Counting creators whose winners sit above or below their own control (±5%), so one big account can't decide it:

| Measure | Winners higher | Winners lower | Same | Reading |
|---|---|---|---|---|
| Median sentence length | 1 | **10** | 3 | **Shorter sentences win: the clearest craft signal in the study** |
| Pauses a minute | **8** | 2 | 4 | Winners breathe more (short sentences, real stops) |
| Sound effects a minute | 7 | 4 | 1 | A few accents, leaning winners; weak |
| Length | 6 | 5 | 3 | No pattern |
| Cuts per 10 s, shot length, transitions | 4-5 | 4-6 | 1-4 | No pattern |
| Text on screen in frame 1 | 3 | 4 | 7 | A house habit: creators do it on every post or never |

**Reading:** inside one account, craft is constant; what changes between a 1x and a 15x post is the topic, the hook and what it asks of the viewer (below). So DepthMe's templates fix the craft once (frame-0 text, short sentences, quiet graphics) and the daily work goes into topics, hooks and asks. This matches the earlier Innertune Instagram study, where no craft metric predicted views either (all |ρ| < 0.23, n=44).

### Hooks and the first 3 seconds

| Pattern | Winners (x their median) | Control | n |
|---|---|---|---|
| Calendar moment (11/11, Friday the 13th, month turn) | Innertune 3 of 5 winners (14-29x); Kiraku 3 of 4 (11-17x) | generic lines, ~1x | 6 of 9 winners vs 0 of 5 controls in these two accounts |
| "N signs ... from a licensed therapist" | therapist 5 of 5 winners (4-11x) | a question / "N ways to" (~1x) | 5 W, 3 C |
| A state + a timed listening instruction ("if you can't sleep, leave this on", "anxious? listen 60 s") | Calm 4 of 4 winners (11-23x) | a word definition, a bare "breathe in" (1x) | 4 W, 2 C |
| The pattern acted as a scene / POV | psychologist 3 of 4 winners (6-17x) | how-to exercises (~1x) | 4 W, 2 C |
| Day 1 of a numbered series | Day 1/50 = 4.5M, Day 2 1.8M, Days 3-5 0.5-0.75M (account median 65K) | later days | 1 series |
| Repeat-after-me / say it every morning | speech page 2 of 6 winners (7x, 16x) | explanations | 6 W, 3 C |
| A flat claim that hands control back | speech page's top post (31x) | | 1 |
| "You deserve better" / "only women will understand" identity lines | YouTube glow-up account's top 2 (1.4-4.9M) | | 4 W, 2 C |

All twelve patterns, with fresh DepthMe lines for each, are in `depthme-reel-style/references/hook-bank.md`. Every winner opens with no greeting and no setup; the first word lands at 0.0 s in winners and controls alike, so it is the entry ticket, not the edge.

### Psychology: the trigger each winner pulls

| Trigger | Where it wins | Evidence |
|---|---|---|
| Participation / claiming | affirmations, manifestation | top comments type the line back or "claim" it (58K, 9.6K likes) |
| Relatability / self-diagnosis | therapist signs, glow-up | comments name a parent, post a score, "how do you keep describing me" |
| Validation of an old hurt | inner child | long confessions with 6-16K likes |
| Open question / projection | journaling series, Jay Shetty | comment answers with 37-59K likes |
| Curiosity / novelty | psychology carousels | highest reach (3.05M median) and shares (1.25% of views) |
| Timing / FOMO | dates and month turns | 6 of 9 winners vs 0 of 5 controls in two accounts; birthday and date claims in comments |
| Sensory calm / pattern interrupt | ASMR journal, sleep sounds | comments about the scene and supplies (30K), "1 AM can't sleep" |
| Parasocial voice | personalities, speech clips | viewers repeat the speaker's lines |
| Transformation promise | manifestation | present in winners, often as money or status promises: not usable |

Full playbook with the matching ask and the line DepthMe doesn't cross: `depthme-reel-style/references/psychology-playbook.md`. Comment evidence per creator: `comments.md`.

### Captions, fonts, colours, graphics, sound

- **Captions:** where burned in, 2-6 words a group, centred 50-57% down, white with no box (one therapist uses black on a white box), weight 500-900; fonts read as Inter or Montserrat by the look pass (a guess, not measured), Caveat handwriting on the quote page. 5 of the 12 accounts measured burn in no captions at all (ASMR journal, inner child, Calm, the YouTube glow-up account, the 5 s fact page). Static captions are the norm (79% of winners).
- **Colour:** dark or natural footage; the speech page and Innertune run on near-black (76-92% of graphic frames); no account uses a bright brand palette.
- **Graphic devices:** few. Text cards (Innertune 96% of its graphics, the YouTube glow-up account 75%), b-roll and abstract line animation (speech page), screenshots (manifestation creator). The busiest is the YouTube glow-up account (13.8 graphics a minute, 21 cuts a minute); faceless TikTok winners use almost none.
- **Transitions:** hard cuts and jump cuts (67% of winners' transitions), match cuts 20%; whips, zooms, dissolves under 4% each; flash and glitch near zero. No transition style separates winners from controls.
- **Sound:** two-thirds run on the creator's own original sound in winners and controls alike; named tracks are slowed or ambient piano (Øneheart, "slowed + reverb" covers). Trending audio does not separate winners. A music bed sits ~20 dB under the voice where present; winners carry a few more accents (2.5 vs 1.7 a minute).
- **CTA:** creators end with a question or nothing; brand accounts and Innertune end with an app ask. The only sell that shows up in winners is a book ("my book breaks this down") at the end of a valuable post.

### Carousels: what wins

From 163 public TikTok photo-mode carousels across 16 topics (`carousels/`), with the slides of 58 looked at:

| | Top third (n=54) | Bottom third (n=54) |
|---|---|---|
| Median views | 1.8M | 78K |
| Likes per view | 9.8% | 6.2% |
| Saves per view | 2.5% | 2.7% |
| Shares per view | 0.51% | 0.52% |
| Words in the post caption | 3.5 | 10 |

- Reach comes from slide 1 and the image, not the caption. Winners: a full-bleed atmospheric image (night landscape, classical painting, a real journal page, soft illustration) with one short centred sentence in plain white type. The low performers lean on designed templates, infographic boxes, collages and long captions.
- Topics: psychology facts reach furthest (3.05M median, 1.25% shares); journaling prompts and shadow-work prompts are saved most (9.0% and 8.7% of views); affirmation carousels are weak (49K).

### Posting cadence and time

- Volume and views are unrelated (ρ = −0.03, n=168 TikTok accounts). Accounts with 50K+ medians post a median 0.6 a day.
- Hour of day barely matters: 64% of 184 winners and 59% of 403 other posts went up 16:00-24:00 UTC (11:00-19:00 US Eastern). `cadence.json`.

## The 10-a-day system

Full spec: `.claude/skills/depthme-daily-10/SKILL.md`. In short:

| # | ET | Format | Template | Device | Sells | Platforms |
|---|---|---|---|---|---|---|
| 1 | 07:00 | 9x16 | dm-affirmation-claim | say-it-with-me morning lines, "Comment 'I claim it'" | Morning Intentions | TikTok, YouTube |
| 2 | 08:30 | 4x5 | dm-carousel-mood | journal / shadow prompts (save magnet) | Journal, Shadow Work | Instagram |
| 3 | 11:00 | 9x16 | dm-signs-list | N signs + self-score | Shadow Work | TikTok, YouTube |
| 4 | 12:30 | 9x16 | dm-hook-captions | voice lesson on the inner voice, bridge to own-voice | Core loop | Instagram, YouTube |
| 5 | 14:00 | 4x5 | dm-carousel-mood | psychology of the inner voice (share magnet) | Personalised affirmations | TikTok |
| 6 | 16:00 | 9x16 | dm-journal-prompt | Day N/30 question | Vision Quest / Shadow Work | TikTok, YouTube |
| 7 | 18:00 | 9x16 | dm-hook-captions | hear a line in your own voice (real app) | Own-voice playback | Instagram |
| 8 | 19:30 | 4x5 | dm-carousel-mood | signs you're healing / evening habits | Streaks, 7-Day Challenge | Instagram |
| 9 | 21:00 | 9x16 | dm-affirmation-claim | night lines over the orb on water | Night Reflections | Instagram, YouTube |
| 10 | 22:30 | 9x16 | dm-journal-prompt | Night N/30 reflection question | Night Reflections | YouTube |

A 7-day theme rotation (inner critic, overthinking at night, inner child, self-talk, shadow work, future self, rest) feeds slots 3, 4, 5 and 8; calendar moments override the hook of any slot.

### The five templates (HyperFrames, DepthMe brand)

| Template | Wins because | Sample |
|---|---|---|
| `dm-hook-captions` | frame-0 text hook, short spoken sentences with word-lit captions, one ask | `out/depthme/templates/dm-hook-captions.mp4` |
| `dm-affirmation-claim` | the claiming behaviour in affirmation comments; a silent "your turn" beat | `out/depthme/templates/dm-affirmation-claim.mp4` |
| `dm-signs-list` | therapist "signs" winners + score comments | `out/depthme/templates/dm-signs-list.mp4` |
| `dm-journal-prompt` | Day-1 series breakouts + 37-59K-like answer comments | `out/depthme/templates/dm-journal-prompt.mp4` |
| `dm-carousel-mood` | the native look of the top-third carousels | `out/depthme/templates/dm-carousel-mood/slide-1..7.png` |


## What to copy as structure, and what never to copy

| Copy the structure | Never copy |
|---|---|
| Text on screen at frame 0, voice from 0.0 s | Their sentences, hooks verbatim, catchphrases, account names |
| Calendar moments as hooks (new moon, month turn, 11/11, Sunday night) | Astrology stated as fact; countdown pressure to buy |
| "N signs ..." with a self-score and "how many did you get?" | A credential DepthMe doesn't have ("licensed therapist"); diagnoses |
| Say-it-with-me affirmations with a silent beat and a claim ask | Promises of money, bodies, healing or outcomes (several winners make them; Meta and our product facts forbid them) |
| A numbered daily series with one open question | Their prompts as a set; their series names |
| Carousels: mood image + one plain sentence; 3-5 word post caption | Paintings, photos, illustrations or celebrity images we don't license; celebrity speech audio (the biggest speech-clip page runs on a famous speaker's voice) |
| A quiet soundbed, a few sound accents in winners | Trending songs we don't license; any creator's original audio |
| Ending on one specific ask that matches the trigger | Engagement bait ("comment or bad luck"), fake urgency, fake reviews or numbers |

## What changed

- **`depthme-reel-style`** (`~/.claude/skills/depthme-reel-style/`): new references `research-2026-11.md` (this study, condensed), `hook-bank.md` (12 measured hook patterns with fresh DepthMe lines), `psychology-playbook.md` (trigger, evidence, matching ask, the line we don't cross), `carousel-playbook.md` (163 carousels, topic table, the DepthMe recipe). SKILL.md lists them and adds an organic look, **Night Art** (DepthMe's own guide art behind the same type, tokens and caption behaviour), next to the locked Blueprint. **The brand tokens are unchanged** (midnight `#050814`, moon gold `#F2CC66`, aura violet `#8B6BFF`, lavender, ivory; Outfit, JetBrains Mono, Instrument Serif): nothing in the data argues against them. What the data does argue is that Blueprint line art is an ad look: Innertune cross-posts its Instagram reels to TikTok at 1.9 a day and gets a 2,665 median there, and organic winners in this niche look native. So Blueprint stays for ads and long lesson reels, Night Art for the daily organic slate.
- **`depthme-daily-10`** (new project skill, `.claude/skills/depthme-daily-10/`): the 10 slots (format, template, device, trigger, guide it sells, platforms, time), the 7-day rotation, writing rules, the pieces rows in CONTRACTS terms, and the learning loop.
- **Five HyperFrames templates** in `.claude/skills/depthme-daily-10/templates/` (each passes `npx hyperframes check`), with samples in `out/depthme/templates/`:
  - `dm-hook-captions` (frame-0 hook that becomes the chapter tag, word-lit captions, CTA pill with orb ripple), sample 22 s.
  - `dm-affirmation-claim` (say-it-with-me lines, counter, "your turn" beat, ripples from the orb, "Comment 'I claim it'"), sample 29 s.
  - `dm-signs-list` (outlined numbers, a box the viewer ticks, score dots, "How many did you get?"), sample 20 s.
  - `dm-journal-prompt` ("DAY 07/30", the question typing onto a journal page, an answer ring, "answer in the comments"), sample 15 s.
  - `dm-carousel-mood` (4x5 slides: DepthMe art + one plain sentence), sample 7 slides.
  The sample voices are macOS's built-in voice and the music beds are a generated pad, both placeholders: real pieces use DepthMe's chosen voice and licensed music.

## Limits of this study

- **Instagram is measured only indirectly.** Instagram profiles and view counts are login-walled to scripts; Instagram is covered through the creators' cross-posts on TikTok, the earlier Innertune Instagram study (44 reels, in `depthme-reel-style`), and the carousel study (TikTok photo posts, the same format family). Run a logged-in Instagram pass if Instagram becomes the main channel.
- **YouTube search finds channels, not Shorts.** yt-dlp's search returns mostly long videos, so YouTube discovery leaned on 47 channels probed by hand (Shorts tabs scored with the same formula).
- **TikTok accounts were found through TikTok's public search and discover pages** (logged out, ~30 queries), then scored on their last 40 posts: 245 accounts probed, 195 with enough posts. The ranking is by real numbers, but discovery can miss accounts search doesn't surface.
- **Small n per creator.** 4-8 videos per creator (winners + 2-3 control); disk space on this Mac ran out mid-study (another process downloaded 2.4 GB of models), so later creators got 4 + 2 instead of 5 + 3. Every per-creator difference is a lead; the pooled differences carry more weight.
- **Carousel slide counts** are a lower bound (TikTok loads slides lazily); the visual read covers 58 of 163 carousels.
- **Recency.** Accounts' last 40 posts span weeks to months; newer posts have had less time.
- **Posting time** uses UTC timestamps; the audience's local time is unknown.

## Contract changes (proposed 20 Nov, since landed)

This study did not edit `deploy/`. The seven changes below were proposed here and have since been made by the session that owns `deploy/CONTRACTS.md` and `deploy/schema.sql` (checked 30 Nov: `brand_slots` seeded with the 10 slots below, `platform_caps` 4 / 5 / 6, `pieces.slot` and `pieces.meta`, the `daily` source and `tts` job kind, carousel `theme`/`mood`/`aspect`, the four `dm-*` recipes). Kept here as the reasoning behind them.

1. **A daily DepthMe source (no Drive video).** `pieces.source_id` is `NOT NULL`, and the planner (dan-autopilot MODE=plan) only runs on an uploaded, transcribed source. DepthMe's daily slate is written from scratch. Proposal: the orchestrator inserts one `sources` row a day per brand that has a quota (`brand='depthme'`, `drive_file_id='depthme-daily-<YYYY-MM-DD>'`, a new kind `daily`, no R2 original, status straight to `planning`) and starts a plan job with `MODE=plan DAN_SKILL=depthme-daily-10`. Alternative: make `pieces.source_id` nullable.
2. **A per-brand daily quota and posting slots.** Today scheduling is "approvals queued into time slots" (Postiz 30/h), brand-blind. Proposal: a small table or config, e.g. `brand_slots(brand, slot, local_time, tz, format, recipe, platforms[], active)`, seeded with the 10 slots in `depthme-daily-10`, and `pieces.slot int` so an approved piece is scheduled into its own slot (`scheduled_at` = that day's slot time; if the slot passed, the next free day). The planner writes 10 pieces per daily source; the app shows "x/10 approved for tomorrow".
3. **A brand theme for carousels.** The app's carousel renderer draws Dan's house look (black/yellow, Archivo, Inter Tight). DepthMe carousels need its own theme (midnight `#050814`, gold `#F2CC66`, violet `#8B6BFF`, Outfit, JetBrains Mono counter) and a `mood` layout (full-bleed image, one centred sentence, no box), as in `.claude/skills/depthme-daily-10/templates/dm-carousel-mood`. Proposal: `pieces.slides.theme = "dan" | "depthme"` (default from `brand`) and layout `mood`. Optional: `pieces.slides.aspect = "4x5" | "3x4"` for TikTok, where 1080x1440 is the common carousel size.
4. **New video recipes.** `pieces.recipe` gets `dm-hook-captions`, `dm-affirmation-claim`, `dm-signs-list`, `dm-journal-prompt` (HyperFrames templates). The GPU image needs Node 22 + the HyperFrames CLI and Chrome headless shell, and `/assets/depthme/` (fonts: Outfit, JetBrains Mono, Instrument Serif; DepthMe guide art; licensed music beds). Render bundles then carry the template folder + `vars.json` and call `npx hyperframes render --variables-file vars.json`.
5. **A voice step for brand depthme.** Templates 1-2 need a spoken voice: DepthMe's chosen ElevenLabs voice (never a user's cloned voice), plus word timings. Either a `tts` job kind on the GPU worker or the planner calling ElevenLabs and putting the WAV in the bundle; `ELEVENLABS_API_KEY` in `deploy/.env` (typed by the user).
6. **Metrics per device.** To learn which slot works, store what the planner chose: `pieces.meta jsonb` (`{"slot":4,"device":"dm-hook-captions","hook_pattern":"calendar-moment","trigger":"timing","guide":"night-reflections"}`), so `post_metrics` can be grouped by slot, device, hook and trigger.
7. **Per-platform posting caps.** `platforms` per piece already exists; add a guard in the publisher that no brand account gets more than its cap per day (DepthMe: TikTok 4, Instagram 5, YouTube 6) so an approval burst never floods one account.
