'use client';

/** A person's picture (Team, header, pieces), or their initial on a grey disc. */
export function UserAvatar({ name, src, size = 28, title }: { name: string | null | undefined; src?: string | null; size?: number; title?: string }) {
  const n = (name || '?').trim();
  return src
    ? <img className="uav" src={src} alt={n} title={title || n} width={size} height={size} style={{ width: size, height: size }} />
    : <span className="uav" title={title || n} style={{ width: size, height: size, fontSize: size * 0.44 }}>{n[0]?.toUpperCase()}</span>;
}

/** Shrinks a picked image to a small square JPEG data: URL (what /api/team stores). */
export async function toAvatar(file: File, px = 160): Promise<string> {
  const img = await createImageBitmap(file);
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const s = Math.min(img.width, img.height);
  c.getContext('2d')!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, px, px);
  return c.toDataURL('image/jpeg', 0.85);
}
