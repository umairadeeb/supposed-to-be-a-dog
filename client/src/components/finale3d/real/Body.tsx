// A party character on a sculpted, rigged body (Quaternius mannequin, CC0) that moves with recorded animations.
// The head and the clothes details still come from the cast, so every character stays recognisable.
import { createPortal, useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { AvatarId } from '../../../../../shared/avatars';
import mannequinUrl from '../../../assets/models/mannequin.glb?url';
import { INK, sharedPart, type Vec3 } from '../build';
import { CAST } from '../cast';
import type { Pose } from './Human';
import { glossy, lump, painted, stopMotion } from './shapes';
import { thumb } from './textures';

/** Standing height in metres; the mannequin is 1.83 m. */
const HEIGHT: Partial<Record<AvatarId, number>> = { rockgranny: 1.6, grandpa: 1.7, mullet: 1.82, grin: 1.78, nervousdog: 1.68 };
const MANNEQUIN = 1.83;
const HEAD = 0.13;

export const CLIP: Record<Pose, string> = {
  champion: 'Dance_Loop',
  cheer: 'Dance_Loop',
  calm: 'Idle_Loop',
  shake: 'Spell_Simple_Idle_Loop',
  lie: 'Death01',
  sit: 'Fixing_Kneeling',
  perch: 'Sitting_Idle_Loop',
  pull: 'Push_Loop'
};

type Region = 'skin' | 'shirt' | 'sleeve' | 'trousers' | 'shoes' | 'head';
/** Which clothes a vertex wears, from the bone that moves it most. */
function regionOf(bone: string): Region {
  const b = bone.toLowerCase();
  if (b.includes('head')) return 'head';
  if (b.includes('neck') || b.includes('hand') || b.includes('f_') || b.includes('thumb')) return 'skin';
  if (b.includes('foot') || b.includes('toe')) return 'shoes';
  if (b.includes('thigh') || b.includes('shin') || b.includes('hips')) return 'trousers';
  if (b.includes('arm')) return 'sleeve';
  return 'shirt';
}

interface Prepared {
  regions: Region[];
  /** The mesh without the mannequin's own head, which the cast head replaces. */
  index: THREE.BufferAttribute;
}
const prepared = new WeakMap<THREE.BufferGeometry, Prepared>();
function prepare(mesh: THREE.SkinnedMesh): Prepared {
  let p = prepared.get(mesh.geometry);
  if (p) return p;
  const g = mesh.geometry;
  const joints = g.attributes.skinIndex,
    weights = g.attributes.skinWeight;
  const regions: Region[] = [];
  for (let i = 0; i < joints.count; i++) {
    let best = 0;
    for (let k = 1; k < 4; k++) if (weights.getComponent(i, k) > weights.getComponent(i, best)) best = k;
    regions.push(regionOf(mesh.skeleton.bones[joints.getComponent(i, best)].name));
  }
  const source = g.index!;
  const kept: number[] = [];
  for (let i = 0; i < source.count; i += 3) {
    const a = source.getX(i),
      b = source.getX(i + 1),
      c = source.getX(i + 2);
    if (regions[a] === 'head' && regions[b] === 'head' && regions[c] === 'head') continue;
    kept.push(a, b, c);
  }
  prepared.set(g, (p = { regions, index: new THREE.BufferAttribute(new Uint32Array(kept), 1) }));
  return p;
}

const clay = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, normalMap: thumb, normalScale: new THREE.Vector2(0.45, 0.45) });

/** One coloured copy of each mannequin mesh per character, sharing the shape. */
const dressed = new Map<string, THREE.BufferGeometry>();
function dress(mesh: THREE.SkinnedMesh, id: AvatarId): THREE.BufferGeometry {
  const key = `${id}:${mesh.geometry.uuid}`;
  let g = dressed.get(key);
  if (g) return g;
  const look = CAST[id];
  const { regions, index } = prepare(mesh);
  const palette: Record<Region, THREE.Color> = {
    skin: new THREE.Color(look.skin),
    shirt: new THREE.Color(look.shirt),
    sleeve: new THREE.Color(look.sleeve ?? look.shirt),
    trousers: new THREE.Color(look.legs && look.legs !== INK ? look.legs : '#2f2c3a'),
    shoes: new THREE.Color('#3b2b24'),
    head: new THREE.Color(look.skin)
  };
  const colors = new Float32Array(regions.length * 3);
  regions.forEach((r, i) => palette[r].toArray(colors, i * 3));
  g = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(mesh.geometry.attributes)) g.setAttribute(name, attribute);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setIndex(index);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6);
  dressed.set(key, g);
  return g;
}

