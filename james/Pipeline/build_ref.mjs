#!/usr/bin/env node
/* Reference-faithful reel generator (v2). Built from measured reference frames:
   - speaker head ~25% of frame width, kept in the real room (hue-shifted plate) with the cut-out layered over its own plate
   - hero: ultra-condensed caps above the head, the head covers only the lower part
   - connectors: per-letter reveal along curved paths around the speaker, words accumulate until cleared
   Usage: node Pipeline/build_ref.mjs <v1..v5> <v|h> [limitSeconds] */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PROJ = path.join(ROOT, "Projects/epale-adblock");
const SHARED = path.join(PROJ, "shared/assets");
const SEG = JSON.parse(fs.readFileSync(path.join(PROJ, "src/segments.json"), "utf8"));
const METRICS = JSON.parse(fs.readFileSync(path.join(ROOT, "Assets/fonts/metrics.json"), "utf8"));
const BRAND = JSON.parse(fs.readFileSync(path.join(ROOT, "Assets/brand/brand.json"), "utf8"));
const SFXI = JSON.parse(fs.readFileSync(path.join(ROOT, "Assets/sfx/index.json"), "utf8")).items;
const MASTER_DB = +(process.env.MASTER_DB || -1.2);

const BODY = ["C1", "C2", "D", "E", "F1", "F2", "G", "H"];
const EDITS = {
  v1: { name: "print-poster", order: ["A", ...BODY, "H2", "I", "J", "K", "L", "M", "N"], tx: ["invertHalf", "bloom", "leak", "bloom"], grid: ["L"], info: [["A", "disable", "poster", "DISABLE", "all the ads"], ["K", "not", "shatter"], ["M", "Chrome", "slam", "CHROME"]] },
  v2: { name: "cobalt-noir", order: ["K", "A", ...BODY, "J", "L", "M", "N"], tx: ["leak", "bloom", "invertHalf", "leak"], info: [["K", "not", "shatter"], ["A", "applications", "tiles", "EVERY APP"], ["L", "Every", "slam", "EVERY GAME"], ["M", "disabled", "tags"]] },
  v3: { name: "glitch-signal", order: ["L", "A", ...BODY, "J", "K", "M", "N"], tx: ["slices", "invertHalf", "slices", "bloom"], grid: ["K"], info: [["L", "ad-free.", "dots", "Games", "Apps"], ["A", "disable", "slam", "DISABLE"], ["M", "Chrome", "dots", "Chrome", "Browser"]] },
  v4: { name: "editorial-collage", order: ["M", "A", ...BODY, "J", "K", "L", "N"], tx: ["torn", "invertHalf", "torn", "bloom"], info: [["M", "Chrome", "plates", "EVERY", "AD", "DISABLED"], ["A", "disable", "poster", "DISABLE", "all the ads"], ["K", "ad", "tiles", "NO ADS"], ["L", "Every", "slam", "EVERY GAME"]] },
  v5: { name: "kinetic-slam", order: ["K2", "A", ...BODY, "J", "L", "M", "N"], tx: ["bloom", "slices", "torn", "invertHalf"], info: [["K2", "ad", "slam", "NO ADS"], ["A", "applications", "tags"], ["L", "Every", "tiles", "EVERY GAME"], ["M", "browser,", "shatter"]] },
};
const HEROES = { K: { ad: "NO ADS" }, K2: { ad: "NO ADS" }, A: { disable: "DISABLE", "ads": "ADS" }, L: { "ad-free.": "AD-FREE" }, M: { Chrome: "CHROME", disabled: "DISABLED" }, N: { "later.": "THANK ME LATER" } };
const CUTS = [];
const TUT = { C1: "top", C2: "top", D: "bottom", E: "top", F1: "top", F2: "top", G: "bottom", H: "bottom", H2: "bottom", I: "bottom", J: "top" };
const WHOOSH = ["Fast swish.wav", "Sharp swoosh.wav", "Short whip.wav", "High fast swoosh.wav", "Cinematic Whoosh 04.wav"];
const GLITCH = ["T1.wav", "T2.wav", "T3.wav", "T4.wav", "T5.wav"];
const SFXF = { sub: "Cinematic Sub Drop - 03.wav", impact: "Epic Cinematic Trailer Impact - 01.wav", tap: "Click_04.wav", type: "typing_keyboard.mp3" };
const TARGET = { whoosh: -21, glitch: -22, sub: -22, impact: -24, hit: -21, tap: -28, type: -34 };

const HK = "gl";
const title = (t) => t.toLowerCase().replace(/(^|[\s-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
const round = (n, p = 2) => +n.toFixed(p);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const findSfx = (n) => SFXI.find((x) => x.rel.endsWith("/" + n));
const adv = (c, key, fs) => (METRICS[key].w[c] ?? 0.6) * fs;
const textW = (t, key, fs) => [...t].reduce((a, c) => a + adv(c, key, fs), 0);

function layout(fmt) {
  if (fmt === "v") return { V: true, W: 1080, H: 1920, cx: 540, cy: 900, headW: 269, cut: { s: 0.59, left: -97, top: 673 }, plate: "plate_v.mp4", box: { x0: 110, x1: 970, y0: 380, y1: 1255 }, heroBase: 842, heroTop: 300, heroMaxW: 825, baseFs: 104,
    paths: { over: ellipse(540, 900, 345, 340, 208, 332), smile: quad(195, 1105, 540, 1185, 885, 1105), right: quad(210, 1180, 800, 1170, 905, 880), left: cubic(235, 1185, 205, 1000, 255, 700, 515, 585) }, tight: 1.18,
    halves: { top: { win: { x: 0, y: 0, w: 1080, h: 960 }, tx: 540, ty: 470, paths: { over: ellipse(540, 470, 330, 225, 212, 328), smile: quad(190, 800, 540, 880, 890, 800), left: cubic(215, 820, 200, 640, 245, 430, 480, 312), right: quad(250, 860, 800, 850, 900, 560) } }, bottom: { win: { x: 0, y: 960, w: 1080, h: 960 }, tx: 540, ty: 1400, paths: { over: ellipse(540, 1400, 345, 330, 218, 322), smile: quad(190, 1085, 540, 1040, 890, 1085), left: cubic(182, 1240, 158, 1150, 200, 1065, 350, 1038), right: quad(745, 1045, 860, 1065, 900, 1235) } } } };
  return { V: false, W: 1920, H: 1080, cx: 960, cy: 510, headW: 374, cut: { s: 0.82, left: 74, top: 194 }, plate: "plate_h.mp4", box: { x0: 150, x1: 1770, y0: 90, y1: 1010 }, heroBase: 520, heroTop: 110, heroMaxW: 1200, baseFs: 82,
    paths: { over: ellipse(960, 510, 470, 340, 205, 335), smile: quad(520, 860, 960, 930, 1400, 860), right: quad(1180, 925, 1560, 915, 1640, 600), left: cubic(280, 950, 240, 700, 320, 400, 620, 260) }, tight: 1.2, halves: { bottom: hHalf(0, 480), top: hHalf(960, 1440) } };
}
function hHalf(x, tx) { const ty = 560; return { win: { x, y: 0, w: 960, h: 1080 }, tx, ty, paths: { over: ellipse(tx, ty, 330, 290, 214, 326), smile: quad(tx - 300, 880, tx, 935, tx + 300, 880), left: cubic(tx - 330, 900, tx - 385, 640, tx - 305, 380, tx - 50, 300), right: quad(tx - 175, 920, tx + 300, 905, tx + 345, 620) } }; }
function sample(fn, n = 240) { const pts = []; for (let i = 0; i <= n; i++) pts.push(fn(i / n)); let L = 0; const out = [{ ...pts[0], s: 0 }]; for (let i = 1; i < pts.length; i++) { L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); out.push({ ...pts[i], s: L }); } return { pts: out, L }; }
function ellipse(cx, cy, rx, ry, a0, a1) { return sample((t) => { const a = ((a0 + (a1 - a0) * t) * Math.PI) / 180; return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) }; }); }
function quad(x0, y0, x1, y1, x2, y2) { return sample((t) => ({ x: (1 - t) ** 2 * x0 + 2 * (1 - t) * t * x1 + t * t * x2, y: (1 - t) ** 2 * y0 + 2 * (1 - t) * t * y1 + t * t * y2 })); }
function cubic(x0, y0, x1, y1, x2, y2, x3, y3) { return sample((t) => { const u = 1 - t; return { x: u ** 3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * x3, y: u ** 3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y3 }; }); }
function pointAt(p, s) { const a = p.pts; let i = a.findIndex((q) => q.s >= s); if (i < 1) i = 1; const b = a[i], c = a[i - 1]; const f = (s - c.s) / Math.max(1e-6, b.s - c.s); return { x: c.x + (b.x - c.x) * f, y: c.y + (b.y - c.y) * f, r: (Math.atan2(b.y - c.y, b.x - c.x) * 180) / Math.PI }; }

