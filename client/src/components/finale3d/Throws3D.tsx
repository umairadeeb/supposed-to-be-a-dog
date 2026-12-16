// Everything flying at the podium, in 3D. The effect list, its limits and its sounds come from useThrowEffects.
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { BIRD_RIDE_MS, CAT_ATTACK_MS } from '../../protocol';
import { birdLane, DROP_TIMES, pathAt } from '../finale/Bird';
import { CAT_COATS } from '../finale/Cat';
import type { Effect } from '../finale/Throwables';
import { INK, sharedPart, type PartBuilder } from './build';
import { Figure, PartMesh } from './Figure';
import { catRuns, toWorld, type CatRun, type StageLayout } from './layout';

const COLORS = ['#ff5fa2', '#33c4ff', '#ffd93d', '#6ee05a', '#a06bff', '#ffffff'];
const CONFETTI_PER_SIDE = 60;
const SPARKS = 90;
const FLIGHT = 0.6;
const SPLAT_END = 4.9;
/** Splats and shots are in front of every character. */
const FRONT = 2;

interface EffectProps {
  effect: Effect;
  layout: StageLayout;
  still: boolean;
}

const ageOf = (effect: Effect): number => (performance.now() - effect.bornAt) / 1000;
const ease = (t: number): number => 1 - (1 - t) ** 3;
const clamp = (t: number): number => Math.min(1, Math.max(0, t));
/** Repeatable scatter from 0 to 1, so a redraw never moves a particle. */
const scatter = (n: number): number => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

/** Many small coloured pieces in one draw call. `place` returns false for a piece that is gone. */
function Bits({ count, children, place }: {
  count: number;
  children: React.ReactNode;
  place: (i: number, piece: THREE.Object3D) => boolean;
}): React.JSX.Element {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const piece = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    const color = new THREE.Color();
    for (let i = 0; i < count; i += 1) mesh.current?.setColorAt(i, color.set(COLORS[i % COLORS.length]));
    if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [count]);
  useFrame(() => {
    if (!mesh.current) return;
    for (let i = 0; i < count; i += 1) {
      piece.scale.setScalar(1);
      if (!place(i, piece)) piece.scale.setScalar(0);
      piece.updateMatrix();
      mesh.current.setMatrixAt(i, piece.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh key={count} ref={mesh} args={[undefined, undefined, count]} frustumCulled={false}>
      {children}
      <meshBasicMaterial side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

function Firework({ effect, layout, particles }: EffectProps & { particles: number }): React.JSX.Element {
  const rocket = useRef<THREE.Group>(null);
  const [x, y] = toWorld(layout, effect.x, effect.y);
  const [from, ground] = toWorld(layout, effect.from, 100);
  const reach = Math.min(layout.view.height, layout.view.width) * 0.26;
  useFrame(() => {
    const t = ageOf(effect) / 0.55;
    if (!rocket.current) return;
    rocket.current.visible = t < 1;
    rocket.current.position.set(from + (x - from) * ease(clamp(t)), ground + (y - ground) * ease(clamp(t)), FRONT);
    rocket.current.rotation.z = Math.atan2(from - x, y - ground);
  });
  const part = sharedPart('rocket', (b) => b.pill('#ff5a5f', 0.07, 0.3, [0, 0, 0]).cone('#ffffff', 0.08, 0.14, [0, 0.28, 0]).ball('#ffd23f', [0.07, 0.2, 0.07], [0, -0.32, 0], undefined, false));
  const count = Math.round(SPARKS * particles);
  return (
    <>
      <group ref={rocket}><PartMesh part={part} /></group>
      <Bits
        count={count}
        place={(i, piece) => {
          const t = (ageOf(effect) - 0.55) / 1.6;
          if (t < 0 || t > 1) return false;
          // Directions spread evenly over a ball, in two shells.
          const up = 1 - (2 * (i + 0.5)) / count;
          const flat = Math.sqrt(1 - up * up);
          const r = reach * ease(t) * (i % 3 ? 1 : 0.6);
          piece.position.set(x + Math.cos(i * 2.39996) * flat * r, y + up * r - t * t * reach * 0.5, FRONT + Math.sin(i * 2.39996) * flat * r * 0.6);
          piece.scale.setScalar(1 - t * t);
          return true;
        }}
      >
        <sphereGeometry args={[layout.view.height * 0.011, 6, 5]} />
      </Bits>
    </>
  );
}

function Confetti({ effect, layout, particles }: EffectProps & { particles: number }): React.JSX.Element {
  const { width, height } = layout.view;
  const ground = toWorld(layout, 0, 96)[1];
  const part = sharedPart('cannon', (b) => b.cone('#ffd23f', 0.4, 1, [0, 0, 0], [Math.PI, 0, 0]).ring('#ff5fa2', 0.3, 0.06, [0, 0.2, 0], [Math.PI / 2, 0, 0]).ring('#33c4ff', 0.18, 0.05, [0, -0.12, 0], [Math.PI / 2, 0, 0]));
  return (
    <>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * width * 0.46, ground, FRONT]} rotation={[0, 0, side * 0.6]} scale={Math.min(1, width * 0.08)}><PartMesh part={part} /></group>
      ))}
      <Bits
        count={Math.round(CONFETTI_PER_SIDE * particles) * 2}
        place={(i, piece) => {
          const t = ageOf(effect);
          if (t > 3) return false;
          const side = i % 2 ? 1 : -1;
          const peak = height * (0.35 + scatter(i) * 0.6);
          const rise = 0.8;
          // Shot up fast, then falling slowly like paper.
          const y = t < rise ? ease(t / rise) * peak : peak - (t - rise) ** 1.6 * height * 0.3;
          piece.position.set(
            side * width * 0.46 - side * ease(clamp(t / 1.6)) * width * (0.08 + scatter(i + 50) * 0.55) + Math.sin(t * 4 + i) * 0.1,
            ground + y,
            FRONT + (scatter(i + 99) - 0.5) * 2
          );
          piece.rotation.set(t * 7 * scatter(i + 7) + i, t * 5 + i, i);
          return y > -0.5;
        }}
      >
        <planeGeometry args={[height * 0.022, height * 0.036]} />
      </Bits>
    </>
  );
}

