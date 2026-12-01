'use client';
// The studio floor in a light, premium look: numbered cut-away rooms (white plaster, light oak, frosted glass)
// facing the viewer around a Brand Brain, glossy white bots at oak desks, a gallery wall of finished pieces,
// platform screens on the shipping dock, a glass growth tower and a wall calendar. Signs glow at night.
// Everything is generated from the live snapshot; every room / prop is clickable.
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Command } from '@/lib/command';
import { PAL, type Env } from './env';
import { calendarTexture, platformTexture, signTexture } from './paint';
import { facing, PLACES, ROOMS, type Room } from './spec';

const W = 13, D = 10, H = 5.5; // room size
/** Accent per room: a calm palette so the floor reads as one studio with six departments. */
const ACCENT: Record<string, string> = { film: '#ff7a59', research: '#4f9cf7', writers: '#7c5cff', edit: '#e14fa0', review: '#e8b04a', shipping: '#2fb38a' };

function Trim({ w, d, color, glow }: { w: number; d: number; color: string; glow: number }) {
  const m = <meshStandardMaterial color={color} emissive={color} emissiveIntensity={glow} toneMapped={false} />;
  return (
    <group position={[0, 0.25, 0]}>
      <mesh position={[0, 0, d / 2]}><boxGeometry args={[w, 0.06, 0.1]} />{m}</mesh>
      <mesh position={[w / 2, 0, 0]}><boxGeometry args={[0.1, 0.06, d]} />{m}</mesh>
      <mesh position={[-w / 2, 0, 0]}><boxGeometry args={[0.1, 0.06, d]} />{m}</mesh>
    </group>
  );
}

/** A worker bot: glossy white shell, accent belt, dark glass visor with two eyes. Bobs while its room is busy. */
function Bot({ x, z, busy, accent }: { x: number; z: number; busy: boolean; accent: string }) {
  const g = useRef<THREE.Group>(null);
  const phase = useMemo(() => Math.random() * 6, []);
  useFrame(({ clock }) => {
    if (!g.current) return;
    g.current.position.y = busy ? Math.abs(Math.sin(clock.elapsedTime * 3 + phase)) * 0.16 : 0;
    g.current.rotation.y = Math.sin(clock.elapsedTime * 0.7 + phase) * 0.25;
  });
  const eye = busy ? '#7ee7ff' : '#9aa3b5';
  return (
    <group ref={g} position={[x, 0, z]}>
      <mesh position={[0, 0.85, 0]} castShadow><capsuleGeometry args={[0.42, 0.7, 8, 16]} /><meshPhysicalMaterial color="#fbfbfd" roughness={0.18} clearcoat={1} clearcoatRoughness={0.1} /></mesh>
      <mesh position={[0, 0.72, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.43, 0.06, 8, 32]} /><meshStandardMaterial color={accent} roughness={0.4} /></mesh>
      <mesh position={[0, 1.95, 0]} castShadow><sphereGeometry args={[0.5, 24, 18]} /><meshPhysicalMaterial color="#ffffff" roughness={0.15} clearcoat={1} /></mesh>
      <mesh position={[0, 1.98, 0.34]}><boxGeometry args={[0.68, 0.28, 0.24]} /><meshStandardMaterial color="#1b1e27" roughness={0.1} metalness={0.4} /></mesh>
      <mesh position={[-0.14, 1.98, 0.47]}><sphereGeometry args={[0.06, 8, 8]} /><meshBasicMaterial color={eye} toneMapped={false} /></mesh>
      <mesh position={[0.14, 1.98, 0.47]}><sphereGeometry args={[0.06, 8, 8]} /><meshBasicMaterial color={eye} toneMapped={false} /></mesh>
    </group>
  );
}

