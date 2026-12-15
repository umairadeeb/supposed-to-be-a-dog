// Speed test for the 3D finale, opened with ?finale3d. It needs no room, so any device can be measured
// on its own. shortcut: fixed standings and layout, replaced by the real stage in finale-3d task group 2.
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import parkUrl from '../../assets/scenes/park.jpg';
import type { Mood } from '../finale/Character';
import '../../design/finale3d.css';
import { flatToon, PartBuilder, type Vec3 } from './build';
import { CAST, type CastId } from './cast';
import { Figure, PartMesh } from './Figure';

const QUALITY = {
  high: { label: 'High', ratio: 1.5, shadows: true, confetti: 140 },
  medium: { label: 'Medium', ratio: 1.25, shadows: false, confetti: 70 },
  low: { label: 'Low', ratio: 1, shadows: false, confetti: 35 }
} as const;
type Quality = keyof typeof QUALITY;

const COLORS = ['#ff5fa2', '#33c4ff', '#ffb02e', '#6ee05a', '#a06bff', '#ff6a4d', '#24d3b5', '#ffd93d'];
const IDS = Object.keys(CAST) as CastId[];

interface Spot { at: Vec3; scale: number; mood: Mood }
const STEPS: ReadonlyArray<{ x: number; height: number; color: string }> = [
  { x: 0, height: 1.5, color: '#ffd23f' },
  { x: -1.8, height: 0.95, color: '#cdd5ee' },
  { x: 1.8, height: 0.6, color: '#eda66b' }
];
const SPOTS: readonly Spot[] = [
  ...STEPS.map(({ x, height }, i): Spot => ({ at: [x, height, 0], scale: 1, mood: i === 0 ? 'champion' : 'cheer' })),
  ...([[-3.35, 0.5], [3.35, 0.5], [-4.45, 0.1], [4.45, 0.1], [-2.5, 1.7]] as const).map(([x, z]): Spot => ({ at: [x, 0, z], scale: 0.8, mood: 'stand' })),
  ...Array.from({ length: 12 }, (_, i): Spot => ({
    at: [(i % 2 ? 1 : -1) * (2.6 + Math.floor(i / 2) * 0.62), 0, -1.7 - (i % 4) * 0.35], scale: 0.82, mood: 'stand'
  }))
];

/** Moves the camera back until the whole stage fits, upright or sideways. */
function FitCamera({ crowd }: { crowd: boolean }): null {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;
  const size = useThree((state) => state.size);
  useEffect(() => {
    const spread = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const distance = Math.max(5.9 / 2 / spread, (crowd ? 12 : 10.6) / 2 / spread / (size.width / size.height));
    camera.position.set(0, 3.05, distance);
    camera.lookAt(0, 2.15, 0);
    camera.far = distance + 40;
    camera.updateProjectionMatrix();
  }, [camera, crowd, size]);
  return null;
}

function Ground(): React.JSX.Element {
  const photo = useLoader(THREE.TextureLoader, parkUrl);
  photo.colorSpace = THREE.SRGBColorSpace;
  const grass = useMemo(() => flatToon('#5d9c46'), []);
  const steps = useMemo(
    () => STEPS.map(({ height, color }) => new PartBuilder().box(color, [1.75, height + 0.2, 1.7], 0.12, [0, height / 2 - 0.1, 0]).build()),
    []
  );
  return (
    <>
      <mesh position={[0, 7.6, -15]}>
        <planeGeometry args={[46, 25.9]} />
        <meshBasicMaterial map={photo} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, 25]} rotation={[-Math.PI / 2, 0, 0]} material={grass} receiveShadow>
        <circleGeometry args={[40, 48]} />
      </mesh>
      {steps.map((part, i) => <group key={STEPS[i].x} position={[STEPS[i].x, 0, 0]}><PartMesh part={part} /></group>)}
    </>
  );
}

