# Looks: matching the video to the song

The house grammar (pop-in on the syllable, lit word cooling to ink, filling underline, write-on title, slow continuous camera, grain) stays on every video. A look changes the *dress*: palette, font, material, particles, camera energy, and which motion each kind of section gets.

## The presets

| look | world | type | material | camera | particles |
|---|---|---|---|---|---|
| zambezi-print | MIZIZI: Afro-soul, Swahili coast, storytelling rap, anything with illustrated or vintage art | Marhey, mixed case | print (ink + grit on paper), kanga ornament | 0.6 | paper flecks |
| midnight-neon | drill, trap, dark R&B, club, night footage | Bebas Neue caps, tracked | glow | 0.8, big kicks + shake | sparks, RGB split |
| golden-hour-soul | R&B, soul, love songs, ballads, afro-acoustic | El Messiri | solid, soft shadow | 0.45, 4-beat transitions | dust in light |
| street-poster | hip-hop bangers, amapiano, gqom, dancehall | Lilita One caps | print, heavy grit | 0.85, max kicks | flecks |

## Choosing

Use the artwork and the song's story first. Use the sound profile from `lvs analyze` second.

- The **artwork's palette** should be the look's palette. Sample the ink, accent and paper colours from the cover art and override `[palette]` in song.toml.
- **Tempo and punch** set the camera: a high punch above 0.3 and a fast tempo above 112 bpm call for intensity 0.75–0.9. A soft song below 90 bpm calls for 0.35–0.5.
- **Bass weight** above 0.55 with a dark tone: neon or a heavier vignette.
- **Language and culture** set the type voice. Swahili-coast and Arabic-influenced display faces (Marhey, Rakkas, Lalezar, Aref Ruqaa, El Messiri, Reem Kufi, Changa) are in `fonts/` for East African records. Use clean condensed caps (Bebas) for drill and trap.
- **Readability beats style.** Test the busiest frame at phone size. If a backdrop is busy behind the stage, raise `type.halo` (0.3–0.5) or move the stage.

## Per-song tweaks that keep the channel consistent

Change these freely:
- palette
- font
- `camera.intensity`
- `reactive.particles`
- `motion.modes`
- `emphasis` words
- the stage box
- the backdrop

Keep these the same so the channel feels like one:
- the lit-word behaviour (accent while sung, ink after)
- the underline that fills with the line (`ornament` may change shape but should exist)
- the write-on title over the intro instrumental
- the credit line in tracked capitals
- grain at 0.04 or above
- camera moves that are always smoothed, never cut (no hard cuts in a lyric video)

## Making a new look

Copy the closest `looks/*.toml` to `looks/<name>.toml`. Write a one-line `about` that says which music it is for, and change only what differs from `_house.toml`. Preview it on a song with a hook and a quiet section before using it for real.
