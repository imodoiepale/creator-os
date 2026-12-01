"""S2 - Is Hell Real? A Monk Answers (IMG_4949 2:57 - 4:31). Output times in seconds on the cut (spans.json)."""
B = "/Users/aktorking/Downloads/danmejia-engine/edits/expand-mind/broll/"
TITLE = "Is Hell Real"
OUTRO = "a"
MUSIC = "SOL CHILD.mp3"; MUSIC_SS = 0.0
SHOTS = [
    (0.000, "danw", {}),                                      # Dan: I think death will come.
    (2.433, "dan", {}),                                       # So why are you going to worry about that,
    (9.767, "danw", {}),                                       # just focus on what you can do right now. But where do you think we go
    (12.467, "gfx", dict(f="gfx2/out/s2_heavenhell.mp4")),    # LP: according to the Buddhist perspective, we have heaven and hell.
    (18.117, "broll", dict(f=B + "353170539.mp4", ss=4.0)),   # Heaven is a place that support the people who accumulated good karma.
    (23.300, "lp", {}),                                       # V3: the "heaven ... punishment" slip is cut: Punishment, you know, if you do something bad,
    (29.500, "lpw", {}),                                      # to harm yourself and harm others. It's something that have like a punishment after death.
    (34.433, "lp", {}),                                       # If you kill someone, okay, after that when you go to hell.
    (39.167, "lpw", {}),                                      # (join: Dan's "hell, hell? did they say heaven?" cut) If you go to hell, you're going to get killed many times.
    (42.900, "lp", {}),                                       # And if you harm yourself, someone is going to harm you many times.
    (49.367, "gfx", dict(f="gfx2/out/s2_reap.mp4")),          # It's something that's reasonable because you reap what you sow.
    (56.017, "broll", dict(f=B + "354054308.mp4", ss=4.0)),   # You do something good to other people and you get something good.
    (60.000, "lp", {}),                                       # You do something bad and you get something bad.
    (62.000, "dan", {}),                                      # Dan: 100%.
]
HOOK = None
Q = dict(kicker="where do you think", big=["we go?"], at=186.5, dur=2.8, cam="lp")
GIANT = None
NOTES = []   # V3: the slip is cut from the audio, no correction note needed
GFXS = [dict(name="s2_heavenhell", t0=12.467, t1=18.117), dict(name="s2_reap", t0=49.367, t1=56.017)]
HIDE = [(12.467, 18.117), (49.367, 56.017)]
PHRASES = [
    "I think death will come.", "So why are you going to worry about that,",
    "knowing that death", "is going to come anyways?", "So might as well, yeah,", "just focus on what you can do *right* *now.*",
    "But where do you think we go",
    "#according to the buddhist perspective we have heaven and hell okay",
    "Heaven is a place that support", "the people who accumulated", "*good* *karma.*",
    "Punishment, you know,", "if you do something bad {in,} {you} {know,}", "to harm yourself and harm others.",
    "It's something that have like", "a punishment after *death.*",
    "If you kill someone, okay,", "after that when you go to *hell.*",
    "{okay,} If you go to *hell,*", "you're going to get killed many times.",
    "{okay.} And if you harm yourself,", "someone is going to harm you {okay,} many times.",
    "#It's something that's reasonable because you leave what you sow.",
    "You do something good to other people", "and you get something *good.*",
    "You do something bad", "and you get something *bad.*", "[100%.@62.400] {100%.} {So,}",
]
SFX = [
    (0.000, "Flare two.wav", -6), (12.387, "HUD Screen - 02.wav", -12), (18.047, "Whoosh low slow suspense_BLASTWAVEFX_09971.mp3", -10),
    (23.300, "whoosh 4 Low.mp3", -12), (33.217, "Cinematic Sub Drop - 05.wav", -10), (39.117, "5_Classical_Whoosh_Low_Elements.wav", -11),
    (49.287, "HUD Screen - 01.wav", -12), (55.947, "Wind riser.wav", -15), (61.667, "Cinematic Sub Drop - 03.wav", -11),
]
