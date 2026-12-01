'use client';
// Weather and seasons in the air: drifting clouds, rain, snow, spring petals, autumn leaves. Each is ONE
// InstancedMesh updated in useFrame (no React re-renders, a few draw calls). Area covers the floor; particles wrap.
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Env } from './env';

const AREA = { x: 170, z: 130, top: 46 };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function Particles({ count, color, size, speed, sway, spin, opacity = 1, shape }: {
  count: number; color: string | string[]; size: [number, number, number]; speed: [number, number]; sway: number; spin: number; opacity?: number;
  shape: 'streak' | 'flake' | 'petal';
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const m = useMemo(() => new THREE.Object3D(), []);
  const p = useMemo(() => Array.from({ length: count }, () => ({
    x: rnd(-AREA.x / 2, AREA.x / 2), y: rnd(0, AREA.top), z: rnd(-AREA.z / 2, AREA.z / 2), v: rnd(speed[0], speed[1]),
    ph: rnd(0, 6.28), r: rnd(0, 6.28),
  })), [count, speed]);
  const colors = useMemo(() => {
    const list = Array.isArray(color) ? color : [color];
    return p.map((_, i) => new THREE.Color(list[i % list.length]));
  }, [p, color]);
  const ready = useRef(false);
  useFrame(({ clock }, dt) => {
    const im = ref.current;
    if (!im) return;
    const t = clock.elapsedTime, d = Math.min(dt, 0.05);
    for (let i = 0; i < p.length; i++) {
      const q = p[i];
      q.y -= q.v * d;
      if (q.y < 0) { q.y = AREA.top; q.x = rnd(-AREA.x / 2, AREA.x / 2); q.z = rnd(-AREA.z / 2, AREA.z / 2); }
      m.position.set(q.x + Math.sin(t * 0.8 + q.ph) * sway, q.y, q.z + Math.cos(t * 0.6 + q.ph) * sway * 0.6);
      if (shape === 'streak') m.rotation.set(0.12, 0, 0.08);
      else m.rotation.set(t * spin + q.r, t * spin * 0.7 + q.ph, q.r);
      m.updateMatrix();
      im.setMatrixAt(i, m.matrix);
      if (!ready.current) im.setColorAt(i, colors[i]);
    }
    ready.current = true;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      {shape === 'streak' ? <boxGeometry args={size} /> : shape === 'flake' ? <icosahedronGeometry args={[size[0], 0]} /> : <planeGeometry args={[size[0], size[1]]} />}
      <meshStandardMaterial transparent opacity={opacity} side={THREE.DoubleSide} roughness={0.6} depthWrite={shape !== 'streak'} />
    </instancedMesh>
  );
}

/** Soft cumulus: clusters of flattened spheres, drifting east, wrapping around. */
function Clouds({ amount, dark, night }: { amount: number; dark: number; night: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const PER = 6;
  const clouds = useMemo(() => Array.from({ length: amount }, (_, i) => ({
    x: rnd(-110, 110), y: rnd(34, 48), z: rnd(-90, 40) - (i % 2) * 20, v: rnd(0.6, 1.4), s: rnd(5, 9),
    puffs: Array.from({ length: PER }, () => [rnd(-1.6, 1.6), rnd(-0.2, 0.6), rnd(-0.8, 0.8), rnd(0.55, 1)] as const),
  })), [amount]);
  const m = useMemo(() => new THREE.Object3D(), []);
  useFrame((_, dt) => {
    const im = ref.current;
    if (!im) return;
    let k = 0;
    for (const c of clouds) {
      c.x += c.v * Math.min(dt, 0.05);
      if (c.x > 120) c.x = -120;
      for (const [px, py, pz, ps] of c.puffs) {
        m.position.set(c.x + px * c.s, c.y + py * c.s * 0.5, c.z + pz * c.s);
        m.scale.set(c.s * ps * 1.25, c.s * ps * 0.62, c.s * ps);
        m.updateMatrix();
        im.setMatrixAt(k++, m.matrix);
      }
    }
    im.count = k;
    im.instanceMatrix.needsUpdate = true;
  });
  const col = new THREE.Color(night ? '#3b4256' : '#ffffff').lerp(new THREE.Color('#8f98a6'), dark);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, amount * PER]} frustumCulled={false}>
      <sphereGeometry args={[1, 16, 12]} />
      <meshStandardMaterial color={col} roughness={1} transparent opacity={night ? 0.55 : 0.92} />
    </instancedMesh>
  );
}

export function Weather({ env, lite }: { env: Env; lite: boolean }) {
  const n = (x: number) => Math.round(x * (lite ? 0.4 : 1)); // phones get fewer particles
  const night = env.daylight < 0.25;
  const w = env.weather, s = env.season;
  return (
    <>
      <Clouds amount={w === 'clear' ? 5 : w === 'cloudy' ? 14 : w === 'fog' ? 8 : 16} dark={w === 'rain' ? 0.75 : w === 'cloudy' ? 0.25 : w === 'snow' ? 0.15 : 0} night={night} />
      {w === 'rain' && <Particles count={n(1600)} color="#a9c1da" size={[0.04, 1.1, 0.04]} speed={[34, 46]} sway={0} spin={0} opacity={0.55} shape="streak" />}
      {w === 'snow' && <Particles count={n(1400)} color="#ffffff" size={[0.14, 0, 0]} speed={[2.2, 4]} sway={1.6} spin={0.6} shape="flake" />}
      {s === 'spring' && w !== 'rain' && <Particles count={n(220)} color={['#f8bfd0', '#fbd6e1', '#ffffff']} size={[0.34, 0.24, 0]} speed={[1.6, 3]} sway={2.4} spin={1.8} shape="petal" />}
      {s === 'autumn' && <Particles count={n(240)} color={['#e08a3c', '#d4612f', '#f0b64a', '#b9562a']} size={[0.42, 0.3, 0]} speed={[1.8, 3.4]} sway={3} spin={2.2} shape="petal" />}
    </>
  );
}
