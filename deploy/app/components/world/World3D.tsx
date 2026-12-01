'use client';
// Factory -> Live -> 3D World. Loaded with next/dynamic (ssr:false) so three.js only ships when this view opens.
// The scene is generated from the live snapshot (spec.ts buildSpec): brands = districts on the outer ring,
// services = landmarks on the inner ring, stations = machines snaking across the middle, hops = packet flows.
// Click anything -> onPick("<kind>:<id>") opens the DetailSheet. Reduced motion: no packets, no tour, no bloom,
// frameloop on demand (a still scene).
import { Canvas, useFrame } from '@react-three/fiber';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import { useMemo, useRef, useState } from 'react';
import type * as THREE from 'three';
import { CameraRig, type CamGoal, type Preset } from './CameraRig';
import { FlowLayer } from './FlowLayer';
import { Label, LabelFrame } from './Label';
import { PerfProbe } from './PerfProbe';
import { getState, useWorld } from './store';
import { districtPos, futurePos, FUTURE, landmarkPos, posOf, stationPos, WHERE_COLOR, type WorldSpec } from './spec';

export interface World3DProps {
  spec: WorldSpec;
  selected: string | null;
  onPick: (d: string) => void;
  reduced: boolean;
  tv: boolean;
  preset: Preset;
  perf?: boolean;
  onFail: () => void;
}

const KIND_COLOR: Record<string, string> = {
  storage: '#4f9cf7', gpu: '#8b5cf6', model: '#e0895a', voice: '#f472b6', publish: '#2dd4bf', platform: '#ef4f6e', chat: '#22c55e', farm: '#64748b',
};

function Pulse({ id, x, z, color, h, fx }: { id: string; x: number; z: number; color: string; h: number; fx: 'landmark' | 'station' }) {
  const ring = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const r = ring.current;
    if (!r) return;
    const s = getState();
    const at = (fx === 'landmark' ? s.landmarkFx : s.stationFx)[id];
    const t = at ? (performance.now() - at) / 900 : 9;
    r.visible = t < 1;
    if (t < 1) { r.scale.setScalar(1 + t * 2.2); (r.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - t); }
  });
  return (
    <mesh ref={ring} position={[x, h + 0.05, z]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
      <ringGeometry args={[2.2, 2.6, 40]} />
      <meshBasicMaterial color={color} transparent opacity={0} toneMapped={false} />
    </mesh>
  );
}

