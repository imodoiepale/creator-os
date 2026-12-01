'use client';
// Sky, sun, shadows and reflections for the light, realistic look. Everything follows env.ts: the sun's arc from
// the viewer's clock, warm golden hour, a deep-blue night with stars, weather-tinted fog. Reflections come from a
// local Lightformer environment (rendered once on the GPU, nothing downloaded: the CSP stays as it is).
import { Environment, Lightformer, Sky, Stars } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Env } from './env';

const mix = (a: string, b: string, t: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t))).getHexString();

/** Fog / horizon colour: night navy -> dawn peach -> day haze, greyer under clouds, white in fog / snow. */
export function hazeColor(env: Env): string {
  const day = mix('#1a2238', '#dfe8f2', env.daylight);
  const warm = mix(day, '#f6c9a8', env.golden * 0.6);
  if (env.weather === 'fog' || env.weather === 'snow') return mix(warm, env.daylight > 0.3 ? '#eef1f4' : '#3a4152', 0.7);
  if (env.weather === 'rain' || env.weather === 'cloudy') return mix(warm, env.daylight > 0.3 ? '#c9d0d8' : '#252b38', 0.5);
  return warm;
}

export function Atmosphere({ env, shadows }: { env: Env; shadows: boolean }) {
  const { scene } = useThree();
  const sun = useMemo(() => {
    const el = THREE.MathUtils.degToRad(Math.max(env.sunElevation, -10));
    // world: +x east, -z north; azimuth 0 = north
    return new THREE.Vector3(Math.sin(env.sunAzimuth) * Math.cos(el), Math.sin(el), -Math.cos(env.sunAzimuth) * Math.cos(el));
  }, [env.sunElevation, env.sunAzimuth]);
  const haze = hazeColor(env);
  const overcast = env.weather === 'rain' || env.weather === 'cloudy' || env.weather === 'fog' || env.weather === 'snow';
  const fogNear = env.weather === 'fog' ? 70 : overcast ? 110 : 160;
  useEffect(() => {
    scene.fog = new THREE.Fog(haze, fogNear, fogNear + (env.weather === 'fog' ? 160 : 260));
    scene.background = new THREE.Color(haze);
    return () => { scene.fog = null; };
  }, [scene, haze, fogNear, env.weather]);

  const sunIntensity = (overcast ? 1.4 : 3.2) * env.daylight;
  const sunColor = mix('#fff6e8', '#ffb37a', env.golden);
  const moon = env.daylight < 0.2;
  return (
    <>
      {env.daylight > 0.02 && (
        <Sky distance={4500} sunPosition={sun.clone().multiplyScalar(100).toArray()} turbidity={overcast ? 10 : 4}
          rayleigh={overcast ? 0.6 : 1.4 + env.golden * 1.6} mieCoefficient={0.006} mieDirectionalG={0.85} />
      )}
      {env.daylight < 0.5 && <Stars radius={260} depth={60} count={2500} factor={5} fade saturation={0} speed={0.4} />}
      <hemisphereLight args={[mix('#334166', overcast ? '#e4e8ee' : '#ddeaff', env.daylight), mix('#151a26', '#efe6d6', env.daylight), 0.25 + env.daylight * 0.3]} />
      <ambientLight intensity={moon ? 0.22 : 0.05} color={moon ? '#8fa4d8' : '#ffffff'} />
      <directionalLight
        position={sun.clone().multiplyScalar(90).add(new THREE.Vector3(0, 0, -10)).toArray()}
        intensity={moon ? 0.35 : sunIntensity}
        color={moon ? '#a9bde8' : sunColor}
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-camera-left={-80}
        shadow-camera-right={80}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
        shadow-camera-near={1}
        shadow-camera-far={260}
      />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={0.9 * (0.3 + env.daylight)} color="#ffffff" scale={[60, 20, 1]} position={[0, 40, 0]} rotation-x={Math.PI / 2} />
        <Lightformer form="rect" intensity={0.8} color={mix('#c7d6ff', '#ffe2c4', env.golden)} scale={[40, 8, 1]} position={[-50, 10, 10]} rotation-y={Math.PI / 2} />
        <Lightformer form="rect" intensity={0.6} color="#e9e2ff" scale={[40, 8, 1]} position={[50, 10, -10]} rotation-y={-Math.PI / 2} />
      </Environment>
    </>
  );
}
