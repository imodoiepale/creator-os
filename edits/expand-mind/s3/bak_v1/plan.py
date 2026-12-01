"""S3 - If You're Not Your Thoughts, Who Are You? (IMG_4949 4:43 - 6:41). Output times in seconds on the cut (spans.json)."""
B = "/Users/aktorking/Downloads/danmejia-engine/edits/expand-mind/broll/"
OWN = "/Users/aktorking/Documents/DAN FREE MIND HUB/DAN BROLL (Drive)/"
TITLE = "If You're Not Your Thoughts Who Are You"
OUTRO = "a"
MUSIC = "CELESTIAL BEINGS.mp3"; MUSIC_SS = 0.0
SHOTS = [
    (0.00, "danw", {}),                                       # opener: You're not your thoughts. YOUR THOUGHTS ARE JUST / PASSING / BY.
    (4.10, "lp", {}),                                         # he listens: So you're not your thoughts. You're not your body.
    (7.50, "dan", {}),                                        # So who are you? So if this thing that is always talking
    (13.00, "wide", {}),                                      # inside your mind is not you, who are you? Who am I and who are you?
    (19.10, "dan", {}),                                       # I don't know, you know, like Luang Pi Peem has been a monk for 10 years.
    (24.80, "lp", {}),                                        # he listens: So I'm like, maybe Luang Pi Peem knows it. I don't know who I am.
    (28.70, "dan", {}),                                       # So who we are, at a deeper level, who we are.
    (33.60, "lp", {}),                                        # At the deeper level, there are many deeper self. For example, like
    (38.30, "lpw", {}),                                       # when you want to manifest something,
    (41.10, "broll", dict(f=OWN + "DAY 1 B-ROLL/E0010017.MP4", ss=9.3)),   # like you do some manifestation, you need to connect with your higher self,
    (46.10, "lp", {}),                                        # you need to connect to someone that is very powerful and it is inside.
    (52.40, "gfx", dict(f="gfx2/out/s3_buddha.mp4")),         # In our Buddhism we believe that everyone has a Buddha inside ... your own pure energy inside.
    (66.60, "lp", {}),                                        # So if you ask me what we truly are, I will answer in this perspective
    (73.20, "broll", dict(f=B + "353393572.mp4", ss=0.5)),    # of Buddhism: we are Buddha inside.
    (77.90, "lp", {}),                                        # We have a Buddha inside.
]
HOOK = None
Q = dict(kicker="you're not your thoughts, so", big=["who are", "you?"], at=305.0, dur=2.8, cam="lp")
GIANT = dict(kicker="your thoughts are just", lines=["passing", "by."], end=3.90, t=[1.46, 1.70, 1.89, 2.30, 2.77, 3.02])
GFXS = [dict(name="s3_buddha", t0=52.40, t1=66.60)]
HIDE = [(52.40, 66.60)]
PHRASES = [
    "{is} You're not your thoughts.", "#[Your@1.46] {Your} thoughts are just passing by.",
    "So you're not your thoughts.", "You're not your body.", "So who are *you?*",
    "So if this thing that is always", "{stuck} {in} [talking] inside your mind", "is not you, who are *you?*", "Who am I and who are you?",
    "I don't know, you know, like", "[Luang_Pi_Peem@21.46] {Lumpi} {Pin} has been", "a monk for *10* *years.*",
    "So I'm like, maybe", "[Luang_Pi_Peem@25.70] {Lumpi} {Pin} knows it.", "I don't know who I am.",
    "Like maybe [Luang_Pi_Peem@28.12] {Lumpi} {Pin} knows.", "So who we are,", "at a deeper level, who we are.",
    "At the deeper level,", "there are many *deeper* *self.*", "For example, like", "when you want to manifest something,",
    "like you do some manifestation,", "you need to connect with", "your *higher* *self,*", "you need to connect to someone",
    "that is very powerful {full}", "and it is *inside.* {and}",
    "#in our Buddhism we believe that everyone has a Buddha inside okay everyone has your own Buddha inside your own superpower your own pure energy inside",
    "{okay} So if you ask me", "what we truly are,", "I will answer in this perspective", "of Buddhism:", "we are *Buddha* *inside.*",
    "We have a Buddha inside.",
]
SFX = [
    (0.00, "Flare two.wav", -6), (1.05, "swoosh-riser-reverb-390309.mp3", -11), (2.30, "Cinematic Sub Drop - 05.wav", -8),
    (12.95, "whoosh 4 Low.mp3", -12), (33.55, "Cinematic Sub Drop - 02.wav", -11), (41.05, "Wind riser.wav", -15),
    (52.32, "HUD Screen - 01.wav", -12), (66.55, "5_Classical_Whoosh_Low_Elements.wav", -11),
    (73.15, "Whoosh low slow suspense_BLASTWAVEFX_09971.mp3", -10),
]
