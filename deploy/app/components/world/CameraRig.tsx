'use client';
// Camera language after business-world template/src/world/core/CameraRig.tsx (FOV 35):
//   overview ~38° pitch 3/4 view · top ~80° · focus ~32° pitch, closer · every change is a damped glide.
// The user always wins: any drag / wheel cancels a glide. Idle 45 s -> slow tour (orbit); TV mode = always touring.
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';

const DEG = Math.PI / 180;
export type Preset = 'overview' | 'top' | 'focus';
export interface CamGoal { x: number; z: number; preset: Preset; azimuth?: number; y?: number; zoom?: number }
const IDLE_TOUR_AFTER = 45_000;

export function CameraRig({ goal, tv, still }: { goal: CamGoal; tv: boolean; still: boolean }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const { camera, invalidate } = useThree();
  const glide = useRef<{ target: THREE.Vector3; pos: THREE.Vector3 } | null>(null);
  const lastInput = useRef(performance.now());

  useEffect(() => {
    const c = controls.current;
    const pitch = goal.preset === 'top' ? 80 * DEG : goal.preset === 'focus' ? 26 * DEG : 27 * DEG;
    // phones (portrait) need more distance to fit the ring of landmarks across the narrow width
    const narrow = typeof window !== 'undefined' && window.innerWidth < 700 ? 1.45 : 1;
    const dist = (goal.preset === 'focus' ? 34 : goal.preset === 'top' ? 120 : 86) * narrow * (goal.zoom ?? 1);
    const cur = camera.position.clone().sub(c ? c.target : new THREE.Vector3());
    const az = goal.azimuth ?? (goal.preset === 'top' ? 0 : Math.atan2(cur.x, cur.z) || 0.5);
    const target = new THREE.Vector3(goal.x, goal.y ?? (goal.preset === 'focus' ? 3 : 6), goal.z);
    const dir = new THREE.Vector3(Math.cos(pitch) * Math.sin(az), Math.sin(pitch), Math.cos(pitch) * Math.cos(az));
    glide.current = { target, pos: target.clone().add(dir.multiplyScalar(dist)) };
    if (still && c) { c.target.copy(target); camera.position.copy(glide.current.pos); glide.current = null; c.update(); }
    invalidate();
  }, [goal, camera, still, invalidate]);

  useFrame((_, dt) => {
    const c = controls.current;
    if (!c) return;
    const g = glide.current;
    if (g) {
      const k = 1 - Math.exp(-dt * 3);
      c.target.lerp(g.target, k);
      camera.position.lerp(g.pos, k);
      if (camera.position.distanceTo(g.pos) < 0.05) glide.current = null;
    }
    c.autoRotate = !still && (tv || performance.now() - lastInput.current > IDLE_TOUR_AFTER);
    c.update();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping={!still}
      dampingFactor={0.08}
      autoRotateSpeed={0.35}
      minDistance={12}
      maxDistance={220}
      maxPolarAngle={84 * DEG}
      onStart={() => { glide.current = null; lastInput.current = performance.now(); }}
      onChange={() => { lastInput.current = performance.now(); }}
    />
  );
}