function Desk({ x, z, lit, accent }: { x: number; z: number; lit: boolean; accent: string }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.75, 0]} castShadow receiveShadow><boxGeometry args={[2.3, 0.1, 1.15]} /><meshStandardMaterial color={PAL.oak} roughness={0.55} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[s * 1.05, 0.37, 0]} castShadow><boxGeometry args={[0.08, 0.74, 1]} /><meshStandardMaterial color={PAL.graphite} metalness={0.5} roughness={0.4} /></mesh>)}
      <mesh position={[0, 1.38, -0.38]} castShadow><boxGeometry args={[1.55, 0.92, 0.05]} /><meshStandardMaterial color="#14161d" roughness={0.3} /></mesh>
      <mesh position={[0, 1.38, -0.35]}><planeGeometry args={[1.45, 0.82]} /><meshStandardMaterial color="#0f1117" emissive={lit ? accent : '#3a4156'} emissiveIntensity={lit ? 0.9 : 0.35} /></mesh>
    </group>
  );
}

function Prop({ room, c, busy, accent }: { room: Room; c: Command; busy: boolean; accent: string }) {
  switch (room.prop) {
    case 'studio':
      return (
        <group position={[0, 0, -1]}>
          <mesh position={[0, 2.6, -D / 2 + 1.4]} receiveShadow><planeGeometry args={[6.4, 4.6]} /><meshStandardMaterial color="#f3ece4" roughness={1} /></mesh>
          <mesh position={[-2.6, 2.4, 0.5]} rotation={[0, 0.5, 0]}><torusGeometry args={[0.9, 0.08, 12, 40]} /><meshStandardMaterial color="#fff6dc" emissive="#ffe2a0" emissiveIntensity={busy ? 2.2 : 1} toneMapped={false} /></mesh>
          <mesh position={[-2.6, 1.2, 0.5]} castShadow><cylinderGeometry args={[0.04, 0.04, 2.4]} /><meshStandardMaterial color={PAL.graphite} metalness={0.6} /></mesh>
          <mesh position={[1.6, 1.4, 1.2]} castShadow><boxGeometry args={[0.7, 0.5, 0.9]} /><meshStandardMaterial color="#1b1e27" metalness={0.3} roughness={0.35} /></mesh>
          <mesh position={[1.6, 0.6, 1.2]} castShadow><cylinderGeometry args={[0.05, 0.05, 1.2]} /><meshStandardMaterial color={PAL.graphite} /></mesh>
        </group>
      );
    case 'screens':
      return (
        <group position={[0, 0, -D / 2 + 0.45]}>
          {Array.from({ length: 8 }, (_, i) => (
            <mesh key={i} position={[-4.5 + (i % 4) * 3, 2 + Math.floor(i / 4) * 1.8, 0]}>
              <planeGeometry args={[2.6, 1.5]} />
              <meshStandardMaterial color="#0f1117" emissive={i % 3 ? accent : '#8ec5ff'} emissiveIntensity={busy ? 0.8 : 0.4} roughness={0.2} />
            </mesh>
          ))}
        </group>
      );
    case 'board':
      return (
        <group position={[0, 0, -D / 2 + 0.45]}>
          <mesh position={[1.5, 2.6, 0]} castShadow><boxGeometry args={[6.2, 3.2, 0.08]} /><meshStandardMaterial color="#ffffff" roughness={0.3} /></mesh>
          {Array.from({ length: 9 }, (_, i) => (
            <mesh key={i} position={[-0.6 + (i % 3) * 1.6, 3.4 - Math.floor(i / 3) * 0.85, 0.06]} rotation={[0, 0, (i % 3 - 1) * 0.05]}>
              <planeGeometry args={[1, 0.62]} /><meshStandardMaterial color={['#ffe27a', '#ffc9d6', '#bde8d2', '#c8d9ff'][i % 4]} roughness={0.9} />
            </mesh>
          ))}
          {/* the script library: a shelf of coloured binders */}
          <mesh position={[-4.4, 1.8, 0.3]} castShadow><boxGeometry args={[2.4, 3.6, 0.7]} /><meshStandardMaterial color={PAL.oak} roughness={0.6} /></mesh>
          {Array.from({ length: 12 }, (_, i) => (
            <mesh key={`b${i}`} position={[-5.3 + (i % 6) * 0.36, 0.95 + Math.floor(i / 6) * 1.6, 0.66]}>
              <boxGeometry args={[0.28, 1.1, 0.1]} /><meshStandardMaterial color={['#7c5cff', '#ff7a59', '#2fb38a', '#4f9cf7', '#e8b04a', '#e14fa0'][i % 6]} />
            </mesh>
          ))}
        </group>
      );
    case 'timeline':
      return (
        <group position={[0, 0, -D / 2 + 0.45]}>
          <mesh position={[0, 2.6, 0]}><planeGeometry args={[9, 3.2]} /><meshStandardMaterial color="#14161d" roughness={0.25} /></mesh>
          {['#22d3ee', '#a3e635', '#f472b6', '#facc15', '#818cf8'].map((col, i) => (
            <mesh key={col} position={[-1.2 + (i % 2) * 0.8, 3.7 - i * 0.55, 0.02]}><planeGeometry args={[5.5 - i * 0.6, 0.32]} /><meshBasicMaterial color={col} toneMapped={false} /></mesh>
          ))}
        </group>
      );
    case 'phones':
      return (
        <group position={[0, 0, -D / 2 + 0.6]}>
          {Array.from({ length: Math.min(6, Math.max(2, c.kpis.ready)) }, (_, i) => (
            <group key={i} position={[-4 + i * 1.6, 2.2, 0]}>
              <mesh castShadow><boxGeometry args={[1.3, 2.4, 0.1]} /><meshStandardMaterial color="#1b1e27" roughness={0.2} metalness={0.4} /></mesh>
              <mesh position={[0, 0, 0.06]}><planeGeometry args={[1.15, 2.2]} /><meshStandardMaterial color="#0f1117" emissive={accent} emissiveIntensity={0.55} /></mesh>
            </group>
          ))}
        </group>
      );
    case 'dock': {
      const n = Object.fromEntries(c.world.posted_7d.map((p) => [p.platform, p.n]));
      const plats: [string, string, string][] = [['instagram', 'Instagram', '#e1306c'], ['tiktok', 'TikTok', '#10b5c8'], ['youtube', 'YouTube', '#ff2d2d'], ['facebook', 'Facebook', '#1877f2'], ['x', 'X', '#23262f']];
      return (
        <group position={[0, 0, -D / 2 + 0.6]}>
          {plats.map(([id, name, col], i) => (
            <mesh key={id} position={[-4.8 + i * 2.4, 2.6, 0]} castShadow>
              <planeGeometry args={[2.1, 3.7]} />
              <meshStandardMaterial map={platformTexture(name, n[id] || 0, col)} roughness={0.35} />
            </mesh>
          ))}
          {Array.from({ length: 6 }, (_, i) => (
            <mesh key={i} position={[-3 + i * 1.2, 0.35, 2.2]} rotation={[0, (i % 3) * 0.2, 0]} castShadow><boxGeometry args={[0.8, 0.7, 0.8]} /><meshStandardMaterial color="#d9b68a" roughness={0.9} /></mesh>
          ))}
        </group>
      );
    }
  }
}