function Confetti({ count, still }: { count: number; still: boolean }): React.JSX.Element {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const pieces = useMemo(
    () => Array.from({ length: count }, () => ({ x: Math.random() * 12 - 6, y: Math.random() * 8, z: Math.random() * 5 - 2.5, speed: 0.5 + Math.random() })),
    [count]
  );
  const helper = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    pieces.forEach((_, i) => mesh.current?.setColorAt(i, new THREE.Color(COLORS[i % COLORS.length])));
    if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [pieces]);
  useFrame(({ clock }) => {
    if (!mesh.current) return;
    const time = still ? 0 : clock.elapsedTime;
    pieces.forEach(({ x, y, z, speed }, i) => {
      helper.position.set(x + Math.sin(time * speed + i) * 0.4, (((y - time * speed * 0.9) % 8) + 8) % 8, z);
      helper.rotation.set(time * 3 * speed + i, time * 2 * speed, i);
      helper.updateMatrix();
      mesh.current?.setMatrixAt(i, helper.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh key={count} ref={mesh} args={[undefined, undefined, count]} frustumCulled={false}>
      <planeGeometry args={[0.13, 0.2]} />
      <meshBasicMaterial side={THREE.DoubleSide} toneMapped={false} />
    </instancedMesh>
  );
}

/** Reports the average frame rate and the slowest frame of every two seconds, ignoring time spent hidden. */
function FrameMeter({ onReading }: { onReading: (text: string) => void }): null {
  const window2s = useRef({ frames: 0, time: 0, slowest: 0 });
  useFrame((_, delta) => {
    const current = window2s.current;
    if (document.hidden || delta > 1) return;
    current.frames += 1;
    current.time += delta;
    current.slowest = Math.max(current.slowest, delta);
    if (current.time < 2) return;
    onReading(`${Math.round(current.frames / current.time)} fps, slowest frame ${Math.round(current.slowest * 1000)} ms`);
    window2s.current = { frames: 0, time: 0, slowest: 0 };
  });
  return null;
}

export function Prototype(): React.JSX.Element {
  const [count, setCount] = useState(20);
  const [quality, setQuality] = useState<Quality>(() => (window.matchMedia('(pointer: coarse)').matches ? 'medium' : 'high'));
  const [reading, setReading] = useState('Measuring…');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { ratio, shadows, confetti } = QUALITY[quality];
  useEffect(() => setReading('Measuring…'), [count, quality]);

  return (
    <main className="finale3d-test">
      <Canvas
        key={quality}
        flat
        shadows={shadows ? 'percentage' : false}
        dpr={Math.min(window.devicePixelRatio, ratio)}
        camera={{ fov: 30 }}
        fallback={<p>This browser cannot draw 3D.</p>}
        aria-hidden="true"
      >
        <hemisphereLight args={['#ffffff', '#7a6a55', 1.5]} />
        <directionalLight position={[-4, 9, 7]} intensity={2.3} castShadow={shadows} shadow-mapSize={[1024, 1024]} shadow-normalBias={0.03}>
          <orthographicCamera attach="shadow-camera" args={[-8, 8, 8, -5, 0.5, 30]} />
        </directionalLight>
        <FitCamera crowd={count > 8} />
        <Ground />
        {SPOTS.slice(0, count).map((spot, i) => (
          <group key={IDS[i]}>
            <Figure id={IDS[i]} mood={spot.mood} position={spot.at} scale={spot.scale} phase={i * 1.7} still={still} />
            {shadows ? null : (
              <mesh position={[spot.at[0], spot.at[1] + 0.02, spot.at[2]]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[0.45 * spot.scale, 20]} />
                <meshBasicMaterial color="#000000" transparent opacity={0.25} depthWrite={false} />
              </mesh>
            )}
          </group>
        ))}
        <Confetti count={confetti} still={still} />
        <FrameMeter onReading={setReading} />
      </Canvas>
      <div className="finale3d-test-bar">
        <strong role="status">{reading}</strong>
        {[3, 20].map((n) => (
          <button key={n} type="button" aria-pressed={count === n} onClick={() => setCount(n)}>{n} characters</button>
        ))}
        {(Object.keys(QUALITY) as Quality[]).map((key) => (
          <button key={key} type="button" aria-pressed={quality === key} onClick={() => setQuality(key)}>{QUALITY[key].label}</button>
        ))}
      </div>
    </main>
  );
}
