'use client';
// The factory floor in the neon "content studio" look: numbered cut-away rooms facing a Brand Brain, bots at
// desks, a video wall of finished pieces, platform screens on the shipping dock, a growth tower, a wall calendar.
// Everything is generated from the live snapshot; every room / prop is clickable.
import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Command } from '@/lib/command';
import { calendarTexture, platformTexture, signTexture } from './paint';
import { facing, PLACES, ROOMS, type Room } from './spec';

export const NEON = '#a855f7';
const NEON2 = '#7c3aed';
const W = 13, D = 10, H = 5.5; // room size


function NeonEdge({ w, d, y = 0.06, color = NEON }: { w: number; d: number; y?: number; color?: string }) {
  const m = <meshBasicMaterial color={color} toneMapped={false} />;
  return (
    <group position={[0, y, 0]}>
      <mesh position={[0, 0, d / 2]}><boxGeometry args={[w, 0.08, 0.12]} />{m}</mesh>
      <mesh position={[0, 0, -d / 2]}><boxGeometry args={[w, 0.08, 0.12]} />{m}</mesh>
      <mesh position={[w / 2, 0, 0]}><boxGeometry args={[0.12, 0.08, d]} />{m}</mesh>
      <mesh position={[-w / 2, 0, 0]}><boxGeometry args={[0.12, 0.08, d]} />{m}</mesh>
    </group>
  );
}

/** A worker bot: capsule body, round head, dark visor with two eyes. Bobs while its room is busy. */
function Bot({ x, z, busy, color = '#8b5cf6' }: { x: number; z: number; busy: boolean; color?: string }) {
  const g = useRef<THREE.Group>(null);
  const phase = useMemo(() => Math.random() * 6, []);
  useFrame(({ clock }) => { if (g.current) g.current.position.y = busy ? Math.abs(Math.sin(clock.elapsedTime * 3 + phase)) * 0.18 : 0; });
  return (
    <group ref={g} position={[x, 0, z]}>
      <mesh position={[0, 0.85, 0]}><capsuleGeometry args={[0.42, 0.7, 6, 12]} /><meshStandardMaterial color={color} roughness={0.4} /></mesh>
      <mesh position={[0, 1.95, 0]}><sphereGeometry args={[0.5, 20, 16]} /><meshStandardMaterial color="#f1f0ff" roughness={0.3} /></mesh>
      <mesh position={[0, 1.98, 0.36]}><boxGeometry args={[0.66, 0.26, 0.2]} /><meshStandardMaterial color="#111" /></mesh>
      <mesh position={[-0.14, 1.98, 0.47]}><sphereGeometry args={[0.06, 8, 8]} /><meshBasicMaterial color="#e9d5ff" toneMapped={false} /></mesh>
      <mesh position={[0.14, 1.98, 0.47]}><sphereGeometry args={[0.06, 8, 8]} /><meshBasicMaterial color="#e9d5ff" toneMapped={false} /></mesh>
    </group>
  );
}

function Desk({ x, z, lit }: { x: number; z: number; lit: boolean }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.75, 0]}><boxGeometry args={[2.2, 0.12, 1.1]} /><meshStandardMaterial color="#1e1b2e" /></mesh>
      <mesh position={[0, 1.35, -0.35]}><boxGeometry args={[1.5, 0.9, 0.06]} /><meshStandardMaterial color="#0b0a14" emissive={lit ? '#6d28d9' : '#1e1b4b'} emissiveIntensity={lit ? 1.1 : 0.4} /></mesh>
    </group>
  );
}