const splatParts = {
  tomato: {
    shot: (b: PartBuilder) => b.ball('#e0261b', [0.3, 0.27, 0.3], [0, 0, 0]).cone('#35ab45', 0.15, 0.12, [0, 0.27, 0]),
    splat: (b: PartBuilder) => {
      for (let i = 0; i < 9; i += 1) {
        const angle = (i / 9) * Math.PI * 2;
        const r = i % 2 ? 0.95 : 0.72;
        b.ball('#e0261b', [0.34, 0.17, 0.1], [Math.cos(angle) * r * 0.7, Math.sin(angle) * r * 0.7, 0], [0, 0, angle]);
      }
      b.ball('#e0261b', [0.62, 0.6, 0.2], [0, 0, 0]).ball('#f2584a', [0.4, 0.36, 0.12], [0, 0.03, 0.13], undefined, false);
      for (const [x, y] of [[-0.18, 0.12], [0.2, 0.08], [0, -0.16], [0.05, 0.25]]) b.ball('#ffd7a0', [0.05, 0.07, 0.04], [x, y, 0.24], undefined, false);
    },
    drip: (b: PartBuilder) => b.pill('#e0261b', 0.09, 0.9, [-0.22, -0.5, 0.06]).pill('#e0261b', 0.07, 0.6, [0.26, -0.35, 0.06])
  },
  egg: {
    shot: (b: PartBuilder) => b.ball('#fffdf2', [0.24, 0.31, 0.24], [0, 0, 0]),
    splat: (b: PartBuilder) => {
      for (let i = 0; i < 7; i += 1) {
        const angle = (i / 7) * Math.PI * 2 + 0.3;
        b.ball('#fffdf2', [0.36, 0.3, 0.08], [Math.cos(angle) * 0.55, Math.sin(angle) * 0.5, 0]);
      }
      b.ball('#fffdf2', [0.7, 0.66, 0.1], [0, 0, 0.02]).ball('#ffc21c', [0.32, 0.32, 0.24], [0, 0.02, 0.08]).ball('#ffe89a', [0.08, 0.1, 0.04], [-0.12, 0.14, 0.29], undefined, false);
      b.cone('#f7e3c4', 0.2, 0.16, [-0.8, 0.5, 0.05], [0.4, 0, 0.8]).cone('#f7e3c4', 0.16, 0.14, [0.75, -0.5, 0.05], [0.4, 0, -2.2]);
    },
    drip: (b: PartBuilder) => b.pill('#ffb300', 0.1, 0.8, [0.04, -0.45, 0.06])
  }
};