function Scene({ spec, selected, onPick, reduced, tv, preset, perf }: Omit<World3DProps, 'onFail'>) {
  const goal = useMemo<CamGoal>(() => {
    if (!selected || preset !== 'focus') return { x: 0, z: 0, preset: preset === 'focus' ? 'overview' : preset };
    const [kind, id] = selected.split(/:(.*)/s);
    const key = kind === 'station' ? id : kind === 'landmark' ? `landmark:${id}` : kind === 'brand' ? `brand:${id}` : '';
    const [x, z] = key ? posOf(spec, key) : [0, 0];
    return { x, z, preset: key ? 'focus' : 'overview' };
  }, [selected, preset, spec]);
  const connected = useWorld((s) => s.connected);

  return (
    <>
      <color attach="background" args={['#0b0f17']} />
      <fog attach="fog" args={['#0b0f17', 90, 190]} />
      <hemisphereLight args={['#c7d2fe', '#0b0f17', 0.9]} />
      <directionalLight position={[30, 50, 20]} intensity={1.4} />
      <CameraRig goal={goal} tv={tv} still={reduced} />
      <LabelFrame />
      <PerfProbe perf={perf} />

      {/* ground + the factory floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} onClick={(e) => { e.stopPropagation(); onPick(''); }}>
        <circleGeometry args={[58, 64]} />
        <meshStandardMaterial color="#121826" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[40, 19]} />
        <meshStandardMaterial color="#1a2233" />
      </mesh>

      {/* stations (departments): height ~ items waiting */}
      {spec.departments.map((d, i) => {
        const [x, z] = stationPos(i);
        const h = 1.2 + Math.min(6, Math.log2(1 + d.count) * 1.6);
        const color = WHERE_COLOR[d.where];
        const sel = selected === `station:${d.id}`;
        return (
          <group key={d.id}>
            <mesh position={[x, h / 2, z]} onClick={(e) => { e.stopPropagation(); onPick(`station:${d.id}`); }}>
              <boxGeometry args={[4, h, 4]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={d.running ? 0.55 : sel ? 0.4 : 0.12} />
            </mesh>
            {d.failed > 0 && (
              <mesh position={[x + 1.6, h + 0.6, z - 1.6]}>
                <sphereGeometry args={[0.45, 12, 10]} />
                <meshBasicMaterial color="#ff3b5c" toneMapped={false} />
              </mesh>
            )}
            <Pulse id={d.id} x={x} z={z} color={color} h={0} fx="station" />
            <Label position={[x, h + 0.4, z]} title={d.name} sub={`${d.count}${d.running ? ` · ${d.running} running` : ''}${d.failed ? ` · ${d.failed} failed` : ''}`}
              kind="site" color={color} active={sel} onClick={() => onPick(`station:${d.id}`)} />
          </group>
        );
      })}
      {/* belts between stations */}
      {spec.departments.slice(0, -1).map((d, i) => {
        const [ax, az] = stationPos(i), [bx, bz] = stationPos(i + 1);
        const len = Math.hypot(bx - ax, bz - az) - 4;
        return (
          <mesh key={`belt-${d.id}`} position={[(ax + bx) / 2, 0.15, (az + bz) / 2]} rotation={[0, -Math.atan2(bz - az, bx - ax), 0]}>
            <boxGeometry args={[len, 0.3, 1.2]} />
            <meshStandardMaterial color="#2b3548" />
          </mesh>
        );
      })}
      {/* stations still to come: dim pads */}
      {FUTURE.map((f, i) => {
        const [x, z] = futurePos(i);
        return (
          <group key={f.id}>
            <mesh position={[x, 0.2, z]}><boxGeometry args={[4, 0.4, 3]} /><meshStandardMaterial color="#1f2937" /></mesh>
            <Label position={[x, 0.6, z]} title={f.name} sub="coming" kind="floor" maxDistance={70} />
          </group>
        );
      })}

      {/* landmarks */}
      {spec.landmarks.map((l, i) => {
        const [x, z] = landmarkPos(i, spec.landmarks.length);
        const c = KIND_COLOR[l.kind];
        const sel = selected === `landmark:${l.id}`;
        const h = l.kind === 'gpu' ? 6 : l.kind === 'model' ? 5 : 3.5;
        return (
          <group key={l.id}>
            <mesh position={[x, h / 2, z]} onClick={(e) => { e.stopPropagation(); onPick(`landmark:${l.id}`); }}>
              {l.kind === 'platform' || l.kind === 'chat' ? <cylinderGeometry args={[1.6, 2, h, 20]} /> : <boxGeometry args={[3.4, h, 3.4]} />}
              <meshStandardMaterial color={c} emissive={c} emissiveIntensity={sel ? 0.5 : 0.15} transparent={l.dim} opacity={l.dim ? 0.35 : 1} />
            </mesh>
            <Pulse id={l.id} x={x} z={z} color={c} h={0} fx="landmark" />
            <Label position={[x, h + 0.4, z]} title={l.label} sub={l.dim ? 'coming' : undefined} kind="landmark" color={c} active={sel} onClick={() => onPick(`landmark:${l.id}`)} />
          </group>
        );
      })}

      {/* districts (brands) */}
      {spec.districts.map((d, i) => {
        const [x, z] = districtPos(i, spec.districts.length);
        const sel = selected === `brand:${d.id}`;
        return (
          <group key={d.id}>
            <mesh position={[x, 0.08, z]} rotation={[-Math.PI / 2, 0, 0]} onClick={(e) => { e.stopPropagation(); onPick(`brand:${d.id}`); }}>
              <circleGeometry args={[7, 40]} />
              <meshStandardMaterial color={d.color} emissive={d.color} emissiveIntensity={sel ? 0.35 : 0.08} transparent opacity={0.55} />
            </mesh>
            {[0, 1, 2, 3, 4].map((k) => (
              <mesh key={k} position={[x + Math.cos(k * 1.26) * 3.6, 1 + (k % 3), z + Math.sin(k * 1.26) * 3.6]}>
                <boxGeometry args={[1.6, 2 + (k % 3) * 2, 1.6]} />
                <meshStandardMaterial color="#334155" />
              </mesh>
            ))}
            <Label position={[x, 5.5, z]} title={d.name} sub="brand" kind="district" color={d.color} active={sel} onClick={() => onPick(`brand:${d.id}`)} />
          </group>
        );
      })}

      {!reduced && <FlowLayer spec={spec} />}
      {!reduced && (
        <EffectComposer multisampling={0}>
          <Bloom intensity={0.7} luminanceThreshold={0.55} mipmapBlur />
        </EffectComposer>
      )}
      {!connected && <Label position={[0, 9, 0]} title="Reconnecting…" kind="floor" />}
    </>
  );
}

export default function World3D(props: World3DProps) {
  const [dpr] = useState(() => Math.min(1.75, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1));
  return (
    <div className="cc-world" data-world="3d">
      <Canvas
        dpr={dpr}
        camera={{ fov: 35, position: [50, 55, 60], near: 0.5, far: 400 }}
        frameloop={props.reduced ? 'demand' : 'always'}
        gl={{ antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false }}
        onCreated={({ gl }) => { gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); props.onFail(); }); }}
        fallback={<div className="empty small">WebGL is off on this device.</div>}
      >
        <Scene {...props} />
      </Canvas>
    </div>
  );
}
