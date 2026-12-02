#!/usr/bin/env node
/* EPALE reel generator: one HyperFrames project per edit + format, from one segment table.
   Usage (from James Workspace): node Pipeline/build_reel.mjs <v1..v5|all> <v|h|all>
   Output: Projects/epale-adblock/out/<edit>-<fmt>/ (index.html + hardlinked assets) */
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

/* ---------- edits: same video, 5 treatments, each with its own hook ---------- */
const BODY = ["C1", "C2", "D", "E", "F1", "F2", "G", "H"];
const EDITS = {
  v1: { name: "split-screen",      theme: "split",  order: ["A", ...BODY, "H2", "I", "J", "K", "L", "M", "N"] },
  v2: { name: "cobalt-noir",       theme: "noir",   order: ["K", "A", ...BODY, "J", "L", "M", "N"] },
  v3: { name: "glitch-signal",     theme: "glitch", order: ["L", "A", ...BODY, "J", "K", "M", "N"] },
  v4: { name: "editorial-collage", theme: "paper",  order: ["M", "A", ...BODY, "J", "K", "L", "N"] },
  v5: { name: "kinetic-slam",      theme: "kinetic",order: ["K2", "A", ...BODY, "J", "L", "M", "N"] },
};
/* hero word per segment: spoken word -> display text */
const HEROES = { A: { "ads": "ADS" }, K: { "ad": "NO ADS" }, K2: { "ad": "NO ADS" }, L: { "ad-free.": "AD-FREE" }, M: { "disabled": "DISABLED" },
  C1: { "Connections,": "CONNECTIONS" }, D: { "DNS.": "PRIVATE DNS" }, F2: { "Private.": "PRIVATE" }, N: { "later.": "THANK ME LATER" } };
const STEPS = [ ["C1", "Settings,", "SETTINGS"], ["C1", "Connections,", "CONNECTIONS"], ["C2", "More", "MORE CONNECTION SETTINGS"], ["D", "look", "PRIVATE DNS"], ["E", "scroll", "HOSTNAME"], ["F2", "Private.", "SET TO PRIVATE"], ["H", "dns.adguard.com", "TYPE THE ADDRESS"], ["J", "Save.", "SAVE"] ];
/* cutaway phone screens (edits v2-v5) */
const CUTS = [ ["C1", "Settings,", "settings", "Connections", 0.82], ["C2", "More", "connections", "More connection settings", 1.9], ["E", "provider", "dns", "Private DNS provider hostname", 1.5], ["H", "dns.adguard.com", "dns-typed", "Save", 1.7], ["J", "Save.", "dns-typed", "Save", 0.9] ];

const WHOOSH = ["Fast swish.wav", "Sharp swoosh.wav", "Short whip.wav", "High fast swoosh.wav", "Cinematic Whoosh 04.wav"];
const GLITCH = ["T1.wav", "T2.wav", "T3.wav", "T4.wav", "T5.wav", "HUD Screen - 02.wav"];
const SFXFILES = { sub: "Cinematic Sub Drop - 03.wav", impact: "Epic Cinematic Trailer Impact - 01.wav", tap: "Click_04.wav", type: "typing_keyboard.mp3" };
const TARGET = { whoosh: -21, glitch: -22, sub: -22, impact: -24, hit: -21, tap: -28, type: -34 };   /* peak dBFS per kind */

const findSfx = (name) => SFXI.find((x) => x.rel.endsWith("/" + name));
const round = (n, p = 3) => +n.toFixed(p);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
function textW(txt, key, fs) { const m = METRICS[key].w; let w = 0; for (const c of txt) w += m[c] ?? 0.6; return w * fs; }
function fit(txt, key, maxFs, maxW, track = 0) { const em = textW(txt, key, 1) + track * Math.max(0, txt.length - 1); return Math.min(maxFs, (maxW / em) * 0.97); }
function rng(seed) { let s = seed; return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; }

function layout(fmt, theme) {
  const V = fmt === "v"; const fullBox = V ? { x0: 120, x1: 960, y0: 380, y1: 1250 } : { x0: 150, x1: 1770, y0: 130, y1: 1010 };
  const L = V
    ? { V, W: 1080, H: 1920, box: { x0: 120, x1: 960, y0: 380, y1: 1250 }, cx: 540, heroY: 760, capY: 1160, capFs: 84, spk: { s: 0.92, left: 540 - 1080 * 0.92, top: 412 }, headY: 760, floorY: 1400, chipY: 415, phone: { x: 215, y: 452, w: 650, h: 636 } }
    : { V, W: 1920, H: 1080, box: { x0: 150, x1: 1770, y0: 130, y1: 1010 }, cx: 960, heroY: 450, capY: 922, capFs: 72, spk: { s: 0.9, left: -12, top: 108 }, headY: 440, floorY: 1080, chipY: 150, phone: { x: 690, y: 130, w: 540, h: 740 } };
  L.fullBox = fullBox;
  if (theme === "split") {
    if (V) Object.assign(L, { capY: 1000, capFs: 76, spk: { s: 0.62, left: 540 - 1080 * 0.62, top: 1019 }, headY: 1260, floorY: 1689, chipY: 0, seam: 1045, panel: { x: 90, y: 380, w: 900, h: 560 } });
    else Object.assign(L, { box: { x0: 150, x1: 930, y0: 130, y1: 1010 }, cx: 540, capY: 925, capFs: 58, spk: { s: 0.6, left: 480 - 1080 * 0.6, top: 432 }, headY: 700, floorY: 1080, chipY: 0, panel: { x: 1010, y: 130, w: 800, h: 880 }, splitX: 980 });
  }
  return L;
}