/** A tomato or egg that flies up from the crowd and bursts right in front of the picture. */
function Splat({ effect, layout, still }: EffectProps): React.JSX.Element {
  const shot = useRef<THREE.Group>(null);
  const splat = useRef<THREE.Group>(null);
  const drip = useRef<THREE.Group>(null);
  const item = effect.item === 'egg' ? 'egg' : 'tomato';
  const [x, y] = toWorld(layout, effect.x, effect.y);
  const [from, ground] = toWorld(layout, effect.from, 104);
  const size = Math.min(layout.view.width * 0.085, layout.view.height * 0.12);
  useFrame(() => {
    if (!shot.current || !splat.current || !drip.current) return;
    const age = still ? FLIGHT + 2 : ageOf(effect);
    const t = clamp(age / FLIGHT);
    shot.current.visible = t < 1;
    shot.current.position.set(from + (x - from) * t, ground + (y - ground) * t + Math.sin(t * Math.PI) * layout.view.height * 0.18, FRONT + (1 - t) * 2);
    shot.current.rotation.set(t * 5, 0, t * 9);
    const since = age - FLIGHT;
    const pop = since < 0.12 ? 0.3 + (since / 0.12) * 0.95 : 1 + 0.25 * Math.max(0, 1 - (since - 0.12) / 0.15);
    const gone = clamp((age - SPLAT_END + 0.5) / 0.5);
    splat.current.visible = since >= 0;
    splat.current.position.set(x, y - gone * size, FRONT);
    splat.current.scale.setScalar(size * Math.max(0.001, pop * (1 - gone)));
    drip.current.scale.y = 0.2 + clamp(since / 3) * 1.1;
  });
  return (
    <>
      <group ref={shot} scale={size * 1.3}><PartMesh part={sharedPart(`${item}-shot`, splatParts[item].shot)} /></group>
      <group ref={splat} visible={false}>
        <PartMesh part={sharedPart(`${item}-splat`, splatParts[item].splat)} />
        <group ref={drip}><PartMesh part={sharedPart(`${item}-drip`, splatParts[item].drip)} /></group>
      </group>
    </>
  );
}

/** The bird of one player with the player on its back. `names` holds the DOM name tag that flies along. */
function Bird({ effect, layout, still, names }: EffectProps & { names: RefObject<Map<number, HTMLElement>> }): React.JSX.Element {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const wings = useRef<Array<THREE.Group | null>>([]);
  const { mirrored, lane } = birdLane(effect.id);
  const size = Math.min(layout.view.width * 0.085, layout.view.height * 0.1);
  useFrame(() => {
    if (!root.current || !body.current) return;
    const time = Math.min(1, (ageOf(effect) * 1000) / BIRD_RIDE_MS);
    const percentAt = (t: number): [number, number] => {
      const [px, py] = pathAt(t);
      // Lower and flatter than the flat stage's path: the rider needs room above the bird.
      return [mirrored ? 100 - px : px, 32 + (py + lane - 8) * 0.7];
    };
    const [px, py] = still ? [50, 40] : percentAt(time);
    const [x, y] = toWorld(layout, px, py);
    root.current.position.set(x, y + (still ? 0 : Math.sin(time * 60) * 0.06), FRONT - 0.4);
    const heading = still ? 1 : percentAt(Math.min(1, time + 0.01))[0] >= percentAt(Math.max(0, time - 0.01))[0] ? 1 : -1;
    const turn = heading > 0 ? -0.35 : Math.PI + 0.35;
    body.current.rotation.y += still ? turn - body.current.rotation.y : (turn - body.current.rotation.y) * 0.2;
    const flap = still ? 0.3 : Math.sin(performance.now() / 45) * 0.8;
    wings.current.forEach((wing, i) => { if (wing) wing.rotation.x = (i ? 1 : -1) * flap; });
    const name = names.current.get(effect.id);
    if (name) {
      name.style.left = `${px}%`;
      name.style.top = `${50 - ((y - size * 0.9 - layout.view.centerY) / layout.view.height) * 100}%`;
    }
  });
  const bird = sharedPart('bird', (b) => {
    b.ball('#4fb4ff', [1.15, 0.62, 0.66], [0, 0, 0]).ball('#ffffff', [0.8, 0.4, 0.5], [0.1, -0.24, 0], undefined, false);
    b.ball('#4fb4ff', [0.5, 0.48, 0.46], [1.15, 0.42, 0]).cone('#ffb02e', 0.2, 0.5, [1.78, 0.36, 0], [0, 0, -Math.PI / 2]);
    for (const s of [-1, 1]) b.ball('#ffffff', [0.15, 0.17, 0.1], [1.32, 0.54, s * 0.38]).ball(INK, [0.07, 0.08, 0.05], [1.37, 0.54, s * 0.47], undefined, false);
    for (const k of [-1, 0, 1]) b.ball('#2f8fd6', [0.55, 0.12, 0.2], [-1.35, 0.18 + k * 0.1, k * 0.2], [0, k * 0.35, -0.35]);
  });
  const wing = (s: -1 | 1) =>
    sharedPart(`bird-wing-${s}`, (b) => b.ball('#2f8fd6', [0.5, 0.1, 0.75], [0, 0, s * 0.7]).ball('#2f8fd6', [0.34, 0.08, 0.5], [-0.25, 0, s * 1.25]));
  return (
    <group ref={root} scale={size}>
      <group ref={body}>
        <PartMesh part={bird} />
        {([-1, 1] as const).map((s, i) => (
          <group key={s} ref={(node) => { wings.current[i] = node; }} position={[-0.1, 0.2, s * 0.5]}><PartMesh part={wing(s)} /></group>
        ))}
      </group>
      <Figure avatar={effect.avatar} mood="cheer" position={[-0.1, 0.35, 0.1]} scale={0.95} phase={effect.id} still={still} />
    </group>
  );
}

