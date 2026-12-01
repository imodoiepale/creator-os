"""S1 - What Happens When You Die? (IMG_4949 0:36 - 2:56). Output times in seconds on the cut (spans.json)."""
B = "/Users/aktorking/Downloads/danmejia-engine/edits/expand-mind/broll/"
TITLE = "What Happens When You Die"
OUTRO = "a"
MUSIC = "Organlight Silences.mp3"; MUSIC_SS = 0.0
# (start, kind, args); a shot runs until the next start. dan / lp = seated singles, danw / lpw = full height, wide = 16:9 two-shot in the card
SHOTS = [
    (0.00, "danw", {}),                                     # opener: Today is another day ... IT'S NOT ANOTHER DAY, IT'S / ONE LESS / DAY. ... closer to that.
    (9.40, "lp", {}),                                       # he listens: So, you know, what happens when you die?
    (13.60, "wide", {}),                                    # You're going to go somewhere that, you know,
    (18.50, "lp", {}),                                      # you reap what you sow. Okay, so whether you do good or bad,
    (25.90, "gfx", dict(f="gfx2/out/s1_karma.mp4")),        # if you create some good karma ... somewhere positive / bad karma ... negative
    (40.55, "lp", {}),                                      # (Buddhist perspective,)
    (44.10, "dan", {}),                                     # Dan listens: I don't recommend you
    (46.40, "lp", {}),                                      # to pay attention about life after death that much at the beginning,
    (52.05, "lpw", {}),                                     # because you know, when we worry about it too much,
    (55.85, "lp", {}),                                      # we have no space to be happy in the present moment.
    (58.95, "wide", {}),                                    # So the best key thing, I think, just come back to the present moment
    (62.95, "lp", {}),                                      # and do something that can benefit yourself, do something that could make you happy,
    (68.30, "broll", dict(f=B + "359084678.mp4", ss=3.0)),  # do something that make the one you love happy, okay,
    (71.80, "broll", dict(f=B + "354950898.mp4", ss=2.0)),  # because life is too short.
    (74.40, "lp", {}),                                      # To be happy in the present moment. Don't worry about it too much.
]
HOOK = None
Q = dict(kicker="what happens", big=["when you", "die?"], at=38.0, dur=2.8, cam="lp")
GIANT = dict(kicker="it's not another day, it's", lines=["one less", "day."], end=8.40, t=[3.16, 3.25, 3.35, 3.78, 4.51, 4.70, 5.50])
GFXS = [dict(name="s1_karma", t0=25.90, t1=40.55)]
HIDE = [(25.90, 40.55)]
# captions: sense units in spoken order; *word* = yellow key word; {x} = spoken, not shown; [x] = shown fix; "#..." = spoken under a graphic / the opener
PHRASES = [
    "Today is another day,", "but I just thought about it,", "#[and@2.86] {and} it's not another day, it's one less day,",
    "you know, because", "we're just moving closer to that.", "So, you know, what happens when you *die?*",
    "You're going to go somewhere", "that, you know,", "you {you} [reap@20.62] {leave} what you *sow.*",
    "Okay, so whether you do {whether} good or bad,",
    "#if you create some good karma, okay, you after that, you're going to go somewhere that's positive. but if you create some bad karma surely you're gonna go somewhere that is negative",
    "But in our Buddhist perspective,", "I don't recommend you", "to pay attention about *life* *after* *death*", "that much at the beginning,",
    "because you know,", "when we worry about it too much,", "we have no space to be happy", "in the *present* *moment.*",
    "So the best key thing, I think,", "just come back to the present moment", "and do something that can benefit yourself,",
    "do something that could make you happy,", "do something that make", "the one you love *happy,*", "okay, because *life* *is* *too* *short.*",
    "To be happy in the present moment.", "Don't worry about it too much.",
]
SFX = [  # (time, file, dB) - tamed, never the same twice in a row
    (0.00, "Flare two.wav", -6), (2.70, "swoosh-riser-reverb-390309.mp3", -11), (4.45, "Cinematic Sub Drop - 05.wav", -8),
    (13.55, "whoosh 4 Low.mp3", -11), (25.82, "HUD Screen - 01.wav", -12), (34.20, "Cinematic Sub Drop - 02.wav", -10),
    (58.90, "5_Classical_Whoosh_Low_Elements.wav", -11), (68.25, "Whoosh low slow suspense_BLASTWAVEFX_09971.mp3", -10),
    (71.75, "Wind riser.wav", -15),
]