/* ---------- phone settings mock (recreated generic Android UI) ---------- */
const SCREENS = {
  settings: { title: "Settings", rows: ["Connections", "Sounds and vibration", "Notifications", "Display", "Battery", "Apps"] },
  connections: { title: "Connections", rows: ["Wi-Fi", "Bluetooth", "NFC and payments", "Airplane mode", "Mobile networks", "More connection settings"] },
  more: { title: "More connection settings", rows: ["Nearby device scanning", "Printing", "VPN", "Private DNS", "Ethernet"] },
};
function phoneBody(key, hl, u, typed = "") {
  const row = (t, on) => `<div class="prow${on ? " on" : ""}" style="padding:${18 * u}px ${24 * u}px;font-size:${28 * u}px">${esc(t)}</div>`;
  if (SCREENS[key]) {
    const s = SCREENS[key];
    return `<div class="ptitle" style="font-size:${38 * u}px;padding:${26 * u}px ${24 * u}px ${12 * u}px">${esc(s.title)}</div>` + s.rows.map((r) => row(r, r === hl)).join("");
  }
  const privOn = key !== "dns" || hl === "Private DNS provider hostname";
  const radio = (t, on, sub) => `<div class="prow${t === hl ? " on" : ""}" style="padding:${16 * u}px ${24 * u}px;font-size:${27 * u}px;display:flex;align-items:center;gap:${16 * u}px"><span class="rad${on ? " sel" : ""}" style="width:${30 * u}px;height:${30 * u}px"></span><span>${esc(t)}${sub ? `<br><small style="font-size:${Math.max(28, 22 * u)}px;opacity:.7">${esc(sub)}</small>` : ""}</span></div>`;
  return `<div class="ptitle" style="font-size:${38 * u}px;padding:${26 * u}px ${24 * u}px ${12 * u}px">Private DNS</div>` + radio("Off", false) + radio("Automatic", !privOn, "Recommended") + radio("Private DNS provider hostname", privOn) +
    `<div class="pinput" style="margin:${10 * u}px ${24 * u}px;padding:${16 * u}px ${18 * u}px;font-size:${28 * u}px;min-height:${64 * u}px">${typed ? esc(typed) : '<span style="opacity:.45">Hostname</span>'}</div>` +
    `<div class="pbtns" style="padding:${14 * u}px ${24 * u}px;font-size:${28 * u}px"><span>Cancel</span><span class="psave${hl === "Save" ? " on" : ""}" style="padding:${8 * u}px ${28 * u}px">Save</span></div>`;
}

const ICON = {
  phone: `<path pathLength="1" class="draw" d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>`,
  mail: `<rect pathLength="1" class="draw" x="2" y="4" width="20" height="16" rx="2.5"/><path pathLength="1" class="draw" d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>`,
};
function badge(id, kind, size) {
  return `<svg class="badge" width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="g-${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f6bff"/><stop offset="1" stop-color="#5CE1FF"/></linearGradient></defs><circle cx="24" cy="24" r="23" fill="url(#g-${id})"/><circle cx="24" cy="24" r="22.2" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.4"/><g transform="translate(12 12)" fill="rgba(255,255,255,.22)" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICON[kind]}</g></svg>`;
}