function Prop({ room, c, busy }: { room: Room; c: Command; busy: boolean }) {
  switch (room.prop) {
    case 'studio': // ring light, camera, backdrop
      return (
        <group position={[0, 0, -1]}>
          <mesh position={[0, 2.6, -D / 2 + 0.6]}><planeGeometry args={[6, 4.4]} /><meshStandardMaterial color="#e9e2ff" emissive="#c4b5fd" emissiveIntensity={0.35} /></mesh>
          <mesh position={[-2.6, 2.4, 0.5]} rotation={[0, 0.5, 0]}><torusGeometry args={[0.9, 0.09, 12, 40]} /><meshBasicMaterial color="#fde68a" toneMapped={false} /></mesh>
          <mesh position={[-2.6, 1.2, 0.5]}><cylinderGeometry args={[0.05, 0.05, 2.4]} /><meshStandardMaterial color="#222" /></mesh>
          <mesh position={[1.6, 1.6, 1.2]}><boxGeometry args={[0.7, 0.5, 0.9]} /><meshStandardMaterial color="#111" /></mesh>
        </group>
      );
    case 'screens': // a wall of research monitors
      return (
        <group position={[0, 0, -D / 2 + 0.5]}>
          {Array.from({ length: 8 }, (_, i) => (
            <mesh key={i} position={[-4.5 + (i % 4) * 3, 2 + Math.floor(i / 4) * 1.8, 0]}>
              <planeGeometry args={[2.6, 1.5]} />
              <meshStandardMaterial color="#0b0a14" emissive={i % 3 ? '#4c1d95' : '#a21caf'} emissiveIntensity={busy ? 1 : 0.5} />
            </mesh>
          ))}
        </group>
      );
    case 'board': // whiteboard with sticky notes + a script library shelf
      return (
        <group position={[0, 0, -D / 2 + 0.5]}>
          <mesh position={[1.5, 2.6, 0]}><planeGeometry args={[6, 3]} /><meshStandardMaterial color="#f5f3ff" /></mesh>
          {Array.from({ length: 9 }, (_, i) => (
            <mesh key={i} position={[-0.6 + (i % 3) * 1.6, 3.4 - Math.floor(i / 3) * 0.85, 0.02]}><planeGeometry args={[1, 0.6]} /><meshStandardMaterial color={i % 4 ? '#fde047' : '#f9a8d4'} /></mesh>
          ))}
          <mesh position={[-4.4, 1.8, 0.3]}><boxGeometry args={[2.4, 3.6, 0.6]} /><meshStandardMaterial color="#2e1065" emissive="#7c3aed" emissiveIntensity={0.35} /></mesh>
        </group>
      );
    case 'timeline': // edit timeline: coloured track bars
      return (
        <group position={[0, 0, -D / 2 + 0.5]}>
          <mesh position={[0, 2.6, 0]}><planeGeometry args={[9, 3.2]} /><meshStandardMaterial color="#0b0a14" /></mesh>
          {['#22d3ee', '#a3e635', '#f472b6', '#facc15', '#818cf8'].map((col, i) => (
            <mesh key={col} position={[-1.2 + (i % 2) * 0.8, 3.7 - i * 0.55, 0.02]}><planeGeometry args={[5.5 - i * 0.6, 0.32]} /><meshBasicMaterial color={col} toneMapped={false} /></mesh>
          ))}
        </group>
      );
    case 'phones': // phones waiting for a swipe
      return (
        <group position={[0, 0, -D / 2 + 0.6]}>
          {Array.from({ length: Math.min(6, Math.max(2, c.kpis.ready)) }, (_, i) => (
            <mesh key={i} position={[-4 + i * 1.6, 2.2, 0]}><planeGeometry args={[1.2, 2.2]} /><meshStandardMaterial color="#0b0a14" emissive="#f59e0b" emissiveIntensity={0.5} /></mesh>
          ))}
        </group>
      );
    case 'dock': { // a platform screen per channel, with this week's posts
      const n = Object.fromEntries(c.world.posted_7d.map((p) => [p.platform, p.n]));
      const plats: [string, string, string][] = [['instagram', 'Instagram', '#ef4444'], ['tiktok', 'TikTok', '#22d3ee'], ['youtube', 'YouTube', '#f43f5e'], ['facebook', 'Facebook', '#3b82f6'], ['x', 'X', '#e5e7eb']];
      return (
        <group position={[0, 0, -D / 2 + 0.6]}>
          {plats.map(([id, name, col], i) => (
            <mesh key={id} position={[-4.8 + i * 2.4, 2.6, 0]}>
              <planeGeometry args={[2.1, 3.7]} />
              <meshBasicMaterial map={platformTexture(name, n[id] || 0, col)} toneMapped={false} />
            </mesh>
          ))}
          {Array.from({ length: 6 }, (_, i) => (
            <mesh key={i} position={[-3 + i * 1.2, 0.35, 2.2]}><boxGeometry args={[0.8, 0.7, 0.8]} /><meshStandardMaterial color="#b45309" /></mesh>
          ))}
        </group>
      );
    }
  }
}

