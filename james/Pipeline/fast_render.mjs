#!/usr/bin/env node
// Fast final render: picture and sound are made at the same time, then joined.
// The picture is rendered without its <audio> tags (HyperFrames spends a lot of time on them),
// and the same tags are mixed directly with ffmpeg.
// Usage: node Pipeline/fast_render.mjs <project_dir> <out.mp4> [--workers N] [--cpu] [--no-blur] [--mix-only] [--no-music]
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const proj = path.resolve(args[0]);
const dst = path.resolve(args[1]);
// 6 is the measured sweet spot on the M1 Pro: 8 and 10 sometimes stalled capture at nearly 2 minutes.
const workers = opt("--workers", "6");
const LIMIT = 10 ** (-2 / 20);
const TARGET_LUFS = -14;
// Calling the installed CLI directly saves about 7 s of npx start-up on every render.
const npxRoot = path.join(os.homedir(), ".npm/_npx");
const HF = process.env.HF_BIN || fs.readdirSync(npxRoot).map((d) => path.join(npxRoot, d, "node_modules/.bin/hyperframes")).filter((p) => fs.existsSync(p)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
if (!HF) throw new Error("hyperframes not found: run npx hyperframes --version once, or set HF_BIN");

const t0 = Date.now();
const stamp = () => ((Date.now() - t0) / 1000).toFixed(1) + "s";
const run = (cmd, a, o = {}) =>
  new Promise((res, rej) => {
    const p = spawn(cmd, a, { stdio: ["ignore", "pipe", "pipe"], ...o });
    let tail = "";
    const keep = (d) => { tail = (tail + d).slice(-20000); };
    p.stdout.on("data", keep);
    p.stderr.on("data", keep);
    p.on("close", (c) => (c === 0 ? res(tail) : rej(new Error(`${cmd} exited ${c}\n${tail.slice(-1500)}`))));
  });

// 1. Split the composition: a silent copy for the picture, a tag list for the mix.
const html = fs.readFileSync(path.join(proj, "index.html"), "utf8");
const tags = [...html.matchAll(/<audio\b([^>]*)>\s*(?:<\/audio>)?/g)];
if (!tags.length) throw new Error("no audio tags found");
const attr = (s, k) => { const m = s.match(new RegExp(`${k}="([^"]*)"`)); return m ? m[1] : null; };
const clips = tags.filter((m) => !(flag("--no-music") && attr(m[1], "id") === "music")).map((m) => ({
  src: attr(m[1], "src"),
  start: +attr(m[1], "data-start"),
  dur: +attr(m[1], "data-duration"),
  from: +(attr(m[1], "data-media-start") || 0),
  vol: +(attr(m[1], "data-volume") || 1),
  fi: +(attr(m[1], "data-fade-in") || 0),
  fo: +(attr(m[1], "data-fade-out") || 0),
}));
const fastDir = path.join(proj, "fast");
fs.rmSync(fastDir, { recursive: true, force: true });
fs.mkdirSync(fastDir, { recursive: true });
// GSAP comes from a local copy: fetching it from the CDN stalled the compile stage by 10-20 s.
fs.copyFileSync(new URL("../Assets/vendor/gsap.min.js", import.meta.url), path.join(fastDir, "gsap.min.js"));
fs.writeFileSync(path.join(fastDir, "index.html"), html.replace(/<audio\b[^>]*>\s*(?:<\/audio>)?/g, "").replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/gsap@[\d.]+\/dist\/gsap\.min\.js/, "gsap.min.js").replace(/assets\/mesh_([vh])\.mp4/g, (m, f) => (fs.existsSync(path.resolve(proj, `../../shared/assets/mesh_${f}_fast.mp4`)) && !flag("--full-mesh") ? (fs.linkSync(path.resolve(proj, `../../shared/assets/mesh_${f}_fast.mp4`), path.join(fastDir, "mesh_fast.mp4")), "mesh_fast.mp4") : m)));
for (const f of fs.readdirSync(proj)) {
  if (["fast", "renders", "index.html", "render.log", "fast.log", "gsap.min.js", "mesh_fast.mp4"].includes(f) || f.startsWith(".")) continue;
  fs.symlinkSync(path.join(proj, f), path.join(fastDir, f));
}

// 2. Mix the sound exactly as the tags describe it.
const total = Math.max(...clips.map((c) => c.start + c.dur));
const inputs = clips.flatMap((c) => ["-i", path.join(proj, c.src)]);
const chains = clips.map((c, i) => {
  const f = [`atrim=start=${c.from}:duration=${c.dur}`, "asetpts=PTS-STARTPTS", "aresample=48000", "aformat=channel_layouts=stereo", `volume=${c.vol}`];
  if (c.fi) f.push(`afade=t=in:st=0:d=${c.fi}`);
  if (c.fo) f.push(`afade=t=out:st=${Math.max(0, c.dur - c.fo)}:d=${c.fo}`);
  f.push(`adelay=${Math.round(c.start * 1000)}:all=1`);
  return `[${i}:a]${f.join(",")}[a${i}]`;
});
const mixGraph = `${chains.join(";")};${clips.map((_, i) => `[a${i}]`).join("")}amix=inputs=${clips.length}:normalize=0:dropout_transition=0,atrim=duration=${total}[m]`;
const graphFile = path.join(fastDir, "mix.ffgraph");
fs.writeFileSync(graphFile, mixGraph);
const mixOut = path.join(fastDir, "mix.m4a");
const mixWav = path.join(fastDir, "mix.wav");
const mixing = (async () => {
  await run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...inputs, "-filter_complex_script", graphFile, "-map", "[m]", "-c:a", "pcm_f32le", mixWav]);
  const meter = await run("ffmpeg", ["-hide_banner", "-nostats", "-i", mixWav, "-af", "ebur128=framelog=quiet", "-f", "null", "-"]);
  const lufs = +meter.match(/I:\s+(-?[\d.]+) LUFS/)[1];
  const gain = (TARGET_LUFS - lufs).toFixed(2);
  await run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", mixWav, "-af", `volume=${gain}dB,alimiter=limit=${LIMIT.toFixed(4)}:level=0`, "-c:a", "aac", "-b:a", "256k", mixOut]);
  console.log(`sound mixed at ${stamp()} (${lufs} LUFS, gain ${gain} dB)`);
})();

// 3. Render the picture.
const videoOut = path.join(fastDir, "renders", "video.mp4");
const hfArgs = ["render", "-o", "renders/video.mp4", "-w", workers];
if (!flag("--cpu")) hfArgs.push("--gpu", "--video-bitrate", opt("--bitrate", "20M"));
if (flag("--no-blur")) hfArgs.push("--page-motion-blur", "off");
const rendering = flag("--mix-only") ? Promise.resolve() : run(HF, hfArgs, { cwd: fastDir, env: { HF_CAPTURE_PARALLEL_STREAM: "true", ...process.env } }).then((log) => {
  fs.writeFileSync(path.join(proj, "fast.log"), log);
  const m = log.match(/screenshot capture[^\n]*|compile [^\n]*encode[^\n]*/);
  console.log(`picture rendered at ${stamp()}${m ? "\n  " + m[0].slice(0, 140) : ""}`);
});

await Promise.all([mixing, rendering]);
if (flag("--mix-only")) process.exit(0);

// 4. Join them. Nothing is re-encoded here.
fs.mkdirSync(path.dirname(dst), { recursive: true });
await run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", videoOut, "-i", mixOut, "-map", "0:v:0", "-map", "1:a:0", "-c", "copy", "-movflags", "+faststart", "-shortest", dst]);
console.log(`DONE ${path.basename(dst)} in ${stamp()}`);