/** The cast heads, pressed a little out of round. One copy per character. */
const clayHeads = new Map<string, THREE.BufferGeometry>();
const clayHead = (id: AvatarId): THREE.BufferGeometry => {
  let head = clayHeads.get(id);
  if (!head) clayHeads.set(id, (head = lump(sharedPart(`${id}-head`, CAST[id].head).body.clone(), 0.025, 1, 5)));
  return head;
};

const splat = new THREE.SphereGeometry(1, 16, 10).scale(0.62, 0.2, 0.55);
const drip = new THREE.SphereGeometry(1, 10, 8).scale(0.1, 0.34, 0.1);

interface BodyProps {
  id: AvatarId;
  pose: Pose;
  position?: Vec3;
  rotation?: number;
  /** Offsets the movement, so neighbours do not move in step. */
  phase?: number;
  /** Something carried in the right hand, such as a sack. It hangs straight down. */
  holding?: React.ReactNode;
  /** When droppings land on the head, as `performance.now() / 1000` times. */
  splats?: number[];
  /** Gets a point on the head, for the crows to aim at. */
  crown?: React.Ref<THREE.Object3D>;
}

const from = new THREE.Vector3(),
  to = new THREE.Vector3(),
  aim = new THREE.Vector3(),
  turn = new THREE.Quaternion(),
  parentTurn = new THREE.Quaternion();
/** Turns `bone` so that `child` lies along the world direction `direction`. */
function point(bone: THREE.Bone, child: THREE.Object3D, direction: THREE.Vector3): void {
  bone.getWorldPosition(from);
  child.getWorldPosition(to);
  turn.setFromUnitVectors(to.sub(from).normalize(), direction);
  bone.parent!.getWorldQuaternion(parentTurn);
  // The world turn, expressed in the parent's frame.
  bone.quaternion.premultiply(parentTurn.clone().invert().multiply(turn).multiply(parentTurn));
  bone.updateMatrixWorld(true);
}

const loadMannequin = (loader: GLTFLoader) => void loader.setMeshoptDecoder(MeshoptDecoder);

