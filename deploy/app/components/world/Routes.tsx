'use client';
// Connections that read well: smooth curves, not straight wires.
//  - Brand Brain -> every room's sign: a soft arc with a violet-to-coral gradient and dashes flowing towards the
//    room (the brain feeding it), plus one bright bead riding each arc.
//  - The pipeline road: one curve through the rooms in order (1 -> 6) at floor level, a pale ribbon with chevron
//    dashes moving downstream and beads whose number follows how busy the floor is.
import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Command } from '@/lib/command';
import { PAL } from './env';
import { facing, PLACES, ROOMS } from './spec';

const BRAIN_Y = 16;
const SIGN_Y = 8.1;

/** Front-centre of a room (where its sign hangs) in world space. */
function signPoint(r: (typeof ROOMS)[number], y: number): THREE.Vector3 {
  const a = facing(r.pos[0], r.pos[1]);
  return new THREE.Vector3(r.pos[0] + Math.sin(a) * 4.5, y, r.pos[1] + Math.cos(a) * 4.5);
}

type DashedLine = { material: { dashOffset: number } };

function FlowArc({ curve, from, to, speed, width = 2 }: { curve: THREE.Curve<THREE.Vector3>; from: string; to: string; speed: number; width?: number }) {
  const pts = useMemo(() => curve.getPoints(60), [curve]);
  const colors = useMemo(() => {
    const a = new THREE.Color(from), b = new THREE.Color(to);
    return pts.map((_, i) => a.clone().lerp(b, i / (pts.length - 1)).toArray() as [number, number, number]);
  }, [pts, from, to]);
  const line = useRef<DashedLine>(null);
  const bead = useRef<THREE.Mesh>(null);
  const phase = useMemo(() => Math.random(), []);
  useFrame(({ clock }, dt) => {
    if (line.current) line.current.material.dashOffset -= dt * speed;
    if (bead.current) bead.current.position.copy(curve.getPointAt((clock.elapsedTime * 0.12 * speed + phase) % 1));
  });
  return (
    <group>
      <Line ref={line as never} points={pts} vertexColors={colors} lineWidth={width} dashed dashSize={1.1} gapSize={0.7} transparent opacity={0.9} />
      <Line points={pts} vertexColors={colors} lineWidth={width * 3.2} transparent opacity={0.12} />
      <mesh ref={bead}>
        <sphereGeometry args={[0.32, 16, 12]} />
        <meshStandardMaterial color="#ffffff" emissive={to} emissiveIntensity={2.2} toneMapped={false} />
      </mesh>
    </group>
  );
}

function PipelineRoad({ busy }: { busy: number }) {
  const curve = useMemo(() => new THREE.CatmullRomCurve3(ROOMS.map((r) => signPoint(r, 0.12)).map((p) => {
    // run along the room fronts, a little in front of them
    const a = Math.atan2(46 - p.z, -p.x);
    return new THREE.Vector3(p.x + Math.cos(a) * 3.5, 0.12, p.z + Math.sin(a) * 3.5);
  }), false, 'centripetal', 0.5), []);
  const ribbon = useMemo(() => new THREE.TubeGeometry(curve, 160, 0.9, 6, false), [curve]);
  const beads = useRef<THREE.InstancedMesh>(null);
  const N = 24;
  const m = useMemo(() => new THREE.Object3D(), []);
  const pts = useMemo(() => curve.getPoints(160), [curve]);
  const dash = useRef<DashedLine>(null);
  useFrame(({ clock }, dt) => {
    if (dash.current) dash.current.material.dashOffset -= dt * 1.6;
    const im = beads.current;
    if (!im) return;
    const shown = Math.max(3, Math.min(N, 3 + busy));
    for (let i = 0; i < N; i++) {
      const t = (clock.elapsedTime * 0.035 + i / N) % 1;
      m.position.copy(curve.getPointAt(t)).setY(0.75);
      m.scale.setScalar(i < shown ? 1 : 0.0001);
      m.updateMatrix();
      im.setMatrixAt(i, m.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <mesh geometry={ribbon} scale={[1, 0.08, 1]} receiveShadow>
        <meshStandardMaterial color="#efe9ff" roughness={0.5} />
      </mesh>
      <Line ref={dash as never} points={pts.map((p) => p.clone().setY(0.3))} color={PAL.violet} lineWidth={2.4} dashed dashSize={0.9} gapSize={1.3} />
      <instancedMesh ref={beads} args={[undefined, undefined, N]}>
        <sphereGeometry args={[0.42, 16, 12]} />
        <meshStandardMaterial color="#ffffff" emissive={PAL.coral} emissiveIntensity={1.8} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

export function Routes({ c }: { c: Command }) {
  const [bx, bz] = PLACES.brain.pos;
  const brain = new THREE.Vector3(bx, BRAIN_Y, bz);
  const arcs = useMemo(() => ROOMS.map((r) => {
    const end = signPoint(r, SIGN_Y + 1.6);
    const mid = brain.clone().lerp(end, 0.5).setY(BRAIN_Y + 5); // rise first, then fall onto the sign
    return { id: r.id, curve: new THREE.QuadraticBezierCurve3(brain.clone(), mid, end) };
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const busy = c.factory.stations.reduce((a, s) => a + s.running, 0);
  return (
    <group>
      {arcs.map((a) => <FlowArc key={a.id} curve={a.curve} from={PAL.violet} to={PAL.coral} speed={1.4} />)}
      <PipelineRoad busy={busy} />
    </group>
  );
}