const ICON = { phone: `<path pathLength="1" class="draw" d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>`, mail: `<rect pathLength="1" class="draw" x="2" y="4" width="20" height="16" rx="2.5"/><path pathLength="1" class="draw" d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>` };
const badge = (id, k, z) => `<svg class="badge" width="${z}" height="${z}" viewBox="0 0 48 48"><defs><linearGradient id="g-${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f6bff"/><stop offset="1" stop-color="#5CE1FF"/></linearGradient></defs><circle cx="24" cy="24" r="23" fill="url(#g-${id})"/><circle cx="24" cy="24" r="22.2" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.4"/><g transform="translate(12 12)" fill="rgba(255,255,255,.22)" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</g></svg>`;
const SCREENS = { settings: ["Settings", ["Connections", "Sounds and vibration", "Notifications", "Display", "Battery", "Apps"]], connections: ["Connections", ["Wi-Fi", "Bluetooth", "NFC and payments", "Airplane mode", "Mobile networks", "More connection settings"]], more: ["More connection settings", ["Nearby device scanning", "Printing", "VPN", "Private DNS", "Ethernet"]] };
function phoneBody(key, hl, u, typed = "") {
  const row = (t, on) => `<div class="prow${on ? " on" : ""}" style="padding:${18 * u}px ${24 * u}px;font-size:${28 * u}px">${esc(t)}</div>`;
  if (SCREENS[key]) return `<div class="ptitle" style="font-size:${38 * u}px;padding:${26 * u}px ${24 * u}px ${12 * u}px">${esc(SCREENS[key][0])}</div>` + SCREENS[key][1].map((r) => row(r, r === hl)).join("");
  const priv = key !== "dns" || hl === "Private DNS provider hostname" || hl === "Save";
  const radio = (t, on, sub) => `<div class="prow${t === hl ? " on" : ""}" style="padding:${16 * u}px ${24 * u}px;font-size:${27 * u}px;display:flex;align-items:center;gap:${16 * u}px"><span class="rad${on ? " sel" : ""}" style="width:${30 * u}px;height:${30 * u}px"></span><span>${esc(t)}${sub ? `<br><small style="font-size:${Math.max(28, 22 * u)}px;opacity:.7">${esc(sub)}</small>` : ""}</span></div>`;
  return `<div class="ptitle" style="font-size:${38 * u}px;padding:${26 * u}px ${24 * u}px ${12 * u}px">Private DNS</div>` + radio("Off", false) + radio("Automatic", !priv, "Recommended") + radio("Private DNS provider hostname", priv) + `<div class="pinput" style="margin:${10 * u}px ${24 * u}px;padding:${16 * u}px ${18 * u}px;font-size:${28 * u}px;min-height:${64 * u}px">${typed ? esc(typed) : '<span style="opacity:.45">Hostname</span>'}</div><div class="pbtns" style="padding:${14 * u}px ${24 * u}px;font-size:${28 * u}px"><span>Cancel</span><span class="psave${hl === "Save" ? " on" : ""}" style="padding:${8 * u}px ${28 * u}px">Save</span></div>`;
}