function RoomBox({ room, c, active, onPick }: { room: Room; c: Command; active: boolean; onPick: (id: string) => void }) {
  const [x, z] = room.pos;
  const st = room.stations.map((s) => c.factory.stations.find((f) => f.id === s)).filter(Boolean);
  const count = st.reduce((a, s) => a + (s?.count || 0), 0);
  const running = st.reduce((a, s) => a + (s?.running || 0), 0);
  const failed = st.reduce((a, s) => a + (s?.failed || 0), 0);
  const sub = `${count} here${running ? ` · ${running} running` : ''}${failed ? ` · ${failed} failed` : ''}`;
  const sign = useMemo(() => signTexture(room.n, room.name, sub, failed ? '#ef4444' : NEON), [room, sub, failed]);
  const busy = running > 0 || count > 0;
  const pick = (e: { stopPropagation: () => void }) => { e.stopPropagation(); onPick(room.id); };
  return (
    <group position={[x, 0, z]} rotation={[0, facing(x, z), 0]}>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} onClick={pick}>
        <planeGeometry args={[W, D]} /><meshStandardMaterial color={active ? '#1e1035' : '#120c22'} />
      </mesh>
      <NeonEdge w={W} d={D} color={active ? '#e9d5ff' : NEON} />
      <mesh position={[0, H / 2, -D / 2]} onClick={pick}><boxGeometry args={[W, H, 0.3]} /><meshStandardMaterial color="#17112b" /></mesh>
      <mesh position={[0, H, -D / 2]}><boxGeometry args={[W, 0.12, 0.34]} /><meshBasicMaterial color={NEON} toneMapped={false} /></mesh>
      <mesh position={[-W / 2, H / 2, -D / 4]}><boxGeometry args={[0.3, H, D / 2]} /><meshStandardMaterial color="#1b1433" /></mesh>
      <Prop room={room} c={c} busy={busy} />
      {room.agents.map((_, i) => {
        const dx = (i - (room.agents.length - 1) / 2) * 3.4;
        return (
          <group key={i}>
            <Desk x={dx} z={1.2} lit={busy} />
            <Bot x={dx} z={2.4} busy={busy && i < Math.max(1, running)} color={room.id === 'review' ? '#f59e0b' : '#8b5cf6'} />
          </group>
        );
      })}
      <mesh position={[0, H + 2.6, D / 2 - 0.5]} rotation={[-0.12, 0, 0]} onClick={pick}>
        <planeGeometry args={[12, 3]} /><meshBasicMaterial map={sign} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

/** The Brand Brain: a glowing core in orbit rings, wired to every room's sign. */
function Brain({ onPick, active }: { onPick: () => void; active: boolean }) {
  const ring1 = useRef<THREE.Mesh>(null), ring2 = useRef<THREE.Mesh>(null), core = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    if (ring1.current) ring1.current.rotation.z += dt * 0.6;
    if (ring2.current) ring2.current.rotation.x += dt * 0.45;
    if (core.current) core.current.rotation.y += dt * 0.3;
  });
  const [bx, bz] = PLACES.brain.pos;
  const y = 16;
  return (
    <group>
      <group position={[bx, y, bz]} onClick={(e) => { e.stopPropagation(); onPick(); }}>
        <mesh ref={core}><icosahedronGeometry args={[2, 1]} /><meshBasicMaterial color="#c084fc" wireframe toneMapped={false} /></mesh>
        <mesh><sphereGeometry args={[1.4, 24, 18]} /><meshBasicMaterial color={active ? '#f5d0fe' : '#a855f7'} toneMapped={false} /></mesh>
        <mesh ref={ring1}><torusGeometry args={[3.3, 0.05, 8, 64]} /><meshBasicMaterial color="#e9d5ff" toneMapped={false} /></mesh>
        <mesh ref={ring2} rotation={[0.9, 0, 0]}><torusGeometry args={[2.8, 0.05, 8, 64]} /><meshBasicMaterial color="#e9d5ff" toneMapped={false} /></mesh>
      </group>
      {ROOMS.map((r) => {
        const a = facing(r.pos[0], r.pos[1]);
        // the sign sits at the room's front edge, above the floor
        const sx = r.pos[0] + Math.sin(a) * (D / 2 - 0.5), sz = r.pos[1] + Math.cos(a) * (D / 2 - 0.5);
        return <Line key={r.id} points={[[bx, y, bz], [sx, H + 2.6, sz]]} color="#c4b5fd" lineWidth={1.2} transparent opacity={0.55} />;
      })}
    </group>
  );
}

