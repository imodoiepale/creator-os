"""S4 - The Core Teaching of Buddhism: Let Go (IMG_4949 6:47 - 7:50 + 10:57 - 11:23). Output times in seconds on the cut (spans.json)."""
B = "/Users/aktorking/Downloads/danmejia-engine/edits/expand-mind/broll/"
TITLE = "The Core Teaching of Buddhism Let Go"
OUTRO = "a"
MUSIC = "MOONLIGHT.mp3"; MUSIC_SS = 0.0
SHOTS = [
    (0.000, "lp", {}),                                         # If we get attached to this body, we get attached to our thought, we become our thought.
    (6.667, "lpw", {}),                                        # So that's why the key thing in our Buddhism, the core teaching is to let go.
    (13.167, "gfx", dict(f="gfx2/out/s4_letgo.mp4")),          # At the beginning let go of your thoughts ... emotion ... body. Okay. Surrender to this world.
    (23.967, "lp", {}),                                        # Surrender to the most powerful body inside, the source of energy inside,
    (29.733, "broll", dict(f=B + "354022313.mp4", ss=2.0)),    # and to let go of your body and to go to the spiritual world.
    (34.633, "dan", {}),                                       # Don't go with your thoughts, they're not important really,
    (38.933, "lp", {}),                                        # he listens: they're not important because they're taking you out
    (41.933, "dan", {}),                                       # from the path to connecting to Buddha. If you listen to all these thoughts ... connect.
    (47.600, "lp", {}),                                        # In our Buddhism, there's some teaching that is really meaningful,
    (52.100, "wide", {}),                                      # like you need to sacrifice your tiny happiness in order to be happier.
    (58.300, "lp", {}),                                        # Okay, so you need to sacrifice, you need to surrender, you need to release
    (63.200, "broll", dict(f=B + "358192328.mp4", ss=8.0)),    # your suffering, your anger, your thought
    (67.300, "lpw", {}),                                       # in order to connect with something more powerful than that.
]
HOOK = None
Q = dict(kicker="the core teaching is", big=["to let", "go."], at=460.0, dur=2.8, cam="lp")
GIANT = None
GFXS = [dict(name="s4_letgo", t0=13.167, t1=23.967)]
HIDE = [(13.167, 23.967)]
PHRASES = [
    "{go} If we get attached to this body,", "we get attached to our thought,", "we become our *thought.*",
    "So that's why the key thing", "in our Buddhism,", "the core teaching is to *let* *go.* {okay}",
    "#at the beginning let go of your thoughts let go of your emotion moreover let go of your body okay surrender to this world",
    "Surrender to the most powerful body inside,", "the source of energy inside,", "and to let go of your body", "and to go to the spiritual world.",
    "{thoughts} Don't go with your thoughts,", "they're not important really,", "they're not important", "because they're taking you out",
    "from the path to connecting {to} to *Buddha.*", "[If@43.733] {if} you listen to all these thoughts,", "it's just gonna be really hard to *connect.*",
    "In our Buddhism,", "{there} there's some teaching", "that is really meaningful,", "like you need to sacrifice", "[your] {yours} *tiny* happiness",
    "in order to be *happier.*", "Okay, so you need to sacrifice,", "you need to surrender,", "you need to release", "your suffering, your anger,",
    "your thought", "in order to connect with", "something more *powerful* than that.",
]
SFX = [
    (0.067, "Flare two.wav", -6), (6.617, "whoosh 4 Low.mp3", -12), (13.087, "HUD Screen - 02.wav", -12), (21.167, "Cinematic Sub Drop - 05.wav", -10),
    (29.683, "Wind riser.wav", -15), (34.583, "5_Classical_Whoosh_Low_Elements.wav", -11), (52.050, "Whoosh low slow suspense_BLASTWAVEFX_09971.mp3", -10),
    (63.150, "swoosh-riser-reverb-390309.mp3", -12), (67.250, "Cinematic Sub Drop - 02.wav", -11),
]