function RoomBox({ room, c, env, active, onPick }: { room: Room; c: Command; env: Env; active: boolean; onPick: (id: string) => void }) {
  const [x, z] = room.pos;
  const accent = ACCENT[room.id];
  const st = room.stations.map((s) => c.factory.stations.find((f) => f.id === s)).filter(Boolean);
  const count = st.reduce((a, s) => a + (s?.count || 0), 0);
  const running = st.reduce((a, s) => a + (s?.running || 0), 0);
  const failed = st.reduce((a, s) => a + (s?.failed || 0), 0);
  const sub = `${count} here${running ? ` · ${running} running` : ''}${failed ? ` · ${failed} failed` : ''}`;
  const sign = useMemo(() => signTexture(room.n, room.name, sub, failed ? '#e5484d' : accent), [room, sub, failed, accent]);
  const busy = running > 0 || count > 0;
  const night = 1 - env.daylight;
  const pick = (e: { stopPropagation: () => void }) => { e.stopPropagation(); onPick(room.id); };
  return (
    <group position={[x, 0, z]} rotation={[0, facing(x, z), 0]}>
      {/* floor: light oak inside a stone plinth */}
      <mesh position={[0, 0.1, 0]} receiveShadow castShadow onClick={pick}><boxGeometry args={[W + 0.6, 0.2, D + 0.6]} /><meshStandardMaterial color={PAL.stone} roughness={0.8} /></mesh>
      <mesh position={[0, 0.21, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow onClick={pick}><planeGeometry args={[W, D]} /><meshStandardMaterial color={active ? '#e2c9a6' : '#d9bf9b'} roughness={0.55} /></mesh>
      <Trim w={W} d={D} color={accent} glow={active ? 1.2 : 0.25 + night * 0.9} />
      {/* back wall (plaster) with an accent band, a side wall, a frosted glass side */}
      <mesh position={[0, H / 2 + 0.2, -D / 2]} castShadow receiveShadow onClick={pick}><boxGeometry args={[W, H, 0.3]} /><meshStandardMaterial color={PAL.plaster} roughness={0.92} /></mesh>
      <mesh position={[0, H + 0.12, -D / 2 + 0.16]}><boxGeometry args={[W, 0.16, 0.04]} /><meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.2 + night} toneMapped={false} /></mesh>
      <mesh position={[-W / 2, H / 2 + 0.2, -D / 4]} castShadow receiveShadow><boxGeometry args={[0.3, H, D / 2]} /><meshStandardMaterial color={PAL.plaster} roughness={0.92} /></mesh>
      <mesh position={[W / 2, H / 2 + 0.2, -D / 4]}><boxGeometry args={[0.08, H, D / 2]} /><meshStandardMaterial color={PAL.glass} transparent opacity={0.28} roughness={0.1} metalness={0.1} /></mesh>
      {/* a warm interior light when it's dark */}
      {night > 0.55 && <pointLight position={[0, H - 0.6, 0]} intensity={40} distance={14} color="#ffe2b8" />}
      <group position={[0, 0.2, 0]}>
        <Prop room={room} c={c} busy={busy} accent={accent} />
        {room.agents.map((_, i) => {
          const dx = (i - (room.agents.length - 1) / 2) * 3.4;
          return (
            <group key={i}>
              <Desk x={dx} z={1.2} lit={busy} accent={accent} />
              <Bot x={dx} z={2.4} busy={busy && i < Math.max(1, running)} accent={accent} />
            </group>
          );
        })}
        {/* a planter at each front corner */}
        {[-1, 1].map((s) => (
          <group key={s} position={[s * (W / 2 - 0.7), 0, D / 2 - 0.7]}>
            <mesh position={[0, 0.35, 0]} castShadow><cylinderGeometry args={[0.45, 0.35, 0.7, 16]} /><meshStandardMaterial color="#f2ede4" roughness={0.7} /></mesh>
            <mesh position={[0, 1.1, 0]} castShadow><icosahedronGeometry args={[0.6, 1]} /><meshStandardMaterial color="#6fae7b" roughness={0.9} flatShading /></mesh>
          </group>
        ))}
      </group>
      {/* the sign: a lit card above the open front */}
      <mesh position={[0, H + 2.7, D / 2 - 0.5]} rotation={[-0.12, 0, 0]} onClick={pick} castShadow>
        <planeGeometry args={[12, 3]} />
        <meshStandardMaterial map={sign} emissiveMap={sign} emissive="#ffffff" emissiveIntensity={0.12 + night * 0.7} transparent roughness={0.4} />
      </mesh>
    </group>
  );
}

/** The Brand Brain: a pearl core in a glass shell with orbit rings, above the middle of the floor. */
function Brain({ onPick, active, env }: { onPick: () => void; active: boolean; env: Env }) {
  const ring1 = useRef<THREE.Mesh>(null), ring2 = useRef<THREE.Mesh>(null), core = useRef<THREE.Group>(null);
  useFrame(({ clock }, dt) => {
    if (ring1.current) ring1.current.rotation.z += dt * 0.5;
    if (ring2.current) ring2.current.rotation.x += dt * 0.38;
    if (core.current) { core.current.rotation.y += dt * 0.25; core.current.position.y = Math.sin(clock.elapsedTime * 0.8) * 0.4; }
  });
  const [bx, bz] = PLACES.brain.pos;
  const glow = 0.6 + (1 - env.daylight) * 1.4 + (active ? 0.6 : 0);
  return (
    <group position={[bx, 16, bz]} onClick={(e) => { e.stopPropagation(); onPick(); }}>
      <group ref={core}>
        <mesh><icosahedronGeometry args={[2.1, 2]} /><meshPhysicalMaterial color="#ffffff" transparent opacity={0.35} roughness={0.05} clearcoat={1} /></mesh>
        <mesh><sphereGeometry args={[1.25, 32, 24]} /><meshStandardMaterial color="#efe8ff" emissive={PAL.violet} emissiveIntensity={glow} roughness={0.2} toneMapped={false} /></mesh>
        <mesh><icosahedronGeometry args={[2.12, 1]} /><meshBasicMaterial color={PAL.lilac} wireframe transparent opacity={0.6} /></mesh>
      </group>
      <mesh ref={ring1}><torusGeometry args={[3.4, 0.06, 10, 80]} /><meshStandardMaterial color="#ffffff" emissive={PAL.lilac} emissiveIntensity={glow * 0.6} metalness={0.3} roughness={0.2} /></mesh>
      <mesh ref={ring2} rotation={[0.9, 0, 0]}><torusGeometry args={[2.9, 0.05, 10, 80]} /><meshStandardMaterial color="#ffffff" emissive={PAL.coral} emissiveIntensity={glow * 0.5} metalness={0.3} roughness={0.2} /></mesh>
      {/* a slim beam of light down to the floor */}
      <mesh position={[0, -8, 0]}><cylinderGeometry args={[0.05, 0.05, 16, 8]} /><meshBasicMaterial color={PAL.lilac} transparent opacity={0.5} /></mesh>
    </group>
  );
}

/** Gallery wall: the latest finished pieces' thumbnails in white frames, behind the brain. Click -> the video. */
function VideoWall({ c, onPick }: { c: Command; onPick: (d: string) => void }) {
  const [tex, setTex] = useState<Record<string, THREE.Texture>>({});
  const ids = c.world.thumbs.map((t) => t.id).join(',');
  useEffect(() => {
    let off = false;
    const loader = new THREE.TextureLoader();
    for (const t of c.world.thumbs) {
      loader.load(`/api/world/thumb/${t.id}`, (x) => { x.colorSpace = THREE.SRGBColorSpace; if (!off) setTex((m) => ({ ...m, [t.id]: x })); }, undefined, () => {});
    }
    return () => { off = true; };
  }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = Math.min(8, Math.max(6, c.world.thumbs.length));
  const cw = 3.2, ch = 5.6, gap = 0.6, w = n * (cw + gap) + gap;
  return (
    <group position={[0, 11, -44]}>
      <mesh castShadow receiveShadow><boxGeometry args={[w + 1, ch + 2, 0.5]} /><meshStandardMaterial color={PAL.plaster} roughness={0.9} /></mesh>
      <mesh position={[0, -ch / 2 - 1.6, 0.4]}><boxGeometry args={[w * 0.4, 0.5, 0.3]} /><meshStandardMaterial color={PAL.violet} emissive={PAL.violet} emissiveIntensity={0.4} /></mesh>
      {Array.from({ length: n }, (_, i) => {
        const t = c.world.thumbs[i];
        const x = -w / 2 + gap + cw / 2 + i * (cw + gap);
        return (
          <group key={i} position={[x, 0, 0.3]}>
            <mesh position={[0, 0, -0.02]}><boxGeometry args={[cw + 0.24, ch + 0.24, 0.12]} /><meshStandardMaterial color="#ffffff" roughness={0.4} /></mesh>
            <mesh position={[0, 0, 0.06]} onClick={t ? (e) => { e.stopPropagation(); onPick(`piece:${t.id}`); } : undefined}>
              <planeGeometry args={[cw, ch]} />
              {t && tex[t.id] ? <meshStandardMaterial map={tex[t.id]} roughness={0.35} /> : <meshStandardMaterial color="#e9e4f7" roughness={0.6} />}
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/** Growth tower: glass floors in sage, one per week, width ~ that week's views. */
function GrowthTower({ c, onPick, active, env }: { c: Command; onPick: () => void; active: boolean; env: Env }) {
  const [x, z] = PLACES.growth.pos;
  const max = Math.max(1, ...c.world.views_weekly.map((w) => w.views));
  return (
    <group position={[x, 0, z]} rotation={[0, facing(x, z), 0]} onClick={(e) => { e.stopPropagation(); onPick(); }}>
      <mesh position={[0, 0.2, 0]} receiveShadow><boxGeometry args={[9, 0.4, 6]} /><meshStandardMaterial color={PAL.stone} /></mesh>
      <mesh position={[-3.8, 9, -0.6]} castShadow><boxGeometry args={[0.5, 18, 0.5]} /><meshStandardMaterial color={PAL.graphite} metalness={0.5} roughness={0.35} /></mesh>
      {c.world.views_weekly.map((w, i) => {
        const s = 0.35 + (w.views / max) * 0.65;
        return (
          <group key={w.week} position={[0, 1.2 + i * 2.1, 0]}>
            <mesh castShadow receiveShadow><boxGeometry args={[7 * s, 0.22, 4]} /><meshStandardMaterial color="#f4f7f2" roughness={0.5} /></mesh>
            <mesh position={[0, 0.9, 0]}><boxGeometry args={[7 * s - 0.4, 1.5, 3.6]} /><meshStandardMaterial color="#cfe8d8" emissive={PAL.sage} emissiveIntensity={(active ? 0.6 : 0.2) + (1 - env.daylight) * 0.8} transparent opacity={0.55} roughness={0.1} /></mesh>
          </group>
        );
      })}
    </group>
  );
}

function CalendarWall({ onPick }: { onPick: () => void }) {
  const [x, z] = PLACES.calendar.pos;
  const now = new Date();
  const map = useMemo(() => calendarTexture(now, new Set()), [now.getDate()]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <group position={[x, 0, z]} rotation={[0, facing(x, z), 0]} onClick={(e) => { e.stopPropagation(); onPick(); }}>
      <mesh position={[0, 5.5, -0.3]} castShadow><boxGeometry args={[13.8, 10.6, 0.4]} /><meshStandardMaterial color={PAL.plaster} roughness={0.9} /></mesh>
      <mesh position={[0, 5.5, 0]}><planeGeometry args={[13, 9.75]} /><meshStandardMaterial map={map} roughness={0.5} /></mesh>
      {[-5, 5].map((s) => <mesh key={s} position={[s, 0.4, -0.3]} castShadow><boxGeometry args={[0.4, 0.8, 0.8]} /><meshStandardMaterial color={PAL.graphite} /></mesh>)}
    </group>
  );
}

export function Floor({ c, env, room, onRoom, onPick }: { c: Command; env: Env; room: string | null; onRoom: (r: string) => void; onPick: (d: string) => void }) {
  return (
    <group>
      {/* click empty ground -> back to the overview */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} onClick={(e) => { e.stopPropagation(); onRoom(''); }}>
        <planeGeometry args={[300, 300]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {ROOMS.map((r) => <RoomBox key={r.id} room={r} c={c} env={env} active={room === r.id} onPick={onRoom} />)}
      <Brain active={room === 'brain'} env={env} onPick={() => onRoom('brain')} />
      <VideoWall c={c} onPick={onPick} />
      <GrowthTower c={c} env={env} active={room === 'growth'} onPick={() => onRoom('growth')} />
      <CalendarWall onPick={() => onRoom('calendar')} />
    </group>
  );
}
