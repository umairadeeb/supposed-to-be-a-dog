// A flock of real-size crows (0.45 m long, 0.9 m wingspan) let out of a sack. They circle over the
// podium, swoop over each target in turn, drop on their heads and fly away.
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ellipsoid, feathered, glossy, stopMotion } from './shapes';
import { feathers } from './textures';

export const CROWS = 12;
const CENTER = new THREE.Vector3(0.4, 0, -0.6);
const SWOOP = 1.8;
const LEAVE = 11;
export const FLOCK_SECONDS = 15;
const GRAVITY = 9.8;
const DROP_HEIGHT = 0.5;

const delay = (k: number) => k * 0.12;
const swoopStart = (k: number) => 2.6 + k * 0.42;
/** Seconds after release when crow k's dropping lands on its target. */
export const landsAfter = (k: number): number => delay(k) + swoopStart(k) + SWOOP / 2 + Math.sqrt((2 * DROP_HEIGHT) / GRAVITY);

const ease = (u: number) => u * u * (3 - 2 * u);

function circle(k: number, t: number, out: THREE.Vector3): THREE.Vector3 {
  const a = (k / CROWS) * Math.PI * 2 + t * (k % 2 ? 1.05 : 0.95);
  const r = 2 + (k % 3) * 0.35;
  return out.set(CENTER.x + Math.cos(a) * r, 3.0 + (k % 4) * 0.22 + Math.sin(t * 1.7 + k) * 0.12, CENTER.z + Math.sin(a) * r * 0.5);
}

const tmp = { c: new THREE.Vector3(), d: new THREE.Vector3(), o: new THREE.Vector3() };

/** Where crow k is, `t` seconds after release; null while still in the sack or once gone. */
function crowAt(k: number, t: number, mouth: THREE.Vector3, target: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 | null {
  const local = t - delay(k);
  if (local < 0 || t > FLOCK_SECONDS) return null;
  circle(k, t, out);
  if (local < 1.4) {
    const u = ease(local / 1.4);
    out.lerp(tmp.c.copy(mouth), 1 - u);
    out.y += Math.sin(Math.PI * u) * 0.8;
  }
  const s = (local - swoopStart(k)) / SWOOP;
  if (s > 0 && s < 1) {
    // A straight pass just over the target's head, along the way the crow was already flying.
    const ahead = circle(k, t + 0.05, tmp.c).sub(circle(k, t, tmp.d)).setY(0).normalize();
    const over = tmp.o.copy(target).add(ahead.multiplyScalar((s - 0.5) * 3));
    over.y = target.y + DROP_HEIGHT;
    out.lerp(over, Math.pow(Math.sin(Math.PI * s), 0.6));
  }
  if (t > LEAVE) out.add(tmp.d.set(1, 0.45, -0.5).multiplyScalar((t - LEAVE) ** 2 * 1.6));
  return out;
}

const crowMaterial = feathered('#1d1d23');
const shapes = {
  body: ellipsoid(0.062, 0.068, 0.16, 20),
  head: new THREE.SphereGeometry(1, 16, 12).scale(0.042, 0.042, 0.05),
  beak: new THREE.ConeGeometry(0.016, 0.065, 10).rotateX(Math.PI / 2),
  tail: ellipsoid(0.05, 0.008, 0.1, 12),
  wing: ellipsoid(0.2, 0.014, 0.09, 14).translate(0.19, 0, -0.01),
  /** Five spread primaries, the fingered wingtip that marks a crow. */
  tip: mergeGeometries(
    [0, 1, 2, 3, 4].map((i) => ellipsoid(0.13, 0.006, 0.022, 10).toNonIndexed().translate(0.12, 0, 0).rotateY(0.3 - i * 0.16))
  ),
  eye: new THREE.SphereGeometry(0.008, 8, 6)
};

function Crow({ wings }: { wings: React.RefObject<(THREE.Group | null)[]> }): React.JSX.Element {
  return (
    <>
      <mesh geometry={shapes.body} material={crowMaterial} castShadow />
      <mesh geometry={shapes.head} material={crowMaterial} position={[0, 0.03, 0.17]} castShadow />
      <mesh geometry={shapes.beak} material={glossy('#26262b')} position={[0, 0.02, 0.235]} />
      <mesh geometry={shapes.tail} material={crowMaterial} position={[0, 0.005, -0.21]} castShadow />
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh geometry={shapes.eye} material={glossy('#050505')} position={[s * 0.03, 0.045, 0.2]} />
          <group ref={(g) => void (wings.current[s < 0 ? 0 : 2] = g)} position={[s * 0.045, 0.03, 0.02]} scale={[s, 1, 1]}>
            <mesh geometry={shapes.wing} material={crowMaterial} castShadow />
            <group ref={(g) => void (wings.current[s < 0 ? 1 : 3] = g)} position={[0.37, 0, 0]}>
              <mesh geometry={shapes.tip} material={crowMaterial} castShadow />
            </group>
          </group>
        </group>
      ))}
    </>
  );
}