export function Body({ id, pose, position = [0, 0, 0], rotation = 0, phase = 0, holding, splats = [], crown: crownRef }: BodyProps): React.JSX.Element {
  const gltf = useLoader(GLTFLoader, mannequinUrl, loadMannequin) as GLTF;
  const look = CAST[id];
  const scale = (HEIGHT[id] ?? 1.75) / MANNEQUIN;
  const headGeometry = useMemo(() => clayHead(id), [id]);
  const coat = useMemo(() => (look.body ? sharedPart(`${id}-details`, look.body).body : null), [id, look]);
  const crown = useMemo(() => {
    if (!headGeometry.boundingBox) headGeometry.computeBoundingBox();
    return headGeometry.boundingBox!.max.y;
  }, [headGeometry]);

  // The rig, dressed, with the cast head and coat fixed to its bones while it stands in its rest pose.
  const rig = useMemo(() => {
    const scene = clone(gltf.scene);
    const bones: Record<string, THREE.Bone> = {};
    scene.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) {
        const mesh = o as THREE.SkinnedMesh;
        mesh.geometry = dress(mesh, id);
        mesh.material = clay;
        mesh.castShadow = true;
        mesh.frustumCulled = false;
      }
      if ((o as THREE.Bone).isBone) bones[o.name.toLowerCase()] = o as THREE.Bone;
    });
    const find = (part: string) => Object.entries(bones).find(([n]) => n.includes(part))![1];
    scene.updateMatrixWorld(true);
    const head = new THREE.Group();
    head.position.set(0, 1.68, 0.02);
    head.scale.setScalar(HEAD);
    scene.add(head);
    find('head').attach(head);
    let details: THREE.Group | null = null;
    if (look.body) {
      details = new THREE.Group();
      // The cast's coats and ties sit on a torso of radius 0.36 with its chest at y = 0.82.
      details.position.set(0, 1.26 - 0.82 * 0.6, 0.01);
      details.scale.set(0.46, 0.6, 0.36);
      scene.add(details);
      find('spine003').attach(details);
    }
    const arm = (side: 'l' | 'r') => ({ upper: find(`upper_arm${side}`), fore: find(`forearm${side}`), hand: find(`hand${side}`) });
    return { scene, head, details, left: arm('l'), right: arm('r'), hips: find('hips'), seat: null as number | null, hand: find('handr'), mixer: new THREE.AnimationMixer(scene), action: null as THREE.AnimationAction | null };
  }, [gltf, id, look]);

  useEffect(() => {
    const clip = gltf.animations.find((a) => a.name === CLIP[pose]);
    if (!clip) return;
    const action = rig.mixer.clipAction(clip);
    if (pose === 'lie') {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    action.play();
    rig.action = action;
    return () => void action.stop();
  }, [gltf, rig, pose]);

  const root = useRef<THREE.Group>(null);
  const carrier = useRef<THREE.Group>(null);
  const marks = useRef<(THREE.Group | null)[]>([]);
  const hand = useMemo(() => new THREE.Vector3(), []);
  const upright = useMemo(() => new THREE.Quaternion(), []);
  const facing = useMemo(() => new THREE.Quaternion(), []);
  /** Points an arm along a direction given in the character's own frame, with a little wave. */
  const raise = (arm: { upper: THREE.Bone; fore: THREE.Bone; hand: THREE.Bone }, x: number, y: number, z: number, wave: number) => {
    aim.set(x + wave, y, z).normalize().applyQuaternion(facing);
    point(arm.upper, arm.fore, aim);
    point(arm.fore, arm.hand, aim);
  };
  useFrame(({ clock }) => {
    // Stop-motion: the pose changes 12 times a second.
    const action = rig.action;
    if (action) {
      const t = stopMotion(clock.elapsedTime + phase);
      const length = action.getClip().duration;
      // One-shot clips such as falling over stop on their last pose.
      action.time = action.loop === THREE.LoopOnce ? Math.min(t, length - 1e-3) : t % length;
      rig.mixer.update(0);
    }
    if (!root.current) return;
    root.current.updateMatrixWorld(true);
    root.current.getWorldQuaternion(facing);
    // No victory clip in the free set, so the arms are raised over the dance.
    const t = stopMotion(clock.elapsedTime + phase);
    if (pose === 'champion' || pose === 'cheer') raise(rig.right, -0.35, 1, 0.15, Math.sin(t * 7) * 0.15);
    if (pose === 'champion') raise(rig.left, 0.35, 1, 0.15, Math.sin(t * 7 + 1) * 0.15);
    if (pose === 'shake') raise(rig.right, -0.25, 1, 0.25, Math.sin(t * 20) * 0.12);
    // The sitting clip sits on an unseen chair: bring the hips down onto the step, measured once.
    if (pose === 'perch') {
      if (rig.seat === null) rig.seat = root.current.worldToLocal(rig.hips.getWorldPosition(hand)).y;
      rig.scene.position.y = -(rig.seat - 0.1);
    } else rig.scene.position.y = 0;
    const now = performance.now() / 1000;
    marks.current.forEach((m, i) => m && (m.visible = now >= splats[i]));
    if (carrier.current && root.current) {
      root.current.updateMatrixWorld(true);
      rig.hand.getWorldPosition(hand);
      carrier.current.position.copy(root.current.worldToLocal(hand));
      carrier.current.quaternion.copy(root.current.getWorldQuaternion(upright).invert());
    }
  });

  return (
    <group ref={root} position={position} rotation={[0, rotation, 0]} scale={scale}>
      <primitive object={rig.scene} />
      {createPortal(
        <>
          <mesh geometry={headGeometry} material={painted} castShadow />
          {splats.map((_, i) => (
            <group key={i} ref={(g) => void (marks.current[i] = g)} visible={false} position={[(i % 3) * 0.3 - 0.3, crown - 0.06 - (i % 3 === 1 ? 0 : 0.1), 0.1 + (i % 2) * 0.2]} rotation={[0.2, i, (i % 3) * 0.3 - 0.3]}>
              <mesh geometry={splat} material={glossy('#efece2')} />
              <mesh geometry={drip} material={glossy('#efece2')} position={[0.4, -0.25, 0.25]} />
              <mesh geometry={drip} material={glossy('#6f6a5c')} position={[0.05, 0.08, 0.05]} scale={[1.6, 0.35, 1.6]} />
            </group>
          ))}
          <object3D ref={crownRef} position={[0, crown, 0]} />
        </>,
        rig.head
      )}
      {rig.details && coat ? createPortal(<mesh geometry={coat} material={painted} castShadow />, rig.details) : null}
      {holding ? (
        <group ref={carrier}>
          <group position={[0, 0.04 / scale, 0]}>{holding}</group>
        </group>
      ) : null}
    </group>
  );
}
