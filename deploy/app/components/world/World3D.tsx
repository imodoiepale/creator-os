'use client';
// Factory -> Live -> 3D World. Loaded with next/dynamic (ssr:false) so three.js only ships when this view opens.
// A light, realistic studio campus generated from the live snapshot: numbered rooms in pipeline order around a
// Brand Brain (Rooms.tsx), curved flowing routes (Routes.tsx), seasonal grounds with lamps (Nature.tsx), sky,
// sun and shadows from the viewer's clock (Atmosphere.tsx), weather and season particles (Weather.tsx).
// Pick a room -> its panel opens and the camera flies there. Reduced motion: still scene, no particles or
// packets, no bloom, frameloop on demand.
import { Canvas } from '@react-three/fiber';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { Command } from '@/lib/command';
import { Atmosphere } from './Atmosphere';
import { CameraRig, type CamGoal, type Preset } from './CameraRig';
import { envAt, PAL, type EnvPick } from './env';
import { FlowLayer } from './FlowLayer';
import { Label, LabelFrame } from './Label';
import { Nature } from './Nature';
import { PerfProbe } from './PerfProbe';
import { Floor } from './Rooms';
import { Routes } from './Routes';
import { useWorld } from './store';
import { districtPos, facing, landmarkPos, PLACES, roomOf, type WorldSpec } from './spec';
import { Weather } from './Weather';

export interface World3DProps {
  spec: WorldSpec;
  snap: Command;
  room: string | null;
  onRoom: (r: string) => void;
  onPick: (d: string) => void;
  reduced: boolean;
  tv: boolean;
  preset: Preset;
  pick: EnvPick;
  perf?: boolean;
  onFail: () => void;
}

const KIND_COLOR: Record<string, string> = {
  storage: '#4f9cf7', gpu: '#7c5cff', model: '#ff7a59', voice: '#e14fa0', publish: '#2fb38a', platform: '#e8b04a', chat: '#22a06b', farm: '#9aa3b5',
};

/** The clock, ticking once a minute (the sun moves; a re-render per minute is plenty). */
function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t); }, []);
  return now;
}