const dropping = new THREE.SphereGeometry(1, 12, 8).scale(0.025, 0.035, 0.025);

interface FlockProps {
  /** `performance.now() / 1000` when the sack opened, or null before. */
  releasedAt: number | null;
  /** The open end of the sack. */
  mouth: React.RefObject<THREE.Object3D | null>;
  /** A point on each target's head. Crow k goes for target k % length. */
  targets: React.RefObject<THREE.Object3D | null>[];
}

export function Flock({ releasedAt, mouth, targets }: FlockProps): React.JSX.Element {
  const crows = useRef<(THREE.Group | null)[]>([]);
  const drops = useRef<(THREE.Mesh | null)[]>([]);
  const wings = useMemo(() => Array.from({ length: CROWS }, () => ({ current: [] as (THREE.Group | null)[] })), []);
  const from = useRef(new THREE.Vector3());
  const heads = useMemo<THREE.Vector3[]>(() => [], []);
  const at = useMemo(() => new THREE.Vector3(), []);
  const next = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    if (releasedAt === null) {
      crows.current.forEach((c) => c && (c.visible = false));
      drops.current.forEach((d) => d && (d.visible = false));
      return;
    }
    mouth.current?.getWorldPosition(from.current);
    targets.forEach((r, i) => r.current?.getWorldPosition((heads[i] ??= new THREE.Vector3())));
    const t = stopMotion(performance.now() / 1000 - releasedAt);
    for (let k = 0; k < CROWS; k++) {
      const crow = crows.current[k];
      const drop = drops.current[k];
      if (!crow || !drop) continue;
      const target = heads[k % heads.length];
      if (!target) continue;
      const p = crowAt(k, t, from.current, target, at);
      crow.visible = p !== null;
      if (p) {
        crow.position.copy(p);
        const ahead = crowAt(k, t + 0.04, from.current, target, next);
        if (ahead) crow.lookAt(ahead);
        // Glide through the swoop, flap hard the rest of the time.
        const s = (t - delay(k) - swoopStart(k)) / SWOOP;
        const gliding = s > 0.2 && s < 0.8;
        const beat = Math.sin(t * (gliding ? 4 : 15) + k);
        const [l, lt, r, rt] = wings[k].current;
        const lift = gliding ? 0.08 + beat * 0.05 : beat * 0.75;
        if (l && lt && r && rt) {
          // The left wing is mirrored inside its joint, so its joint turns the other way.
          l.rotation.z = -lift;
          r.rotation.z = lift;
          lt.rotation.z = lift * 0.5;
          rt.rotation.z = lift * 0.5;
        }
      }
      // The dropping leaves at mid-swoop and falls onto the head.
      const fall = t - delay(k) - swoopStart(k) - SWOOP / 2;
      const falling = Math.sqrt((2 * DROP_HEIGHT) / GRAVITY);
      drop.visible = fall > 0 && fall < falling;
      if (drop.visible) drop.position.set(target.x, target.y + DROP_HEIGHT - 0.5 * GRAVITY * fall * fall, target.z);
    }
  });

  return (
    <>
      {Array.from({ length: CROWS }, (_, k) => (
        <group key={k}>
          <group ref={(g) => void (crows.current[k] = g)} visible={false}>
            {/* A carrion crow is 0.45 m long; a little smaller reads better next to people. */}
            <group scale={0.78}>
              <Crow wings={wings[k]} />
            </group>
          </group>
          <mesh ref={(m) => void (drops.current[k] = m)} geometry={dropping} material={glossy('#efece2')} visible={false} />
        </group>
      ))}
    </>
  );
}

const sackShape = (() => {
  const points = [
    [0.0, 0.0],
    [0.06, 0.005],
    [0.13, 0.05],
    [0.155, 0.14],
    [0.14, 0.25],
    [0.09, 0.32],
    [0.075, 0.36],
    [0.095, 0.4],
    [0.088, 0.405]
  ].map(([r, y]) => new THREE.Vector2(r, -y));
  const geometry = new THREE.LatheGeometry(points.reverse(), 24);
  geometry.computeVertexNormals();
  return geometry;
})();
const sackMaterial = new THREE.MeshStandardMaterial({ color: '#9a7b4f', roughness: 0.95, normalMap: feathers, normalScale: new THREE.Vector2(0.25, 0.25), side: THREE.DoubleSide });

/** A burlap sack held by its base. Its open end is `mouth`. */
export function Sack({ mouth }: { mouth: React.RefObject<THREE.Object3D | null> }): React.JSX.Element {
  return (
    <group>
      <mesh geometry={sackShape} material={sackMaterial} castShadow />
      <object3D ref={mouth} position={[0, -0.42, 0]} />
    </group>
  );
}
