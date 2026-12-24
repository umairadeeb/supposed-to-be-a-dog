// Sample of the realistic stage: five characters, a cat, a scoreboard and a flock of crows, all at real sizes.
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import park from '../../../assets/scenes/park.jpg';
import type { AvatarId } from '../../../../../shared/avatars';
import { Cat } from './Animals';
import { CROWS, Flock, landsAfter, Sack } from './Crows';
import { Body } from './Body';
import type { Pose } from './Human';
import { metal } from './shapes';

/** Podium steps: 0.9, 0.6 and 0.4 m high, 1.25 m wide, 1.2 m deep. */
const STEPS = [
  { x: 0, height: 0.9, color: '#d4a537', rank: 1 },
  { x: -1.3, height: 0.6, color: '#c3c7ce', rank: 2 },
  { x: 1.3, height: 0.4, color: '#b0714a', rank: 3 }
];

function Lighting(): null {
  const { gl, scene, camera } = useThree();
  const orbit = useRef<OrbitControls | null>(null);
  useFrame(() => orbit.current?.update());
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.55;
    const controls = new OrbitControls(camera, gl.domElement);
    controls.target.set(0.6, 1.3, 0);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.minDistance = 2;
    controls.maxDistance = 16;
    controls.update();
    orbit.current = controls;
    return () => {
      orbit.current = null;
      controls.dispose();
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, camera]);
  return null;
}

function rankLabel(rank: number): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!;
  c.font = 'bold 96px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = 'rgba(40, 24, 8, 0.85)';
  c.fillText(String(rank), 64, 70);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function Podium(): React.JSX.Element {
  const labels = useMemo(() => STEPS.map((s) => rankLabel(s.rank)), []);
  return (
    <>
      {STEPS.map((step, i) => (
        <group key={step.rank} position={[step.x, 0, 0]}>
          <mesh geometry={new RoundedBoxGeometry(1.25, step.height, 1.2, 4, 0.04)} material={metal(step.color)} position={[0, step.height / 2, 0]} castShadow receiveShadow />
          <mesh position={[0, step.height / 2, 0.602]}>
            <planeGeometry args={[0.32, 0.32]} />
            <meshBasicMaterial map={labels[i]} transparent toneMapped={false} />
          </mesh>
        </group>
      ))}
    </>
  );
}

function Fps({ onFps }: { onFps: (fps: number) => void }): null {
  const frames = useRef({ count: 0, since: performance.now() });
  useFrame(() => {
    const f = frames.current;
    f.count++;
    const now = performance.now();
    if (now - f.since > 1000) {
      onFps(Math.round((f.count * 1000) / (now - f.since)));
      f.count = 0;
      f.since = now;
    }
  });
  return null;
}

interface Player {
  id: AvatarId;
  name: string;
  score: number;
}
/** Twelve players, enough for two scoreboard columns and a crowd around the podium. */
const PLAYERS: Player[] = (
  [
    ['mullet', 'Business Mullet'],
    ['rockgranny', 'Rock Granny'],
    ['nervousdog', 'Totally Fine Dog'],
    ['grin', 'Captain Grin'],
    ['grandpa', 'Unimpressed Grandpa'],
    ['selfiecat', 'Selfie Cat'],
    ['mondayfrog', 'Monday Frog'],
    ['hedgehog', 'Hedgehog'],
    ['eggplant', 'Eggplant'],
    ['goose', 'Goose'],
    ['penguin', 'Penguin'],
    ['capybara', 'Capybara']
  ] as Array<[AvatarId, string]>
).map(([id, name], i) => ({ id, name, score: 2450 - i * 170 - (i % 3) * 25 }));

/** One column up to ten players, two beyond that. */
function scoreboard(players: Player[]): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 704;
  const c = canvas.getContext('2d')!;
  const sky = c.createLinearGradient(0, 0, 0, 704);
  sky.addColorStop(0, '#1d2a4a');
  sky.addColorStop(1, '#0e1528');
  c.fillStyle = sky;
  c.fillRect(0, 0, 1024, 704);
  c.fillStyle = '#ffd23f';
  c.font = 'bold 64px system-ui, sans-serif';
  c.textAlign = 'center';
  c.fillText('FINAL SCORES', 512, 84);
  const columns = players.length > 10 ? 2 : 1;
  const rows = Math.ceil(players.length / columns);
  const width = (944 - (columns - 1) * 24) / columns;
  const pitch = Math.min(76, 560 / rows);
  c.font = `600 ${Math.round(pitch * (columns > 1 ? 0.44 : 0.6))}px system-ui, sans-serif`;
  players.forEach(({ name, score }, i) => {
    const left = 40 + Math.floor(i / rows) * (width + 24);
    const y = 130 + (i % rows) * pitch;
    c.fillStyle = i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.09)';
    c.fillRect(left, y, width, pitch - 8);
    const base = y + pitch * 0.62;
    c.fillStyle = ['#ffd23f', '#d6dbe3', '#d9915c'][i] ?? '#9fb0d0';
    c.textAlign = 'left';
    c.fillText(`${i + 1}`, left + 18, base);
    c.fillStyle = '#ffffff';
    let label = name;
    const room = width - (columns > 1 ? 175 : 220);
    while (c.measureText(label).width > room && label.length > 3) label = `${label.slice(0, -2)}…`;
    c.fillText(label, left + 70, base);
    c.textAlign = 'right';
    c.fillText(score.toLocaleString('en'), left + width - 18, base);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

const BOARD = { at: new THREE.Vector3(4.1, 0, -0.9), turn: -0.45 };
/** A point in front of the billboard, in its own frame: x along the board, z out of its face. */
const nearBoard = (x: number, z: number): [number, number, number] => {
  const p = new THREE.Vector3(x, 0, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), BOARD.turn).add(BOARD.at);
  return [p.x, 0, p.z];
};