/* ---------- builder ---------- */
function build(editKey, fmt) {
  const E = EDITS[editKey], th = E.theme, L = layout(fmt, th), R = rng(editKey.charCodeAt(1) * 97 + (fmt === "v" ? 1 : 2));
  /* timeline map */
  let t = 0.0; const segs = E.order.map((id) => { const s = SEG[id]; const d = round(s.out - s.in); const o = { id, in: s.in, out: s.out, d, t0: round(t) }; t += d;
    o.words = s.w.split(" ").map((x) => { const [text, tt] = x.split("@"); return { text, src: +tt, t: round(o.t0 + (+tt - s.in)) }; }); return o; });
  const speechEnd = round(t), T_END = 3.6, DUR = round(speechEnd + T_END);
  const at = (segId, word) => { const s = segs.find((x) => x.id === segId); if (!s) return null; const w = s.words.find((x) => x.text === word); return w ? w.t : null; };

  const html = [], tw = [], aud = []; let uid = 0; const next = (p) => `${p}${++uid}`;
  const add = (x) => html.push(x);
  const box = L.box, boxW = box.x1 - box.x0;

  /* backgrounds, one per segment */
  segs.forEach((s, i) => {
    const light = th === "paper" && i % 2 === 1; s.light = light;
    let bg, extra = "";
    if (th === "noir") { bg = `radial-gradient(85% 55% at 50% 38%,#12378f 0%,#091a52 42%,var(--accent-deep) 72%,var(--ink) 100%)`; extra = `<div class="streak" style="top:${L.headY - 90}px"></div><div class="streak s2" style="top:${L.headY + 260}px"></div>`; }
    else if (th === "glitch") { bg = `linear-gradient(180deg,#050a22,#071338 60%,#03040b)`; extra = `<div class="gridl"></div><div class="scan"></div><div class="hud"></div>`; }
    else if (th === "paper") { if (light) { bg = `var(--paper)`; extra = `<div class="half"></div>`; } else { bg = `radial-gradient(80% 60% at 50% 40%,#123a9e,#07102E 70%,#03040b)`; extra = `<div class="half dk"></div>`; } }
    else if (th === "kinetic") { bg = i % 2 ? `linear-gradient(135deg,#1F5BFF 0%,#0b2a8c 60%,#07102E)` : `linear-gradient(135deg,#07102E,#0a1d5c 60%,#1F5BFF)`; extra = `<div class="stripes"></div>`; }
    else { bg = `radial-gradient(70% 60% at 50% ${L.V ? 80 : 40}%,#123a9e,#07102E 70%,#03040b)`; extra = ""; }
    const id = `bg${i}`;
    add(`<div id="${id}" class="scene clip" style="background:${bg};z-index:1" data-start="${s.t0}" data-duration="${s.d}" data-track-index="1"><div class="grainl"></div>${extra}</div>`);
    if (th === "noir") tw.push(`tl.fromTo("#${id} .streak",{xPercent:-30,opacity:0},{xPercent:30,opacity:.8,duration:${s.d},ease:"none"},${s.t0});`);
  });
  /* floor fade + speaker wrapper: untimed wrapper, timed videos */
  const sc = L.spk, spkW = round(1920 * sc.s), spkH = round(1080 * sc.s);
  const GRADE = `{"adjust":{"exposure":-0.14,"contrast":0.16,"highlights":-0.42,"shadows":-0.05,"temperature":-0.12,"vibrance":0.08},"wheels":{"shadows":{"hue":222,"amount":0.1,"level":0},"highlights":{"hue":205,"amount":0.04,"level":0}}}`;
  const clipStyle = L.splitX ? `clip-path:inset(0 ${L.W - L.splitX}px 0 0);` : "";
  add(`<div id="spkclip" style="position:absolute;inset:0;z-index:30;${clipStyle}" data-layout-allow-occlusion><div id="spk" style="position:absolute;inset:0">`);
  segs.forEach((s, i) => add(`<video id="cut${i}" class="clip" src="assets/cutout.webm" muted playsinline data-start="${s.t0}" data-duration="${s.d}" data-media-start="${s.in}" data-track-index="3" data-layout-allow-occlusion style="position:absolute;left:${round(sc.left)}px;top:${sc.top}px;width:${spkW}px;height:${spkH}px;object-fit:fill" data-color-grading='${GRADE}'></video>`));
  add(`</div></div>`);
  { const ft = th === "split" ? (L.V ? L.floorY - 220 : 760) : (L.V ? 1064 : 770); const wd = L.splitX ? `width:${L.splitX}px;` : "right:0;"; add(`<div class="floor" style="top:${ft}px;height:${L.H - ft + 2}px;${wd}" data-layout-ignore></div>`); }

  /* punch-ins on the speaker only (hard jump at each segment) */
  const PUNCH = [1, 1.08, 1.0, 1.14, 1.04, 1.1, 1.0, 1.16];
  segs.forEach((s, i) => { const k = th === "split" ? 1 : PUNCH[i % PUNCH.length] * (th === "kinetic" ? 1.04 : 1);
    tw.push(`tl.set("#spk",{scale:${k},transformOrigin:"${L.cx}px ${L.headY}px"},${s.t0});`);
    tw.push(`tl.to("#spk",{scale:${round(k * 1.022)},duration:${round(s.d)},ease:"none"},${s.t0});`); });

  /* lower band decoration: step rail and drifting dust, nothing readable lives here */
  if (L.V && th !== "split") { const n = STEPS.length, gap = 74, x0 = L.cx - ((n - 1) * gap) / 2, y = 1300; let rail = ""; STEPS.forEach((_, i) => { rail += `<i class="rd" id="rd${i}" style="left:${x0 + i * gap - 9}px;top:${y - 9}px"></i>`; if (i < n - 1) rail += `<i class="rl" style="left:${x0 + i * gap + 12}px;top:${y - 1}px;width:${gap - 24}px"></i>`; }); add(`<div class="decor" data-layout-ignore style="z-index:37">${rail}</div>`); STEPS.forEach(([sid, w], i) => { const a = at(sid, w); if (a != null) tw.push(`tl.to("#rd${i}",{backgroundColor:"#5CE1FF",boxShadow:"0 0 22px #5CE1FF",scale:1.25,duration:.3,ease:"expo.out"},${round(a)});`); }); }
  if (L.V && th !== "split") { let d = ""; for (let i = 0; i < 26; i++) { const x = round(R() * L.W), y = round(1380 + R() * 500), r = round(2 + R() * 5); d += `<i class="dust" style="left:${x}px;top:${y}px;width:${r * 2}px;height:${r * 2}px;opacity:${round(0.15 + R() * 0.5, 2)}"></i>`; } add(`<div class="decor" id="dustl" data-layout-ignore style="z-index:37">${d}</div>`); tw.push(`tl.fromTo("#dustl",{y:0},{y:-150,duration:${DUR},ease:"none"},0);`); }

  /* split-screen seam + panel */
  if (th === "split") {
    if (L.seam) add(`<div class="seam" style="top:${L.seam}px"></div>`); else add(`<div class="seam-v" style="left:${L.splitX}px"></div>`);
    buildPanel();
  }

  /* captions: 2-4 word groups, min hold 0.8 s */
  segs.forEach((s) => {
    const gs = []; let cur = [];
    s.words.forEach((w, i) => { cur.push(w); const nxt = s.words[i + 1]; const endsPhrase = /[.,]$/.test(w.text) || !nxt || nxt.t - w.t > 0.42; const dur = nxt ? nxt.t - cur[0].t : 9;
      if (((endsPhrase || cur.length >= 3) && dur >= 0.8) || cur.length >= 4 || !nxt) { gs.push(cur); cur = []; } });
    if (s.id === "H2") { gs.length = 0; gs.push(s.words); } /* spelled letters: one line */
    gs.forEach((g, gi) => {
      const start = round(Math.max(s.t0 + 0.02, g[0].t - 0.06)), nextG = gs[gi + 1]; const lastEnd = g[g.length - 1].t + 0.45;
      const hardEnd = nextG ? nextG[0].t - 0.06 : Math.min(s.t0 + s.d, lastEnd + 0.5);
      const end = round(Math.max(start + 0.5, Math.min(hardEnd, s.t0 + s.d))); const dur = round(end - start);
      const texts = g.map((w) => w.text.replace(/[,]$/, "").replace(/^dns\.adguard\.com\.?$/, "dns.adguard.com"));
      const line = texts.join(" "), maxW = boxW - 40;
      const fs = round(fit(line, "bold", L.capFs * (s.id === "H" || s.id === "J" ? 1 : 1), maxW));
      const col = "#fff"; /* captions always sit on the dark floor */
      const EMPH = /^(ads?|Settings|Connections|More|Private|DNS|hostname|Save|ad-free|Chrome|disabled|dns\.adguard\.com|AdGuard)\.?,?$/i;
      const id = next("c"); const n = g.length, arc = !L.V ? 8 : 14; /* gentle arc, in-box by construction */
      const spans = texts.map((tx, i) => { const off = n > 1 ? arc * ((i / (n - 1)) * 2 - 1) ** 2 : 0, rot = n > 1 ? ((i / (n - 1)) * 2 - 1) * 3 : 0; const em = EMPH.test(g[i].text); return `<span class="aw" style="transform:translateY(${round(off - arc * 0.5)}px) rotate(${round(rot)}deg)"><span class="w${em ? " em" : ""}">${esc(tx)}</span></span>`; }).join(" ");
      add(`<div id="${id}" class="capg clip" data-start="${start}" data-duration="${dur}" data-track-index="5" style="top:${L.capY}px;left:${box.x0 + 10}px;width:${boxW - 20}px;font-size:${fs}px;color:${col};z-index:120" data-gate="box">${spans}</div>`);
      const ts = g.map((w) => round(Math.max(start, w.t - 0.06)));
      const ds = ts.map((x) => round(Math.max(0.12, Math.min(0.42, end - 0.16 - x)))); tw.push(`wordsIn("#${id} .w",${JSON.stringify(ts)},${JSON.stringify(ds)});exitEl("#${id} .w",${round(end - 0.16)});`);
    });
  });

  /* step chip */
  if (L.chipY) STEPS.forEach(([sid, w, label], i) => { const a = at(sid, w); if (a == null) return; const nxtIdx = STEPS.slice(i + 1).find(([s2, w2]) => at(s2, w2) != null); const b = nxtIdx ? at(nxtIdx[0], nxtIdx[1]) : Math.min(a + 2.5, speechEnd); const id = next("st"); const txt = `STEP ${i + 1} · ${label}`; const fs = round(fit(txt, "semi", L.V ? 34 : 30, 760));
    add(`<div id="${id}" class="chip clip" data-start="${round(a)}" data-duration="${round(Math.max(0.8, b - a))}" data-track-index="6" style="top:${L.chipY}px;left:${L.cx}px;font-size:${fs}px;z-index:125" data-gate="box"><span class="st">${esc(txt)}</span></div>`);
    tw.push(`softIn("#${id} .st",${round(a)});exitEl("#${id} .st",${round(Math.max(a + 0.66, b - 0.16))});`); });

  /* heroes behind the speaker; skipped when a full-screen card would hide them */
  const SLAMS = th === "kinetic" ? [["A", "disable", "DISABLE"], ["M", "Chrome", "CHROME"], ["L", "Every", "EVERY GAME"]] : th === "paper" ? [["A", "applications", "EVERY APP"], ["M", "Chrome", "CHROME"]] : th === "noir" ? [["L", "Every", "EVERY GAME"], ["M", "Chrome", "CHROME"]] : th === "glitch" ? [["M", "Chrome", "CHROME"]] : [];
  const covers = []; if (th !== "split") { CUTS.forEach(([sid, w, , , d0]) => { const a = at(sid, w); if (a != null) covers.push([a, a + d0]); }); SLAMS.forEach(([sid, w]) => { const a = at(sid, w); if (a != null) covers.push([a, a + 0.95]); }); }
  if (th !== "split") segs.forEach((s) => { const h = HEROES[s.id]; if (!h) return; s.words.forEach((w) => { const key = w.text; if (!h[key]) return; const d = Math.min(1.5, s.t0 + s.d - w.t + 0.05); if (covers.some(([a, b]) => w.t - 0.05 < b && w.t - 0.05 + d > a)) return; const txt = h[key], id = next("h"); const maxW = boxW - 40; const fs = round(fit(txt, "hero", L.V ? 400 : 330, maxW)); const y = L.heroY;
    const col = th === "paper" && s.light ? "hero ink" : th === "glitch" ? "hero rgb" : th === "kinetic" ? "hero whitey" : "hero";
    const letters = [...txt].map((c) => (c === " " ? `<span class="sp"> </span>` : `<span class="l">${esc(c)}</span>`)).join("");
    add(`<div id="${id}" class="${col} clip" data-start="${round(w.t - 0.05)}" data-duration="${round(d)}" data-track-index="4" data-gate="box" data-layout-allow-occlusion data-layout-allow-overlap style="top:${y}px;left:${L.box.x0 + 10}px;width:${boxW - 20}px;font-size:${fs}px;z-index:20">${letters}</div>`);
    tw.push(`lettersIn("#${id} .l",${round(w.t - 0.05)});exitEl("#${id} .l",${round(w.t - 0.05 + d - 0.16)});`); sfx("hit", ["Solid hit one.wav", "Hit.wav", "Solid hit two.wav"][uid % 3], w.t - 0.04, 0.7, { fade: 0.3 }); }); });

  /* cutaway phone screens + slam cards */
  if (th !== "split") CUTS.forEach(([sid, w, scr, hl, d0]) => { const a = at(sid, w); if (a == null) return; const s = segs.find((x) => x.id === sid); const d = Math.min(d0, s.t0 + s.d - a); if (d < 0.55) return; const id = next("p"); const P = L.phone, u = Math.min(P.w / 560, P.h / 548);
    const bgc = th === "paper" ? "var(--paper)" : th === "glitch" ? "linear-gradient(180deg,#050a22,#071338)" : th === "kinetic" ? "linear-gradient(135deg,#1F5BFF,#0a1d5c)" : "radial-gradient(70% 60% at 50% 45%,#123a9e,#050d2a 75%)";
    const typed = scr === "dns-typed" ? "dns.adguard.com" : ""; const key = scr === "dns-typed" ? "dns" : scr; const hl2 = scr === "dns-typed" ? "Save" : hl;
    const extra = th === "paper" ? `<div class="half"></div>` : th === "glitch" ? `<div class="gridl"></div><div class="scan"></div>` : "";
    add(`<div id="${id}" class="scene clip" data-start="${round(a)}" data-duration="${round(d)}" data-track-index="7" style="background:${bgc};z-index:60">${extra}<div class="phone" data-gate="phone" style="left:${P.x}px;top:${P.y}px;width:${P.w}px;height:${P.h}px;border-radius:${28 * u}px">${phoneBody(key, hl2, u, typed)}</div><div class="tapr" style="left:${P.x + P.w / 2}px;top:${P.y + P.h * 0.55}px"></div></div>`);
    tw.push(`phoneIn("#${id} .phone","#${id} .tapr",${round(a)},${round(d)});`); sfx("tap", SFXFILES.tap, a + 0.34, 0.4); });

  /* slam / poster cards */
  SLAMS.forEach(([sid, w, txt]) => { const a = at(sid, w); if (a == null) return; const s = segs.find((x) => x.id === sid); const d = Math.min(0.95, s.t0 + s.d - a); if (d < 0.6) return; const id = next("sl"); const fs = round(fit(txt, "hero", L.V ? 380 : 320, boxW - 40));
    const bg = th === "paper" ? "var(--paper)" : "var(--accent)", cls = th === "paper" ? "hero ink" : "hero whitey";
    const letters = [...txt].map((c) => (c === " " ? `<span class="sp"> </span>` : `<span class="l">${esc(c)}</span>`)).join("");
    add(`<div id="${id}" class="scene clip" data-start="${round(a)}" data-duration="${round(d)}" data-track-index="8" style="background:${bg};z-index:70"><div class="grainl"></div>${th === "paper" ? '<div class="half"></div>' : ""}<div class="${cls}" data-gate="box" style="top:${L.heroY}px;left:${L.box.x0 + 10}px;width:${boxW - 20}px;font-size:${fs}px">${letters}</div></div>`);
    tw.push(`lettersIn("#${id} .l",${round(a)});exitEl("#${id} .l",${round(a + d - 0.16)});`); sfx("hit", "Solid hit one.wav", a, 0.7, { fade: 0.3 }); });

  /* transitions at segment boundaries */
  const CYCLE = { noir: ["leak", "flash", "leak", "zoom"], glitch: ["slices", "invert", "slices", "flash"], paper: ["wedge", "invert", "wedge", "flash"], kinetic: ["flash", "slices", "invert", "wedge"], split: ["leak", "flash", "slices"] }[th];
  segs.forEach((s, i) => { if (i === 0) return; const kind = CYCLE[(i - 1) % CYCLE.length], tt = s.t0, id = next("tx");
    if (kind === "flash") { add(`<div id="${id}" class="fx clip" data-start="${round(tt - 0.08)}" data-duration="0.3" style="background:#fff;z-index:90;opacity:0"></div>`); tw.push(`tl.to("#${id}",{opacity:.9,duration:.08,ease:"power1.out"},${round(tt - 0.08)}).to("#${id}",{opacity:0,duration:.2,ease:"power2.out"},${round(tt)});`); }
    else if (kind === "invert") { add(`<div id="${id}" class="fx clip" data-start="${round(tt - 0.05)}" data-duration="0.2" style="background:#fff;mix-blend-mode:difference;z-index:91;opacity:0"></div>`); tw.push(`tl.set("#${id}",{opacity:1},${round(tt - 0.05)}).set("#${id}",{opacity:0},${round(tt + 0.05)}).set("#${id}",{opacity:1},${round(tt + 0.09)}).set("#${id}",{opacity:0},${round(tt + 0.15)});`); }
    else if (kind === "leak") { add(`<div id="${id}" class="fx clip" data-start="${round(tt - 0.15)}" data-duration="0.6" style="z-index:90;background:transparent"><div class="leak"></div></div>`); tw.push(`tl.fromTo("#${id} .leak",{xPercent:-110,opacity:.2},{xPercent:110,opacity:.95,duration:.55,ease:"power2.inOut"},${round(tt - 0.15)});`); }
    else if (kind === "slices") { const bars = Array.from({ length: 8 }, (_, b) => { const y = Math.floor(R() * 94), h = 2 + R() * 9, c = R() > 0.5 ? "#5CE1FF" : "#1F5BFF"; return `<i style="top:${y}%;height:${round(h)}%;background:${c}"></i>`; }).join(""); add(`<div id="${id}" class="fx clip slices" data-start="${round(tt - 0.1)}" data-duration="0.34" style="z-index:90;background:transparent">${bars}</div>`); tw.push(`tl.fromTo("#${id} i",{xPercent:-105},{xPercent:105,duration:.3,ease:"power2.inOut",stagger:.012},${round(tt - 0.1)});`); }
    else if (kind === "wedge") { add(`<div id="${id}" class="fx clip" data-start="${round(tt - 0.16)}" data-duration="0.5" style="z-index:90;background:var(--accent);clip-path:polygon(0 0,0 0,0 100%,0 100%)"></div>`); tw.push(`tl.to("#${id}",{clipPath:"polygon(0 0,112% 0,100% 100%,0 100%)",duration:.16,ease:"power3.in"},${round(tt - 0.16)}).to("#${id}",{clipPath:"polygon(100% 0,112% 0,100% 100%,92% 100%)",duration:.22,ease:"power3.out"},${round(tt)});`); }
    else if (kind === "zoom") { tw.push(`tl.set("#spk",{opacity:.55},${round(tt)}).to("#spk",{opacity:1,duration:.22,ease:"power2.out"},${round(tt + 0.01)});`); }
    if (kind === "slices" || kind === "invert") sfx("glitch", GLITCH[i % GLITCH.length], tt - 0.14, 0.6, { fade: 0.2 });
    else sfx("whoosh", WHOOSH[i % WHOOSH.length], tt - 0.22, 0.75, { fade: 0.2 });
    if (i === 1 || (s.id === (E.order.at(-3)))) sfx("sub", SFXFILES.sub, tt - 0.05, 1.5, { fade: 0.9 }); });

  /* typing sound for the address */
  const typeAt = at("H", "dns.adguard.com"); if (typeAt != null) sfx("type", SFXFILES.type, typeAt, 1.6, { fade: 0.3 });

  /* outro: fade -> orb -> EPALE -> email only */
  { const t0 = speechEnd, ox = L.W / 2, oy = L.V ? 690 : 450, id = "outro"; const FB = L.fullBox, fbW = FB.x1 - FB.x0; const brandFs = round(fit("EPALE", "hero", L.V ? 300 : 240, fbW * (L.V ? 0.8 : 0.5))); const emailFs = L.V ? 56 : 46; const em = round(fit(BRAND.email, "semi", emailFs, fbW - 140));
    const emailW = round(textW(BRAND.email, "semi", em) + (em * 1.25) + 18);
    add(`<div id="${id}" class="scene clip" data-start="${t0}" data-duration="${T_END}" data-track-index="9" style="background:var(--ink);z-index:150"><div class="orb" style="left:${ox - 70}px;top:${oy - 70}px"></div><div class="hero whitey glow" id="obrand" data-gate="box2" style="top:${oy}px;left:${FB.x0 + 10}px;width:${fbW - 20}px;font-size:${brandFs}px">${[..."EPALE"].map((c) => `<span class="l">${c}</span>`).join("")}</div><div id="orule" style="position:absolute;left:${ox - 90}px;top:${oy + brandFs * 0.72}px;width:180px;height:5px;background:var(--accent);box-shadow:0 0 24px var(--accent-glow)"></div><div id="oemail" data-gate="box2" style="position:absolute;top:${oy + brandFs * 0.72 + 46}px;left:${round(ox - emailW / 2)}px;width:${emailW}px;display:flex;align-items:center;gap:18px;font:600 ${em}px var(--font-connector);color:#fff;white-space:nowrap">${badge("end", "mail", round(em * 1.25))}<span class="t">${esc(BRAND.email)}</span></div></div>`);
    tw.push(`tl.fromTo("#outro .orb",{scale:.1,opacity:0},{scale:1.15,opacity:1,duration:.7,ease:"power2.out"},${round(t0 + 0.1)}).to("#outro .orb",{scale:5,opacity:0,duration:.45,ease:"power3.in"},${round(t0 + 0.85)});`);
    tw.push(`lettersIn("#obrand .l",${round(t0 + 0.95)});tl.fromTo("#orule",{scaleX:0},{scaleX:1,duration:.4,ease:"expo.out"},${round(t0 + 1.35)});`);
    tw.push(`tl.fromTo("#oemail",{opacity:0,y:18,filter:"blur(8px)"},{opacity:1,y:0,filter:"blur(0px)",duration:.45,ease:"expo.out"},${round(t0 + 1.55)});drawIcons("#oemail",${round(t0 + 1.55)});`);
    sfx("sub", SFXFILES.sub, t0 + 0.05, 2.2, { fade: 1.0 }); sfx("impact", SFXFILES.impact, t0 + 0.95, 2.2, { fade: 1.2 }); }

  /* contact bar: frame 0 -> just before end card, above everything */
  { const bfs = L.V ? 58 : 40, efs = L.V ? 38 : 32, badgeB = L.V ? 62 : 48, badgeE = L.V ? 44 : 40; const phoneW = textW(BRAND.phone, "bold", bfs), emailW = textW(BRAND.email, "semi", efs);
    const barEnd = round(speechEnd - 0.02);
    if (L.V) { const w = round(Math.max(phoneW + badgeB + 40, emailW + badgeE + 40) + 60); add(`<div id="bar" class="clip" data-gate="bar" data-start="0" data-duration="${barEnd}" data-track-index="10" style="position:absolute;left:${round((L.W - w) / 2)}px;top:236px;width:${w}px;height:136px;z-index:200;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;border-radius:30px;background:rgba(5,10,30,.78);border:1.5px solid rgba(92,225,255,.55);box-shadow:0 14px 40px rgba(0,0,0,.45)"><div class="brow" style="font:700 ${bfs}px/1.1 var(--font-connector);color:#fff;display:flex;align-items:center;gap:14px">${badge("bp", "phone", badgeB)}<span class="t">${esc(BRAND.phone)}</span></div><div class="brow" style="font:600 ${efs}px/1.1 var(--font-connector);color:#cfe6ff;display:flex;align-items:center;gap:12px">${badge("bm", "mail", badgeE)}<span class="t">${esc(BRAND.email)}</span></div><div class="shim" data-layout-ignore></div></div>`); }
    else { const w = round(phoneW + badgeB + emailW + badgeE + 150); add(`<div id="bar" class="clip" data-gate="bar" data-start="0" data-duration="${barEnd}" data-track-index="10" style="position:absolute;left:${round((L.W - w) / 2)}px;top:26px;width:${w}px;height:82px;z-index:200;display:flex;align-items:center;justify-content:center;gap:40px;border-radius:24px;background:rgba(5,10,30,.78);border:1.5px solid rgba(92,225,255,.55);box-shadow:0 12px 34px rgba(0,0,0,.45)"><div class="brow" style="font:700 ${bfs}px/1 var(--font-connector);color:#fff;display:flex;align-items:center;gap:12px">${badge("bp", "phone", badgeB)}<span class="t">${esc(BRAND.phone)}</span></div><div class="brow" style="font:600 ${efs}px/1 var(--font-connector);color:#cfe6ff;display:flex;align-items:center;gap:12px">${badge("bm", "mail", badgeE)}<span class="t">${esc(BRAND.email)}</span></div><div class="shim" data-layout-ignore></div></div>`); }
    tw.push(`drawIcons("#bar",0.05);`);
    for (let st = 3; st < speechEnd - 1; st += 9) tw.push(`tl.fromTo("#bar .shim",{xPercent:-140},{xPercent:260,duration:1.1,ease:"power2.inOut"},${st});`); }

  /* voice + music */
  segs.forEach((s, i) => aud.push(`<audio id="voice${i}" src="assets/voice.wav" data-start="${s.t0}" data-duration="${s.d}" data-media-start="${s.in}" data-volume="1" data-fade-in="0.015" data-fade-out="0.03"></audio>`));
  if (fs.existsSync(path.join(SHARED, "music.mp3"))) { const v = 0.16; aud.push(`<audio id="music" src="assets/music.mp3" data-start="0" data-duration="${DUR}" data-volume="1" data-fade-in="0.6" data-fade-out="1.2" data-automation='${JSON.stringify({ version: 1, lanes: [{ target: "volume", points: [{ t: 0, v }, { t: speechEnd - 0.2, v }, { t: speechEnd + 0.4, v: 0.5 }, { t: DUR, v: 0.5 }] }] })}'></audio>`); }

  function sfx(kind, file, tt, d, o = {}) { const rec = findSfx(file) || findSfx(SFXFILES[kind]); if (!rec) { console.warn("missing sfx", file); return; } const name = "assets/sfx/" + rec.id + path.extname(rec.rel).toLowerCase(); usedSfx.add(rec.id + "|" + rec.rel); const dd = Math.min(d, rec.dur); const vol = round(Math.min(3.9, 10 ** ((TARGET[kind] - (rec.max_db ?? 0)) / 20)), 4); aud.push(`<audio id="${next("sx")}" src="${name}" data-start="${round(Math.max(0, tt))}" data-duration="${round(Math.min(dd, DUR - Math.max(0, tt) - 0.01))}" data-volume="${vol}"${o.fade ? ` data-fade-out="${o.fade}"` : ""}></audio>`); }

  /* split-screen panel: screens driven by the speech */
  function buildPanel() {
    const P = L.panel, u = Math.min(P.w / 780, P.h / 570), inner = { x: P.x, y: P.y, w: P.w, h: P.h };
    const ev = []; const put = (t0, key, hl, typed) => { if (t0 != null) ev.push({ t: t0, key, hl, typed }); };
    put(0, "home", null);
    put(at("C1", "Settings,"), "settings", null);
    put(at("C1", "Connections,"), "settings", "Connections");
    put(at("C2", "scroll"), "connections", null);
    put(at("C2", "More"), "connections", "More connection settings");
    put(at("D", "look"), "more", null);
    put(at("D", "Private"), "more", "Private DNS");
    put(at("E", "Once"), "dns", null);
    put(at("F1", "Automatic"), "dns", "Automatic");
    put(at("F2", "Private."), "dns", "Private DNS provider hostname");
    put(at("G", "add"), "dns", "Private DNS provider hostname");
    put(at("H", "dns.adguard.com"), "dns-type", "Private DNS provider hostname");
    put(at("J", "Save."), "dns-done", "Save");
    put(at("K", "From"), "done", null);
    ev.forEach((e, i) => { const nxt = ev[i + 1]; const b = nxt ? nxt.t : speechEnd; const id = next("ps"); const d = round(b - e.t); if (d <= 0) return;
      let body;
      if (e.key === "home") { body = homeScreen(u); }
      else if (e.key === "done") { body = doneScreen(u); }
      else { const key = e.key.startsWith("dns") ? "dns" : e.key; const typed = e.key === "dns-done" ? "dns.adguard.com" : ""; body = phoneBody(key, e.hl, u, typed); if (e.key === "dns-type") body = phoneBody("dns", e.hl, u, "@@TYPE@@"); }
      if (body.includes("@@TYPE@@")) { const chars = [..."dns.adguard.com"].map((c) => `<span class="ch">${c}</span>`).join(""); body = body.replace("@@TYPE@@", chars); }
      add(`<div id="${id}" class="panel clip" data-gate="phone" data-start="${round(e.t)}" data-duration="${d}" data-track-index="11" style="left:${inner.x}px;top:${inner.y}px;width:${inner.w}px;height:${inner.h}px;border-radius:${26 * u}px;z-index:55">${body}<div class="hlr"></div></div>`);
      tw.push(`panelIn("#${id}",${round(e.t)});`);
      if (e.key === "dns-type") { const seg = segs.find((x) => x.id === "H2"); const span = seg ? seg.t0 + seg.d - e.t - 0.4 : Math.min(d - 0.3, 2.2); tw.push(`typeIn("#${id} .ch",${round(e.t + 0.1)},${round(span)});`); sfx("type", SFXFILES.type, e.t + 0.1, Math.min(2.4, span), { fade: 0.3 }); }
      if (e.hl) { sfx("tap", SFXFILES.tap, e.t + 0.04, 0.4); }
    });
    function homeScreen(un) { const icons = Array.from({ length: 12 }, () => `<i></i>`).join(""); return `<div class="ptitle" style="font-size:${34 * un}px;padding:${22 * un}px ${24 * un}px ${10 * un}px">Your phone today</div><div class="home" style="padding:${16 * un}px ${24 * un}px;gap:${18 * un}px">${icons}<div class="adb" style="font-size:${30 * un}px">AD</div><div class="adb b2" style="font-size:${30 * un}px">AD</div></div>`; }
    function doneScreen(un) { return `<div class="ptitle" style="font-size:${38 * un}px;padding:${26 * un}px ${24 * un}px ${10 * un}px">Private DNS</div><div class="prow" style="padding:${18 * un}px ${24 * un}px;font-size:${30 * un}px">dns.adguard.com</div><div class="okb" style="margin:${28 * un}px ${24 * un}px;padding:${26 * un}px;font-size:${40 * un}px">Saved</div>`; }
  }

  /* assemble */
  const dir = path.join(PROJ, "out", `${editKey}-${fmt}`);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of ["hyperframes.json", "meta.json"]) fs.copyFileSync(path.join(ROOT, "Projects/smoke-test", f), path.join(dir, f));
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: `epale-${editKey}-${fmt}`, private: true, type: "module" }, null, 2));
  const tmpl = fs.readFileSync(path.join(PROJ, "src/shell.html"), "utf8");
  const out = tmpl.replaceAll("__W__", L.W).replaceAll("__H__", L.H).replace("__DUR__", DUR).replace("__BODY__", html.join("\n")).replace("__AUDIO__", aud.join("\n").replace(/data-volume="([\d.]+)"/g, (_, x) => `data-volume="${round(+x * 10 ** (MASTER_DB / 20), 4)}"`)).replace("__TL__", tw.join("\n")).replace("__GATE__", JSON.stringify({ box: L.box, box2: L.fullBox, speechEnd, dur: DUR }));
  fs.writeFileSync(path.join(dir, "index.html"), out);
  /* assets: hardlink large files, so 10 projects cost no extra disk */
  const adir = path.join(dir, "assets"); fs.mkdirSync(path.join(adir, "sfx"), { recursive: true }); fs.mkdirSync(path.join(adir, "fonts"), { recursive: true });
  const link = (a, b) => { try { fs.rmSync(b, { force: true }); fs.linkSync(a, b); } catch { fs.copyFileSync(a, b); } };
  for (const f of ["cutout.webm", "voice.wav", "music.mp3"]) if (fs.existsSync(path.join(SHARED, f))) link(path.join(SHARED, f), path.join(adir, f));
  fs.copyFileSync(path.join(ROOT, "Assets/brand/tokens.css"), path.join(adir, "tokens.css"));
  for (const f of ["Anton-Regular.ttf", "Allura-Regular.ttf", "Poppins-SemiBold.ttf", "Poppins-Bold.ttf"]) link(path.join(ROOT, "Assets/fonts", f), path.join(adir, "fonts", f));
  for (const u of usedSfx) { const [idx, rel] = u.split("|"); link(path.join(ROOT, "Assets/sfx/library", rel), path.join(adir, "sfx", idx + path.extname(rel).toLowerCase())); }
  console.log(`built ${editKey}-${fmt}: ${segs.length} segments, ${DUR}s, ${aud.length} audio, ${(out.length / 1024) | 0} KB`);
}

const usedSfx = new Set();
const MASTER_DB = +(process.env.MASTER_DB || 0);
const [e = "all", f = "all"] = process.argv.slice(2);
for (const ek of e === "all" ? Object.keys(EDITS) : [e]) for (const fk of f === "all" ? ["v", "h"] : [f]) { usedSfx.clear(); build(ek, fk); }
