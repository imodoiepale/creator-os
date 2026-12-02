#!/usr/bin/env node
/* Text gate: seeks the whole timeline at 30 fps in headless Chrome and fails if any visible text
   leaves the frame, leaves its safe box, or if the phone number shows after the contact bar ends.
   Usage: node Pipeline/gate_text.mjs <project-dir> [--max-report N]   Exit code 1 on any violation. */
import path from "node:path";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import { pathToFileURL } from "node:url";

const home = os.homedir();
const npx = path.join(home, ".npm/_npx");
const hit = fs.readdirSync(npx).map((d) => path.join(npx, d, "node_modules/puppeteer-core")).find((p) => fs.existsSync(p));
if (!hit) { console.error("puppeteer-core not found in npx cache"); process.exit(2); }
const puppeteer = createRequire(path.join(path.dirname(hit), "x.js"))("puppeteer-core");
const chromeRoot = path.join(home, ".cache/hyperframes/chrome/chrome-headless-shell");
const ver = fs.readdirSync(chromeRoot).filter((x) => x.startsWith("mac_arm"))[0];
const exe = path.join(chromeRoot, ver, "chrome-headless-shell-mac-arm64/chrome-headless-shell");

const dir = path.resolve(process.argv[2]);
const browser = await puppeteer.launch({ executablePath: exe, headless: "shell", args: ["--allow-file-access-from-files", "--no-sandbox"] });
const page = await browser.newPage();
const dims = /data-width="(\d+)" data-height="(\d+)"/.exec(fs.readFileSync(path.join(dir, "index.html"), "utf8"));
await page.setViewport({ width: +dims[1], height: +dims[2] });
await page.goto(pathToFileURL(path.join(dir, "index.html")).href, { waitUntil: "load", timeout: 120000 });
await page.evaluate(() => document.fonts.ready);

