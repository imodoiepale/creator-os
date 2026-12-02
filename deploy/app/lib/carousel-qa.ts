import { PNG } from 'pngjs';
import { dims, W } from './carousel-render';
import type { Slide, SlideAspect, ThemeId } from './types';

// Carousel QA (CONTRACTS: the app fills pieces.qa before 'ready').
// Each slide is rendered twice: normal, and with the main text hidden (chrome stays). The pixel
// difference is exactly the main text, so the checks are measured, not estimated:
//   1. not empty     : the main text drew pixels (and list / split slides have their second part)
//   2. safe area     : the text box sits inside x 56..1024, y 120..H-120 (clear of the top bar, the
//                      footer, Instagram's 3:4 grid crop keeps x 34..1046 anyway); H = 1350 (4x5) or 1440 (3x4)
//   3. readable      : WCAG contrast between the text and the photo right behind it >= 4.5:1
//                      (90th-percentile luminance of the background under the text)
//   4. word budget   : cover <= 16 words, other slides <= 45 words (research: 4-12 / 15-40)

export const safeArea = (aspect?: SlideAspect | null) => ({ x0: 56, y0: 120, x1: W - 56, y1: dims(aspect).h - 120 });
export const SAFE = safeArea('4x5');
const STEP = 2; // sample every 2nd pixel: plenty for boxes and luminance

export interface SlideQa {
  n: number;
  ok: boolean;
  issues: string[];
  box: [number, number, number, number] | null;
  contrast: number | null;
  dim: number;
}

const lin = (c: number) => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luma = (r: number, g: number, b: number) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

function words(s: Slide): number {
  return `${s.text || ''} ${s.sub || ''}`.replace(/\*/g, '').split(/\s+/).filter(Boolean).length;
}

/** Structural checks that need no pixels. */
export function structuralIssues(s: Slide): string[] {
  const out: string[] = [];
  const text = (s.text || '').replace(/\*/g, '').trim();
  if (!text) out.push('empty slide: no main text');
  if (s.layout === 'list' && !(s.sub || '').split(/\n+/).some((x) => x.trim())) out.push('list slide has no items');
  if (s.layout === 'split' && !(s.sub || '').trim()) out.push('split slide has no TRY line');
  const w = words(s);
  if (s.layout === 'cover' && w > 16) out.push(`cover has ${w} words (keep it to 4-12)`);
  if (s.layout !== 'cover' && w > 45) out.push(`${w} words on one slide (max ~40: split it)`);
  return out;
}

/** Measured checks from the two renders. */
export function measure(full: Buffer, hidden: Buffer, layout: Slide['layout'], theme: ThemeId = 'dan'): { box: SlideQa['box']; contrast: number | null; pixels: number } {
  const a = PNG.sync.read(full);
  const b = PNG.sync.read(hidden);
  let x0 = a.width, y0 = a.height, x1 = -1, y1 = -1, pixels = 0;
  const bgL: number[] = [];
  const fgL: number[] = [];
  for (let y = 0; y < a.height; y += STEP) {
    for (let x = 0; x < a.width; x += STEP) {
      const i = (y * a.width + x) * 4;
      const d = Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]);
      if (d < 60) continue;
      pixels++;
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
      bgL.push(luma(b.data[i], b.data[i + 1], b.data[i + 2]));
      fgL.push(luma(a.data[i], a.data[i + 1], a.data[i + 2]));
    }
  }
  if (!pixels) return { box: null, contrast: null, pixels };
  if (layout === 'cta' && theme !== 'depthme') return { box: [x0, y0, x1, y1], contrast: null, pixels }; // black on solid yellow by design
  bgL.sort((p, q) => p - q);
  fgL.sort((p, q) => p - q);
  const bgP90 = bgL[Math.floor(bgL.length * 0.9)];
  const fgMed = fgL[Math.floor(fgL.length * 0.5)];
  return { box: [x0, y0, x1, y1], contrast: Math.round(ratio(fgMed, bgP90) * 100) / 100, pixels };
}

export function judge(s: Slide, m: ReturnType<typeof measure>, dim: number, aspect?: SlideAspect | null): SlideQa {
  const SAFE = safeArea(aspect);
  const issues = structuralIssues(s);
  if (!m.box && !issues.some((i) => i.startsWith('empty'))) issues.push('empty slide: nothing was drawn');
  if (m.box) {
    const [x0, y0, x1, y1] = m.box;
    if (x0 < SAFE.x0 || x1 > SAFE.x1 || y0 < SAFE.y0 || y1 > SAFE.y1) {
      issues.push(`text leaves the safe area (box ${x0},${y0}-${x1},${y1}): shorten it or split the slide`);
    }
  }
  if (m.contrast !== null && m.contrast < 4.5) issues.push(`text hard to read over the photo (contrast ${m.contrast}:1, need 4.5:1)`);
  return { n: s.n, ok: issues.length === 0, issues, box: m.box, contrast: m.contrast, dim };
}
