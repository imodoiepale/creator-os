// Songs -> lyric videos (CONTRACTS "Songs"). What the Song sheet offers and what sources.song may hold.
// No imports: scripts/check-songs.mjs runs this file as it is, and checks the ids against the engine's TOML files.

export const SONG_TEMPLATES = [
  { id: 'golden-hour', label: 'Golden Hour', about: 'Warm dusk, soft type, dust in the light', fits: 'Ballads, soul, R&B, gospel' },
  { id: 'midnight-neon', label: 'Midnight Neon', about: 'Rain on a night street, glowing capitals on the beat', fits: 'Drill, trap, dark R&B' },
  { id: 'street-poster', label: 'Street Poster', about: 'Black-and-white photo, heavy yellow and red type', fits: 'Hip-hop, amapiano, dancehall' },
  { id: 'spotlight', label: 'Spotlight', about: 'One to three huge words at a time over mist', fits: 'Pop, worship, anything fast' },
  { id: 'now-playing', label: 'Now Playing', about: 'Music-player look, lyrics scroll and fill', fits: 'Any genre' },
] as const;

export const SONG_LANGS = [['', 'Detect'], ['en', 'English'], ['sw', 'Swahili'], ['fr', 'French'], ['es', 'Spanish'], ['pt', 'Portuguese'], ['yo', 'Yoruba']] as const;
export const SONG_MAX_BYTES = 300 * 1024 * 1024;
export const SONG_EXT = ['.mp3', '.wav', '.m4a', '.aac', '.flac', '.ogg', '.opus'];

export type Song = { title: string; artist: string; lyrics: string; templates: string[]; image_id?: string; image_key?: string; length: 'full' | 'hook'; lang: string; rights: true };

/** The request body's song fields, checked. A string = why it is refused. */
export function songFrom(b: Record<string, unknown>): Song | string {
  // Postgres refuses NUL and half an emoji (slice can cut one), so neither leaves here
  const plain = (t: string) => t.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');
  const s = (k: string, n: number) => plain(String(typeof b[k] === 'string' || typeof b[k] === 'number' ? b[k] : '').trim().slice(0, n));
  const title = s('title', 120);
  const artist = s('artist', 120);
  if (!title || !artist) return 'Add the song title and the artist.';
  if (b.rights !== true) return 'Confirm that you may use this song.';
  const lyrics = typeof b.lyrics === 'string' ? plain(b.lyrics).trim() : '';
  if (lyrics.length > 12_000) return 'The lyrics are over 12,000 characters.';
  const ids = SONG_TEMPLATES.map((t) => t.id as string);
  const templates = Array.isArray(b.templates) ? ids.filter((t) => (b.templates as unknown[]).includes(t)) : ids;
  if (!templates.length) return 'Pick at least one template.';
  const image_id = s('image_id', 20);
  const image_key = s('image_key', 200);
  if (image_id && !/^\d{1,20}$/.test(image_id)) return 'That picture id is not valid.';
  if (image_key && !/^assets\/ugc\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(image_key)) return 'Upload the picture again.';
  const lang = s('lang', 2);
  return {
    title, artist, lyrics, templates, length: b.length === 'hook' ? 'hook' : 'full', rights: true,
    lang: SONG_LANGS.some(([l]) => l === lang) ? lang : '',
    ...(image_key ? { image_key } : image_id ? { image_id } : {}),
  };
}

/** Magic bytes of the audio files we accept: mp3 (ID3 tag or a frame), aac (ADTS), wav, flac, ogg/opus, m4a. */
export function looksLikeAudio(h: Uint8Array): boolean {
  const s = String.fromCharCode(...h.slice(0, 12));
  return s.startsWith('ID3') || (h[0] === 0xff && (h[1] & 0xe0) === 0xe0) || (s.startsWith('RIFF') && s.slice(8, 12) === 'WAVE')
    || s.startsWith('fLaC') || s.startsWith('OggS') || s.slice(4, 8) === 'ftyp';
}
