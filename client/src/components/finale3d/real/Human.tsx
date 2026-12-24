// A party character with adult proportions: about 7 heads tall, jointed at shoulders, elbows, hips and knees.
// The head and the clothes details still come from the cast, so every character stays recognisable.
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { AvatarId } from '../../../../../shared/avatars';
import { INK, sharedPart, type Vec3 } from '../build';
import { CAST, hand } from '../cast';
import { cloth, glossy, lathe, leather, limb, lump, painted, skin, stopMotion } from './shapes';

/** Standing height in metres. The body is drawn at 1.75 m and scaled. */
const HEIGHT: Partial<Record<AvatarId, number>> = { rockgranny: 1.6, grandpa: 1.7, mullet: 1.82, grin: 1.78, nervousdog: 1.68 };
const HEAD = 0.13;
export const heightOf = (id: AvatarId): number => HEIGHT[id] ?? 1.75;

export type Pose = 'champion' | 'cheer' | 'calm' | 'shake' | 'lie' | 'sit' | 'perch' | 'pull';

const shapes = {
  shirt: lump(lathe(
    [
      [0, 0.93],
      [0.15, 0.94],
      [0.156, 1.0],
      [0.142, 1.08],
      [0.152, 1.18],
      [0.172, 1.28],
      [0.185, 1.35],
      [0.17, 1.41],
      [0.09, 1.455],
      [0, 1.465]
    ],
    0.62
  ), 0.006),
  hips: lump(lathe(
    [
      [0, 0.78],
      [0.15, 0.785],
      [0.176, 0.83],
      [0.172, 0.93],
      [0.155, 1.0],
      [0, 1.01]
    ],
    0.66
  ), 0.005),
  neck: limb(0.05, 0.055, 0.1, 0),
  shoulder: lump(new THREE.SphereGeometry(1, 20, 14).scale(0.072, 0.066, 0.068), 0.003, 1),
  upperArm: lump(limb(0.06, 0.045, 0.29), 0.003),
  forearm: lump(limb(0.048, 0.036, 0.25), 0.003),
  thigh: lump(limb(0.09, 0.058, 0.4), 0.004),
  shin: lump(limb(0.058, 0.042, 0.4, 0.12), 0.003),
  shoe: lump(new THREE.SphereGeometry(1, 20, 14).scale(0.055, 0.04, 0.14), 0.003, 1),
  // Rolled clay edges where clothes end, so they read as layers over the body.
  collar: lump(new THREE.TorusGeometry(0.062, 0.018, 10, 28).rotateX(Math.PI / 2), 0.003, 1),
  hem: lump(new THREE.TorusGeometry(0.17, 0.018, 10, 40).rotateX(Math.PI / 2).scale(1, 1, 0.66), 0.004, 1),
  cuff: lump(new THREE.TorusGeometry(0.039, 0.012, 8, 20).rotateX(Math.PI / 2), 0.002, 1),
  turnUp: lump(new THREE.TorusGeometry(0.046, 0.014, 8, 20).rotateX(Math.PI / 2), 0.002, 1)
};

/** The cast heads, pressed a little out of round. One copy per character. */
const clayHeads = new Map<string, THREE.BufferGeometry>();
const clayHead = (id: string, geometry: THREE.BufferGeometry): THREE.BufferGeometry => {
  let head = clayHeads.get(id);
  if (!head) clayHeads.set(id, (head = lump(geometry.clone(), 0.025, 1, 5)));
  return head;
};

interface HumanProps {
  id: AvatarId;
  pose: Pose;
  position?: Vec3;
  rotation?: number;
  /** Offsets the movement, so neighbours do not move in step. */
  phase?: number;
  /** Something in the right hand, such as a sack. */
  holding?: React.ReactNode;
  /** When droppings land on the head, as `performance.now() / 1000` times. */
  splats?: number[];
  /** Gets a point on the head, for the crows to aim at. */
  crown?: React.Ref<THREE.Object3D>;
}

const splat = new THREE.SphereGeometry(1, 16, 10).scale(0.62, 0.2, 0.55);
const drip = new THREE.SphereGeometry(1, 10, 8).scale(0.1, 0.34, 0.1);

