import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import type { Slide, SlideAspect, ThemeId } from './types';

// Renders one carousel slide to PNG with Satori: 1080x1350 (4:5, Instagram + TikTok) or 1080x1440 (3:4, the
// common TikTok photo size). Same renderer for the Studio preview and the final post, so what is approved is
// what goes out. Two brand themes (pieces.slides.theme, default from pieces.brand):
//   dan     : black / yellow #FFD400, Archivo Expanded Black + Archivo Bold + Inter Tight
//   depthme : midnight #050814, gold #F2CC66, violet #8B6BFF, Outfit + JetBrains Mono (as dm-carousel-mood)
// Fonts are static instances in assets/fonts (OFL); Satori can't read variable fonts or WOFF2.

export const W = 1080;
export const H = 1350;
export const dims = (aspect?: SlideAspect | null) => ({ w: W, h: aspect === '3x4' ? 1440 : 1350 });

type FontDef = { name: string; data: ArrayBuffer; weight: 400 | 500 | 600 | 700 | 900; style: 'normal' };
let fontsP: Promise<FontDef[]> | null = null;
function fonts(): Promise<FontDef[]> {
  if (!fontsP) {
    const dir = path.join(process.cwd(), 'assets', 'fonts');
    const load = (f: string, name: string, weight: FontDef['weight']) =>
      readFile(path.join(dir, f)).then((b) => ({
        name, weight, style: 'normal' as const,
        data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer,
      }));
    fontsP = Promise.all([
      load('ArchivoExpanded-Black.ttf', 'ArchivoX', 900),
      load('Archivo-Bold.ttf', 'Archivo', 700),
      load('InterTight-Regular.ttf', 'Inter', 400),
      load('InterTight-SemiBold.ttf', 'Inter', 600),
      load('Outfit-500.ttf', 'Outfit', 500),
      load('Outfit-600.ttf', 'Outfit', 600),
      load('Outfit-700.ttf', 'Outfit', 700),
      load('JetBrainsMono-Regular.ttf', 'JBMono', 400),
      load('Gloock-Regular.ttf', 'Gloock', 400),          // James (EPALE) display face
    ]);
  }
  return fontsP;
}

interface Theme {
  id: ThemeId;
  bg: string;
  accent: string;          // key words, numbers, rules
  ink: string;             // text on an accent fill
  shade: string;           // r,g,b of the overlays that keep text readable
  display: { family: string; weight: number; upper: boolean; tight: number }; // covers, big numbers
  head: { family: string; weight: number };                                    // point headlines
  body: { family: string; weight: number };
  label: { family: string; weight: number; spacing: number };                  // series, counter, handle, swipe
  swipe: 'pill' | 'text';
  soft: string;            // secondary chrome colour (swipe text on DepthMe)
  glow: string;            // background when a slide has no image
}
const THEMES: Record<ThemeId, Theme> = {
  dan: {
    id: 'dan', bg: '#0b0b0b', accent: '#FFD400', ink: '#000', shade: '0,0,0',
    display: { family: 'ArchivoX', weight: 900, upper: true, tight: 0.98 },
    head: { family: 'Archivo', weight: 700 }, body: { family: 'Inter', weight: 400 },
    label: { family: 'Archivo', weight: 700, spacing: 3 }, swipe: 'pill', soft: 'rgba(255,255,255,0.85)',
    glow: 'radial-gradient(circle at 85% 10%, rgba(255,212,0,0.18), rgba(0,0,0,0) 45%)',
  },
  depthme: {
    id: 'depthme', bg: '#050814', accent: '#F2CC66', ink: '#050814', shade: '5,8,20',
    display: { family: 'Outfit', weight: 700, upper: false, tight: 1.08 },
    head: { family: 'Outfit', weight: 600 }, body: { family: 'Outfit', weight: 500 },
    label: { family: 'JBMono', weight: 400, spacing: 3 }, swipe: 'text', soft: '#CBC3FF',
    glow: 'radial-gradient(circle at 50% 30%, rgba(139,107,255,0.38), rgba(5,8,20,0) 62%)',
  },
  // EPALE (James): tech / AI / tools. Navy ink #060A18, cobalt key words, his fonts (Gloock display, Inter Tight), mono labels
  // like a terminal, white on a cobalt CTA.
  james: {
    id: 'james', bg: '#060A18', accent: '#4D86FF', ink: '#fff', shade: '6,10,24',
    display: { family: 'Gloock', weight: 400, upper: false, tight: 1.06 },
    head: { family: 'Inter', weight: 600 }, body: { family: 'Inter', weight: 400 },
    label: { family: 'JBMono', weight: 400, spacing: 2 }, swipe: 'pill', soft: '#AFC6FF',
    glow: 'radial-gradient(circle at 80% 12%, rgba(31,91,255,0.42), rgba(11,15,26,0) 55%)',
  },
};
export const VIOLET = '#8B6BFF';

