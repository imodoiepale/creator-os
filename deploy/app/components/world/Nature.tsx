'use client';
// The grounds around the studio: a seasonal lawn, a paved plaza, rows of trees whose canopies follow the season
// (blossom, green, amber, snow), planters, and lamp posts that switch on as the sun goes down. Trees are two
// InstancedMeshes (trunks + canopies) whatever their number.
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { CANOPY, GROUND, PAL, type Env } from './env';

interface Tree { x: number; z: number; s: number; c: number }

function trees(): Tree[] {
  const out: Tree[] = [];
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // an outer ring behind and around the floor, thinned in front so the camera sees in
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const front = Math.sin(a) > 0.35; // +z side = towards the camera
    if (front && i % 3) continue;
    const rx = 86 + r() * 14, rz = 62 + r() * 12;
    out.push({ x: Math.cos(a) * rx, z: Math.sin(a) * rz - 8, s: 0.8 + r() * 0.7, c: Math.floor(r() * 4) });
  }
  // an avenue along the front path
  for (let i = -4; i <= 4; i++) if (i !== 0) out.push({ x: i * 13, z: 32, s: 0.75, c: Math.abs(i) % 4 });
  return out;
}

function Trees({ env }: { env: Env }) {
  const list = useMemo(trees, []);
  const trunks = useRef<THREE.InstancedMesh>(null);
  const crowns = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Object3D();
    const col = new THREE.Color();
    const pal = CANOPY[env.season];
    list.forEach((t, i) => {
      m.position.set(t.x, 1.6 * t.s, t.z); m.scale.set(t.s, t.s, t.s); m.rotation.set(0, i, 0); m.updateMatrix();
      trunks.current?.setMatrixAt(i, m.matrix);
      m.position.set(t.x, 4.4 * t.s, t.z); m.scale.set(2.6 * t.s, 3 * t.s, 2.6 * t.s); m.updateMatrix();
      crowns.current?.setMatrixAt(i, m.matrix);
      crowns.current?.setColorAt(i, col.set(pal[t.c % pal.length]));
    });
    for (const im of [trunks.current, crowns.current]) {
      if (!im) continue;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  }, [list, env.season]);
  return (
    <>
      <instancedMesh ref={trunks} args={[undefined, undefined, list.length]} castShadow>
        <cylinderGeometry args={[0.22, 0.32, 3.2, 8]} />
        <meshStandardMaterial color="#8a6a4b" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={crowns} args={[undefined, undefined, list.length]} castShadow>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial roughness={0.85} flatShading />
      </instancedMesh>
    </>
  );
}

/** Lamp posts along the front walk; the bulbs glow and a few cast warm light once the sun is low. */
function Lamps({ env }: { env: Env }) {
  const on = env.daylight < 0.45;
  const xs = [-52, -39, -26, -13, 0, 13, 26, 39, 52];
  return (
    <group>
      {xs.map((x, i) => (
        <group key={x} position={[x, 0, 26]}>
          <mesh position={[0, 2.6, 0]} castShadow><cylinderGeometry args={[0.08, 0.12, 5.2, 8]} /><meshStandardMaterial color={PAL.graphite} metalness={0.6} roughness={0.35} /></mesh>
          <mesh position={[0, 5.3, 0]}><sphereGeometry args={[0.34, 16, 12]} /><meshStandardMaterial color="#fff3d6" emissive="#ffcf7a" emissiveIntensity={on ? 3 : 0} /></mesh>
          {on && i % 2 === 0 && <pointLight position={[0, 5, 0]} intensity={60} distance={22} color="#ffcf8a" />}
        </group>
      ))}
    </group>
  );
}

export function Nature({ env }: { env: Env }) {
  const lawn = GROUND[env.season];
  return (
    <group>
      {/* lawn */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <circleGeometry args={[150, 72]} />
        <meshStandardMaterial color={lawn} roughness={1} />
      </mesh>
      {/* the paved plaza the studio stands on */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -6]} receiveShadow>
        <planeGeometry args={[124, 70]} />
        <meshStandardMaterial color={env.season === 'winter' && env.weather === 'snow' ? '#f3f6f9' : '#e9e0d0'} roughness={0.75} />
      </mesh>
      <gridHelper args={[124, 31, '#d6cbb7', '#ddd3c2']} position={[0, 0, -6]} />
      {/* front walk */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 26]} receiveShadow>
        <planeGeometry args={[124, 6]} /><meshStandardMaterial color="#d8ccb6" roughness={0.8} />
      </mesh>
      <Trees env={env} />
      <Lamps env={env} />
    </group>
  );
}
