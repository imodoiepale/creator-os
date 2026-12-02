# UGC ads teardown, 2026-12-01

Source for `library/ugc/RULES.md`. Tools: creator-teardown (quick mode, `--top 6 --control 2`), Whisper transcripts, no Gemini.

## Scope and limits
- **hexclad**: voice-over cooking how-tos over product footage (top 6: 12k-32k views). Transcripts, metrics, visual and look measured. The caption OCR pass was stopped (about 25 min/video on CPU).
- **manscaped**: presenter and comedy talking ads (top 6: 586k-2.2M views). Transcripts, metrics and visual measured.
- **bruntworkwear**: jobsite skits with little speech. Visual measures only.
- Dropped: ridge (1 Short) and oura (channel 404).
- No sound pass ran. TikTok and paid Meta/TikTok ads were not covered, and that is where most selfie UGC lives. None of the three feeds is pure selfie talking-head UGC, so **every number here is a lead, not a finding**.

## Measured
- **Hook start**: the first word comes at 0.0 s in 13 of 13 talking videos. None opens on silence or a greeting.
- **Hook patterns** (11 talking winners): a question to the viewer in 3, the problem named in 2, a bold true claim in 3, a comic premise in 2.
- **Length**: manscaped winners median about 30 s (28.6-44 s, n=5). Hexclad winners about 58 s; its 2 controls ran 86-93 s.
- **Pace**: 151 words per minute (manscaped) and 206 (hexclad), n=8 each. Longest pauses about 0.45 s.
- **Cuts**: one cut every 2.16 s (manscaped) and 2.41 s (hexclad). Winners cut more than controls: 28 vs 19.9 and 20.5 vs 11.3 cuts per minute (6 vs 2 videos). The first cut lands at 1.8 s (manscaped) and 3.3 s (hexclad). 50-55% are hard cuts, handheld shake shows in 12-17% of frames, and every video is 9:16.
- **Framing**: hexclad shows a face in only 11% of the hook and puts a title on screen 25% of the time. Manscaped is face-forward.
- **CTA**: always in the last sentence. Manscaped ends on a shop-now line or the brand; hexclad ends on a tip with no hard CTA. "You" appears 2.7-9.1 times per 100 words in manscaped winners (n=5).

Patterns only. No creator's lines were copied. Downloaded videos are deleted; JSON and transcripts remain under `creator-teardowns/`.

Next: run the same teardown on real selfie UGC (TikTok Creative Center or the Meta Ad Library, pasted links) to firm these numbers up.
