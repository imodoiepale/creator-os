---
name: james-intake
description: Intake for James' (EPALE) camera + screen-recording sessions. It sorts each uploaded video into camera or screen, pairs the two files of a session, finds the offset between them (audio cross-correlation, else recording times, else file names), trims them to the shared span, and flags any pair it can't match. Use it whenever James uploads or drops footage, Drive inbox files arrive, the user says "pair these", "sync the screen recording", "which file is the screen", "the offset is wrong", or before any james-shorts edit of a session, even if they don't name this skill.
---

# James intake: classify and pair

A James **session** is two recordings of the same moment: James talking to camera (webcam or phone, with sound), and his screen recording (desktop or phone, sometimes silent). Every edit needs the offset between them first.

Scripts are in `scripts/`. They need ffmpeg/ffprobe and numpy. On this Mac run them with `Pipeline/.venv/bin/python -I`; on the VPS or worker, `python3`.

## 1. Classify each file
`python3 scripts/classify.py FILE [FILE ...] [--out role.json] [--role-hint camera|screen]`
- A Drive inbox decides the role when it is known (`--role-hint`). Otherwise the script looks at:
  - **Name hints:** `WIN_`, `IMG_`, `PXL_`, `VID_` and cam/face mean camera. Screen Recording, screenrec, capture and OBS mean screen.
  - **Display sizes** such as 1080×2340 or 2560×1600 mean screen.
  - **Faces** found by YuNet, or by Haar on OpenCV 4.
  - **Flat UI areas:** the share of 8×8 blocks with no texture. Screens are flat; camera footage has sensor noise everywhere.
- Below 0.3 confidence the role is `unknown`. Ask James, or let the app show it under "Needs pairing".

## 2. Pair and find the offset
`python3 scripts/pair.py CAMERA SCREEN --out pair.json [--trim DIR] [--force-method audio|timestamp|name]`
`python3 scripts/pair.py --scan FOLDER --out sessions.json` classifies everything in a folder and pairs it.

- **Convention:** `lag_s` is how many seconds after the camera the screen recording started. It is negative if the screen started first. `screen_t = camera_t − lag_s`. `span` gives the shared stretch in both clocks.
- **audio:** both files need a usable track: not silent, not a constant hum. The tool cross-correlates a 100 Hz speech envelope for the rough lag. It then runs GCC-PHAT on 8 kHz audio in 3 windows for a sample-exact lag. The windows must agree within 60 ms, or the match is refused. That rejects other takes and even his own voice played backwards. `drift_ms` above 40 is flagged; it means one recorder has a variable frame rate.
  The audio stream's start time is put back on the video clock. A webcam's audio often starts about 0.1 s after its video.
- **timestamp:** recording start times from file names (`WIN_20260110_13_47_58`, `Screen_Recording_20260110-134805`, `Screen Recording 2026-01-10 at 13.48.05`, `PXL_…`). If names have no times, it uses the `creation_time` tags. It is accurate to about 1 s and flagged `verify_offset`. Check it on a frame where he taps or clicks, and adjust `lag_s` by hand.
- **name:** the two names share a stem once role words are removed (`lesson3-cam` / `lesson3-screen`). The lag is 0 and flagged `lag_unknown`, so set it by hand.
- No match gives `ok: false` with a reason and exit code 2. Never guess: the session goes to "Needs pairing".
- A camera file with no screen partner becomes a **camera-only** session. It renders face-only pieces: James full frame in the house look (`james-shorts/References/04-HOUSE-LOOK.md`). Whether the camera was on a stand (studio) or in hand (handheld) is detected at render; `py .claude/skills/james-shorts/scripts/house.py detect <camera>` shows it early.
- `--trim DIR` writes `camera_trim.mp4` and `screen_trim.mp4`, cut frame-exactly to the shared span, through `$DAN_VENC`. The renderer doesn't need these; they are for a manual look.

## 3. Proof (re-run after any change to pair.py)
`python3 scripts/test_pair.py CAMERA SCREEN_VIDEO --work DIR --decoy OTHER_TAKE` builds six synthetic cases from a real camera take. It expects:

| Case | Expected result |
|---|---|
| +7.25 s | audio, ±20 ms |
| −3.00 s | audio |
| silent screen with times in the names | timestamp, about 7 s |
| another take's audio | no match |
| his own voice reversed | no match |
| names only | name |

Last run, 2026-11-30, all six passed:

| Case | Result |
|---|---|
| +7.25 s | lag 7.2500 (z 13.5) |
| −3.00 s | lag −2.9996 |
| silent screen | timestamp 7.0 s |
| decoy | refused |
| reversed voice | refused |
| names only | name |

The material is `Raw Footage/_synthetic-pair-test/`. Raw Footage holds no real screen recording yet, so that folder's screen file is built from his Private DNS take (see its README).

## 4. Server mode (James Autopilot)
The contracts are `deploy/CONTRACTS.md` and `deploy/schema.sql`. The brand is `james`.
- The watcher writes one `sources` row per file, with `role` set by its inbox: `DRIVE_INBOX_CAMERA_ID` or `DRIVE_INBOX_SCREEN_ID`. A file with a NULL role is classified with `classify.py --out role.json`.
- The orchestrator groups files into a `sessions` row: recorded within 6 h, or matching names. It then runs `pair.py <camera> <screen> --out pair.json` on the VPS CPU. Pairing never needs the GPU.
- It stores `sessions/<id>/pair.json` in R2 and copies `method`, `lag_s`, `span_in_s`/`span_out_s` (camera clock), `confidence` and `flags` into the row.
  - `ok: false` sets status `unmatched` and shows a "Needs pairing" card in James' app.
  - `verify_offset` and `lag_unknown` flags also show in the app, so James can nudge the lag.
- After that comes one transcribe job on the camera file, then planning with `james-shorts`.
- James' data never touches Dan's database, bucket or channels.