/** Video wall: the latest finished pieces' thumbnails, behind the brain. */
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
  const n = Math.max(6, c.world.thumbs.length);
  const cw = 3.2, ch = 5.6, gap = 0.4, w = Math.min(n, 8) * (cw + gap) + gap;
  return (
    <group position={[0, 11, -44]}>
      <mesh><boxGeometry args={[w + 0.6, ch + 1.4, 0.3]} /><meshStandardMaterial color="#0d0a18" /></mesh>
      <NeonFrame w={w + 0.6} h={ch + 1.4} />
      {Array.from({ length: Math.min(n, 8) }, (_, i) => {
        const t = c.world.thumbs[i];
        const x = -w / 2 + gap + cw / 2 + i * (cw + gap);
        return (
          <mesh key={i} position={[x, 0, 0.2]} onClick={t ? (e) => { e.stopPropagation(); onPick(`piece:${t.id}`); } : undefined}>
            <planeGeometry args={[cw, ch]} />
            {t && tex[t.id] ? <meshBasicMaterial map={tex[t.id]} toneMapped={false} /> : <meshStandardMaterial color="#1e1b4b" emissive="#312e81" emissiveIntensity={0.6} />}
          </mesh>
        );
      })}
    </group>
  );
}
function NeonFrame({ w, h }: { w: number; h: number }) {
  const m = <meshBasicMaterial color={NEON} toneMapped={false} />;
  return (
    <group position={[0, 0, 0.18]}>
      <mesh position={[0, h / 2, 0]}><boxGeometry args={[w, 0.14, 0.1]} />{m}</mesh>
      <mesh position={[0, -h / 2, 0]}><boxGeometry args={[w, 0.14, 0.1]} />{m}</mesh>
      <mesh position={[w / 2, 0, 0]}><boxGeometry args={[0.14, h, 0.1]} />{m}</mesh>
      <mesh position={[-w / 2, 0, 0]}><boxGeometry args={[0.14, h, 0.1]} />{m}</mesh>
    </group>
  );
}

/** Growth tower: one glowing green floor per week, its width ~ that week's views. */
function GrowthTower({ c, onPick, active }: { c: Command; onPick: () => void; active: boolean }) {
  const [x, z] = PLACES.growth.pos;
  const max = Math.max(1, ...c.world.views_weekly.map((w) => w.views));
  return (
    <group position={[x, 0, z]} rotation={[0, facing(x, z), 0]} onClick={(e) => { e.stopPropagation(); onPick(); }}>
      <mesh position={[-3.6, 9, -0.5]}><boxGeometry args={[0.5, 18, 0.5]} /><meshStandardMaterial color="#3f3f46" /></mesh>
      {c.world.views_weekly.map((w, i) => {
        const s = 0.35 + (w.views / max) * 0.65;
        return (
          <group key={w.week} position={[0, 1 + i * 2.1, 0]}>
            <mesh><boxGeometry args={[7 * s, 0.25, 4]} /><meshStandardMaterial color="#14532d" emissive="#84cc16" emissiveIntensity={active ? 1.1 : 0.7} transparent opacity={0.9} /></mesh>
            <mesh position={[0, 0.9, 0]}><boxGeometry args={[7 * s - 0.4, 1.5, 3.6]} /><meshStandardMaterial color="#1a2e05" emissive="#4d7c0f" emissiveIntensity={0.35} transparent opacity={0.45} /></mesh>
          </group>
        );
      })}
    </group>
  );
}

function CalendarWall({ c, onPick }: { c: Command; onPick: () => void }) {
  const [x, z] = PLACES.calendar.pos;
  const now = new Date();
  const busy = useMemo(() => new Set<number>(), []);
  void c; // ponytail: busy days need a per-day query; the Calendar tab has the real schedule (click opens it)
  const map = useMemo(() => calendarTexture(now, busy), [now.getDate(), busy]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <group position={[x, 0, z]} rotation={[0, facing(x, z), 0]} onClick={(e) => { e.stopPropagation(); onPick(); }}>
      <mesh position={[0, 5.5, 0]}><planeGeometry args={[13, 9.75]} /><meshBasicMaterial map={map} toneMapped={false} /></mesh>
      <group position={[0, 5.5, 0]}><NeonFrame w={13.2} h={9.95} /></group>
    </group>
  );
}

export function Floor({ c, room, onRoom, onPick }: { c: Command; room: string | null; onRoom: (r: string) => void; onPick: (d: string) => void }) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} onClick={(e) => { e.stopPropagation(); onRoom(''); }}>
        <planeGeometry args={[180, 140]} /><meshStandardMaterial color="#07060d" />
      </mesh>
      <gridHelper args={[160, 40, '#2e1065', '#1a1033']} position={[0, 0, 0]} />
      <NeonEdge w={104} d={40} y={0.04} color={NEON2} />
      {ROOMS.map((r) => <RoomBox key={r.id} room={r} c={c} active={room === r.id} onPick={onRoom} />)}
      <Brain active={room === 'brain'} onPick={() => onRoom('brain')} />
      <VideoWall c={c} onPick={onPick} />
      <GrowthTower c={c} active={room === 'growth'} onPick={() => onRoom('growth')} />
      <CalendarWall c={c} onPick={() => onRoom('calendar')} />
    </group>
  );
}