/** What the bird leaves behind: it falls, flattens and stays until the effect ends. */
function Poops({ effect, layout }: EffectProps): React.JSX.Element {
  const drops = useRef<Array<THREE.Group | null>>([]);
  const { mirrored, lane } = birdLane(effect.id);
  const part = sharedPart('poop', (b) => b.ball('#fffdf4', [0.2, 0.22, 0.2], [0, 0, 0]).ball('#fffdf4', [0.1, 0.16, 0.1], [0, 0.2, 0]));
  useFrame(() => {
    const age = ageOf(effect);
    DROP_TIMES.forEach((time, i) => {
      const drop = drops.current[i];
      if (!drop) return;
      const since = age - (time * BIRD_RIDE_MS) / 1000;
      drop.visible = since > 0 && since < 2.5;
      const [px, py] = pathAt(time);
      const fall = clamp(since / 0.75);
      const [x, top] = toWorld(layout, mirrored ? 100 - px : px, 40 + (py + lane - 8) * 0.7);
      const floor = toWorld(layout, 0, effect.floors[i])[1];
      drop.position.set(x, top + (floor - top) * fall * fall, FRONT - 0.2);
      const size = layout.view.height * 0.07;
      drop.scale.set(size * (fall < 1 ? 1 : 2.2), size * (fall < 1 ? 1 : 0.55), size);
    });
  });
  return <>{DROP_TIMES.map((time, i) => <group key={time} visible={false} ref={(node) => { drops.current[i] = node; }}><PartMesh part={part} /></group>)}</>;
}