export function Human({ id, pose, position = [0, 0, 0], rotation = 0, phase = 0, holding, splats = [], crown: crownRef }: HumanProps): React.JSX.Element {
  const look = CAST[id];
  const scale = (HEIGHT[id] ?? 1.75) / 1.75;
  const trousers = look.legs && look.legs !== INK ? look.legs : '#2f2c3a';
  const parts = useMemo(
    () => ({
      head: { body: clayHead(id, sharedPart(`${id}-head`, look.head).body) },
      details: look.body ? sharedPart(`${id}-details`, look.body) : null,
      handLeft: sharedPart(`${id}-hand-left`, (b) => hand(b, look.hands?.[0] ?? 'ball', look.skin, 'left')),
      handRight: sharedPart(`${id}-hand-right`, (b) => hand(b, look.hands?.[1] ?? 'ball', look.skin, 'right'))
    }),
    [id, look]
  );
  const [restLeft, restRight] = look.pose ?? [-0.12, 0.12];
  const j = {
    root: useRef<THREE.Group>(null),
    body: useRef<THREE.Group>(null),
    chest: useRef<THREE.Group>(null),
    head: useRef<THREE.Group>(null),
    shoulderL: useRef<THREE.Group>(null),
    shoulderR: useRef<THREE.Group>(null),
    elbowL: useRef<THREE.Group>(null),
    elbowR: useRef<THREE.Group>(null),
    hipL: useRef<THREE.Group>(null),
    hipR: useRef<THREE.Group>(null),
    kneeL: useRef<THREE.Group>(null),
    kneeR: useRef<THREE.Group>(null)
  };

  const marks = useRef<(THREE.Group | null)[]>([]);
  const crown = useMemo(() => {
    const geometry = parts.head.body;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    return geometry.boundingBox!.max.y;
  }, [parts]);
  useFrame(() => {
    const now = performance.now() / 1000;
    marks.current.forEach((m, i) => m && (m.visible = now >= splats[i]));
  });
  useFrame(({ clock }) => {
    const g = Object.fromEntries(Object.entries(j).map(([k, r]) => [k, r.current])) as Record<keyof typeof j, THREE.Group | null>;
    if (Object.values(g).some((x) => !x)) return;
    const { root, body, chest, head, shoulderL, shoulderR, elbowL, elbowR, hipL, hipR, kneeL, kneeR } = g as Record<keyof typeof j, THREE.Group>;
    const t = stopMotion(clock.elapsedTime + phase);
    const breath = Math.sin(t * 1.6);
    chest.scale.set(1 + breath * 0.008, 1, 1 + breath * 0.015);
    let lift = 0;
    let bend = 0;
    if (pose === 'champion') {
      const hop = Math.max(0, Math.sin(t * 4));
      lift = hop * 0.07;
      bend = (1 - hop) * 0.25;
      shoulderL.rotation.set(0, 0, -2.75 + Math.sin(t * 8) * 0.12);
      shoulderR.rotation.set(0, 0, 2.75 - Math.sin(t * 8 + 1) * 0.12);
      elbowL.rotation.set(0, 0, -0.25);
      elbowR.rotation.set(0, 0, 0.25);
      head.rotation.set(-0.15, 0, Math.sin(t * 4) * 0.05);
    } else if (pose === 'cheer') {
      shoulderL.rotation.set(-0.3, 0, restLeft - 0.1);
      shoulderR.rotation.set(0, 0, 2.4 + Math.sin(t * 6) * 0.35);
      elbowL.rotation.set(-0.5, 0, 0);
      elbowR.rotation.set(0, 0, 0.6 + Math.sin(t * 6) * 0.3);
      head.rotation.set(0, Math.sin(t * 0.7) * 0.2, Math.sin(t * 3) * 0.05);
      bend = Math.abs(Math.sin(t * 3)) * 0.1;
    } else if (pose === 'shake') {
      // Holds the open sack high and shakes it.
      shoulderL.rotation.set(0, 0, -0.5 + Math.sin(t * 3) * 0.1);
      shoulderR.rotation.set(0, 0, 2.9 + Math.sin(t * 18) * 0.12);
      elbowL.rotation.set(-0.4, 0, 0);
      elbowR.rotation.set(0, 0, Math.sin(t * 18) * 0.15);
      head.rotation.set(-0.3, 0, 0);
    } else if (pose === 'lie') {
      // On the back, arms flung out, one knee up.
      shoulderL.rotation.set(0, 0, -1.25 + breath * 0.03);
      shoulderR.rotation.set(0, 0, 1.4 - breath * 0.03);
      elbowL.rotation.set(0, 0, -0.3);
      elbowR.rotation.set(0, 0, 0.4);
      head.rotation.set(0, Math.sin(t * 0.3) * 0.5, 0);
    } else if (pose === 'sit') {
      // On the grass, legs out, leaning on the hands behind.
      shoulderL.rotation.set(0.55, 0, -0.3);
      shoulderR.rotation.set(0.55, 0, 0.3);
      elbowL.rotation.set(0, 0, 0);
      elbowR.rotation.set(0, 0, 0);
      head.rotation.set(-0.1, Math.sin(t * 0.4) * 0.4, 0);
    } else if (pose === 'perch') {
      // On the edge of a step, hands on the knees.
      shoulderL.rotation.set(-0.55, 0, -0.1);
      shoulderR.rotation.set(-0.55, 0, 0.1);
      elbowL.rotation.set(-0.7, 0, 0);
      elbowR.rotation.set(-0.7, 0, 0);
      head.rotation.set(0.1, Math.sin(t * 0.5) * 0.3, 0);
    } else if (pose === 'pull') {
      // Hanging off the billboard, trying to bring it down.
      const tug = Math.sin(t * 3.2);
      shoulderL.rotation.set(-2.35 + tug * 0.08, 0, -0.15);
      shoulderR.rotation.set(-2.35 + tug * 0.08, 0, 0.15);
      elbowL.rotation.set(-0.15, 0, 0);
      elbowR.rotation.set(-0.15, 0, 0);
      head.rotation.set(-0.35, 0, 0);
      bend = 0.28 + tug * 0.06;
    } else {
      shoulderL.rotation.set(0, 0, restLeft + breath * 0.02);
      shoulderR.rotation.set(0, 0, restRight - breath * 0.02);
      elbowL.rotation.set(-0.15, 0, 0);
      elbowR.rotation.set(-0.15, 0, 0);
      head.rotation.set(0, Math.sin(t * 0.35) * 0.35, 0);
    }
    hipL.rotation.set(-bend, 0, -0.03);
    hipR.rotation.set(-bend, 0, 0.03);
    kneeL.rotation.set(bend * 2, 0, 0);
    kneeR.rotation.set(bend * 2, 0, 0);
    // Bent knees lower the hips; the feet stay on the floor.
    let drop = 0.8 * (1 - Math.cos(bend));
    let lean = 0;
    if (pose === 'lie') {
      hipL.rotation.set(-0.7, 0, -0.05);
      kneeL.rotation.set(1.3, 0, 0);
      hipR.rotation.set(0, 0, 0.12);
      kneeR.rotation.set(0.1, 0, 0);
      drop = 0;
    } else if (pose === 'sit' || pose === 'perch') {
      const swing = pose === 'perch' ? Math.sin(t * 2.2) * 0.3 : 0;
      hipL.rotation.set(-1.5, 0, -0.06);
      hipR.rotation.set(-1.5, 0, 0.06);
      kneeL.rotation.set(pose === 'perch' ? 1.45 + swing : 0.15, 0, 0);
      kneeR.rotation.set(pose === 'perch' ? 1.45 - swing : 0.05, 0, 0);
      // The hips come down to the seat.
      drop = 0.87 - 0.09;
      lean = pose === 'sit' ? -0.2 : 0;
    } else if (pose === 'pull') {
      lean = -0.3 - Math.sin(t * 3.2) * 0.06;
    }
    body.rotation.x = pose === 'lie' ? -Math.PI / 2 : 0;
    body.position.y = pose === 'lie' ? 0.12 : 0;
    // Weight shifts from foot to foot while standing.
    const sway = pose === 'calm' || pose === 'cheer' ? Math.sin(t * 0.9) * 0.03 : 0;
    root.rotation.set(lean, rotation, sway, 'YXZ');
    root.position.set(position[0], position[1] + (lift - drop) * scale, position[2]);
  });

  const arm = (side: -1 | 1) => (
    <group ref={side < 0 ? j.shoulderL : j.shoulderR} position={[side * 0.205, 1.39, 0]}>
      <mesh geometry={shapes.shoulder} material={cloth(look.sleeve ?? look.shirt)} castShadow />
      <mesh geometry={shapes.upperArm} material={cloth(look.sleeve ?? look.shirt)} castShadow />
      <group ref={side < 0 ? j.elbowL : j.elbowR} position={[0, -0.29, 0]}>
        <mesh geometry={shapes.forearm} material={cloth(look.sleeve ?? look.shirt)} castShadow />
        <mesh geometry={shapes.cuff} material={cloth(look.sleeve ?? look.shirt)} position={[0, -0.235, 0]} castShadow />
        {/* The cast's hands are built for a 0.14 radius fist at y = -0.52. */}
        <group position={[0, -0.29 + 0.52 * 0.36, 0.01]} scale={0.36}>
          <mesh geometry={(side < 0 ? parts.handLeft : parts.handRight).body} material={painted} castShadow />
        </group>
        {side > 0 && holding ? <group position={[0, -0.33, 0.02]}>{holding}</group> : null}
      </group>
    </group>
  );
  const leg = (side: -1 | 1) => (
    <group ref={side < 0 ? j.hipL : j.hipR} position={[side * 0.088, 0.87, 0]}>
      <mesh geometry={shapes.thigh} material={cloth(trousers)} castShadow />
      <group ref={side < 0 ? j.kneeL : j.kneeR} position={[0, -0.4, 0]}>
        <mesh geometry={shapes.shin} material={cloth(trousers)} castShadow />
        <mesh geometry={shapes.turnUp} material={cloth(trousers)} position={[0, -0.37, 0]} castShadow />
        <mesh geometry={shapes.shoe} material={leather('#3b2b24')} position={[0, -0.43, 0.045]} castShadow />
      </group>
    </group>
  );

  return (
    <group ref={j.root} position={position} rotation={[0, rotation, 0, 'YXZ']} scale={scale}>
      <group ref={j.body}>
      {leg(-1)}
      {leg(1)}
      <mesh geometry={shapes.hips} material={cloth(trousers)} castShadow />
      <group ref={j.chest}>
        <mesh geometry={shapes.shirt} material={cloth(look.shirt)} castShadow />
        <mesh geometry={shapes.hem} material={cloth(look.shirt)} position={[0, 0.955, 0]} castShadow />
        <mesh geometry={shapes.collar} material={cloth(look.sleeve ?? look.shirt)} position={[0, 1.455, 0]} castShadow />
        {/* The cast's coats and ties sit on a torso of radius 0.36 with its chest at y = 0.82. */}
        {parts.details ? (
          <group position={[0, 1.2 - 0.82 * 0.58, 0.005]} scale={[0.47, 0.58, 0.33]}>
            <mesh geometry={parts.details.body} material={painted} castShadow />
          </group>
        ) : null}
      </group>
      <mesh geometry={shapes.neck} material={skin(look.skin)} position={[0, 1.53, 0]} castShadow />
      {arm(-1)}
      {arm(1)}
      <group ref={j.head} position={[0, 1.6, 0.01]} scale={HEAD}>
        <mesh geometry={parts.head.body} material={painted} castShadow />
        {splats.map((_, i) => (
          <group key={i} ref={(g) => void (marks.current[i] = g)} visible={false} position={pose === 'lie' ? [(i % 3) * 0.3 - 0.3, 0.1 + (i % 2) * 0.25, 0.92] : [(i % 3) * 0.3 - 0.3, crown - 0.06 - (i % 3 === 1 ? 0 : 0.1), 0.1 + (i % 2) * 0.2]} rotation={pose === 'lie' ? [Math.PI / 2, 0, i] : [0.2, i, (i % 3) * 0.3 - 0.3]}>
            <mesh geometry={splat} material={glossy('#efece2')} />
            <mesh geometry={drip} material={glossy('#efece2')} position={[0.4, -0.25, 0.25]} />
            <mesh geometry={drip} material={glossy('#6f6a5c')} position={[0.05, 0.08, 0.05]} scale={[1.6, 0.35, 1.6]} />
          </group>
        ))}
        <object3D ref={crownRef} position={pose === 'lie' ? [0, 0.1, 0.95] : [0, crown, 0]} />
      </group>
      </group>
    </group>
  );
}
