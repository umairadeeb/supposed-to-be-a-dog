// A house cat at real size, in metres.
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Vec3 } from '../build';
import { ellipsoid, furry, glossy, limb, stopMotion, taperedTube } from './shapes';
import { tabby } from './textures';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

interface AnimalProps {
  position: Vec3;
  rotation?: number;
}

/** A tabby cat: 0.46 m long, 0.25 m at the shoulder, ears 0.4 m from the floor. */
export function Cat({ position, rotation = 0 }: AnimalProps): React.JSX.Element {
  const head = useRef<THREE.Group>(null);
  const tail = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const coat = useMemo(() => furry('', tabby('#c98a4b', '#7a4a22')), []);
  const shapes = useMemo(
    () => ({
      torso: ellipsoid(0.085, 0.09, 0.2),
      chest: ellipsoid(0.08, 0.095, 0.09),
      haunch: ellipsoid(0.085, 0.1, 0.1),
      foreleg: limb(0.026, 0.019, 0.17),
      thigh: limb(0.045, 0.024, 0.12),
      hock: limb(0.022, 0.018, 0.1),
      paw: new THREE.SphereGeometry(1, 14, 10).scale(0.022, 0.014, 0.028),
      neck: ellipsoid(0.055, 0.065, 0.06),
      skull: new THREE.SphereGeometry(1, 28, 20).scale(0.064, 0.058, 0.06),
      cheek: new THREE.SphereGeometry(0.024, 14, 10),
      ear: new THREE.ConeGeometry(0.026, 0.05, 3, 1).scale(1, 1, 0.45),
      eye: new THREE.SphereGeometry(0.0125, 16, 12),
      pupil: new THREE.SphereGeometry(1, 10, 8).scale(0.003, 0.0095, 0.003),
      nose: new THREE.SphereGeometry(1, 10, 8).scale(0.008, 0.006, 0.006),
      tail: taperedTube([V(0, 0.22, -0.18), V(0, 0.2, -0.3), V(0, 0.3, -0.4), V(0.04, 0.42, -0.42)], 0.02, 0.014)
    }),
    []
  );
  const white = furry('#f1e6d6');

  useFrame(({ clock }) => {
    const t = stopMotion(clock.elapsedTime);
    if (tail.current) tail.current.rotation.set(0, Math.sin(t * 1.3) * 0.35, 0);
    if (head.current) head.current.rotation.set(Math.sin(t * 0.4) * 0.08, Math.sin(t * 0.6) * 0.4, 0);
    if (body.current) body.current.scale.set(1, 1 + Math.sin(t * 2.2) * 0.01, 1);
  });

  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <group ref={body}>
        <mesh geometry={shapes.torso} material={coat} position={[0, 0.21, 0]} castShadow />
        <mesh geometry={shapes.chest} material={coat} position={[0, 0.215, 0.13]} castShadow />
        <mesh geometry={shapes.haunch} material={coat} position={[0, 0.215, -0.13]} castShadow />
      </group>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh geometry={shapes.foreleg} material={coat} position={[s * 0.045, 0.19, 0.14]} castShadow />
          <mesh geometry={shapes.paw} material={white} position={[s * 0.045, 0.014, 0.15]} castShadow />
          <group position={[s * 0.052, 0.23, -0.15]} rotation={[0.5, 0, 0]}>
            <mesh geometry={shapes.thigh} material={coat} castShadow />
            <group position={[0, -0.12, 0]} rotation={[-0.85, 0, 0]}>
              <mesh geometry={shapes.hock} material={coat} castShadow />
            </group>
          </group>
          <mesh geometry={shapes.paw} material={white} position={[s * 0.052, 0.014, -0.17]} castShadow />
        </group>
      ))}
      <group ref={tail}>
        <mesh geometry={shapes.tail} material={coat} castShadow />
      </group>
      <mesh geometry={shapes.neck} material={coat} position={[0, 0.27, 0.19]} rotation={[0.5, 0, 0]} castShadow />
      <group ref={head} position={[0, 0.325, 0.235]}>
        <mesh geometry={shapes.skull} material={coat} castShadow />
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh geometry={shapes.cheek} material={white} position={[s * 0.017, -0.024, 0.048]} />
            <mesh geometry={shapes.ear} material={coat} position={[s * 0.036, 0.055, -0.005]} rotation={[0, 0, -s * 0.3]} castShadow />
            <mesh geometry={shapes.eye} material={glossy('#a8c23a')} position={[s * 0.026, 0.012, 0.05]} />
            <mesh geometry={shapes.pupil} material={glossy('#0d0b08')} position={[s * 0.027, 0.012, 0.062]} />
          </group>
        ))}
        <mesh geometry={shapes.nose} material={glossy('#d9837a')} position={[0, -0.008, 0.066]} />
      </group>
    </group>
  );
}