function Cat({ run, index, effect, layout, still }: EffectProps & { run: CatRun; index: number }): React.JSX.Element {
  const root = useRef<THREE.Group>(null);
  const paws = useRef<Array<THREE.Group | null>>([]);
  const coat = CAT_COATS[index % CAT_COATS.length];
  const key = `cat-${coat.fur}`;
  useFrame(() => {
    if (!root.current) return;
    const age = ageOf(effect) - index * 0.16;
    const t = still ? 0.5 : clamp((age * 1000) / CAT_ATTACK_MS);
    const outside = (run.fromLeft ? -1 : 1) * (layout.view.width / 2 + 1.2);
    // 0 = off stage, 1 = at the target: run in, claw, run off.
    const near = t < 0.26 ? t / 0.26 : t < 0.78 ? 1 : 1 - (t - 0.78) / 0.22;
    const running = near < 1;
    // They run along the ground and leap over the last third.
    const leap = clamp((near - 0.65) / 0.35);
    const hop = running ? Math.abs(Math.sin(age * 16)) * 0.22 : Math.abs(Math.sin(age * 12)) * 0.12;
    root.current.visible = t > 0 && t < 1;
    root.current.position.set(
      outside + (run.at[0] - outside) * near,
      run.at[1] * leap + Math.sin(leap * Math.PI) * 0.7 + (still ? 0 : hop),
      FRONT - 0.2 + (run.at[2] - FRONT + 0.2) * leap
    );
    const facing = t < 0.78 ? (run.fromLeft ? 1 : -1) : run.fromLeft ? -1 : 1;
    root.current.rotation.set(0, running ? facing * 0.9 : 0, still ? 0 : Math.sin(age * 24) * 0.1);
    paws.current.forEach((paw, i) => { if (paw) paw.rotation.x = still ? -0.6 : -0.6 + Math.sin(age * 32 + i * 2) * 0.7; });
  });
  const body = sharedPart(key, (b) => {
    b.ball(coat.fur, [0.5, 0.48, 0.42], [0, 0.46, 0]).ball(coat.belly, [0.3, 0.34, 0.1], [0, 0.42, 0.36], undefined, false);
    for (const s of [-1, 1])
      b.cone(coat.fur, 0.2, 0.42, [s * 0.34, 1.62, 0], [0, 0, -s * 0.25])
        .cone('#ff9db5', 0.1, 0.26, [s * 0.33, 1.58, 0.11], [0, 0, -s * 0.25], false)
        .ball('#ffffff', [0.14, 0.16, 0.08], [s * 0.2, 1.2, 0.46])
        .ball(INK, [0.045, 0.12, 0.05], [s * 0.18, 1.19, 0.53], undefined, false)
        .pill(INK, 0.03, 0.22, [s * 0.22, 1.4, 0.48], [0, 0, s * 1.15], false)
        .ball(coat.fur, [0.17, 0.11, 0.24], [s * 0.24, 0.06, 0.18])
        .pill(coat.stripe, 0.035, 0.2, [s * 0.46, 0.55, 0.14], [0, 0, 1.3], false);
    b.ball(coat.fur, [0.54, 0.46, 0.46], [0, 1.16, 0]).ball(coat.belly, [0.24, 0.17, 0.14], [0, 1.0, 0.4], undefined, false);
    for (const x of [-0.14, 0, 0.14]) b.pill(coat.stripe, 0.035, 0.14, [x, 1.54, 0.2], [-0.9, 0, 0], false);
    b.ball('#ff7a9c', [0.06, 0.045, 0.05], [0, 1.08, 0.54], undefined, false).ball('#7a1230', [0.15, 0.1, 0.06], [0, 0.94, 0.49], undefined, false);
    for (const s of [-1, 1]) b.cone('#ffffff', 0.035, 0.09, [s * 0.08, 0.98, 0.55], [Math.PI, 0, 0], false);
    b.pill(coat.fur, 0.09, 0.6, [0.5, 0.72, -0.34], [0.2, 0, -0.5]);
  });
  const paw = sharedPart(`${key}-paw`, (b) => {
    b.pill(coat.fur, 0.11, 0.34, [0, 0.2, 0]);
    for (const x of [-0.07, 0, 0.07]) b.cone('#ffffff', 0.03, 0.14, [x, 0.52, 0.02], undefined, false);
  });
  return (
    <group ref={root} scale={run.scale} visible={false}>
      <PartMesh part={body} />
      {[-1, 1].map((s, i) => (
        <group key={s} ref={(node) => { paws.current[i] = node; }} position={[s * 0.42, 0.7, 0.28]} rotation={[0, 0, -s * 0.35]}><PartMesh part={paw} /></group>
      ))}
    </group>
  );
}

function Cats(props: EffectProps): React.JSX.Element {
  const { effect, layout } = props;
  const runs = catRuns(layout, effect.targets.map((target) => target.id), effect.id);
  return <>{runs.map((run, i) => <Cat key={i} {...props} run={run} index={i} />)}</>;
}

export function Throws3D({ effects, layout, still, particles, names }: {
  effects: Effect[];
  layout: StageLayout;
  still: boolean;
  particles: number;
  names: RefObject<Map<number, HTMLElement>>;
}): React.JSX.Element {
  return (
    <>
      {effects.map((effect) => {
        const props = { effect, layout, still };
        switch (effect.item) {
          case 'firework':
            return still ? null : <Firework key={effect.id} {...props} particles={particles} />;
          case 'confetti':
            return still ? null : <Confetti key={effect.id} {...props} particles={particles} />;
          case 'bird':
            return (
              <group key={effect.id}>
                {effect.flying ? <Bird {...props} names={names} /> : null}
                {still ? null : <Poops {...props} />}
              </group>
            );
          case 'cat':
            return <Cats key={effect.id} {...props} />;
          default:
            return <Splat key={effect.id} {...props} />;
        }
      })}
    </>
  );
}
