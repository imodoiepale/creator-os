"""S3 - If You're Not Your Thoughts, Who Are You? (IMG_4949 4:43 - 6:41). Output times in seconds on the cut (spans.json)."""
B = "/Users/aktorking/Downloads/danmejia-engine/edits/expand-mind/broll/"
OWN = "/Users/aktorking/Documents/DAN FREE MIND HUB/DAN BROLL (Drive)/"
TITLE = "If You're Not Your Thoughts Who Are You"
OUTRO = "a"
MUSIC = "CELESTIAL BEINGS.mp3"; MUSIC_SS = 0.0
SHOTS = [
    (0.000, "danw", {}),                                       # opener: You're not your thoughts. YOUR THOUGHTS ARE JUST / PASSING / BY.
    (4.100, "lp", {}),                                         # he listens: So you're not your thoughts. You're not your body.
    (7.500, "wide", {}),                                       # So who are you? So who we are, at a deeper level, who we are. (two-shot, square card)
    (13.200, "lp", {}),                                        # At the deeper level, there are many deeper self. For example, like
    (18.167, "lpw", {}),                                       # when you want to manifest something,
    (20.967, "broll", dict(f=OWN + "DAY 1 B-ROLL/E0010017.MP4", ss=8.0)),   # like you do some manifestation, you need to connect with your higher self,
    (25.967, "lp", {}),                                        # you need to connect to someone that is very powerful and it is inside.
    (31.567, "gfx", dict(f="gfx2/out/s3_buddha.mp4")),         # In our Buddhism we believe that everyone has a Buddha inside ... your own pure energy inside.
    (45.700, "lp", {}),                                        # So if you ask me what we truly are, I will answer in this perspective
    (52.100, "broll", dict(f=B + "353393572.mp4", ss=0.5, low=.45)),    # of Buddhism: we are Buddha inside.
    (56.800, "lp", {}),                                        # We have a Buddha inside.
]
HOOK = None
Q = dict(kicker="you're not your thoughts, so", big=["who are", "you?"], at=305.0, dur=2.8, cam="lp")
GIANT = dict(kicker="your thoughts are just", lines=["passing", "by."], end=3.900, t=[1.460, 1.700, 1.890, 2.300, 2.770, 3.020])
GFXS = [dict(name="s3_buddha", t0=31.567, t1=45.700)]
HIDE = [(31.567, 45.700)]
PHRASES = [
    "You're not your thoughts.", "#[Your@1.460] {Your} thoughts are just passing by.",
    "So you're not your thoughts.", "You're not your body.", "So who are *you?*",
    "So who we are,", "at a deeper level, who we are.",
    "At the deeper level,", "there are many *deeper* *self.*", "For example, like", "when you want to manifest something,",
    "like you do some manifestation,", "you need to connect with", "your *higher* *self,*", "you need to connect to someone",
    "that is very powerful", "and it is *inside.*",
    "#and our Buddhism we believe that everyone has a Buddha inside okay everyone has your own Buddha inside your own superpower your own pure energy inside",
    "{okay} So if you ask me", "what we truly are,", "I will answer in this perspective", "of our Buddhism:", "we are *Buddha* *inside.*",
    "We have a Buddha inside.",
]
SFX = [
    (0.000, "Flare two.wav", -6), (1.050, "swoosh-riser-reverb-390309.mp3", -11), (2.300, "Cinematic Sub Drop - 05.wav", -8),
    (7.450, "whoosh 4 Low.mp3", -12), (13.150, "Cinematic Sub Drop - 02.wav", -11), (20.917, "Wind riser.wav", -15),
    (31.567, "HUD Screen - 01.wav", -12), (45.650, "5_Classical_Whoosh_Low_Elements.wav", -11),
    (52.050, "Whoosh low slow suspense_BLASTWAVEFX_09971.mp3", -10),
]
