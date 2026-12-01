'use client';
// Factory -> Live -> 3D World. Loaded with next/dynamic (ssr:false) so three.js only ships when this view opens.
// The floor (Rooms.tsx) is generated from the live snapshot: numbered rooms in pipeline order around a Brand Brain,
// a video wall of finished pieces, the shipping dock, a growth tower and a wall calendar. Services (RunPod,
// Claude, Postiz…) stand on an outer arc, brands as banners on the front edge; packets fly between them.
// Pick a room -> the HUD opens its panel and the camera flies there. Reduced motion: still scene, no packets,
// no bloom, frameloop on demand.
import { Canvas } from '@react-three/fiber';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import { useMemo, useState } from 'react';
import type { Command } from '@/lib/command';
import { CameraRig, type CamGoal, type Preset } from './CameraRig';
import { FlowLayer } from './FlowLayer';
import { Label, LabelFrame } from './Label';
import { PerfProbe } from './PerfProbe';
import { Floor } from './Rooms';
import { useWorld } from './store';
import { districtPos, facing, landmarkPos, PLACES, roomOf, type WorldSpec } from './spec';

export interface World3DProps {
  spec: WorldSpec;
  snap: Command;
  room: string | null;
  onRoom: (r: string) => void;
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

function Scene({ spec, snap, room, onRoom, onPick, reduced, tv, preset, perf }: Omit<World3DProps, 'onFail'>) {
  const goal = useMemo<CamGoal>(() => {
    // overview: straight on, like walking up to the stage
    if (preset !== 'focus' || !room) return { x: 0, z: -10, preset: preset === 'focus' ? 'overview' : preset, azimuth: preset === 'top' ? 0 : 0.0001 };
    const r = roomOf(room);
    const p = r ? r.pos : (PLACES as Record<string, { pos: [number, number] }>)[room]?.pos;
    // a room: look into it, from the side it opens to
    if (!p) return { x: 0, z: -10, preset: 'overview', azimuth: 0.0001 };
    const az = facing(p[0], p[1]);
    // the room panel covers the right of the view on wide screens: aim right of the room so it sits left of the panel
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

  return (
    <>
      <color attach="background" args={['#05040a']} />
      <fog attach="fog" args={['#05040a', 110, 230]} />
      <hemisphereLight args={['#c4b5fd', '#05040a', 0.55]} />
      <directionalLight position={[20, 40, 30]} intensity={0.9} color="#e9d5ff" />
      <pointLight position={[0, 14, -2]} intensity={180} distance={60} color="#a855f7" />
      <CameraRig goal={goal} tv={tv} still={reduced} />
      <LabelFrame />
      <PerfProbe perf={perf} />

      <Floor c={snap} room={room} onRoom={onRoom} onPick={onPick} />

      {/* services on the outer arc */}
      {spec.landmarks.map((l, i) => {
        const [x, z] = landmarkPos(i, spec.landmarks.length);
        const c = KIND_COLOR[l.kind];
        const h = l.kind === 'gpu' ? 7 : l.kind === 'model' ? 6 : 4;
        return (
          <group key={l.id}>
            <mesh position={[x, h / 2, z]} onClick={(e) => { e.stopPropagation(); onPick(`landmark:${l.id}`); }}>
              <cylinderGeometry args={[1.3, 1.6, h, 6]} />
              <meshStandardMaterial color="#120c22" emissive={c} emissiveIntensity={l.dim ? 0.15 : 0.6} transparent={l.dim} opacity={l.dim ? 0.4 : 1} />
            </mesh>
            <Label position={[x, h + 0.4, z]} title={l.label} sub={l.dim ? 'coming' : undefined} kind="landmark" color={c} maxDistance={140} onClick={() => onPick(`landmark:${l.id}`)} />
          </group>
        );
      })}
      {/* brands: banners on the front edge */}
      {spec.districts.map((d, i) => {
        const [x, z] = districtPos(i, spec.districts.length);
        return (
          <group key={d.id}>
            <mesh position={[x, 2.2, z]} onClick={(e) => { e.stopPropagation(); onPick(`brand:${d.id}`); }}>
              <boxGeometry args={[8, 3, 0.3]} />
              <meshStandardMaterial color="#0d0a18" emissive={d.color} emissiveIntensity={0.35} />
            </mesh>
            <Label position={[x, 4.2, z]} title={d.name} sub="brand" kind="district" color={d.color} onClick={() => onPick(`brand:${d.id}`)} />
          </group>
        );
      })}

      {!reduced && <FlowLayer spec={spec} />}
      {!reduced && (
        <EffectComposer multisampling={0}>
          <Bloom intensity={1.1} luminanceThreshold={0.35} luminanceSmoothing={0.3} mipmapBlur />
        </EffectComposer>
      )}
      {!connected && <Label position={[0, 20, -4]} title="Reconnecting…" kind="floor" />}
    </>
  );
}

export default function World3D(props: World3DProps) {
  const [dpr] = useState(() => Math.min(1.75, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1));
  return (
    <div className="cc-world" data-world="3d">
      <Canvas
        dpr={dpr}
        camera={{ fov: 35, position: [0, 70, 80], near: 0.5, far: 500 }}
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
