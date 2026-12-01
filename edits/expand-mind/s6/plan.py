"""S6 - Why Is the Mind So Negative? (IMG_4949 9:25 - 10:43). Output times in seconds on the cut (spans.json)."""
B = "/Users/aktorking/Downloads/danmejia-engine/edits/expand-mind/broll/"
TITLE = "Why Is the Mind So Negative"
OUTRO = "a"
MUSIC = "Warm Circuit.mp3"; MUSIC_SS = 0.0
SHOTS = [
    (0.000, "danw", {}),                                       # I started my monk journey ... everybody has the same problem. EVERYBODY'S JUST ALWAYS / THINKING.
    (8.400, "lp", {}),                                         # he listens: Everybody's just dealing with this person, always trying to say bad things about you.
    (11.667, "dan", {}),                                       # So I'm wondering, why is the nature of the mind negative?
    (16.167, "lp", {}),                                        # Why is the nature of the mind negative? Yeah. You know, the nature of the mind is radiant.
    (21.767, "gfx", dict(f="gfx2/out/s6_radiant.mp4")),        # Radiant. ... the Buddha inside, the superpower inside ... pure ... radiant.
    (34.267, "lp", {}),                                        # Okay, but because of defilements,
    (37.067, "gfx", dict(f="gfx2/out/s6_clouds.mp4")),         # because of greedy, because of anger, because of delusion, that
    (41.467, "broll", dict(f=B + "353162842.mp4", ss=3.0)),    # make your mind crowded, make your mind cloudy. And, you know,
    (45.467, "lpw", {}),                                       # when it gets darker and darker, you're not going to be happy.
    (49.967, "wide", {}),                                      # When you are having something, your mind is bright or dark? When you have what?
    (55.067, "lp", {}),                                        # Suffering. Suffering is dark for sure.
    (57.567, "wide", {}),                                      # And when you are happy, is it bright or dark? It's bright, yes.
    (61.367, "broll", dict(f=B + "353074709.mp4", ss=0.5)),    # So the key thing is letting go. Letting go.
    (64.767, "lp", {}),                                        # Yeah. Letting go to come back to the nature of the mind.
]
HOOK = None
Q = dict(kicker="why is the nature of", big=["the mind", "negative?"], at=570.0, dur=2.8, cam="lp")
GIANT = dict(kicker="everybody's just always", lines=["thinking."], end=8.300, t=[5.640, 6.130, 6.260, 6.630])
GFXS = [dict(name="s6_radiant", t0=21.767, t1=34.267), dict(name="s6_clouds", t0=37.067, t1=41.467)]
HIDE = [(21.767, 34.267), (37.067, 41.467)]
PHRASES = [
    "[I@0.050] {I} [started@0.170] {started} [my@0.490] {my} monk journey, okay,", "because I discovered that", "everybody has the same problem.", "#[Everybody's@5.640] {Everybody's} just always thinking.",
    "[Everybody's@6.860] {Everybody's} just dealing", "with this person,", "always trying to say", "bad things about you.", "So I'm wondering,",
    "why is the nature of the mind *negative?*", "Why is the nature of the mind {is} negative?", "Yeah. You know,", "the nature of the mind is *radiant.*",
    "#Radiant. The nature of mind is radiant. Okay, just like everyone has the Buddha inside, the superpower inside. The nature of the mind is pure. The nature of the mind is radiant.",
    "Okay, but because of *defilements,*",
    "#because of greedy, because of anger, because of delusion, that",
    "make your mind crowded,", "make your mind [cloudy.] {crowded.}", "And, you know,", "when it gets darker and darker,", "you're not going to be *happy.*",
    "When you are having [suffering,] {something,}", "your mind is bright or dark?", "When you have what?", "*Suffering.*", "Suffering is *dark* for sure.",
    "Yeah.", "And when you are happy,", "is it bright or dark?", "It's *bright,* yes.", "So the key thing is *letting* *go.*", "Letting go. Yeah.",
    "Letting go to come back", "to the nature of the *mind.*",
]
SFX = [
    (0.000, "Flare two.wav", -6), (5.150, "swoosh-riser-reverb-390309.mp3", -11), (6.380, "Cinematic Sub Drop - 05.wav", -8),
    (16.117, "whoosh 4 Low.mp3", -12), (21.687, "HUD Screen - 01.wav", -12), (36.987, "HUD Screen - 02.wav", -12),
    (41.417, "Whoosh low slow suspense_BLASTWAVEFX_09971.mp3", -10), (49.917, "5_Classical_Whoosh_Low_Elements.wav", -11),
    (61.317, "Wind riser.wav", -15), (64.717, "Cinematic Sub Drop - 02.wav", -11),
]
