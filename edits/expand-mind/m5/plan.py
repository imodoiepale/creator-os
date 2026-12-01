"""S5 - Your Thoughts Are the Thief of Your Happiness (IMG_4949 7:52 - 8:52). Output times in seconds on the cut (spans.json)."""
B = "/Users/aktorking/Downloads/danmejia-engine/edits/expand-mind/broll/"
TITLE = "Your Thoughts Are the Thief of Your Happiness"
OUTRO = "a"
MUSIC = "KISS OF HEALTH.mp3"; MUSIC_SS = 0.0
SHOTS = [
    (0.000, "danw", {}),                                       # Dan: So, how would you say is the quickest and easiest way
    (3.933, "dan", {}),                                        # to connect to Buddha? I mean, you're not listening to your thoughts, but like, how?
    (8.233, "lp", {}),                                         # LP: Relax.
    (9.833, "lpw", {}),                                        # (V3 join: the reversed "enemy of your thoughts is happiness" lines cut) Let me ask you one question...
    (15.967, "broll", dict(f=B + "358870967.mp4", ss=0.0)),    # Dan: Yes. I guess when I'm happy, I'm just here, I'm in the present moment, I'm not thinking.
    (21.733, "wide", {}),                                      # So the enemy of happiness is your thoughts. Got it, got it.
    (24.200, "lp", {}),                                        # LP: Our great master said, like,
    (27.533, "gfx", dict(f="gfx2/out/s5_thief.mp4")),          # your thought is the thief of happiness, of your own happiness.
    (31.783, "broll", dict(f=B + "354514721.mp4", ss=2.0)),    # Okay, so the more you think, the more
    (35.567, "wide", {}),                                      # you suffer, right? (Dan) Yes. (LP) So you can notice yourself.
    (39.567, "lp", {}),                                        # I can ask you some question, like when you find yourself
    (44.200, "lpw", {}),                                       # in danger, you know, if you're stuck in some suffering or worry, you think too much or you think less?
    (50.833, "dan", {}),                                       # Dan: Yeah, I think you're in the present moment, just observing the situation, reacting to the situation.
    (56.467, "lp", {}),                                        # LP: Okay, this is what you practice. But for normal people, I don't think they're going to be like that.
]
HOOK = None
Q = dict(kicker="the quickest and easiest way", big=["to connect", "to Buddha?"], at=474.5, dur=2.8, cam="lp")
GIANT = None
GFXS = [dict(name="s5_thief", t0=27.533, t1=31.783)]
HIDE = [(27.533, 31.783)]
PHRASES = [
    "How would you say", "is the quickest and easiest way", "to connect to *Buddha?*", "I mean, you're not listening", "to your thoughts,",
    "but like, how?", "Relax.", "Let me ask you one question.", "When you're happy,", "you think a lot", "[or] {of} you think less", "when you are happy?",
    "Yes.", "I guess when I'm happy,", "I'm just here, I'm in the present moment,", "I'm not thinking. {so}", "So the enemy of happiness",
    "is your *thoughts.*", "Got it, got it.", "{uh} Our great master said, like,",
    "#your thought is the thief of happiness of your own happiness",
    "Okay, so the more you think,", "the more you *suffer,* right?",
    "Yes.", "{so} So you can notice {that} [yourself.]", "I can ask you some question,", "like when you find yourself", "in *danger,*",
    "you know, if you're stuck", "in some *suffering* or worry,", "you think too much", "or you think less?",
    "Yeah, I think", "you're in the present moment,", "just observing the situation,", "reacting to the situation.",
    "Okay, this is what you *practice.*", "But for normal people,", "I don't think they're going to be like that.",
]
SFX = [
    (0.000, "Flare two.wav", -6), (8.183, "whoosh 4 Low.mp3", -12), (15.917, "Wind riser.wav", -15), (21.817, "Cinematic Sub Drop - 05.wav", -10),
    (27.453, "HUD Screen - 02.wav", -12), (31.733, "Whoosh low slow suspense_BLASTWAVEFX_09971.mp3", -10),
    (34.483, "5_Classical_Whoosh_Low_Elements.wav", -11), (56.417, "Cinematic Sub Drop - 02.wav", -11),
]
