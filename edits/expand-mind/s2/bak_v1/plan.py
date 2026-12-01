"""S2 - Is Hell Real? A Monk Answers (IMG_4949 2:57 - 4:31). Output times in seconds on the cut (spans.json)."""
B = "/Users/aktorking/Downloads/danmejia-engine/edits/expand-mind/broll/"
TITLE = "Is Hell Real"
OUTRO = "a"
MUSIC = "SOL CHILD.mp3"; MUSIC_SS = 0.0
SHOTS = [
    (0.00, "danw", {}),                                      # Where do you think we go? I think death will come anyways.
    (4.20, "dan", {}),                                       # So why are you going to worry about that,
    (6.60, "lp", {}),                                        # he listens: knowing that death is going to come anyways? so might as well
    (10.00, "dan", {}),                                      # just focus on what you can do right now. But where do you think we go
    (14.60, "gfx", dict(f="gfx2/out/s2_heavenhell.mp4")),    # according to the Buddhist perspective, we have heaven and hell.
    (20.25, "broll", dict(f=B + "353170539.mp4", ss=4.0)),   # Heaven is a place that support the people who accumulated good karma
    (25.55, "lp", {}),                                       # and heaven is, you know, as a punishment
    (28.50, "wide", {}),                                     # Heaven is a punishment? Yeah, punishment. What? Yeah.
    (32.30, "lp", {}),                                       # Punishment, you know, if you do something bad, to harm yourself and harm others.
    (38.40, "lpw", {}),                                      # It's something that have like a punishment after death.
    (43.20, "lp", {}),                                       # If you kill someone, okay, after that when you go to hell.
    (47.60, "wide", {}),                                     # Hell, hell, hell. Okay, did they say heaven? I'm like, what do you mean? Hell. Got it.
    (52.50, "lp", {}),                                       # If you go to hell, you're going to get killed many times.
    (57.00, "dan", {}),                                      # Dan listens: And if you harm yourself,
    (59.00, "lp", {}),                                       # someone is going to harm you many times.
    (63.20, "gfx", dict(f="gfx2/out/s2_reap.mp4")),          # It's something that's reasonable because you reap what you sow.
    (69.85, "broll", dict(f=B + "354054308.mp4", ss=4.0)),   # You do something good to other people and you get something good.
    (73.60, "lp", {}),                                       # You do something bad and you get something bad.
    (75.55, "dan", {}),                                      # 100%.
]
HOOK = None
Q = dict(kicker="where do you think", big=["we go?"], at=186.5, dur=2.8, cam="lp")
GIANT = None
GFXS = [dict(name="s2_heavenhell", t0=14.60, t1=20.25), dict(name="s2_reap", t0=63.20, t1=69.85)]
HIDE = [(14.60, 20.25), (63.20, 69.85)]
PHRASES = [
    "Where do you think we *go?*", "I think death will come anyways.", "So why are you going to worry about that,",
    "knowing that death", "is going to come anyways?", "So might as well, yeah,", "just focus on what you can do *right* *now.*",
    "But where do you think we go",
    "#according to the buddhist perspective we have heaven and hell okay",
    "Heaven is a place that support", "the people who accumulated", "*good* *karma*",
    "and heaven is, you know,", "as a *punishment*", "Heaven is a punishment?", "Yeah, punishment.", "What?",
    "Yeah. Punishment, you know,", "if you do something bad {in,} {you} {know,}", "to harm yourself and harm others.",
    "It's something that have like", "a punishment after *death.*",
    "If you kill someone, okay,", "after that when you go to *hell.*",
    "*Hell,* *hell,* *hell.* *Hell,* *hell.*", "Okay, did they say heaven?", "I'm like, what do you mean?", "Hell.", "Okay, got it, got it, got it.",
    "{Okay.} {Okay.} If you go to *hell,*", "you're going to get killed many times.",
    "Okay.", "And if you harm yourself,", "someone is going to harm you many times.",
    "#It's something that's reasonable because you leave what you sow. Okay.",
    "You do something good to other people", "and you get something *good.*",
    "You do something bad", "and you get something *bad.*", "[100%.@76.32]",
]
SFX = [
    (0.00, "Flare two.wav", -6), (14.52, "HUD Screen - 02.wav", -12), (20.18, "Whoosh low slow suspense_BLASTWAVEFX_09971.mp3", -10),
    (28.45, "whoosh 4 Low.mp3", -12), (41.85, "Cinematic Sub Drop - 05.wav", -10), (47.55, "5_Classical_Whoosh_Low_Elements.wav", -11),
    (63.12, "HUD Screen - 01.wav", -12), (69.78, "Wind riser.wav", -15), (75.50, "Cinematic Sub Drop - 03.wav", -11),
]