/** A roadside billboard: board 2.4 x 1.65 m on two posts, its lower edge 1.1 m up. It rocks while people hang off it. */
function Billboard({ players, tugged }: { players: Player[]; tugged: boolean }): React.JSX.Element {
  const map = useMemo(() => scoreboard(players), [players]);
  const sign = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!sign.current) return;
    const t = clock.elapsedTime;
    sign.current.rotation.set(tugged ? 0.035 + Math.sin(t * 3.2) * 0.02 : 0, 0, tugged ? Math.sin(t * 1.6) * 0.015 : 0);
  });
  return (
    <group position={BOARD.at} rotation={[0, BOARD.turn, 0]}>
      <group ref={sign}>
        {[-0.8, 0.8].map((x) => (
          <mesh key={x} position={[x, 1.0, -0.08]} material={metal('#6d7178')} castShadow>
            <cylinderGeometry args={[0.05, 0.06, 2.0, 16]} />
          </mesh>
        ))}
        <mesh geometry={new RoundedBoxGeometry(2.56, 1.8, 0.1, 3, 0.03)} material={metal('#3a3d44')} position={[0, 1.95, -0.06]} castShadow />
        <mesh position={[0, 1.95, 0.0]}>
          <planeGeometry args={[2.4, 1.65]} />
          <meshStandardMaterial map={map} emissiveMap={map} emissive="#ffffff" emissiveIntensity={0.55} roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}

interface Spot {
  pose: Pose;
  at: [number, number, number];
  rotation: number;
}
const PODIUM_SPOTS: Spot[] = [
  { pose: 'champion', at: [0, 0.9, 0], rotation: 0 },
  { pose: 'cheer', at: [-1.3, 0.6, 0], rotation: 0.15 },
  { pose: 'calm', at: [1.3, 0.4, 0], rotation: -0.15 }
];
/** Where everyone else ends up, filled in this order: lying and sitting people go in front, standing ones behind. */
const CROWD_SPOTS: Spot[] = [
  { pose: 'pull', at: nearBoard(-1.62, 0.05), rotation: BOARD.turn + Math.PI / 2 },
  { pose: 'perch', at: [1.72, 0.4, 0.5], rotation: 0 },
  { pose: 'lie', at: [-0.9, 0, 2.3], rotation: 1.25 },
  { pose: 'sit', at: [0.9, 0, 1.7], rotation: -0.35 },
  { pose: 'perch', at: [-1.75, 0.6, 0.5], rotation: 0 },
  { pose: 'pull', at: nearBoard(1.62, 0.05), rotation: BOARD.turn - Math.PI / 2 },
  { pose: 'sit', at: [-3.6, 0, 2.3], rotation: 0.6 },
  { pose: 'lie', at: [2.9, 0, 2.2], rotation: -1.9 },
  { pose: 'cheer', at: [-3.5, 0, -1.2], rotation: 0.3 },
  { pose: 'perch', at: [0.42, 0.9, 0.5], rotation: 0 },
  { pose: 'calm', at: [2.4, 0, -1.8], rotation: -0.2 },
  { pose: 'lie', at: [0.3, 0, 3.2], rotation: 2.7 },
  { pose: 'sit', at: [1.9, 0, 2.9], rotation: -0.2 },
  { pose: 'cheer', at: [-1.0, 0, -1.9], rotation: 0.1 },
  { pose: 'sit', at: [3.3, 0, 0.9], rotation: -0.9 },
  { pose: 'calm', at: [1.1, 0, -2.2], rotation: -0.1 },
  { pose: 'lie', at: [-2.7, 0, 3.2], rotation: 0.9 }
];
/** The player with the sack stands at the side, unless they made the podium. */
const SACK_SPOT: Spot = { pose: 'calm', at: [-3.0, 0, 0.6], rotation: 0.4 };
const UNLEASHER: AvatarId = 'grin';