export interface RenderOpts {
  total: number;
  series?: string;
  handle?: string;
  theme?: ThemeId;
  aspect?: SlideAspect;
  /** data: URI or https URL of the background image (licensed JPG, DepthMe art, or the watermarked preview in drafts) */
  image?: string | null;
  /** number shown on a point slide (1, 2, 3 ... counting point slides only) */
  pointNo?: number;
  /** QA: hide the main text (chrome stays) so a pixel diff isolates the text exactly */
  hideMain?: boolean;
  /** extra shade over the photo (0-0.6), used when QA finds the text area too bright */
  dim?: number;
  /** data: URI of the film-grain tile (assets/depthme/grain.png), screened over mood slides like dm-carousel-mood */
  grain?: string | null;
}
const M = (o: RenderOpts): React.CSSProperties => (o.hideMain ? { opacity: 0 } : {});
const themeOf = (o: RenderOpts) => THEMES[o.theme || 'dan'];
/** "rgba(<shade>,a0) 0%, ... " vertical gradient in the theme's shade colour. */
const vgrad = (t: Theme, stops: [number, number][]) =>
  `linear-gradient(180deg, ${stops.map(([a, p]) => `rgba(${t.shade},${a}) ${p}%`).join(', ')})`;

/** Text with *key words* in the accent colour (1-3 per slide, research rule 8). Word spans so Satori wraps it. */
function Rich({ text, size, hl, style }: { text: string; size: number; hl: string; style?: React.CSSProperties }) {
  // Tokenise by whitespace; '*' toggles the accent and may sit mid-word ("*angry*." keeps the dot attached).
  let on = false;
  const words = text.split(/\s+/).filter(Boolean).map((w) => {
    const segs: { t: string; y: boolean }[] = [];
    for (const piece of w.split(/(\*)/)) {
      if (piece === '*') on = !on;
      else if (piece) segs.push({ t: piece, y: on });
    }
    return segs;
  }).filter((s) => s.length);
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', fontSize: size, ...style }}>
      {words.map((segs, i) => (
        <div key={i} style={{ display: 'flex', marginRight: Math.round(size * 0.27) }}>
          {segs.map((sg, k) => <span key={k} style={{ color: sg.y ? hl : undefined }}>{sg.t}</span>)}
        </div>
      ))}
    </div>
  );
}
const plain = (t: string) => t.replace(/\*/g, '');
const pad2 = (n: number) => String(n).padStart(2, '0');

const coverSize = (t: string, th: Theme) => (th.display.upper
  ? (t.length <= 18 ? 118 : t.length <= 34 ? 96 : t.length <= 55 ? 80 : 66)
  : (t.length <= 24 ? 104 : t.length <= 44 ? 88 : t.length <= 70 ? 74 : 64));
const headSize = (t: string) => (t.length <= 30 ? 74 : t.length <= 60 ? 62 : 52);

