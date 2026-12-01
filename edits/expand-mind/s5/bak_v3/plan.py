"""S5 - Your Thoughts Are the Thief of Your Happiness (IMG_4949 7:52 - 8:52). Output times in seconds on the cut (spans.json)."""
B = "/Users/aktorking/Downloads/danmejia-engine/edits/expand-mind/broll/"
TITLE = "Your Thoughts Are the Thief of Your Happiness"
OUTRO = "a"
MUSIC = "KISS OF HEALTH.mp3"; MUSIC_SS = 0.0
SHOTS = [
    (0.000, "danw", {}),                                       # So, how would you say is the quickest and easiest way
    (3.567, "dan", {}),                                        # to connect to Buddha? I mean, you're not listening to your thoughts, but like, how?
    (7.367, "lp", {}),                                         # Relax. Just like I said, you know,
    (12.267, "gfx", dict(f="gfx2/out/s5_enemy.mp4")),          # the enemy of your thoughts is happiness. This is in the teaching
    (17.900, "lpw", {}),                                       # in our Buddhism. The enemy of your thoughts is happiness.
    (22.200, "lp", {}),                                        # The enemy of your thoughts is happiness. Yes.
    (25.900, "dan", {}),                                       # What do you mean?
    (29.300, "lp", {}),                                        # Let me ask you one question. When you're happy, you think a lot or you think less?
    (35.133, "dan", {}),                                       # Yes. I guess when I'm happy,
    (36.433, "broll", dict(f=B + "358870967.mp4", ss=0.0)),    # I'm just here, I'm in the present moment, I'm not thinking.
    (40.767, "wide", {}),                                      # So the enemy of happiness is your thoughts. Got it, got it.
    (42.867, "lp", {}),                                        # Our great master said, like,
    (46.167, "gfx", dict(f="gfx2/out/s5_thief.mp4")),          # your thought is the thief of happiness, of your own happiness.
    (50.417, "broll", dict(f=B + "354514721.mp4", ss=2.0)),    # Okay, so the more you think, the more
    (53.167, "lp", {}),                                        # you suffer, right?
]
HOOK = None
Q = dict(kicker="the quickest and easiest way", big=["to connect", "to Buddha?"], at=474.5, dur=2.8, cam="lp")
GIANT = None
GFXS = [dict(name="s5_enemy", t0=12.267, t1=17.900), dict(name="s5_thief", t0=46.167, t1=50.417)]
HIDE = [(12.267, 17.900), (46.167, 50.417)]
PHRASES = [
    "How would you say", "is the quickest and easiest way", "to connect to *Buddha?*", "I mean, you're not listening", "to your thoughts,",
    "but like, how?", "Relax.", "Just like I said, you know,",
    "#the enemy of your thoughts is happiness this is in the teaching",
    "in our Buddhism.", "The enemy of your thoughts", "is *happiness.*", "The enemy of your thoughts", "is *happiness.*", "Yes.",
    "What do you mean?", "Let me ask you one question.", "When you're happy,", "you think a lot", "[or] {of} you think less", "when you are happy?",
    "Yes.", "I guess when I'm happy,", "I'm just here, I'm in the present moment,", "I'm not thinking.", "So {I} {said} the enemy of happiness",
    "is your *thoughts.*", "Got it, got it.", "{uh} Our great master said, like,",
    "#your thought is the thief of happiness of your own happiness",
    "Okay, so the more you think,", "{the} the more you *suffer,* right?",
]
SFX = [
    (0.000, "Flare two.wav", -6), (7.317, "whoosh 4 Low.mp3", -12), (12.187, "HUD Screen - 01.wav", -12), (17.850, "Cinematic Sub Drop - 02.wav", -11),
    (25.850, "5_Classical_Whoosh_Low_Elements.wav", -11), (36.383, "Wind riser.wav", -15), (40.717, "Cinematic Sub Drop - 05.wav", -10),
    (46.087, "HUD Screen - 02.wav", -12), (50.367, "Whoosh low slow suspense_BLASTWAVEFX_09971.mp3", -10),
]
