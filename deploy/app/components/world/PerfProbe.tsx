'use client';
// Ported from imodoiepale/business-world template/src/world/core/PerfProbe.tsx.
// Adaptive resolution (agent-floor's adaptResolution idea: step dpr by 0.25
// between 1 and 1.75 based on measured fps) + ?perf=1 stats written to
// <div id="perf" data-*> every frame, which scripts/perf.mjs reads.
import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';

export function PerfProbe({ perf = false }: { perf?: boolean }) {
  const { gl, setDpr, scene } = useThree();
  const frames = useRef(0);
  const t0 = useRef(performance.now());
  const fps = useRef(0);
  const dpr = useRef(Math.min(1.75, window.devicePixelRatio || 1));

  useFrame(() => {
    // count every pass of the previous frame (the composer renders several)
    gl.info.autoReset = false;
    const calls = gl.info.render.calls, triangles = gl.info.render.triangles;
    gl.info.reset();

    frames.current++;
    const now = performance.now();
    if (now - t0.current >= 1000) {
      fps.current = (frames.current * 1000) / (now - t0.current);
      frames.current = 0; t0.current = now;
      if (!document.hidden) {
        if (fps.current < 40 && dpr.current > 1) { dpr.current = Math.max(1, dpr.current - 0.25); setDpr(dpr.current); }
        else if (fps.current > 58 && dpr.current < 1.75) { dpr.current = Math.min(1.75, dpr.current + 0.25); setDpr(dpr.current); }
      }
    }
    if (!perf || calls === 0) return;
    (window as unknown as { __scene?: unknown }).__scene = scene; // ?perf=1 only: lets scripts break calls down by owner
    let el = document.getElementById('perf');
    if (!el) { el = document.createElement('div'); el.id = 'perf'; el.className = 'perf'; document.body.appendChild(el); }
    el.dataset.fps = fps.current.toFixed(1);
    el.dataset.calls = String(calls);
    el.dataset.triangles = String(triangles);
    el.dataset.geometries = String(gl.info.memory.geometries);
    el.dataset.textures = String(gl.info.memory.textures);
    el.textContent = `${fps.current.toFixed(0)} fps · ${calls} calls · ${(triangles / 1000).toFixed(0)}k tris · dpr ${dpr.current}`;
  });
  return null;
}
