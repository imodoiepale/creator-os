'use client';
// Packets flying along pipeline hops (after business-world template/src/world/flows/FlowLayer.tsx): one
// InstancedMesh for every packet, so 300 packets cost one draw call. Two sources: live events (store
// effects queue, drained here) and ambient traffic from each customFlow's rate (busier stations, more packets).
// Failed hops turn red. Arc = quadratic bezier, height grows with hop length.
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { packets } from './store';
import { posOf, type WorldSpec } from './spec';

const MAX = 300;
const LIFE = 1.6; // seconds per hop
interface Live { a: [number, number]; b: [number, number]; t0: number; ok: boolean; c: THREE.Color }

export function FlowLayer({ spec }: { spec: WorldSpec }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const live = useRef<Live[]>([]);
  const acc = useRef<Record<string, number>>({});
  const m = useMemo(() => new THREE.Matrix4(), []);
  const red = useMemo(() => new THREE.Color('#ff3b5c'), []);
  const white = useMemo(() => new THREE.Color('#ff7a59'), []); // live events: coral beads
  const v = useMemo(() => new THREE.Vector3(), []);
  const colors = useMemo(() => Object.fromEntries(spec.customFlows.map((f) => [f.id, new THREE.Color(f.color)])), [spec]);

  useFrame(({ clock }, dt) => {
    const now = clock.elapsedTime;
    const L = live.current;
    // 1. live events -> packets
    while (packets.length) {
      const p = packets.shift()!;
      if (L.length < MAX) L.push({ a: posOf(spec, p.from), b: posOf(spec, p.to), t0: now, ok: p.ok, c: p.ok ? white : red });
    }
    // 2. ambient traffic per hop (Poisson-ish accumulator)
    for (const f of spec.customFlows) {
      if (!f.rate) continue;
      acc.current[f.id] = (acc.current[f.id] || 0) + f.rate * Math.min(dt, 0.1);
      if (acc.current[f.id] >= 1 && L.length < MAX) {
        acc.current[f.id] -= 1;
        const ok = !f.fail || Math.random() > f.fail.rate;
        L.push({ a: posOf(spec, f.from), b: posOf(spec, f.to), t0: now, ok, c: ok ? colors[f.id] : red });
      }
    }
    // 3. move + write instances
    const im = mesh.current;
    if (!im) return;
    let k = 0;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      const t = (now - p.t0) / LIFE;
      if (t >= 1) { L.splice(i, 1); continue; }
      const [ax, az] = p.a, [bx, bz] = p.b;
      const len = Math.hypot(bx - ax, bz - az);
      const h = 1.5 + len * 0.18;
      const u = 1 - t;
      v.set(u * u * ax + 2 * u * t * ((ax + bx) / 2) + t * t * bx, 1.2 + 2 * u * t * h, u * u * az + 2 * u * t * ((az + bz) / 2) + t * t * bz);
      const s = p.ok ? 0.32 : 0.45;
      m.makeScale(s, s, s).setPosition(v);
      im.setMatrixAt(k, m);
      im.setColorAt(k, p.c);
      k++;
    }
    im.count = k;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, MAX]} frustumCulled={false}>
      <sphereGeometry args={[1, 10, 8]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}