function Bg({ o, t, w, h }: { o: RenderOpts; t: Theme; w: number; h: number }) {
  // One grade per brand so every slide of a set reads as one shoot: Dan warm (amber highlights, teal-free
  // shadows), DepthMe cool (violet-blue). Soft-light tint + slight desaturating darken + an edge vignette
  // that keeps the eye on the centre and the corners (counter, handle) legible.
  const fill = { position: 'absolute' as const, top: 0, left: 0, width: w, height: h, display: 'flex' };
  const tint = t.id === 'depthme' ? 'rgba(70,60,180,0.30)' : t.id === 'james' ? 'rgba(31,91,255,0.26)' : 'rgba(255,160,70,0.28)';
  return o.image ? (
    <div style={{ ...fill }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={o.image} width={w} height={h} style={{ ...fill, objectFit: 'cover' }} />
      <div style={{ ...fill, background: tint, mixBlendMode: 'soft-light' }} />
      <div style={{ ...fill, backgroundImage: `radial-gradient(circle at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.38) 100%)` }} />
    </div>
  ) : (
    <div style={{ position: 'absolute', top: 0, left: 0, width: w, height: h, display: 'flex', backgroundImage: t.glow }} />
  );
}

function Frame({ s, o, overlay, children }: { s: Slide; o: RenderOpts; overlay: string; children: React.ReactNode }) {
  const t = themeOf(o);
  const { w, h } = dims(o.aspect);
  const lab: React.CSSProperties = { display: 'flex', fontFamily: t.label.family, fontWeight: t.label.weight, fontSize: 26 };
  return (
    <div style={{ width: w, height: h, display: 'flex', position: 'relative', background: t.bg, fontFamily: t.body.family, fontWeight: t.body.weight, color: '#fff', textShadow: '0 2px 16px rgba(0,0,0,0.55)' }}>
      <Bg o={o} t={t} w={w} h={h} />
      <div style={{ position: 'absolute', top: 0, left: 0, width: w, height: h, display: 'flex', backgroundImage: overlay }} />
      {o.dim ? <div style={{ position: 'absolute', top: 0, left: 0, width: w, height: h, display: 'flex', background: `rgba(${t.shade},${o.dim})` }} /> : null}
      {/* top bar */}
      <div style={{ position: 'absolute', top: 56, left: 72, right: 72, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ ...lab, letterSpacing: 4, textTransform: 'uppercase', color: t.accent }}>{o.series || ''}</div>
        <div style={{ ...lab, color: 'rgba(255,255,255,0.85)', padding: '8px 18px', borderRadius: 999, background: `rgba(${t.shade},0.45)` }}>
          {t.id === 'depthme' ? `${pad2(s.n)}/${pad2(o.total)}` : `${s.n}/${o.total}`}
        </div>
      </div>
      {children}
      {/* footer */}
      <div style={{ position: 'absolute', bottom: 56, left: 72, right: 72, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', fontSize: 28, fontWeight: 600, fontFamily: t.id === 'depthme' ? t.label.family : t.body.family, color: 'rgba(255,255,255,0.9)' }}>{o.handle || '@danmejia3d'}</div>
        {s.n < o.total ? (
          t.swipe === 'pill'
            ? <div style={{ ...lab, letterSpacing: 3, color: t.ink, background: t.accent, padding: '12px 22px', borderRadius: 999 }}>SWIPE →</div>
            : <div style={{ ...lab, fontSize: 28, letterSpacing: 5, color: t.soft }}>SWIPE →</div>
        ) : (
          <div style={{ display: 'flex' }} />
        )}
      </div>
    </div>
  );
}

/** mood (dm-carousel-mood): full-bleed image, one centred sentence, no box; counter + handle at the bottom. */
function Mood({ s, o }: { s: Slide; o: RenderOpts }) {
  const t = themeOf(o);
  const { w, h } = dims(o.aspect);
  const first = s.n === 1;
  const last = s.n === o.total && o.total > 1;
  const len = plain(s.text).length;
  const size = first ? (len > 70 ? 60 : 68) : last ? (len > 110 ? 48 : 54) : len > 140 ? 44 : 50;
  const lab: React.CSSProperties = { display: 'flex', fontFamily: t.label.family, fontWeight: t.label.weight, fontSize: 28 };
  return (
    <div style={{ width: w, height: h, display: 'flex', position: 'relative', background: t.bg, fontFamily: t.body.family, color: '#fff' }}>
      <Bg o={o} t={t} w={w} h={h} />
      {/* dm-carousel-mood: brightness(.74), radial veil, film grain screened at 8%. Satori has no ellipse sizes, so
          the circle veil's stops are tuned to the template's PNGs (within ~2 levels of luminance). */}
      <div style={{ position: 'absolute', top: 0, left: 0, width: w, height: h, display: 'flex', background: `rgba(${t.shade},0.26)` }} />
      <div style={{ position: 'absolute', top: 0, left: 0, width: w, height: h, display: 'flex', backgroundImage: `radial-gradient(circle at 50% 50%, rgba(${t.shade},0.32) 0%, rgba(${t.shade},0.48) 100%)` }} />
      {o.dim ? <div style={{ position: 'absolute', top: 0, left: 0, width: w, height: h, display: 'flex', background: `rgba(${t.shade},${o.dim})` }} /> : null}
      {o.grain ? <div style={{ position: 'absolute', top: 0, left: 0, width: w, height: h, display: 'flex', backgroundImage: `url(${o.grain})`, backgroundSize: '512px 512px', backgroundRepeat: 'repeat', opacity: 0.08, mixBlendMode: 'screen' }} /> : null}
      <div style={{ position: 'absolute', left: 120, right: 120, top: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', ...M(o) }}>
        <Rich
          text={s.text}
          size={size}
          hl={t.accent}
          style={{
            justifyContent: 'center', textAlign: 'center', lineHeight: first ? 1.12 : 1.28,
            fontFamily: first ? t.display.family : t.body.family, fontWeight: first ? 700 : last ? 600 : t.body.weight,
            textShadow: '0 2px 18px rgba(0,0,0,0.75)',
          }}
        />
      </div>
      {first && o.total > 1 ? (
        <div style={{ ...lab, position: 'absolute', left: 0, right: 0, bottom: 130, justifyContent: 'center', letterSpacing: 6, color: t.soft }}>SWIPE →</div>
      ) : null}
      <div style={{ ...lab, position: 'absolute', left: 0, right: 0, bottom: 64, justifyContent: 'center', letterSpacing: 3, color: 'rgba(245,245,247,0.75)' }}>
        <span style={{ color: t.accent, marginRight: 26 }}>{`${pad2(s.n)}/${pad2(o.total)}`}</span>
        <span>{o.handle || '@danmejia3d'}</span>
      </div>
    </div>
  );
}

function SlideView({ s, o }: { s: Slide; o: RenderOpts }) {
  const t = themeOf(o);
  const { w, h } = dims(o.aspect);
  const sub = (s.sub || '').trim();
  const disp: React.CSSProperties = { fontFamily: t.display.family, fontWeight: t.display.weight, textTransform: t.display.upper ? 'uppercase' : 'none' };
  const lab: React.CSSProperties = { fontFamily: t.label.family, fontWeight: t.label.weight };
  switch (s.layout) {
    case 'mood':
      return <Mood s={s} o={o} />;
    case 'cover':
      return (
        <Frame s={s} o={o} overlay={vgrad(t, [[0.25, 0], [0.05, 35], [0.85, 78], [0.95, 100]])}>
          <div style={{ position: 'absolute', left: 72, right: 72, bottom: 170, display: 'flex', flexDirection: 'column', ...M(o) }}>
            <div style={{ display: 'flex', width: 120, height: t.id === 'depthme' ? 6 : 12, background: t.accent, marginBottom: 34, borderRadius: t.id === 'depthme' ? 3 : 0 }} />
            <Rich text={s.text} size={coverSize(plain(s.text), t)} hl={t.accent} style={{ ...disp, lineHeight: t.display.tight, color: '#fff' }} />
            {sub ? <Rich text={sub} size={38} hl={t.accent} style={{ marginTop: 30, lineHeight: 1.3, color: 'rgba(255,255,255,0.88)' }} /> : null}
          </div>
        </Frame>
      );
    case 'point':
      return (
        <Frame s={s} o={o} overlay={vgrad(t, [[0.55, 0], [0.72, 50], [0.9, 100]])}>
          <div style={{ position: 'absolute', left: 72, right: 72, top: 230, display: 'flex', flexDirection: 'column', ...M(o) }}>
            <div style={{ display: 'flex', ...disp, fontSize: 150, color: t.accent, lineHeight: 1 }}>{pad2(o.pointNo ?? Math.max(1, s.n - 1))}</div>
            <Rich text={s.text} size={headSize(plain(s.text))} hl={t.accent} style={{ marginTop: 34, fontFamily: t.head.family, fontWeight: t.head.weight, lineHeight: 1.08 }} />
            {sub ? <Rich text={sub} size={40} hl={t.accent} style={{ marginTop: 34, lineHeight: 1.38, color: 'rgba(255,255,255,0.9)' }} /> : null}
          </div>
        </Frame>
      );
    case 'quote':
      return (
        <Frame s={s} o={o} overlay={vgrad(t, [[0.7, 0], [0.8, 100]])}>
          <div style={{ position: 'absolute', left: 72, right: 72, top: 220, display: 'flex', flexDirection: 'column', ...M(o) }}>
            <div style={{ display: 'flex', ...disp, fontSize: 220, color: t.accent, lineHeight: 0.8, height: 150 }}>“</div>
            <Rich text={s.text} size={plain(s.text).length > 90 ? 52 : 62} hl={t.accent} style={{ fontWeight: 600, lineHeight: 1.22 }} />
            {sub ? <div style={{ display: 'flex', marginTop: 40, ...lab, fontSize: 32, letterSpacing: 2, color: t.accent, textTransform: 'uppercase' }}>{`— ${plain(sub)}`}</div> : null}
          </div>
        </Frame>
      );
    case 'list': {
      const items = sub.split(/\n+/).map((x) => x.replace(/^[-•*\d.)\s]+/, '').trim()).filter(Boolean).slice(0, 7);
      return (
        <Frame s={s} o={o} overlay={vgrad(t, [[0.78, 0], [0.88, 100]])}>
          <div style={{ position: 'absolute', left: 72, right: 72, top: 200, display: 'flex', flexDirection: 'column', ...M(o) }}>
            <div style={{ display: 'flex', ...disp, fontSize: 64, lineHeight: 1.02, color: t.accent, marginBottom: 40 }}>{plain(s.text)}</div>
            {items.map((it, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'flex-start', marginBottom: 26 }}>
                <div style={{ display: 'flex', width: 46, height: 46, borderRadius: t.id === 'depthme' ? 23 : 10, background: t.accent, color: t.ink, fontFamily: 'Archivo', fontWeight: 700, fontSize: 30, alignItems: 'center', justifyContent: 'center', marginRight: 26, marginTop: 4 }}>✓</div>
                <Rich text={it} size={40} hl={t.accent} style={{ flex: 1, lineHeight: 1.3 }} />
              </div>
            ))}
          </div>
        </Frame>
      );
    }
    case 'cta':
      if (t.id === 'depthme') {
        return (
          <div style={{ width: w, height: h, display: 'flex', position: 'relative', background: t.bg, color: '#fff', fontFamily: t.body.family }}>
            <div style={{ position: 'absolute', top: 0, left: 0, width: w, height: h, display: 'flex', backgroundImage: `radial-gradient(circle at 50% 38%, rgba(139,107,255,0.55), rgba(5,8,20,0) 58%)` }} />
            <div style={{ position: 'absolute', top: 56, right: 72, display: 'flex', ...lab, fontSize: 26, color: 'rgba(255,255,255,0.8)' }}>{`${pad2(s.n)}/${pad2(o.total)}`}</div>
            <div style={{ position: 'absolute', left: 96, right: 96, top: 0, bottom: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', ...M(o) }}>
              <Rich text={s.text} size={coverSize(plain(s.text), t)} hl={t.accent} style={{ ...disp, justifyContent: 'center', lineHeight: 1.08 }} />
              {sub ? <div style={{ display: 'flex', marginTop: 36, fontSize: 40, lineHeight: 1.35, color: '#CBC3FF' }}>{plain(sub)}</div> : null}
            </div>
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 130, display: 'flex', justifyContent: 'center' }}>
              <div style={{ display: 'flex', background: t.accent, color: t.ink, fontFamily: 'Outfit', fontWeight: 700, fontSize: 34, padding: '20px 40px', borderRadius: 999 }}>{`Follow ${o.handle || ''}`}</div>
            </div>
          </div>
        );
      }
      // Dan: black on solid yellow. James: white on solid cobalt (#1F5BFF, 5.3:1), ink pill.
      return (
        <div style={{ width: w, height: h, display: 'flex', position: 'relative', background: t.id === 'james' ? '#1F5BFF' : t.accent, color: t.ink, fontFamily: 'Inter' }}>
          <div style={{ position: 'absolute', top: 56, right: 72, display: 'flex', fontFamily: t.label.family, fontWeight: 700, fontSize: 26, padding: '8px 18px', borderRadius: 999, background: 'rgba(0,0,0,0.12)' }}>{`${s.n}/${o.total}`}</div>
          <div style={{ position: 'absolute', left: 72, right: 72, top: 300, display: 'flex', flexDirection: 'column', ...M(o) }}>
            <div style={{ display: 'flex', fontFamily: t.display.family, fontWeight: t.display.weight, fontSize: coverSize(plain(s.text), t), lineHeight: t.display.tight, textTransform: t.display.upper ? 'uppercase' : 'none' }}>{plain(s.text)}</div>
            {sub ? <div style={{ display: 'flex', marginTop: 40, fontSize: 42, lineHeight: 1.35, fontWeight: 600 }}>{plain(sub)}</div> : null}
          </div>
          <div style={{ position: 'absolute', left: 72, bottom: 120, display: 'flex', alignItems: 'center' }}>
            <div style={{ display: 'flex', background: t.id === 'james' ? t.bg : '#000', color: t.id === 'james' ? '#fff' : t.accent, fontFamily: 'Archivo', fontWeight: 700, fontSize: 34, padding: '20px 34px', borderRadius: 999 }}>{`Follow ${o.handle || '@danmejia3d'}`}</div>
          </div>
        </div>
      );
    case 'split':
      return (
        <Frame s={s} o={o} overlay={vgrad(t, [[0.8, 0], [0.9, 100]])}>
          <div style={{ position: 'absolute', left: 72, right: 72, top: 150, bottom: 150, display: 'flex', flexDirection: 'column', justifyContent: 'center', ...M(o) }}>
            <div style={{ display: 'flex', ...lab, fontSize: 28, letterSpacing: 5, color: 'rgba(255,255,255,0.6)' }}>INSTEAD OF</div>
            <div style={{ display: 'flex', marginTop: 18, fontWeight: 600, fontSize: 54, lineHeight: 1.2, color: 'rgba(255,255,255,0.75)', textDecoration: 'line-through' }}>{plain(s.text)}</div>
            <div style={{ display: 'flex', width: 120, height: 8, background: t.accent, marginTop: 56, marginBottom: 40 }} />
            <div style={{ display: 'flex', ...lab, fontSize: 28, letterSpacing: 5, color: t.accent }}>TRY</div>
            <div style={{ display: 'flex', marginTop: 18, fontFamily: t.head.family, fontWeight: 700, fontSize: 62, lineHeight: 1.12, color: t.accent }}>{plain(sub || '')}</div>
          </div>
        </Frame>
      );
    case 'story':
    default:
      return (
        <Frame s={s} o={o} overlay={vgrad(t, [[0.35, 0], [0.6, 45], [0.92, 100]])}>
          <div style={{ position: 'absolute', left: 72, right: 72, bottom: 190, display: 'flex', flexDirection: 'column', ...M(o) }}>
            <Rich text={s.text} size={plain(s.text).length > 120 ? 46 : 56} hl={t.accent} style={{ fontWeight: 600, lineHeight: 1.25 }} />
            {sub ? <div style={{ display: 'flex', marginTop: 28, fontSize: 38, lineHeight: 1.35, color: t.accent, fontWeight: 600 }}>{plain(sub)}</div> : null}
          </div>
        </Frame>
      );
  }
}

export async function renderSlidePng(s: Slide, o: RenderOpts): Promise<Buffer> {
  const { w, h } = dims(o.aspect);
  const res = new ImageResponse(<SlideView s={s} o={o} />, { width: w, height: h, fonts: await fonts() });
  return Buffer.from(await res.arrayBuffer());
}

export function slideResponse(s: Slide, o: RenderOpts, fontsReady: FontDef[]): ImageResponse {
  const { w, h } = dims(o.aspect);
  return new ImageResponse(<SlideView s={s} o={o} />, { width: w, height: h, fonts: fontsReady, headers: { 'Cache-Control': 'private, max-age=60' } });
}

export { fonts as loadSlideFonts };
