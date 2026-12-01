"""S1 - What Happens When You Die? (IMG_4949 0:36 - 2:56). Output times in seconds on the cut (spans.json)."""
B = "/Users/aktorking/Downloads/danmejia-engine/edits/expand-mind/broll/"
TITLE = "What Happens When You Die"
OUTRO = "a"
MUSIC = "Organlight Silences.mp3"; MUSIC_SS = 0.0
# (start, kind, args); a shot runs until the next start. dan / lp = seated singles, danw / lpw = full height, wide = 16:9 two-shot in the card
SHOTS = [
    (0.000, "danw", {}),                                     # opener: Today is another day ... IT'S NOT ANOTHER DAY, IT'S / ONE LESS / DAY. ... closer to that.
    (9.367, "dan", {}),                                      # Dan asks: So, you know, what happens when you die?
    (13.300, "lp", {}),                                      # You reap what you sow. Okay, so whether you do good or bad,
    (18.700, "gfx", dict(f="gfx2/out/s1_karma.mp4")),        # if you create some good karma ... somewhere positive / bad karma ... negative
    (33.350, "lp", {}),                                      # (Buddhist perspective,)
    (36.900, "dan", {}),                                     # Dan listens: I don't recommend you
    (39.200, "lp", {}),                                      # to pay attention about life after death that much at the beginning,
    (44.850, "lpw", {}),                                     # because you know, when we worry about it too much,
    (48.650, "lp", {}),                                      # we have no space to be happy in the present moment.
    (51.750, "wide", {}),                                    # So the best key thing, I think, just come back to the present moment
    (57.050, "lp", {}),                                      # and do something that can benefit yourself, do something that could make you happy,
    (62.400, "broll", dict(f=B + "359084678.mp4", ss=3.0)),  # do something that make the one you love happy, okay,
    (65.900, "broll", dict(f=B + "354950898.mp4", ss=2.0)),  # because life is too short.
    (68.600, "lp", {}),                                      # To be happy in the present moment. Don't worry about it too much.
]
HOOK = None
Q = dict(kicker="what happens", big=["when you", "die?"], at=38.0, dur=2.8, cam="lp")
GIANT = dict(kicker="it's not another day, it's", lines=["one less", "day."], end=8.367, t=[3.127, 3.217, 3.317, 3.747, 4.477, 4.667, 5.467])
GFXS = [dict(name="s1_karma", t0=18.700, t1=33.350)]
HIDE = [(18.700, 33.350)]
# captions: sense units in spoken order; *word* = yellow key word; {x} = spoken, not shown; [x] = shown fix; "#..." = spoken under a graphic / the opener
PHRASES = [
    "Today is another day,", "but I just thought about it,", "#[and@2.827] {and} it's not another day, it's one less day,",
    "you know, because", "we're just moving closer to that.", "So, you know, what happens when you *die?*",
    "You [reap@13.520] {leave} what you *sow.*",
    "Okay, so whether you do {whether} good or bad,",
    "#if you create some good karma, okay, after that, you're going to go somewhere that's positive. but if you create some bad karma surely you're gonna go somewhere that is negative",
    "But in our Buddhist perspective,", "I don't recommend you", "to pay attention about *life* *after* *death*", "that much at the beginning,",
    "because you know,", "when we worry about it too much,", "we have no space to be happy", "in the *present* *moment.*",
    "So the best way,", "the best key thing, I think,", "just come back to the present moment", "and do something that can benefit yourself,",
    "do something that could make you happy,", "do something that make", "the one you love *happy,*", "okay, because *life* *is* *too* *short.*",
    "To be happy in the present moment.", "Don't worry about it too much.",
]
SFX = [  # (time, file, dB) - tamed, never the same twice in a row
    (0.000, "Flare two.wav", -6), (2.667, "swoosh-riser-reverb-390309.mp3", -11), (4.417, "Cinematic Sub Drop - 05.wav", -8),
    (13.300, "whoosh 4 Low.mp3", -11), (18.620, "HUD Screen - 01.wav", -12), (27.000, "Cinematic Sub Drop - 02.wav", -10),
    (51.700, "5_Classical_Whoosh_Low_Elements.wav", -11), (62.350, "Whoosh low slow suspense_BLASTWAVEFX_09971.mp3", -10),
    (65.850, "Wind riser.wav", -15),
]
