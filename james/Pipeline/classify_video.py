#!/usr/bin/env python3
"""Work out what kind of video a clip is, so it gets the right edit.
Reads the whisper word JSON and the source file, scores each category from what is said and how it was shot,
and prints the category, the confidence, and the edit profile from Pipeline/profiles.json.
This is a first read. Always read the transcript and watch frames too; override it whenever the content says otherwise.
Usage: python3 -I Pipeline/classify_video.py <whisper.json> <source_video> [out.json]"""
import json
import re
import subprocess
import sys

whisper, source = sys.argv[1], sys.argv[2]
rows = json.load(open(whisper))["transcription"]
words = [(r["text"].strip(), r["offsets"]["from"] / 1000, r["offsets"]["to"] / 1000) for r in rows if r["text"].strip() and not r["text"].strip().startswith("[")]

# Whisper invents repeated phrases over music and noise. Drop any phrase that loops.
clean, looped, i = [], 0, 0
while i < len(words):
    w = re.sub(r"\W", "", words[i][0].lower())
    for n in (2, 3):
        seq = [re.sub(r"\W", "", x[0].lower()) for x in words[i:i + n]]
        reps = 1
        while [re.sub(r"\W", "", x[0].lower()) for x in words[i + n * reps:i + n * (reps + 1)]] == seq:
            reps += 1
        if reps >= 3:
            looped += n * reps
            i += n * reps
            break
    else:
        clean.append(words[i])
        i += 1
text = " ".join(x[0] for x in clean).lower()

SIGNS = {
    "tutorial": r"\b(settings|click|tap|open|install|step|scroll|select|type|enter|menu|how to|go to|button|app|phone|disable|enable)\b",
    "motivational": r"\b(can't wait|cannot wait|value|dream|goal|afford|hustle|grind|discipline|success|private jet|up to task|never give up|work hard|one day|future|believe|sacrifice|level up|i will|i'll|win|legacy|mindset)\b",
    "vlog": r"\b(today|we went|i went|arrived|trip|travel|beautiful|this place|guys|morning|walking|hotel|food)\b",
    "explainer": r"\b(because|reason|means|problem|why|what is|in other words|difference|actually|for example)\b",
    "promo": r"\b(offer|discount|buy|sign up|link in bio|order|price|sale|free trial|limited|book now|dm me)\b",
}
n = max(1, len(clean))
score = {k: len(re.findall(v, text)) / n * 100 for k, v in SIGNS.items()}

probe = json.loads(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", source], capture_output=True, text=True).stdout)
st, dur = probe["streams"][0], float(probe["format"]["duration"])
speech = sum(max(0, x[2] - x[1]) for x in clean)
facts = {"width": st["width"], "height": st["height"], "vertical": st["height"] > st["width"], "duration": round(dur, 2), "speech_ratio": round(speech / dur, 2), "speech_end": round(clean[-1][2], 2) if clean else 0, "words": n, "phantom_words_removed": looped}

ranked = sorted(score.items(), key=lambda kv: -kv[1])
top, second = ranked[0], ranked[1]
conf = "high" if top[1] >= 3 and top[1] >= second[1] * 1.6 else "medium" if top[1] >= 1.5 else "low"
result = {"category": top[0], "confidence": conf, "scores": {k: round(v, 1) for k, v in ranked}, "facts": facts, "profile": json.load(open("Pipeline/profiles.json"))[top[0]], "transcript": " ".join(x[0] for x in clean)}
if len(sys.argv) > 3:
    json.dump(result, open(sys.argv[3], "w"), indent=1)
print(json.dumps({k: v for k, v in result.items() if k != "transcript"}, indent=1))
