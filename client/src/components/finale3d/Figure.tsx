import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import type { Mood } from '../finale/Character';
import { INK, outlineMaterial, PartBuilder, toonMaterial, type Part, type Vec3 } from './build';
import { CAST, hand, type CastId, type CastMember } from './cast';

type PartName = 'torso' | 'head' | 'armLeft' | 'armRight' | 'leg';

function makePart(draw: (b: PartBuilder) => void): Part {
  const builder = new PartBuilder();
  draw(builder);
  return builder.build();
}

function makeFigure(id: CastId): Record<PartName, Part> {
  const look: CastMember = CAST[id];
  const arm = (side: 'left' | 'right') => (b: PartBuilder) => {
    b.pill(look.sleeve ?? look.shirt, 0.11, 0.34, [0, -0.24, 0]);
    hand(b, look.hands?.[side === 'left' ? 0 : 1] ?? 'ball', look.skin, side);
  };
  return {
    torso: makePart((b) => {
      b.add(new THREE.CapsuleGeometry(0.36, 0.3, 8, 22), look.shirt, [0, 0.82, 0]);
      look.body?.(b);
    }),
    head: makePart(look.head),
    armLeft: makePart(arm('left')),
    armRight: makePart(arm('right')),
    leg: makePart((b) => b.pill(look.legs ?? INK, 0.12, 0.3, [0, -0.2, 0]).ball(INK, [0.17, 0.11, 0.25], [0, -0.42, 0.08], undefined, false))
  };
}

const figures = new Map<CastId, Record<PartName, Part>>();
function figureFor(id: CastId): Record<PartName, Part> {
  const known = figures.get(id);
  if (known) return known;
  const made = makeFigure(id);
  figures.set(id, made);
  return made;
}

let trophy: Part | null = null;
function trophyPart(): Part {
  trophy ??= makePart((b) =>
    b
      .add(new THREE.CylinderGeometry(0.34, 0.14, 0.46, 24), '#ffd23f', [0, 0.5, 0])
      .ring('#ffd23f', 0.17, 0.045, [-0.33, 0.52, 0], undefined, true)
      .ring('#ffd23f', 0.17, 0.045, [0.33, 0.52, 0], undefined, true)
      .tube('#ffb300', 0.06, 0.2, [0, 0.2, 0])
      .add(new THREE.CylinderGeometry(0.22, 0.26, 0.13, 24), '#ffb300', [0, 0.07, 0])
  );
  return trophy;
}

export function PartMesh({ part }: { part: Part }): React.JSX.Element {
  // The geometries are cached and shared, so React must not dispose of them with one character.
  return (
    <group dispose={null}>
      <mesh geometry={part.body} material={toonMaterial} castShadow receiveShadow />
      {part.outline ? <mesh geometry={part.outline} material={outlineMaterial} /> : null}
    </group>
  );
}

interface FigureProps {
  id: CastId;
  mood: Mood;
  position: Vec3;
  scale: number;
  /** Offsets the movement, so neighbours do not move in step. */
  phase: number;
  still: boolean;
}

export function Figure({ id, mood, position, scale, phase, still }: FigureProps): React.JSX.Element {
  const parts = figureFor(id);
  const [restLeft, restRight] = (CAST[id] as CastMember).pose ?? [-0.22, 0.22];
  const root = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const armLeft = useRef<THREE.Group>(null);
  const armRight = useRef<THREE.Group>(null);
  const legLeft = useRef<THREE.Group>(null);
  const legRight = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!root.current || !head.current || !armLeft.current || !armRight.current || !legLeft.current || !legRight.current) return;
    const beat = (still ? 0 : clock.elapsedTime) * 6 + phase;
    let lift = 0;
    let stretch = 1;
    if (mood === 'champion') {
      const hop = still ? 0 : Math.abs(Math.sin(beat * 0.75));
      lift = hop * 0.28;
      stretch = 0.94 + hop * 0.1;
      armLeft.current.rotation.z = -2.3 + Math.sin(beat * 1.5) * 0.25;
      armRight.current.rotation.z = 2.45;
      head.current.rotation.z = Math.sin(beat * 0.75) * 0.06;
    } else if (mood === 'cheer') {
      lift = still ? 0 : Math.abs(Math.sin(beat * 0.6)) * 0.13;
      armLeft.current.rotation.z = -2.1 + Math.sin(beat) * 0.45;
      armRight.current.rotation.z = 2.1 + Math.sin(beat + 1) * 0.45;
      head.current.rotation.z = Math.sin(beat * 0.6) * 0.12;
    } else {
      armLeft.current.rotation.z = restLeft;
      armRight.current.rotation.z = restRight;
      root.current.rotation.z = Math.sin(beat * 0.25) * 0.04;
      head.current.rotation.y = Math.sin(beat * 0.17) * 0.3;
    }
    root.current.position.y = position[1] + lift;
    root.current.scale.set(scale / Math.sqrt(stretch), scale * stretch, scale / Math.sqrt(stretch));
    const kick = lift > 0.04 ? 0.3 : 0;
    legLeft.current.rotation.z = -kick;
    legRight.current.rotation.z = kick;
  });

  const reach = mood === 'champion' ? 1.9 : mood === 'cheer' ? 1.35 : 1;
  return (
    <group ref={root} position={position} scale={scale}>
      <PartMesh part={parts.torso} />
      <group ref={head} position={[0, 1.72, 0]} scale={0.62}><PartMesh part={parts.head} /></group>
      <group ref={armLeft} position={[-0.36, 1.05, 0]} scale={[1, reach, 1]}><PartMesh part={parts.armLeft} /></group>
      <group ref={armRight} position={[0.36, 1.05, 0]} scale={[1, reach, 1]}><PartMesh part={parts.armRight} /></group>
      <group ref={legLeft} position={[-0.17, 0.53, 0]}><PartMesh part={parts.leg} /></group>
      <group ref={legRight} position={[0.17, 0.53, 0]}><PartMesh part={parts.leg} /></group>
      {mood === 'champion' ? <group position={[0.98, 1.86, 0.08]} scale={0.95}><PartMesh part={trophyPart()} /></group> : null}
    </group>
  );
}
