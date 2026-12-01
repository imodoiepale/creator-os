"""S3 - If You're Not Your Thoughts, Who Are You? (IMG_4949 4:43 - 6:41). Output times in seconds on the cut (spans.json)."""
B = "/Users/aktorking/Downloads/danmejia-engine/edits/expand-mind/broll/"
OWN = "/Users/aktorking/Documents/DAN FREE MIND HUB/DAN BROLL (Drive)/"
TITLE = "If You're Not Your Thoughts Who Are You"
OUTRO = "a"
MUSIC = "CELESTIAL BEINGS.mp3"; MUSIC_SS = 0.0
SHOTS = [
    (0.000, "danw", {}),                                       # opener: You're not your thoughts. YOUR THOUGHTS ARE JUST / PASSING / BY.
    (3.867, "lp", {}),                                         # he listens: So you're not your thoughts. You're not your body.
    (7.267, "wide", {}),                                       # So who are you? (two-shot, square card)
    (8.467, "lp", {}),                                        # At the deeper level, there are many deeper self. For example, like (V3: starts clean on 'At')
    (12.667, "lpw", {}),                                       # when you want to manifest something,
    (15.467, "broll", dict(f=OWN + "DAY 1 B-ROLL/E0010017.MP4", ss=8.0)),   # like you do some manifestation, you need to connect with your higher self,
    (20.467, "lp", {}),                                        # you need to connect to someone that is very powerful and it is inside.
    (26.067, "gfx", dict(f="gfx2/out/s3_buddha.mp4")),         # In our Buddhism we believe that everyone has a Buddha inside ... your own pure energy inside.
    (40.200, "lp", {}),                                        # So if you ask me what we truly are, I will answer in this perspective
    (46.600, "broll", dict(f=B + "353393572.mp4", ss=0.5, low=.45)),    # of Buddhism: we are Buddha inside.
    (51.300, "lp", {}),                                        # We have a Buddha inside.
]
HOOK = None
Q = dict(kicker="you're not your thoughts, so", big=["who are", "you?"], at=305.0, dur=2.8, cam="lp")
GIANT = dict(kicker="your thoughts are just", lines=["passing", "by."], end=3.667, t=[1.227, 1.467, 1.657, 2.067, 2.537, 2.787])
GFXS = [dict(name="s3_buddha", t0=26.067, t1=40.200)]
HIDE = [(26.067, 40.200)]
PHRASES = [
    "You're not your thoughts.", "#[Your@1.227] {Your} thoughts are just passing by.",
    "So you're not your thoughts.", "You're not your body.", "So who are *you?*",
    "At the deeper level,", "there are many *deeper* *self.*", "For example, like", "when you want to manifest something,",
    "like you do some manifestation,", "you need to connect with", "your *higher* *self,*", "you need to connect to someone",
    "that is very powerful", "and it is *inside.*",
    "#and our Buddhism we believe that everyone has a Buddha inside okay everyone has your own Buddha inside your own superpower your own pure energy inside",
    "{okay} So if you ask me", "what we truly are,", "I will answer in this perspective", "of Buddhism:", "we are *Buddha* *inside.*",
    "We have a Buddha inside.",
]
SFX = [
    (0.000, "Flare two.wav", -6), (0.817, "swoosh-riser-reverb-390309.mp3", -11), (2.067, "Cinematic Sub Drop - 05.wav", -8),
    (7.217, "whoosh 4 Low.mp3", -12), (8.467, "Cinematic Sub Drop - 02.wav", -11), (15.417, "Wind riser.wav", -15),
    (26.067, "HUD Screen - 01.wav", -12), (40.150, "5_Classical_Whoosh_Low_Elements.wav", -11),
    (46.550, "Whoosh low slow suspense_BLASTWAVEFX_09971.mp3", -10),
]
