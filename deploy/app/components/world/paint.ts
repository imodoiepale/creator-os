'use client';
// Canvas-painted textures for signs and screens (no font atlas, no worker, no eval: the CSP holds). After
// business-world core/canvasText.ts. Painted once per text change and cached by key.
import * as THREE from 'three';

const cache = new Map<string, THREE.CanvasTexture>();
const FONT = `'Archivo Variable', 'Archivo', system-ui, sans-serif`;

function tex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const hit = cache.get(key);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  draw(g);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (cache.size > 200) cache.clear(); // ponytail: whole-cache reset; textures are tiny and repaint on demand
  cache.set(key, t);
  return t;
}

function round(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

/** Room sign: numbered disc, big title, live line under it ("17 scripts · 4 ideas"). */
export function signTexture(n: number, title: string, sub: string, accent: string): THREE.CanvasTexture {
  return tex(`sign|${n}|${title}|${sub}|${accent}`, 1024, 256, (g) => {
    // a white card with a soft shadow, an accent disc and graphite type (light theme)
    g.shadowColor = 'rgba(35,38,47,0.18)'; g.shadowBlur = 18; g.shadowOffsetY = 6;
    round(g, 14, 10, 996, 226, 34);
    g.fillStyle = '#ffffff'; g.fill();
    g.shadowColor = 'transparent';
    g.lineWidth = 5; g.strokeStyle = accent; g.stroke();
    const grad = g.createLinearGradient(50, 50, 210, 210);
    grad.addColorStop(0, accent); grad.addColorStop(1, '#23262f');
    g.beginPath(); g.arc(128, 123, 80, 0, Math.PI * 2); g.fillStyle = grad; g.fill();
    g.fillStyle = '#fff'; g.font = `800 108px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(n), 128, 131);
    g.textAlign = 'left'; g.fillStyle = '#23262f'; g.font = `800 88px ${FONT}`; g.fillText(title, 238, 100, 750);
    g.font = `600 42px ${FONT}`; g.fillStyle = '#6b6f7b'; g.fillText(sub, 242, 184, 740);
  });
}

/** A platform screen on the shipping dock: coloured frame, platform name, posts this week. */
export function platformTexture(name: string, n: number, color: string): THREE.CanvasTexture {
  return tex(`plat|${name}|${n}|${color}`, 256, 448, (g) => {
    round(g, 8, 8, 240, 432, 26);
    g.fillStyle = '#ffffff'; g.fill();
    g.save(); g.clip(); g.fillStyle = color; g.fillRect(0, 0, 256, 92); g.restore();
    g.fillStyle = '#fff'; g.font = `800 34px ${FONT}`; g.textAlign = 'center'; g.fillText(name, 128, 60);
    g.fillStyle = '#23262f'; g.font = `800 120px ${FONT}`; g.fillText(String(n), 128, 236);
    g.fillStyle = '#6b6f7b'; g.font = `600 30px ${FONT}`; g.fillText('posts · 7 days', 128, 292);
    for (let i = 0; i < 3; i++) { round(g, 40, 330 + i * 30, 176 - i * 40, 14, 7); g.fillStyle = 'rgba(35,38,47,0.08)'; g.fill(); }
  });
}

/** Wall calendar: this month, today lit, days with posts dotted. */
export function calendarTexture(now: Date, busy: Set<number>): THREE.CanvasTexture {
  const y = now.getFullYear(), m = now.getMonth(), today = now.getDate();
  return tex(`cal|${y}-${m}-${today}|${[...busy].join(',')}`, 1024, 768, (g) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1024, 768);
    g.fillStyle = '#23262f'; g.font = `800 64px ${FONT}`; g.fillText(now.toLocaleString('en', { month: 'long', year: 'numeric' }), 40, 86);
    const first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
    for (let d = 1; d <= days; d++) {
      const i = first + d - 1, cx = 40 + (i % 7) * 138, cy = 130 + Math.floor(i / 7) * 120;
      round(g, cx, cy, 126, 108, 12);
      g.fillStyle = d === today ? '#7c5cff' : '#f4f1ea'; g.fill();
      g.fillStyle = d === today ? '#ffffff' : '#23262f'; g.font = `700 30px ${FONT}`; g.fillText(String(d), cx + 12, cy + 38);
      if (busy.has(d)) { g.fillStyle = '#ff7a59'; g.fillRect(cx + 12, cy + 78, 100, 8); }
    }
  });
}