/** Who stands where: the top three on the podium, the rest scattered over the scene. */
function placeEveryone(players: Player[], unleasher: AvatarId): Array<Player & Spot> {
  let next = 0;
  return players.map((player, rank) => {
    if (rank < 3) return { ...player, ...PODIUM_SPOTS[rank] };
    if (player.id === unleasher) return { ...player, ...SACK_SPOT };
    return { ...player, ...CROWD_SPOTS[next++ % CROWD_SPOTS.length] };
  });
}

export function Demo(): React.JSX.Element {
  const [fps, setFps] = useState(0);
  const [releasedAt, setReleasedAt] = useState<number | null>(null);
  const [shaking, setShaking] = useState(false);
  const mouth = useRef<THREE.Object3D | null>(null);
  const everyone = useMemo(() => placeEveryone(PLAYERS, UNLEASHER), []);
  const targets = useMemo(() => everyone.filter((p) => p.id !== UNLEASHER), [everyone]);
  const heads = useMemo(() => targets.map(() => ({ current: null as THREE.Object3D | null })), [targets]);
  // Crow k goes for target k % targets; each target collects its splats in order.
  const splats = useMemo(
    () =>
      targets.map((_, i) =>
        releasedAt === null
          ? []
          : Array.from({ length: CROWS }, (_, k) => k)
              .filter((k) => k % targets.length === i)
              .map((k) => releasedAt + landsAfter(k))
      ),
    [releasedAt, targets]
  );
  const release = () => {
    setReleasedAt(performance.now() / 1000);
    setShaking(true);
    window.setTimeout(() => setShaking(false), 3000);
  };
  return (
    <div style={{ position: 'fixed', inset: 0, background: `url(${park}) center 58% / cover`, fontFamily: 'system-ui, sans-serif' }}>
      <Canvas
        shadows="soft"
        dpr={Math.min(window.devicePixelRatio, 2)}
        gl={{ alpha: true, antialias: true }}
        camera={{ position: [0.6, 1.7, 10.4], fov: 34, near: 0.1, far: 60 }}
      >
        <Lighting />
        <hemisphereLight args={['#dfe9ff', '#5d6b3a', 0.6]} />
        <directionalLight position={[-5, 9, 6]} intensity={2.6} color="#fff3e0" castShadow shadow-mapSize={[2048, 2048]} shadow-radius={4} shadow-bias={-0.0004}>
          <orthographicCamera attach="shadow-camera" args={[-7, 7, 7, -7, 1, 30]} />
        </directionalLight>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[40, 40]} />
          <shadowMaterial opacity={0.38} />
        </mesh>
        <Podium />
        <Suspense fallback={null}>
        {everyone.map((p, i) => {
          const target = targets.indexOf(p);
          const sack = p.id === UNLEASHER;
          return (
            <Body
              key={p.id}
              id={p.id}
              pose={sack && shaking ? 'shake' : p.pose}
              position={p.at}
              rotation={p.rotation}
              phase={i * 1.3}
              splats={target < 0 ? undefined : splats[target]}
              crown={target < 0 ? undefined : heads[target]}
              holding={sack ? <Sack mouth={mouth} /> : undefined}
            />
          );
        })}
        </Suspense>
        <Cat position={[-1.55, 0, 1.0]} rotation={0.9} />
        <Billboard players={PLAYERS} tugged={everyone.some((p) => p.pose === 'pull')} />
        <Flock releasedAt={releasedAt} mouth={mouth} targets={heads} />
        <Fps onFps={setFps} />
      </Canvas>
      <div style={{ position: 'absolute', left: 12, top: 12, padding: '6px 10px', borderRadius: 8, background: 'rgba(0,0,0,0.55)', color: '#fff', fontSize: 14 }}>
        {fps} fps · drag to turn, pinch or scroll to zoom
      </div>
      <button
        type="button"
        onClick={release}
        style={{ position: 'absolute', right: 12, top: 12, padding: '10px 16px', borderRadius: 10, border: 0, background: '#1d1d24', color: '#fff', fontSize: 15, fontWeight: 600, cursor: 'pointer' }}
      >
        🐦‍⬛ Captain Grin: unleash the crows
      </button>
      <div style={{ position: 'absolute', left: 12, bottom: 12, right: 12, padding: '6px 10px', borderRadius: 8, background: 'rgba(0,0,0,0.55)', color: '#fff', fontSize: 13 }}>
        12 players · people 1.60–1.82 m · cat 0.25 m at the shoulder · crows 0.35 m long · podium steps 0.9 / 0.6 / 0.4 m
      </div>
    </div>
  );
}
