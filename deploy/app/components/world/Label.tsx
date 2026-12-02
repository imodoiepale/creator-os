'use client';
// Ported from imodoiepale/business-world template/src/world/core/Label.tsx.
// Overlap-free labels. One DOM element per label, projected every frame
// (after CityWalk Pulse's Label, itself after Agent Floor's anchors(), MIT).
// Rules: labels mount in priority order; a label that would overlap one
// already placed this frame, or any HUD panel ([data-hud-panel]), fades out.
// The active (selected) label wins over other labels but still hides under a
// panel, so nothing ever draws on top of the HUD. drei <Html> is not used.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3, type Group } from 'three';

type Rect = { x: number; y: number; w: number; h: number };
const placed: Rect[] = [];
let panels: Rect[] = [];
/** Screen boxes of 3D things that labels should not draw over (e.g. the opened HQ tower), keyed by owner. */
export const occluders = new Map<string, Rect>();
let hostRect: DOMRect | null = null;
let panelAge = 0;

/** Mount once per Canvas: resets the placed list and samples HUD panel rects. */
export function LabelFrame() {
  const { gl } = useThree();
  useFrame((_, dt) => {
    placed.length = 0;
    panelAge += dt;
    if (panelAge > 0.25) {
      panelAge = 0;
      hostRect = gl.domElement.getBoundingClientRect();
      panels = [...document.querySelectorAll<HTMLElement>('[data-hud-panel]')]
        .filter((el) => el.offsetParent !== null)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.left - (hostRect?.left ?? 0), y: r.top - (hostRect?.top ?? 0), w: r.width, h: r.height };
        });
    }
  }, -1);
  return null;
}

const hit = (r: Rect, list: Rect[]) => list.some((p) => r.x < p.x + p.w && p.x < r.x + r.w && r.y < p.y + p.h && p.y < r.y + r.h);

export interface LabelProps {
  position: [number, number, number];
  title: string;
  sub?: string;
  /** Visual variant: site | landmark | district | agent | floor | person */
  kind?: string;
  /** Draw even over occluders (the occluding object's own label). */
  ignoreOccluders?: boolean;
  color?: string;
  active?: boolean;
  /** Hide entirely (e.g. layer toggled off). */
  hidden?: boolean;
  /** Beyond this camera distance the label is not shown (LOD). */
  maxDistance?: number;
  onClick?: () => void;
}

export function Label({ position, title, sub, kind = 'site', color, active = false, hidden = false, maxDistance = Infinity, onClick, ignoreOccluders = false }: LabelProps) {
  const { gl, camera, size } = useThree();
  const el = useRef<HTMLButtonElement | null>(null);
  const click = useRef(onClick);
  useEffect(() => { click.current = onClick; });

  useEffect(() => {
    const host = gl.domElement.parentElement;
    if (!host) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.style.cssText = 'position:absolute;left:0;top:0;display:none;will-change:transform,opacity';
    const h = () => click.current?.();
    b.addEventListener('click', h);
    host.appendChild(b);
    el.current = b;
    return () => { b.removeEventListener('click', h); b.remove(); el.current = null; };
  }, [gl]);

  useEffect(() => {
    const b = el.current;
    if (!b) return;
    b.className = `w-label w-label--${kind}${active ? ' is-active' : ''}`;
    b.replaceChildren();
    if (color) {
      const dot = document.createElement('i');
      dot.style.background = color;
      b.appendChild(dot);
      b.style.setProperty('--label-accent', color);
    }
    const t = document.createElement('b');
    t.textContent = title;
    b.appendChild(t);
    if (sub) {
      const s = document.createElement('small');
      s.textContent = sub;
      b.appendChild(s);
    }
    b.title = sub ? `${title} · ${sub}` : title;
    b.style.pointerEvents = onClick ? 'auto' : 'none';
    b.tabIndex = onClick ? 0 : -1;
  }, [title, sub, kind, color, active, onClick]);

  const anchor = useRef<Group>(null);
  const v = useMemo(() => new Vector3(), []);
  const box = useRef({ w: 0, h: 0 });
  useEffect(() => { box.current = { w: 0, h: 0 }; }, [title, sub, active]);
  const shown = useRef(0);

  useFrame((_, dt) => {
    const b = el.current;
    if (!anchor.current || !b) return;
    if (hidden) { b.style.display = 'none'; return; }
    anchor.current.getWorldPosition(v);
    const dist = v.distanceTo(camera.position);
    v.project(camera);
    const onScreen = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && (active || dist < maxDistance);
    if (!onScreen) { b.style.display = 'none'; shown.current = 0; return; }
    b.style.display = '';
    const x = (v.x * 0.5 + 0.5) * size.width;
    const y = (-v.y * 0.5 + 0.5) * size.height;
    if (!box.current.w) box.current = { w: b.offsetWidth, h: b.offsetHeight };
    const r = { x: x - box.current.w / 2 - 3, y: y - box.current.h - 3, w: box.current.w + 6, h: box.current.h + 6 };
    const blocked = hit(r, panels) || (!active && hit(r, placed)) || (!active && !ignoreOccluders && occluders.size > 0 && hit(r, [...occluders.values()]));
    if (!blocked) placed.push(r);
    // fade instead of popping
    shown.current += ((blocked ? 0 : 1) - shown.current) * Math.min(1, dt * 10);
    b.style.opacity = shown.current.toFixed(2);
    b.style.pointerEvents = shown.current > 0.5 && click.current ? 'auto' : 'none';
    b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)${active ? ' scale(1.08)' : ''}`;
    b.style.zIndex = String(active ? 3000 : 10 + Math.round((1 - v.z) * 1000));
  });

  return <group ref={anchor} position={position} />;
}