function Scene({ spec, snap, room, onRoom, onPick, reduced, tv, preset, pick, perf }: Omit<World3DProps, 'onFail'>) {
  const now = useMinute();
  const env = useMemo(() => envAt(now, pick), [now, pick]);
  const lite = typeof window !== 'undefined' && window.innerWidth < 700;
  const goal = useMemo<CamGoal>(() => {
    // overview: straight on, like walking up to the studio
    if (preset !== 'focus' || !room) return { x: 0, z: -10, preset: preset === 'focus' ? 'overview' : preset, azimuth: preset === 'top' ? 0 : 0.0001 };
    const r = roomOf(room);
    const p = r ? r.pos : (PLACES as Record<string, { pos: [number, number] }>)[room]?.pos;
    if (!p) return { x: 0, z: -10, preset: 'overview', azimuth: 0.0001 };
    const az = facing(p[0], p[1]);
    // the room panel covers the right of the view on wide screens: aim right of the room so it sits left of it;
    // on phones it covers the bottom half instead: aim nearer the viewer so the room rises into the top half
    const wide = typeof window === 'undefined' || window.innerWidth >= 700;
    const shift = wide ? 7 : 0, toward = wide ? 0 : 9;
    const tall = room === 'growth' || room === 'calendar';
    return {
      x: p[0] + Math.cos(az) * shift + Math.sin(az) * toward, z: p[1] - Math.sin(az) * shift + Math.cos(az) * toward,
      preset: 'focus', azimuth: az, y: tall ? 8 : undefined, zoom: tall ? 1.45 : 1,
    };
  }, [room, preset]);
  const connected = useWorld((s) => s.connected);
  const night = 1 - env.daylight;

  return (
    <>
      <Atmosphere env={env} shadows={!lite} />
      <CameraRig goal={goal} tv={tv} still={reduced} />
      <LabelFrame />
      <PerfProbe perf={perf} />

      <Nature env={env} />
      <Floor c={snap} env={env} room={room} onRoom={onRoom} onPick={onPick} />
      <Routes c={snap} />

      {/* services on an arc behind the campus: slim white pylons with an accent cap */}
      {spec.landmarks.map((l, i) => {
        const [x, z] = landmarkPos(i, spec.landmarks.length);
        const c = KIND_COLOR[l.kind];
        const h = l.kind === 'gpu' ? 8 : l.kind === 'model' ? 7 : 5;
        return (
          <group key={l.id} onClick={(e) => { e.stopPropagation(); onPick(`landmark:${l.id}`); }}>
            <mesh position={[x, h / 2, z]} castShadow receiveShadow>
              <cylinderGeometry args={[1.1, 1.5, h, 24]} />
              <meshStandardMaterial color={PAL.plaster} roughness={0.6} transparent={l.dim} opacity={l.dim ? 0.45 : 1} />
            </mesh>
            <mesh position={[x, h + 0.35, z]}>
              <cylinderGeometry args={[1.15, 1.15, 0.7, 24]} />
              <meshStandardMaterial color={c} emissive={c} emissiveIntensity={(l.dim ? 0.1 : 0.35) + night * 0.9} toneMapped={false} />
            </mesh>
            <Label position={[x, h + 1.2, z]} title={l.label} sub={l.dim ? 'coming' : undefined} kind="landmark" color={c} maxDistance={150} onClick={() => onPick(`landmark:${l.id}`)} />
          </group>
        );
      })}
      {/* brands: banners on the front walk */}
      {spec.districts.map((d, i) => {
        const [x, z] = districtPos(i, spec.districts.length);
        return (
          <group key={d.id} position={[x, 0, z]} onClick={(e) => { e.stopPropagation(); onPick(`brand:${d.id}`); }}>
            {[-3.6, 3.6].map((s) => <mesh key={s} position={[s, 2, 0]} castShadow><cylinderGeometry args={[0.08, 0.08, 4, 8]} /><meshStandardMaterial color={PAL.graphite} metalness={0.6} roughness={0.3} /></mesh>)}
            <mesh position={[0, 2.9, 0]} castShadow><boxGeometry args={[7, 1.9, 0.12]} /><meshStandardMaterial color="#ffffff" roughness={0.5} /></mesh>
            <mesh position={[0, 2.05, 0.07]}><boxGeometry args={[7, 0.2, 0.02]} /><meshStandardMaterial color={d.color} emissive={d.color} emissiveIntensity={0.3 + night} /></mesh>
            <Label position={[0, 4.4, 0]} title={d.name} sub="brand" kind="district" color={d.color} onClick={() => onPick(`brand:${d.id}`)} />
          </group>
        );
      })}

      {!reduced && <FlowLayer spec={spec} />}
      {!reduced && <Weather env={env} lite={lite} />}
      {!reduced && (
        <EffectComposer multisampling={0}>
          <Bloom intensity={0.35 + night * 0.9} luminanceThreshold={0.92 - night * 0.5} luminanceSmoothing={0.25} mipmapBlur />
          <Vignette offset={0.25} darkness={0.35 + night * 0.25} />
        </EffectComposer>
      )}
      {!connected && <Label position={[0, 22, -4]} title="Reconnecting…" kind="floor" />}
    </>
  );
}

export default function World3D(props: World3DProps) {
  const [dpr] = useState(() => Math.min(1.75, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1));
  return (
    <div className="cc-world" data-world="3d">
      <Canvas
        dpr={dpr}
        shadows={{ type: THREE.PCFSoftShadowMap }}
        camera={{ fov: 35, position: [0, 60, 90], near: 0.5, far: 900 }}
        frameloop={props.reduced ? 'demand' : 'always'}
        gl={{ antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.9 }}
        onCreated={({ gl }) => { gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); props.onFail(); }); }}
        fallback={<div className="empty small">WebGL is off on this device.</div>}
      >
        <Scene {...props} />
      </Canvas>
    </div>
  );
}