const plainBadge = (k, z) => `<svg class="badge" width="${z}" height="${z}" viewBox="0 0 48 48"><circle cx="24" cy="24" r="22.5" fill="#0a0d16" stroke="#e8ecf2" stroke-width="1.6"/><g transform="translate(12 12)" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</g></svg>`;
function build(editKey, fmt, limit) {
  const L = layout(fmt), E = EDITS[editKey], R = ((seed) => { let s = seed; return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; })(editKey.charCodeAt(1) * 89 + (fmt === "v" ? 3 : 7));
  let t = 0; const segs = [];
  for (const id of E.order) { if (limit && t >= limit) break; const s = SEG[id], d = round(s.out - s.in, 3); const o = { id, in: s.in, out: s.out, d, t0: round(t, 3) }; o.words = s.w.split(" ").map((x) => { const [text, tt] = x.split("@"); return { text, t: round(o.t0 + (+tt - s.in), 3) }; }); segs.push(o); t += d; }
  const speechEnd = round(t, 3), T_END = 2.6, DUR = round(speechEnd + T_END, 3);
  const at = (sid, w) => { const s = segs.find((x) => x.id === sid); const wd = s && s.words.find((x) => x.text === w); return wd ? wd.t : null; };
  const html = [], tw = [], aud = []; let uid = 0; const nid = (p) => `${p}${++uid}`; const used = new Set();
  const sfx = (kind, file, tt, d, o = {}) => { const rec = findSfx(file) || findSfx(SFXF[kind]); if (!rec) return; used.add(rec.id + "|" + rec.rel); const vol = Math.min(3.9, 10 ** ((TARGET[kind] - (rec.max_db ?? 0)) / 20)); const st = Math.max(0, tt); aud.push(`<audio id="${nid("sx")}" src="assets/sfx/${rec.id}${path.extname(rec.rel).toLowerCase()}" data-start="${round(st, 3)}" data-duration="${round(Math.min(d, rec.dur, DUR - st - 0.01), 3)}" data-volume="${round(vol, 4)}"${o.fade ? ` data-fade-out="${o.fade}"` : ""}></audio>`); };

  /* WORLD ROTATION: real room is the default; grid worlds are the "other cinematic backgrounds" */
  const worldCycle = ["real", "real", "grid", "real", "real", "grid2", "real", "real", "grid", "real"];
  segs.forEach((s, i) => { s.side = TUT[s.id] || null; s.world = s.side ? "real" : (E.grid || []).includes(s.id) ? "grid" : "real"; });

  /* layers: plate (z10) -> hero (z20) -> cut-out (z30) -> desk (z35) -> text */
  const cs = L.cut, cw = round(1920 * cs.s), ch = round(1080 * cs.s);
  const pv = [], cv = [];
  const winV = { top: [], bottom: [] };
  const vPlate = (s, i, id) => `<video id="${id}${i}" class="clip" src="assets/${L.plate}" muted playsinline data-start="${s.t0}" data-duration="${s.d}" data-media-start="${s.in}" data-track-index="2" data-layout-allow-occlusion style="position:absolute;left:0;top:0;width:${L.W}px;height:${L.H}px"></video>`;
  const vCut = (s, i, id) => `<video id="${id}${i}" class="clip" src="assets/cutout.webm" muted playsinline data-start="${s.t0}" data-duration="${s.d}" data-media-start="${s.in}" data-track-index="3" data-layout-allow-occlusion data-color-grading='{"adjust":{"exposure":-0.16,"contrast":0.18,"highlights":-0.5,"temperature":-0.12,"vibrance":0.06},"wheels":{"shadows":{"hue":222,"amount":0.12,"level":0}}}' style="position:absolute;left:${cs.left}px;top:${cs.top}px;width:${cw}px;height:${ch}px;object-fit:fill"></video>`;
  segs.forEach((s, i) => {
    if (s.side) { const spkSide = s.side === "top" ? "bottom" : "top"; winV[spkSide].push(vPlate(s, i, "wp") + vCut(s, i, "wc")); return; }
    if (s.world === "real") pv.push(vPlate(s, i, "pl"));
    else html.push(`<div id="w${i}" class="scene ${s.world} clip" data-start="${s.t0}" data-duration="${s.d}" data-track-index="1" style="z-index:9"><div class="ledwall"></div><div class="lightsweep"></div></div>`);
    cv.push(vCut(s, i, "ct"));
  });
  for (const side of ["top", "bottom"]) { const h = L.halves[side], wn = h.win; if (winV[side].length) html.push(`<div class="win" style="left:${wn.x}px;top:${wn.y}px;width:${wn.w}px;height:${wn.h}px;z-index:38" data-layout-allow-occlusion><div style="position:absolute;left:0;top:0;width:${L.W}px;height:${L.H}px;transform:translate(${h.tx - wn.x - L.cx}px,${h.ty - wn.y - L.cy}px)${L.V ? "" : " scale(.85)"};transform-origin:${L.cx}px ${L.H}px">${winV[side].join("")}</div></div>`); }
  html.push(`<div id="plateW" class="layer" style="z-index:10">${pv.join("")}</div><div class="roomgrade" data-layout-ignore style="z-index:12"></div><div id="cutW" class="layer" style="z-index:30" data-layout-allow-occlusion>${cv.join("")}</div>`);
  if (L.V) { html.push(`<div class="deskline" data-layout-ignore style="top:${L.cut.top + 637 - 2}px;z-index:36"></div><div class="floorfade" data-layout-ignore style="top:${L.cut.top + 637}px;height:${L.H - L.cut.top - 637}px;z-index:34"></div>`); }
  else html.push(`<div class="deskH" data-layout-ignore style="z-index:35"></div>`);

  html.push(`<div id="filmo" class="decor" data-layout-ignore style="z-index:110"></div><div class="lightsweep room" id="roomlight" data-layout-ignore style="z-index:13"></div>`); tw.push(`tl.fromTo("#filmo",{backgroundPosition:"0px 0px"},{backgroundPosition:"120px 980px",duration:${DUR},ease:"steps(${Math.round(DUR * 12)})"},0);tl.fromTo("#roomlight",{xPercent:-60},{xPercent:60,duration:${DUR},ease:"none"},0);`);

  /* framing: wide/tight jump cuts on phrase changes (plate and cut-out move together) */
  const setFrame = (tt, k) => { const o = `${L.cx}px ${L.V ? L.cut.top + 637 : L.H}px`; tw.push(`tl.set(["#plateW","#cutW"],{scale:${k},transformOrigin:"${o}"},${round(tt, 3)});`); };

  /* phone cutaway windows hide the speaker and text-behind */
  const covers = []; CUTS.forEach(([sid, w, , , d0]) => { const a = at(sid, w); if (a != null) covers.push([a, a + d0]); });
  const covered = (a, b) => covers.some(([x, y]) => a < y && b > x);

  const INFO = (E.info || []).map(([sid, w, kind, ...args]) => { const a = at(sid, w); const sg = segs.find((x) => x.id === sid); if (a == null || !sg || sg.side) return null; const want = { poster: 1.7, tiles: 1.4, slam: 1.05, plates: 1.7, shatter: 1.1, tags: 1.6, dots: 1.7 }[kind]; const d = Math.min(want, sg.t0 + sg.d - a); return d >= 0.55 ? { t: a, d, kind, args } : null; }).filter(Boolean);
  INFO.filter((x) => ["poster", "tiles", "slam", "plates"].includes(x.kind)).forEach((x) => covers.push([x.t, x.t + x.d]));

  /* captions: per-letter reveal along curved paths around the speaker */
  const pathOrder = ["over", "smile", "right", "left"]; let pi = 0, heroN = 0, heroUntil = 0;
  segs.forEach((s) => {
    const gs = []; let cur = [];
    s.words.forEach((w, i) => { cur.push(w); const nx = s.words[i + 1]; const end = /[.,]$/.test(w.text) || !nx || nx.t - w.t > 0.45; if ((end && cur.length >= 2) || cur.length >= 4 || !nx) { gs.push(cur); cur = []; } });
    gs.forEach((g, gi) => {
      const nextG = gs[gi + 1]; const start = round(Math.max(s.t0 + 0.02, g[0].t - 0.05), 3);
      let end = round(Math.min(s.t0 + s.d, nextG ? nextG[0].t - 0.05 : g[g.length - 1].t + 0.65), 3); if (end - start < 0.25) return;
      /* full-screen cards carry the words themselves, so arc captions stand aside (Bible) */
      if (covers.some(([a, b]) => start >= a - 0.05 && start < b)) return; { const c = covers.find(([a]) => a > start && a < end); if (c) end = round(c[0] - 0.02, 3); if (end - start < 0.25) return; }
      /* framing flips with each group */
      const heroMap = HEROES[s.id] || {}; const heroWord = g.find((w) => heroMap[w.text] && !covered(w.t - 0.05, w.t + 1.4));
      if (!s.side) setFrame(start, heroWord || s.world !== "real" || gi % 2 === 0 ? 1 : L.tight);
      let lettersHtml = ""; const reveal = [];
      const inCover = covered(start, end); const splitTop = s.side === "bottom"; const order = splitTop ? ["left", "smile", "right"] : pathOrder; const pName = inCover || heroWord || start < heroUntil ? "smile" : order[pi++ % order.length]; if (heroWord) heroUntil = heroWord.t + 1.5; const pathsSet = s.side ? L.halves[s.side === "top" ? "bottom" : "top"].paths : L.paths; const P = pathsSet[pName];
      /* words to lay on the path: hero word and its lead-in (script) are removed from the arc */
      const heroIdx = heroWord ? g.indexOf(heroWord) : -1; const scriptWords = heroIdx > 0 ? g.slice(Math.max(0, heroIdx - 2), heroIdx) : [];
      const arc = g.filter((w) => w !== heroWord && !scriptWords.includes(w));
      if (arc.length) {
        const EMPH = /^(ads?|disable|Settings|Connections|scroll|More|Private|DNS|hostname|Save|ad-free|Chrome|disabled|phone|game|AdGuard|dns\.adguard\.com)\.?,?$/i;
        const words = arc.map((w) => ({ ...w, txt: w.text.replace(/,$/, ""), em: EMPH.test(w.text) }));
        const SP = 0.3; let fs0 = L.baseFs; const sizes = (b) => words.map((w) => b * (w.em ? 1.25 : 1)); const total = (b) => words.reduce((a, w, i) => a + textW(w.txt, "it", sizes(b)[i]) * 1.08 + (i ? SP * b : 0), 0);
        if (total(fs0) > P.L * 0.92) fs0 = fs0 * (P.L * 0.92) / total(fs0);
        let s0 = (P.L - total(fs0)) / 2, cursor = s0;
        words.forEach((w, wi) => { const fs = sizes(fs0)[wi]; let k = 0; const start2 = Math.max(start, w.t - 0.05); [...w.txt].forEach((c, ci) => { const a = adv(c, "it", fs) * 1.08 - 0.02 * fs; const q = pointAt(P, cursor + a / 2); lettersHtml += `<span class="pl${w.em ? " em" : ""}" style="left:${round(q.x)}px;top:${round(q.y)}px;font-size:${round(fs)}px;transform:translate(-50%,-50%) rotate(${round(q.r)}deg)"><span class="l">${esc(c)}</span></span>`; reveal.push(round(start2 + ci / 30, 3)); cursor += a; k++; }); cursor += SP * fs0; });
      }
      const id = nid("c");
      html.push(`<div id="${id}" class="capg clip" data-start="${start}" data-duration="${round(end - start, 3)}" data-track-index="5" data-gate="${s.side ? (s.side === "top" ? "boxB" : "boxT") : "box"}" style="z-index:120">${lettersHtml}</div>`);
      if (reveal.length) tw.push(`lIn("#${id} .l",${JSON.stringify(reveal)});lOut("#${id} .l",${round(end - 0.15, 3)});`);

      if (heroWord) {
        const raw = heroMap[heroWord.text], txt = title(raw), tt = round(heroWord.t - 0.04, 3), holdEnd = Math.min(s.t0 + s.d, tt + 1.5), dur = round(Math.max(0.7, holdEnd - tt), 3), hid = nid("h");
        const fkey = (heroN++ % 3 === 2) ? "el" : "gl", ffam = fkey === "el" ? "Elsie Swash Caps" : "Gloock"; const em = textW(txt, fkey, 1) - 0.02 * (txt.length - 1); const SY = 1.4; const popNow = ["pop", "ghost", "bloom"][heroN % 3] === "pop"; const fsW = (L.heroMaxW / em) * 0.95 * (popNow ? 0.86 : 1); const maxH = (L.heroBase - L.heroTop) / (METRICS[fkey].cap * SY); const hfs = round(Math.min(fsW, maxH));
        const w = round(em * hfs), left = round(L.cx - w / 2); const texName = ["cobalt_print", "knit_cobalt", "cobalt_print"][heroN % 3]; const letters = (cls) => [...txt].map((c, k) => (c === " " ? `<span class="sp"> </span>` : `<span class="hl ${cls}"${cls === "tx" ? ` style="background-image:url(assets/tex/${texName}.jpg);background-position:${round(R() * 800)}px ${round(R() * 800)}px"` : ""}>${esc(c)}</span>`)).join("");
        const recipe = ["pop", "ghost", "bloom"][heroN % 3];
        const pos = `left:${left - 80}px;width:${w + 160}px;top:${round(L.heroBase - hfs)}px;height:${hfs}px;font-size:${hfs}px;line-height:1;font-family:'${ffam}',serif;`;
        html.push(`<div id="${hid}" class="heroW clip" data-start="${tt}" data-duration="${dur}" data-track-index="4" data-gate="herox" data-layout-allow-occlusion data-layout-allow-overlap style="z-index:20;${pos}"><div class="hgrp"><div class="hst"><div class="hoff" data-gate="crop">${letters("of")}</div><div class="hg" data-gate="crop">${esc(txt)}</div><div class="hv">${letters("tx")}</div></div></div></div><div id="${hid}l" class="heroW clip" data-start="${tt}" data-duration="${dur}" data-track-index="4" data-gate="crop" data-layout-ignore style="z-index:39;${pos}"><div class="hgrp"><div class="hst"><div class="hline">${letters("ln")}</div></div></div></div>`);
        tw.push(`heroIn("#${hid}",${tt},"${recipe}");heroIn("#${hid}l",${tt},"${recipe}");`);
        if (scriptWords.length) { const sid2 = nid("sc"); const sfs = L.V ? 70 : 58; const sx = Math.max(L.box.x0 + 8, left + 8), sy = Math.max(L.heroTop + 10, L.heroBase - METRICS[fkey].cap * hfs * SY - sfs * 0.3); const stxt = scriptWords.map((w2) => w2.text.replace(/,$/, "")).join(" "); const s0 = round(Math.max(start, scriptWords[0].t - 0.05), 3); html.push(`<div id="${sid2}" class="script clip" data-start="${s0}" data-duration="${round(Math.min(s.t0 + s.d, tt + dur) - s0, 3)}" data-track-index="6" data-gate="box" style="z-index:40;left:${round(sx)}px;top:${round(sy)}px;font-size:${sfs}px"><span class="w">${esc(stxt)}</span></div>`); tw.push(`softW("#${sid2} .w",${s0});`); }
        sfx("hit", ["Solid hit one.wav", "Hit.wav", "Solid hit two.wav"][uid % 3], tt, 0.7, { fade: 0.3 });
      }
    });
  });

  /* phone cutaways (kept short, dressed as a floating card like the reference cards) */
  CUTS.forEach(([sid, w, scr, hl, d0]) => { const a = at(sid, w); if (a == null) return; const s = segs.find((x) => x.id === sid); const d = Math.min(d0, s.t0 + s.d - a); if (d < 0.55) return; const id = nid("p"); const Pw = L.V ? 640 : 560, Ph = L.V ? 640 : 700, Px = (L.W - Pw) / 2, Py = L.V ? 440 : 130, u = Math.min(Pw / 560, Ph / 548);
    const typed = scr === "dns-typed" ? "dns.adguard.com" : "", key = scr === "dns-typed" ? "dns" : scr;
    html.push(`<div id="${id}" class="scene gridc clip" data-start="${round(a, 3)}" data-duration="${round(d, 3)}" data-track-index="7" style="z-index:60"><div class="horizon"></div><div class="floorgrid"></div><div class="phone" data-gate="phone" style="left:${Px}px;top:${Py}px;width:${Pw}px;height:${Ph}px;border-radius:${28 * u}px">${phoneBody(key, scr === "dns-typed" ? "Save" : hl, u, typed)}</div><div class="tapr" style="left:${Px + Pw / 2}px;top:${Py + Ph * 0.55}px"></div></div>`);
    tw.push(`pIn("#${id} .phone","#${id} .tapr",${round(a, 3)},${round(d, 3)});`); sfx("tap", SFXF.tap, a + 0.34, 0.4); });

  /* Bible infographic families */
  INFO.forEach((x, n) => { const id = nid("if"), t0 = round(x.t, 3), D = round(x.d, 3), W = L.W, H = L.H, V = L.V, CX = L.cx;
    const fitLg = (txt, maxW, maxFs) => Math.min(maxW / textW(txt, HK, 1), maxFs) * 0.97;
    const film = `<div class="filmb l" data-gate="crop"><span>EPALE 400&nbsp;&nbsp;&#9656; 24A&nbsp;&nbsp;&nbsp;EPALE 400&nbsp;&nbsp;&#9656; 25</span></div><div class="filmb r" data-gate="crop"><span>EPALE 400&nbsp;&nbsp;&#9656; 24A&nbsp;&nbsp;&nbsp;EPALE 400&nbsp;&nbsp;&#9656; 25</span></div>`;
    const big = (txt, y, fs, cls = "") => `<div class="cardw ci ${cls}" data-gate="media" style="top:${round(y)}px;left:${round(CX - 700)}px;width:1400px;font-size:${round(fs)}px">${esc(txt)}</div>`;
    if (x.kind === "poster") { const [hero, sub] = x.args; const bw = V ? 820 : 840, top = V ? 285 : 130, hf = fitLg(title(hero), bw, V ? 300 : 210), hH = hf * METRICS.gl.cap * 1.1, py = top + hH + 22, ph = V ? 560 : 320, sf = Math.min(bw / textW(sub, "bold", 1) * 0.9, V ? 92 : 68); html.push(`<div id="${id}" class="scene clip card" data-start="${t0}" data-duration="${D}" data-track-index="8" style="z-index:70;background:url(assets/tex/plaster_dark.jpg) center/cover"><div class="scan8"></div><div class="grainl"></div>${film}${big(title(hero), top, hf)}<img class="ci" src="assets/halftone.png" alt="" data-layout-ignore style="position:absolute;left:${round(CX - bw / 2)}px;top:${round(py)}px;width:${bw}px;height:${ph}px;object-fit:cover;object-position:50% 22%"/><div class="sub ci" data-gate="media" style="top:${round(py + ph + 14)}px;left:${round(CX - bw / 2)}px;width:${bw}px;font-size:${round(sf)}px">${esc(sub)}</div></div>`); tw.push(`cardIn("#${id}",${t0});`); sfx("hit", "Solid hit one.wav", t0, 0.7, { fade: 0.3 }); }
    else if (x.kind === "slam") { const [txt] = x.args; const bw = V ? 860 : 1500; const fs0 = fitLg(title(txt), bw, V ? 360 : 330); html.push(`<div id="${id}" class="scene clip card" data-start="${t0}" data-duration="${D}" data-track-index="8" style="z-index:70;background:url(assets/tex/knit_cobalt.jpg) center/700px"><div class="scan8"></div><div class="grainl"></div>${big(title(txt), H * 0.5 - fs0 * 0.55, fs0)}</div><div id="${id}i" class="fx clip" data-start="${round(t0 + D * 0.55, 3)}" data-duration="0.12" style="z-index:91;background:#fff;mix-blend-mode:difference"></div>`); tw.push(`cardIn("#${id}",${t0});`); sfx("hit", "Hit.wav", t0, 0.7, { fade: 0.3 }); sfx("glitch", GLITCH[n % GLITCH.length], t0 + D * 0.55, 0.5, { fade: 0.2 }); }
    else if (x.kind === "tiles") { const [txt] = x.args; let tiles = ""; for (let i = 0; i < 42; i++) { const c = i % 3 === 0 ? "t1" : i % 3 === 1 ? "t2" : "t3"; tiles += `<i class="tile ${c}"><b>AD</b></i>`; } const usable = V ? 1200 : 880, fs0 = Math.min(usable / textW(txt, HK, 1) * 0.92, V ? 420 : 360); html.push(`<div id="${id}" class="scene clip card" data-start="${t0}" data-duration="${D}" data-track-index="8" style="z-index:70;background:#060a1c"><div class="tilewall" data-gate="crop">${tiles}</div><div class="grainl"></div><div class="rotw ci" data-gate="media" style="left:${round(CX - 800)}px;top:${round(H / 2 - 110)}px;width:1600px;height:220px;line-height:220px;font-size:${round(fs0)}px">${esc(txt)}</div></div>`); tw.push(`cardIn("#${id}",${t0});tl.fromTo("#${id} .tilewall",{rotation:-16,scale:1.15},{rotation:-9,scale:1.05,duration:${D},ease:"none"},${t0});`); sfx("whoosh", WHOOSH[n % WHOOSH.length], t0 - 0.1, 0.7, { fade: 0.2 }); sfx("hit", "Solid hit two.wav", t0 + 0.1, 0.7, { fade: 0.3 }); }
    else if (x.kind === "plates") { const words = x.args, gap = 22; const horiz = !V; const pw = horiz ? 520 : 820, ph = horiz ? 720 : 280, totalY = horiz ? ph : words.length * ph + (words.length - 1) * gap, startY = (H - totalY) / 2 + (V ? 60 : 0), startX = horiz ? (W - (3 * pw + 2 * gap)) / 2 : CX - pw / 2; let pl = ""; words.forEach((w2, i) => { const fs0 = Math.min((pw - 70) / textW(w2, HK, 1), V ? 270 : 500) * 0.96; pl += `<div class="plate ci" data-gate="media" style="left:${round(horiz ? startX + i * (pw + gap) : startX)}px;top:${round(horiz ? startY : startY + i * (ph + gap))}px;width:${pw}px;height:${ph}px;font-size:${round(fs0)}px;line-height:${ph}px"><span>${esc(w2)}</span></div>`; }); html.push(`<div id="${id}" class="scene clip card" data-start="${t0}" data-duration="${D}" data-track-index="8" style="z-index:70;background:#08090d"><div class="grainl"></div>${film}${pl}</div>`); tw.push(`cardIn("#${id}",${t0});`); sfx("hit", "Solid hit two.wav", t0, 0.7, { fade: 0.3 }); }
    else if (x.kind === "shatter") { let sh = ""; const cols = ["#E8EEF8", "#1F5BFF", "#0a1a55", "#cfd9ee", "#ffffff"]; for (let i = 0; i < 34; i++) { const a = R() * Math.PI * 2, d0 = 60 + R() * (V ? 170 : 240), d1 = (V ? 460 : 620) + R() * 340; const sz = 50 + R() * 130; const p1 = round(R() * 40), p2 = round(60 + R() * 40); sh += `<i class="shard" data-a="${round(a, 3)}" data-d0="${round(d0)}" data-d1="${round(d1)}" style="left:${round(CX + Math.cos(a) * d0 - sz / 2)}px;top:${round(L.cy - 140 + Math.sin(a) * d0 * 0.7 - sz / 2)}px;width:${round(sz)}px;height:${round(sz)}px;background:${cols[i % cols.length]};clip-path:polygon(${p1}% 0,100% ${p2}%,${100 - p1}% 100%,0 ${100 - p2}%)"></i>`; } html.push(`<div id="${id}" class="decor clip" data-layout-ignore data-start="${t0}" data-duration="${D}" data-track-index="8" style="z-index:25">${sh}</div>`); tw.push(`shatter("#${id}",${t0},${D});`); sfx("hit", "Hit.wav", t0, 0.7, { fade: 0.3 }); sfx("whoosh", WHOOSH[n % WHOOSH.length], t0 + 0.05, 0.7, { fade: 0.3 }); }
    else if (x.kind === "tags") { let tg = ""; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + R() * 0.3, rr = (V ? 340 : 470) + R() * 90, x0 = CX + Math.cos(a) * rr, y0 = L.cy - 100 + Math.sin(a) * rr * (V ? 0.95 : 0.62), rot = round(-22 + R() * 44); tg += `<i class="adtag" data-gate="crop" style="left:${round(x0 - 56)}px;top:${round(y0 - 32)}px;transform:rotate(${rot}deg)"><b class="d">AD</b></i>`; } html.push(`<div id="${id}" class="decor clip" data-start="${t0}" data-duration="${D}" data-track-index="8" style="z-index:25">${tg}</div>`); tw.push(`tagsIn("#${id}",${t0},${D});`); sfx("whoosh", WHOOSH[n % WHOOSH.length], t0, 0.6, { fade: 0.2 }); }
    else if (x.kind === "dots") { const [a0, a1] = x.args; const sw = V ? 760 : 760, sh2 = V ? 700 : 620, y0 = V ? 430 : 130; html.push(`<div id="${id}" class="decor clip" data-layout-ignore data-start="${t0}" data-duration="${D}" data-track-index="8" style="z-index:15"><div class="shield" style="left:${round(CX - sw / 2)}px;top:${y0}px;width:${sw}px;height:${sh2}px"></div></div><div id="${id}c" class="decor clip" data-start="${t0}" data-duration="${D}" data-track-index="8" style="z-index:125"><span class="chip2 cj" data-gate="media" style="left:${round(CX - (V ? 425 : 520))}px;top:${V ? 1000 : 660}px">${esc(a0)}</span><span class="chip2 cj" data-gate="media" style="left:${round(CX + (V ? 200 : 280))}px;top:${V ? 1000 : 660}px">${esc(a1)}</span></div>`); tw.push(`tl.fromTo("#${id} .shield",{opacity:0,scale:.92},{opacity:1,scale:1,duration:.4,ease:"expo.out"},${t0});tl.to("#${id} .shield",{opacity:0,duration:.16},${round(t0 + D - 0.16, 3)});tl.fromTo("#${id}c .cj",{opacity:0,y:18},{opacity:1,y:0,duration:.3,ease:"expo.out",stagger:.12},${round(t0 + 0.15, 3)});tl.to("#${id}c .cj",{opacity:0,duration:.14},${round(t0 + D - 0.14, 3)});`); sfx("glitch", GLITCH[n % GLITCH.length], t0, 0.6, { fade: 0.2 }); }
  });

  /* tutorial split panels: Bible family 9 (product on a dark print stage) + 14 (split panels) */
  { const B = [["C1", "Settings,", "settings", null, "SETTINGS", "Settings"], ["C1", "Connections,", "settings", "Connections", "CONNECTIONS", "Connections"], ["C2", "scroll", "connections", null, "SCROLL", "Scroll"], ["C2", "More", "connections", "More connection settings", "MORE", "More connection settings"], ["D", "look", "more", null, "PRIVATE", "Private DNS"], ["D", "Private", "more", "Private DNS", "PRIVATE DNS", "Private DNS"], ["E", "Once", "dns", null, "PRIVATE DNS", "Private DNS"], ["E", "provider", "dns", "Private DNS provider hostname", "HOSTNAME", "Hostname"], ["F1", "Automatic", "dns", "Automatic", "AUTOMATIC", "Automatic"], ["F2", "Private.", "dns", "Private DNS provider hostname", "PRIVATE", "Private"], ["G", "add", "dns", "input", "ADD THIS", "Add this"], ["H", "dns.adguard.com", "dns-type", "input", "ADGUARD", "dns.adguard.com"], ["J", "So", "dns-fill", "input", "ADGUARD", "dns.adguard.com"], ["J", "Save.", "dns-fill", "Save", "SAVE", "Save"]];
    const lastT = segs.filter((x) => x.side).reduce((a, x) => Math.max(a, x.t0 + x.d), 0);
    const live = B.map((b) => ({ b, t: at(b[0], b[1]) })).filter((x) => x.t != null); const firstSeg = segs.find((x) => x.side);
    if (firstSeg && live.length && live[0].t > firstSeg.t0) live[0].t = firstSeg.t0;
    live.forEach((e, ei) => { const a = e.t, b0 = live[ei + 1] ? live[ei + 1].t : lastT; segs.filter((x) => x.side).forEach((sg) => { const st = Math.max(a, sg.t0), en = Math.min(b0, sg.t0 + sg.d); if (en - st < 0.2) return; stage(e.b, ei, st, en, sg.side, ei === 0 || st === a); }); });
    function stage([, , key, hl, heroT, sticker], ei, st, en, side, fresh) {
      const SR = L.V ? { x: 0, y: side === "top" ? 0 : 960, w: 1080, h: 960 } : { x: side === "top" ? 960 : 0, y: 0, w: 960, h: 1080 }; const id = nid("st"), devLeft = ei % 2 === 0, DW = L.V ? 540 : 470, u = DW / 560, DH = L.V ? 1190 : 1010, dx = devLeft ? (L.V ? 56 : 48) : SR.w - (L.V ? 56 : 48) - DW;
      const scr = phoneNative(key, hl, u, key === "dns-fill" ? "dns.adguard.com" : ""); const actY = scr.activeY; const target = L.V ? (side === "top" ? 610 : 200) : 430; let dTop = actY == null ? (L.V ? (side === "top" ? 210 : 28) : 60) : target - actY; dTop = Math.min(L.V ? (side === "top" ? 240 : 40) : 60, Math.max(SR.h - DH + 40, dTop));
      const colX = devLeft ? dx + DW + 28 : 28, colW = SR.w - DW - 112; const usableH = L.V ? (side === "top" ? 690 : 720) : 880, colTop = L.V ? (side === "top" ? 245 : 18) : 100; const em = textW(heroT, HK, 1); const SY = 1.15; const hfs = Math.min(usableH / (em * 1.15) * 0.97, (colW - 24) / 1.22); const cx = colX + colW / 2, cy = colTop + usableH / 2;
      const heroCol = `<div class="rothero" data-gate="media" style="left:${round(cx - 450)}px;top:${round(cy - 70)}px;width:900px;height:140px;line-height:140px;font-size:${round(hfs)}px"><span class="w">${esc(heroT)}</span></div>`;
      let stick = "", curve = "";
      if (actY != null) { const sy = dTop + actY; const sw = Math.min(380, textW(sticker, "bold", 34) + 44); const sx = devLeft ? Math.min(SR.w - 40 - sw, dx + DW - 26) : Math.max(40, dx + 26 - sw); stick = `<div class="stick" data-gate="media" style="left:${round(sx)}px;top:${round(sy - 36)}px;max-width:${sw}px;font-size:${Math.min(34, 34 * (sw - 44) / Math.max(1, textW(sticker, "bold", 34)))}px"><span class="w">${esc(sticker)}</span></div>`; const x0 = devLeft ? sx + sw : sx, y0 = sy, x1 = cx, y1 = Math.max(30, Math.min(930, cy - 180)); curve = `<svg class="curve" width="${SR.w}" height="${SR.h}" style="left:0;top:0"><path class="hair" pathLength="1" d="M${round(x0)} ${round(y0)} C ${round((x0 + x1) / 2)} ${round(y0 + 90)}, ${round(x1 + (devLeft ? 40 : -40))} ${round(y1 + 170)}, ${round(x1)} ${round(y1)}"/></svg>`; }
      const typed = key === "dns-type"; const scrHtml = typed ? scr.html.replace("@@TYPE@@", [..."dns.adguard.com"].map((c) => `<span class="tc">${c}</span>`).join("") + '<span class="tcur"></span>') : scr.html;
      const key2 = key === "dns-type" ? "dns" : key.replace("-fill", "");
      const keyStyle = L.V ? `top:${side === "top" ? 958 : 0}px` : `left:${side === "top" ? 0 : 957}px`, keyCls = L.V ? "keyl" : "keyl v";
      html.push(`<div id="${id}" class="stage clip" data-start="${round(st, 3)}" data-duration="${round(en - st, 3)}" data-track-index="7" style="left:${SR.x}px;top:${SR.y}px;width:${SR.w}px;height:${SR.h}px;right:auto;z-index:58"><div class="grainl"></div><div class="filmb l" data-gate="crop"><span>EPALE 400&nbsp;&nbsp;&#9656; 24A&nbsp;&nbsp;&nbsp;&nbsp;EPALE 400&nbsp;&nbsp;&#9656; 25&nbsp;&nbsp;&nbsp;&nbsp;EPALE 400</span></div><div class="filmb r" data-gate="crop"><span>EPALE 400&nbsp;&nbsp;&#9656; 24A&nbsp;&nbsp;&nbsp;&nbsp;EPALE 400&nbsp;&nbsp;&#9656; 25&nbsp;&nbsp;&nbsp;&nbsp;EPALE 400</span></div>${heroCol}<div class="device" data-gate="crop" style="left:${dx}px;top:${round(dTop)}px;width:${DW}px;height:${DH}px"><div class="dscreen">${scrHtml}${actY != null ? `<div class="touch" style="left:${typed || key2 === "dns" ? 260 : 300}px;top:${round(actY)}px"></div>` : ""}</div></div>${curve}${stick}<div class="${keyCls}" style="${keyStyle}"></div></div>`);
      const dur = en - st; tw.push(`stageIn("#${id}",${round(st, 3)},${fresh ? 1 : 0},${round(dur, 3)});`);
      if (typed) { const seg = segs.find((x) => x.id === "H2"), span = seg ? Math.max(1.5, seg.t0 + seg.d - st - 0.3) : Math.max(0.8, dur - 0.35); tw.push(`typeLetters("#${id} .tc","#${id} .tcur",${round(st + 0.15, 3)},${round(span, 3)});`); sfx("type", SFXF.type, st + 0.15, Math.min(2.2, span), { fade: 0.3 }); }
      if (actY != null) sfx("tap", SFXF.tap, st + 0.24, 0.3);
    }
    function phoneNative(key, hl, u, typed) {
      const LUC = { wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01"/>', sound: '<path d="M11 5 6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 0 1 0 7.07"/>', bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>', batt: '<rect x="2" y="7" width="18" height="10" rx="2"/><path d="M22 11v2"/>', apps: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>' };
      const ICO = { Connections: ["wifi", "#3e91ff"], "Sounds and vibration": ["sound", "#b06be8"], Notifications: ["bell", "#f0a93a"], Display: ["sun", "#5fbf6a"], Battery: ["batt", "#40b8a8"], Apps: ["apps", "#ee6a5d"] };
      const status = `<div class="sbar" style="font-size:${26 * u}px;padding:${16 * u}px ${34 * u}px 0">12:45<span class="sr">5G&nbsp;&nbsp;86%</span></div>`;
      const title = (t) => `<div class="ntitle" style="font-size:${t.length > 16 ? 50 * u : 62 * u}px;padding:${58 * u}px ${36 * u}px ${44 * u}px">${esc(t)}</div>`;
      const TOP = (16 + 26 + 58 + 62 * 1.25 + 44) * u; const ROWH = 104 * u;
      if (SCREENS[key]) { const [ti, rows] = SCREENS[key]; const subs = { "Wi-Fi": "Connected", Bluetooth: "On", "Mobile networks": "5G" }; let act = null; const items = rows.map((r, i) => { if (r === hl) act = TOP + 10 * u + i * ROWH + ROWH / 2; const ic = key === "settings" && ICO[r] ? `<span class="nico" style="width:${54 * u}px;height:${54 * u}px;background:${ICO[r][1]}"><svg viewBox="0 0 24 24" width="${30 * u}" height="${30 * u}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${LUC[ICO[r][0]]}</svg></span>` : ""; return `<div class="nrow${r === hl ? " press" : ""}" style="height:${ROWH}px;padding:0 ${30 * u}px;gap:${22 * u}px;font-size:${33 * u}px">${ic}<span class="nt"><span>${esc(r)}</span>${subs[r] ? `<small style="font-size:${24 * u}px">${subs[r]}</small>` : ""}</span></div>`; }).join(""); return { html: status + title(ti) + `<div class="ngroup" style="margin:0 ${18 * u}px;border-radius:${34 * u}px">${items}</div>`, activeY: act }; }
      const priv = key !== "dns" || hl === "Private DNS provider hostname" || hl === "Save" || hl === "input"; const sheetTop = 430 * u, rowH = 92 * u; const rowsY = { Off: sheetTop + 118 * u + rowH * 0.5, Automatic: sheetTop + 118 * u + rowH * 1.5, "Private DNS provider hostname": sheetTop + 118 * u + rowH * 2.5, input: sheetTop + 118 * u + rowH * 3 + 60 * u, Save: sheetTop + 118 * u + rowH * 3 + 158 * u };
      const radio = (t, on) => `<div class="nrad${t === hl ? " press" : ""}" style="height:${rowH}px;padding:0 ${34 * u}px;gap:${24 * u}px;font-size:${32 * u}px"><span class="rdot${on ? " on" : ""}" style="width:${38 * u}px;height:${38 * u}px"></span><span>${esc(t)}</span></div>`;
      const inp = key === "dns-type" ? "@@TYPE@@" : typed ? esc(typed) : `<span style="opacity:.4">Hostname</span>`;
      return { html: status + `<div class="ndim">${title("More connection settings")}</div><div class="nsheet" style="top:${sheetTop}px;left:${16 * u}px;right:${16 * u}px;padding-bottom:${26 * u}px;border-radius:${44 * u}px"><div class="nsh" style="font-size:${40 * u}px;padding:${36 * u}px ${34 * u}px ${26 * u}px">Private DNS</div>${radio("Off", false)}${radio("Automatic", !priv)}${radio("Private DNS provider hostname", priv)}<div class="ninput" style="margin:${10 * u}px ${34 * u}px;padding:${14 * u}px 0;font-size:${32 * u}px;min-height:${64 * u}px">${inp}</div><div class="nbtns" style="padding:${18 * u}px ${34 * u}px 0;font-size:${33 * u}px;gap:${80 * u}px"><span>Cancel</span><span class="nsave${hl === "Save" ? " pressed" : ""}">Save</span></div></div>`, activeY: hl ? rowsY[hl] ?? null : null };
    }
  }

  /* transitions on segment seams */
  const cyc = E.tx || ["invertHalf", "bloom", "leak", "bloom"];
  segs.forEach((s, i) => { if (!i) return; const kind = cyc[(i - 1) % cyc.length], tt = s.t0, id = nid("tx");
    if (kind === "bloom") { html.push(`<div id="${id}" class="fx clip" data-start="${round(tt - 0.1, 3)}" data-duration="0.34" style="z-index:90;background:radial-gradient(60% 40% at 50% 30%,#fff,rgba(92,225,255,.8) 40%,rgba(5,10,30,0) 80%);opacity:0"></div>`); tw.push(`tl.to("#${id}",{opacity:1,duration:.1,ease:"power2.in"},${round(tt - 0.1, 3)}).to("#${id}",{opacity:0,duration:.2,ease:"power2.out"},${round(tt, 3)});`); }
    else if (kind === "invertHalf") { html.push(`<div id="${id}" class="fx clip" data-start="${round(tt - 0.08, 3)}" data-duration="0.26" style="z-index:91;background:#fff;mix-blend-mode:difference;opacity:0;clip-path:inset(0 0 52% 0)"></div>`); tw.push(`tl.set("#${id}",{opacity:1},${round(tt - 0.08, 3)}).set("#${id}",{clipPath:"inset(0 0 0 0)"},${round(tt + 0.0, 3)}).set("#${id}",{opacity:0},${round(tt + 0.14, 3)});`); }
    else if (kind === "slices") { const bars = Array.from({ length: 9 }, () => { const y = Math.floor(R() * 94), h = round(2 + R() * 9); return `<i style="top:${y}%;height:${h}%;background:${R() > 0.5 ? "#dfe6f2" : "#1F5BFF"}"></i>`; }).join(""); html.push(`<div id="${id}" class="fx slices clip" data-start="${round(tt - 0.1, 3)}" data-duration="0.34" style="z-index:90">${bars}</div>`); tw.push(`tl.fromTo("#${id} i",{xPercent:-105},{xPercent:105,duration:.3,ease:"power2.inOut",stagger:.012},${round(tt - 0.1, 3)});`); }
    else if (kind === "torn") { let edge = "0% 0%"; const n = 26; for (let k = 0; k <= n; k++) edge += `,${round(100 - (k % 2 ? 2.2 : 0) - R() * 1.6, 2)}% ${round((k / n) * 100, 2)}%`; edge += ",0% 100%"; html.push(`<div id="${id}" class="fx clip" data-start="${round(tt - 0.2, 3)}" data-duration="0.5" style="z-index:90"><div class="torn" style="clip-path:polygon(${edge})"></div></div>`); tw.push(`tl.fromTo("#${id} .torn",{xPercent:-112},{xPercent:112,duration:.42,ease:"power2.inOut"},${round(tt - 0.2, 3)});`); }
    else { html.push(`<div id="${id}" class="fx clip" data-start="${round(tt - 0.16, 3)}" data-duration="0.62" style="z-index:90"><div class="leak"></div></div>`); tw.push(`tl.fromTo("#${id} .leak",{xPercent:-110,opacity:.2},{xPercent:110,opacity:.95,duration:.56,ease:"power2.inOut"},${round(tt - 0.16, 3)});`); }
    if (kind === "invertHalf" || kind === "slices") sfx("glitch", GLITCH[i % GLITCH.length], tt - 0.12, 0.6, { fade: 0.2 }); else sfx("whoosh", WHOOSH[i % WHOOSH.length], tt - 0.22, 0.75, { fade: 0.2 });
    if (i === 1) sfx("sub", SFXF.sub, tt - 0.05, 1.5, { fade: 0.9 }); });

  /* end screen: textured wall, moving light, wordmark with hard offset; contact lines write on */
  { const t0 = speechEnd, ox = L.W / 2, oy = L.V ? 800 : 520, bw = L.V ? 880 : 1100; const wtxt = "Epale", hfs = Math.min((bw * 0.92) / textW(wtxt, "el", 1), L.V ? 360 : 300); const pfs = L.V ? 62 : 48, efs = L.V ? 46 : 38, lineH = L.V ? 92 : 72;
    const row = (id, ic, txt, y, fs) => { const ico = Math.round(fs * 1.2), w = textW(txt, "it", fs) * 1.08 + ico + 22; return `<div class="crow" id="${id}" data-gate="box2" style="top:${y}px;left:${round(ox - w / 2)}px;width:${round(w + 8)}px;font-size:${fs}px">${plainBadge(ic, ico)}<span class="ct">${[...txt].map((c) => `<span class="ch2">${c === " " ? "&nbsp;" : esc(c)}</span>`).join("")}</span></div>`; };
    const lt = (c0) => [...wtxt].map((c) => `<span class="hl ${c0}">${c}</span>`).join("");
    html.push(`<div id="outro" class="scene clip" data-start="${t0}" data-duration="${T_END}" data-track-index="9" style="background:url(assets/tex/plaster_dark.jpg) center/cover;z-index:150"><div class="lightsweep end" id="endlight"></div><div class="scan8" style="opacity:.25"></div><div class="grainl"></div><div class="endwm" id="obrand" data-gate="herox" style="left:${round(ox - bw / 2)}px;width:${bw}px;top:${round(oy - hfs)}px;height:${hfs * 1.1}px;font-size:${round(hfs)}px"><div class="hoff e" data-gate="crop">${lt("of")}</div><div class="hv steel">${lt("tx")}</div></div><div id="orule" style="position:absolute;left:${ox - 170}px;top:${oy + 22}px;width:340px;height:3px;background:#e8ecf2"></div>${row("cph", "phone", BRAND.phone, oy + 58, pfs)}${row("cem", "mail", BRAND.email, oy + 58 + lineH, efs)}</div>`);
    tw.push(`tl.fromTo("#endlight",{xPercent:-70},{xPercent:70,duration:${T_END},ease:"none"},${t0});ghost("#obrand .hl",${round(t0 + 0.1, 3)});tl.fromTo("#orule",{scaleX:0,transformOrigin:"50% 50%"},{scaleX:1,duration:.32,ease:"expo.out"},${round(t0 + 0.5, 3)});crowIn("#cph",${round(t0 + 0.62, 3)});crowIn("#cem",${round(t0 + 0.86, 3)});icons("#outro",${round(t0 + 0.62, 3)});`);
    sfx("whoosh", WHOOSH[0], t0 - 0.05, 0.7, { fade: 0.2 }); sfx("sub", SFXF.sub, t0 + 0.05, 1.6, { fade: 1.0 }); sfx("hit", "Solid hit one.wav", t0 + 0.1, 0.7, { fade: 0.3 }); for (let k = 0; k < 5; k++) sfx("tap", SFXF.tap, t0 + 0.62 + k * 0.1, 0.3); }

  segs.forEach((s, i) => aud.push(`<audio id="voice${i}" src="assets/voice.wav" data-start="${s.t0}" data-duration="${s.d}" data-media-start="${s.in}" data-volume="1" data-fade-in="0.015" data-fade-out="0.03"></audio>`));
  aud.push(`<audio id="music" src="assets/music.mp3" data-start="0" data-duration="${DUR}" data-volume="0.16" data-fade-in="0.6" data-fade-out="1.2"></audio>`);

  const dir = path.join(PROJ, "ref", `${editKey}-${fmt}`); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(path.join(dir, "assets/sfx"), { recursive: true }); fs.mkdirSync(path.join(dir, "assets/fonts"), { recursive: true }); fs.mkdirSync(path.join(dir, "assets/tex"), { recursive: true });
  for (const f of ["hyperframes.json", "meta.json"]) fs.copyFileSync(path.join(ROOT, "Projects/smoke-test", f), path.join(dir, f));
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: `epale-ref-${editKey}-${fmt}`, private: true, type: "module" }));
  const tpl = fs.readFileSync(path.join(PROJ, "src/shell2.html"), "utf8");
  const out = tpl.replaceAll("__W__", L.W).replaceAll("__H__", L.H).replace("__DUR__", DUR).replace("__BODY__", html.join("\n")).replace("__AUDIO__", aud.join("\n").replace(/data-volume="([\d.]+)"/g, (_, x) => `data-volume="${round(+x * 10 ** (MASTER_DB / 20), 4)}"`)).replace("__TL__", tw.join("\n")).replace("__GATE__", JSON.stringify({ box: L.box, box2: L.box, boxT: L.V ? { x0: 96, x1: 984, y0: 232, y1: 945 } : { x0: 1000, x1: 1880, y0: 90, y1: 1020 }, boxB: L.V ? { x0: 96, x1: 984, y0: 950, y1: 1262 } : { x0: 40, x1: 920, y0: 90, y1: 1020 }, speechEnd, dur: DUR }));
  fs.writeFileSync(path.join(dir, "index.html"), out);
  const link = (a, b) => { fs.rmSync(b, { force: true }); fs.linkSync(a, b); };
  for (const f of ["cutout.webm", "voice.wav", "music.mp3", "halftone.png", L.plate]) link(path.join(SHARED, f), path.join(dir, "assets", f));
  fs.copyFileSync(path.join(ROOT, "Assets/brand/tokens.css"), path.join(dir, "assets/tokens.css"));
  for (const f of ["Anton-Regular.ttf", "Allura-Regular.ttf", "Poppins-SemiBold.ttf", "Poppins-Bold.ttf", "LeagueGothic-Variable.ttf", "PlayfairDisplay-Italic-Variable.ttf", "Gloock-Regular.ttf", "ElsieSwashCaps-Black.ttf", "InterTight-Variable.ttf", "DMSerifText-Italic.ttf"]) link(path.join(ROOT, "Assets/fonts", f), path.join(dir, "assets/fonts", f));
  for (const f of fs.readdirSync(path.join(ROOT, "Assets/textures"))) link(path.join(ROOT, "Assets/textures", f), path.join(dir, "assets/tex", f));
  for (const u of used) { const [i, rel] = u.split("|"); link(path.join(ROOT, "Assets/sfx/library", rel), path.join(dir, "assets/sfx", i + path.extname(rel).toLowerCase())); }
  console.log(`built ${editKey}-${fmt}: ${segs.length} segs, ${DUR}s, ${(out.length / 1024) | 0} KB`);
}
const [e = "v2", f = "v", lim] = process.argv.slice(2);
for (const ek of e === "all" ? Object.keys(EDITS) : [e]) for (const fk of f === "all" ? ["v", "h"] : [f]) build(ek, fk, lim ? +lim : 0);