const res = await page.evaluate(() => {
  const tl = window.__timelines.main, G = GATE, W = +document.getElementById("root").dataset.width, H = +document.getElementById("root").dataset.height;
  const PAD = 6; /* stroke + soft shadow allowance */
  const clipWin = (el) => { for (let n = el; n && n !== document.body; n = n.parentElement) { if (n.dataset && n.dataset.start !== undefined && n.dataset.duration !== undefined && n.id !== "root") return [+n.dataset.start, +n.dataset.start + +n.dataset.duration]; } return [0, 1e9]; };
  const nodes = [];
  const walker = document.createTreeWalker(document.getElementById("root"), NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) { const n = walker.currentNode; if (!n.textContent.trim()) continue; const p = n.parentElement; if (["SCRIPT", "STYLE"].includes(p.tagName)) continue; const gateEl = p.closest("[data-gate]"); nodes.push({ n, p, win: clipWin(p), gate: gateEl ? gateEl.dataset.gate : "none", gateEl, txt: n.textContent.trim() }); }
  const bad = new Map(); let checked = 0;
  const overlap = (a, b) => { const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t); return w > 0 && h > 0 ? (w * h) / Math.min((a.r - a.l) * (a.b - a.t), (b.r - b.l) * (b.b - b.t)) : 0; };
  const frames = Math.floor(G.dur * 30); const overlapsSeen = new Map();
  for (let f = 0; f <= frames; f++) {
    const t = f / 30; tl.seek(t, false);
    const blocks = new Map();
    for (const x of nodes) {
      if (t < x.win[0] || t >= x.win[1]) continue;
      let op = 1; for (let e = x.p; e && e.id !== "root"; e = e.parentElement) { const cs = getComputedStyle(e); op *= +cs.opacity; if (cs.display === "none" || cs.visibility === "hidden") op = 0; if (op < 0.04) break; }
      if (op < 0.04) continue;
      checked++;
      const r = document.createRange(); r.selectNodeContents(x.n); const rects = [...r.getClientRects()]; if (!rects.length) continue;
      const q = { l: Math.min(...rects.map((a) => a.left)) - PAD, r: Math.max(...rects.map((a) => a.right)) + PAD, t: Math.min(...rects.map((a) => a.top)), b: Math.max(...rects.map((a) => a.bottom)) };
      const wdEl = x.p.closest(".wd"); if (wdEl && wdEl.style.overflow === "hidden") { const wr = wdEl.getBoundingClientRect(); q.t = Math.max(q.t, wr.top); q.b = Math.min(q.b, wr.bottom); if (q.b <= q.t) continue; }
      const issue = [];
      if (x.gate !== "crop" && (q.l < 0 || q.r > W || (x.gate !== "herox" && (q.t < 0 || q.b > H)))) issue.push("OUT_OF_FRAME");
      for (const b of ["boxT", "boxB"]) if (x.gate === b && (q.l < G[b].x0 - 1 || q.r > G[b].x1 + 1 || q.t < G[b].y0 - 2 || q.b > G[b].y1 + 2)) issue.push("OUTSIDE_HALF_BOX");
      if (x.gate === "box" && (q.l < G.box.x0 - 1 || q.r > G.box.x1 + 1 || q.t < G.box.y0 - 2 || q.b > G.box.y1 + 2)) issue.push("OUTSIDE_SAFE_BOX");
      if (x.gate === "box2" && (q.l < G.box2.x0 - 1 || q.r > G.box2.x1 + 1 || q.t < G.box2.y0 - 2 || q.b > G.box2.y1 + 2)) issue.push("OUTSIDE_SAFE_BOX");
      if (x.gate === "herox" && (q.l < G.box.x0 - 12 || q.r > G.box.x1 + 12)) issue.push("OUTSIDE_SAFE_BOX");
      if (x.gate === "phone") { const b = x.gateEl.getBoundingClientRect(); if (q.l + PAD < b.left - 1 || q.r - PAD > b.right + 1 || q.b > b.bottom + 2) issue.push("OUTSIDE_PANEL"); }
      if (x.gate === "none") issue.push("UNGATED_TEXT");
      if (x.gate === "media" && (q.l < 36 || q.r > W - 36 || q.t < (H > W ? 228 : 80) || q.b > H - 30)) issue.push("OUTSIDE_MEDIA_AREA");
      if (x.gate === "crop") { /* phone UI is intentionally cropped by the device edge */ }
      const tbEl = x.p.closest("[data-tb]"); if (tbEl) { const glyph = { l: q.l + PAD, r: q.r - PAD, t: q.t + (q.b - q.t) * 0.14, b: q.b - (q.b - q.t) * 0.14 }; const cur = blocks.get(tbEl); blocks.set(tbEl, cur ? { l: Math.min(cur.l, glyph.l), r: Math.max(cur.r, glyph.r), t: Math.min(cur.t, glyph.t), b: Math.max(cur.b, glyph.b), txt: cur.txt } : { ...glyph, txt: (tbEl.textContent || "").trim().slice(0, 24) }); }
      if (issue.length) { const k = issue.join("+") + " | " + x.txt; if (!bad.has(k)) bad.set(k, { t: +t.toFixed(2), rect: [q.l | 0, q.t | 0, q.r | 0, q.b | 0], count: 0 }); bad.get(k).count++; }
    }
    const bl = [...blocks.values()]; for (let i = 0; i < bl.length; i++) for (let j = i + 1; j < bl.length; j++) { if (overlap(bl[i], bl[j]) > 0.08) { const k = "TEXT_OVERLAP | " + bl[i].txt + " x " + bl[j].txt; if (!overlapsSeen.has(k)) overlapsSeen.set(k, { t: +t.toFixed(2), count: 0 }); overlapsSeen.get(k).count++; } }
  }
  return { frames, checked, overlaps: [...overlapsSeen.entries()].map(([k, v]) => ({ k, ...v })), bad: [...bad.entries()].map(([k, v]) => ({ k, ...v })) };
});
await browser.close();
const max = 40;
console.log(`gate: ${path.basename(dir)}: ${res.frames} frames, ${res.checked} word checks, ${res.bad.length} violations, ${res.overlaps.length} overlaps`);
res.overlaps.slice(0, 20).forEach((b) => console.log(`  [${b.t}s x${b.count}] ${b.k}`));
res.bad.slice(0, max).forEach((b) => console.log(`  [${b.t}s x${b.count}] ${b.k}  rect=${b.rect}`));
process.exit(res.bad.length || res.overlaps.length ? 1 : 0);
