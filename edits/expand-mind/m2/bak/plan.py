"""S2 - Is Hell Real? A Monk Answers (IMG_4949 2:57 - 4:31). Output times in seconds on the cut (spans.json)."""
B = "/Users/aktorking/Downloads/danmejia-engine/edits/expand-mind/broll/"
TITLE = "Is Hell Real"
OUTRO = "a"
MUSIC = "SOL CHILD.mp3"; MUSIC_SS = 0.0
SHOTS = [
    (0.000, "danw", {}),                                      # I think death will come.
    (2.433, "dan", {}),                                       # So why are you going to worry about that,
    (4.667, "lp", {}),                                        # he listens: knowing that death is going to come anyways? so might as well
    (8.067, "dan", {}),                                      # just focus on what you can do right now. But where do you think we go
    (12.467, "gfx", dict(f="gfx2/out/s2_heavenhell.mp4")),    # according to the Buddhist perspective, we have heaven and hell.
    (18.117, "broll", dict(f=B + "353170539.mp4", ss=4.0)),   # Heaven is a place that support the people who accumulated good karma
    (23.417, "lp", {}),                                       # and heaven is, you know, as a punishment
    (26.367, "wide", {}),                                     # Heaven is a punishment? Yeah, punishment. What? Yeah.
    (30.167, "lp", {}),                                       # Punishment, you know, if you do something bad, to harm yourself and harm others.
    (36.267, "lpw", {}),                                      # It's something that have like a punishment after death.
    (41.067, "lp", {}),                                       # If you kill someone, okay, after that when you go to hell.
    (45.467, "wide", {}),                                     # Hell, hell, hell. Okay, did they say heaven? I'm like, what do you mean? Hell. Got it.
    (50.367, "lp", {}),                                       # If you go to hell, you're going to get killed many times.
    (54.867, "dan", {}),                                      # Dan listens: And if you harm yourself,
    (56.867, "lp", {}),                                       # someone is going to harm you many times.
    (61.067, "gfx", dict(f="gfx2/out/s2_reap.mp4")),          # It's something that's reasonable because you reap what you sow.
    (67.717, "broll", dict(f=B + "354054308.mp4", ss=4.0)),   # You do something good to other people and you get something good.
    (71.467, "lp", {}),                                       # You do something bad and you get something bad.
    (73.417, "dan", {}),                                      # 100%.
]
HOOK = None
Q = dict(kicker="where do you think", big=["we go?"], at=186.5, dur=2.8, cam="lp")
GIANT = None
NOTES = [(23.55, 28.10, "*hell")]   # Luang Pi Peem says "heaven ... as a punishment", he means hell (Dan 2026-11-30)
GFXS = [dict(name="s2_heavenhell", t0=12.467, t1=18.117), dict(name="s2_reap", t0=61.067, t1=67.717)]
HIDE = [(12.467, 18.117), (61.067, 67.717)]
PHRASES = [
    "I think death will come.", "So why are you going to worry about that,",
    "knowing that death", "is going to come anyways?", "So might as well, yeah,", "just focus on what you can do *right* *now.*",
    "But where do you think we go",
    "#according to the buddhist perspective we have heaven and hell okay",
    "Heaven is a place that support", "the people who accumulated", "*good* *karma*",
    "and heaven is, you know,", "as a *punishment*", "Heaven is a punishment?", "Yeah, punishment.", "What?",
    "Yeah. Punishment, you know,", "if you do something bad {in,} {you} {know,}", "to harm yourself and harm others.",
    "It's something that have like", "a punishment after *death.*",
    "If you kill someone, okay,", "after that when you go to *hell.*",
    "*Hell,* *hell,* *hell.*", "Okay, did they say heaven?", "I'm like, what do you mean?", "Hell.", "Okay, got it, got it, got it.",
    "{Okay.} If you go to *hell,*", "you're going to get killed many times.",
    "Okay.", "And if you harm yourself,", "someone is going to harm you many times.",
    "#It's something that's reasonable because you leave what you sow.",
    "You do something good to other people", "and you get something *good.*",
    "You do something bad", "and you get something *bad.*", "[100%.@74.100] {100%.} {So,}",
]
SFX = [
    (0.000, "Flare two.wav", -6), (12.387, "HUD Screen - 02.wav", -12), (18.047, "Whoosh low slow suspense_BLASTWAVEFX_09971.mp3", -10),
    (26.317, "whoosh 4 Low.mp3", -12), (39.717, "Cinematic Sub Drop - 05.wav", -10), (45.417, "5_Classical_Whoosh_Low_Elements.wav", -11),
    (60.987, "HUD Screen - 01.wav", -12), (67.647, "Wind riser.wav", -15), (73.367, "Cinematic Sub Drop - 03.wav", -11),
]
