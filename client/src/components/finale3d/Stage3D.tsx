import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import '../../design/finale3d.css';
import { playerAccentSlot } from '../../player-identity';
import { ordinalRank } from '../../polish';
import type { Standing } from '../finale/Finale';
import { SCENES, sceneIndex } from '../finale/Scene';
import { ThrowNames, type Effect } from '../finale/Throwables';
import { bands, PartBuilder, releaseShared } from './build';
import { Figure, PartMesh } from './Figure';
import { layoutStage, type Block, type StageLayout } from './layout';
import { FrameGuard, LEVELS } from './quality';
import { Throws3D } from './Throws3D';

interface StageProps {
  standings: Standing[];
  effects: Effect[];
  seed: string;
  /** Index into LEVELS. */
  level: number;
  onReady: () => void;
  onFail: () => void;
  /** Two slow measurements in a row at this level. */
  onSlow: () => void;
  onFrame?: (seconds: number) => void;
}

/** Draws every frame itself, so a drawing error reaches the fallback instead of stopping the page. */
function Painter({ layout, still, onReady, onFail, onSlow, onFrame }: Pick<StageProps, 'onReady' | 'onFail' | 'onSlow' | 'onFrame'> & { layout: StageLayout; still: boolean }): null {
  const { camera, gl, invalidate } = useThree();
  const guard = useMemo(() => new FrameGuard(), []);
  const state = useRef({ last: 0, ready: false, failed: false });

  useEffect(() => {
    (camera as THREE.PerspectiveCamera).copy(layout.camera);
    invalidate();
  }, [camera, invalidate, layout]);

  useEffect(() => {
    const canvas = gl.domElement;
    const onVisibility = () => guard.reset();
    canvas.addEventListener('webglcontextlost', onFail);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      canvas.removeEventListener('webglcontextlost', onFail);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [gl, guard, onFail]);

  // A positive priority switches off the automatic drawing.
  useFrame(({ scene }) => {
    const current = state.current;
    if (current.failed) return;
    try {
      gl.render(scene, camera);
    } catch (error) {
      console.warn('3D stage stopped, showing the flat one', error);
      current.failed = true;
      onFail();
      return;
    }
    if (!current.ready) {
      current.ready = true;
      onReady();
    }
    const now = performance.now();
    const seconds = (now - current.last) / 1000;
    // With reduced motion a frame is only drawn when something changed, so the gaps say nothing about speed.
    if (current.last && !document.hidden && !still) {
      onFrame?.(seconds);
      if (guard.frame(seconds)) onSlow();
    }
    current.last = now;
  }, 1);
  return null;
}

function Blocks({ blocks }: { blocks: Block[] }): React.JSX.Element {
  const parts = useMemo(() => blocks.map(({ size, color }) => new PartBuilder().box(color, size, 0.12, [0, 0, 0]).build()), [blocks]);
  useEffect(() => () => parts.forEach(({ body, outline }) => {
    body.dispose();
    outline?.dispose();
  }), [parts]);
  return <>{parts.map((part, i) => <group key={i} position={blocks[i].at}><PartMesh part={part} /></group>)}</>;
}

function Ground({ color }: { color: string }): React.JSX.Element {
  return (
    <mesh position={[0, 0, 22]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <circleGeometry args={[34, 64]} />
      <meshToonMaterial color={color} gradientMap={bands} />
    </mesh>
  );
}

/** The podium in 3D. Names and ranks are DOM text on top of the canvas; the photo behind it is the flat stage's. */
export default function Stage3D({ standings, effects, seed, level, ...events }: StageProps): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const [aspect, setAspect] = useState(0);
  const [drawn, setDrawn] = useState(false);
  const names = useRef(new Map<number, HTMLElement>());
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const { ratio, shadows, particles } = LEVELS[level];

  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) setAspect(Math.round((width / height) * 100) / 100);
    });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => releaseShared, []);

  // Snapshots arrive often and make new objects; only a real change may move the stage.
  const key = standings.map(({ playerId, name, avatar, score }) => [playerId, name, avatar, score].join('\u0001')).join('\u0002');
  const layout = useMemo(() => (aspect ? layoutStage(standings, aspect) : null), [key, aspect]);
  const riding = new Set(effects.filter((effect) => effect.flying).map((effect) => effect.playerId));
  const mauledAt = new Map(effects.flatMap((effect) => effect.targets.map((target) => [target.id, effect.bornAt] as const)));
  const { ground } = SCENES[sceneIndex(seed)];

  return (
    <div ref={box} className={`stage3d${drawn ? ' is-drawn' : ''}`} data-quality={LEVELS[level].label}>
      {layout ? (
        <Canvas flat shadows="percentage" frameloop={still ? 'demand' : 'always'} dpr={Math.min(window.devicePixelRatio, ratio)} gl={{ alpha: true }}>
          <Painter
            layout={layout}
            still={still}
            {...events}
            onReady={() => {
              setDrawn(true);
              events.onReady();
            }}
          />
          <hemisphereLight args={['#ffffff', '#7a6a55', 1.5]} />
          <directionalLight position={[-5, 11, 9]} intensity={2.3} castShadow={shadows} shadow-mapSize={[1024, 1024]} shadow-normalBias={0.05}>
            <orthographicCamera attach="shadow-camera" args={[-layout.view.width / 2 - 1, layout.view.width / 2 + 1, 10, -6, 0.5, 40]} />
          </directionalLight>
          <Ground color={ground} />
          <Blocks blocks={layout.blocks} />
          {layout.spots.map(({ entry, mood, at, scale }, i) => (
            <group key={entry.playerId} visible={!riding.has(entry.playerId)}>
              <Figure avatar={entry.avatar} mood={mood} position={at} scale={scale} phase={i * 1.7} still={still} mauledAt={mauledAt.get(entry.playerId)} />
              {shadows ? null : (
                <mesh position={[at[0], at[1] + 0.02, at[2]]} rotation={[-Math.PI / 2, 0, 0]}>
                  <circleGeometry args={[0.45 * scale, 20]} />
                  <meshBasicMaterial color="#000000" transparent opacity={0.25} depthWrite={false} />
                </mesh>
              )}
            </group>
          ))}
          <Throws3D effects={effects} layout={layout} still={still} particles={particles} names={names} />
        </Canvas>
      ) : null}
      {layout && drawn ? (
        <div className={`stage3d-text${standings.length > 8 ? ' is-packed' : ''}`}>
          {layout.ranks.map(({ rank, x, y }) => <span key={x} className="stage3d-rank" style={{ left: `${x}%`, top: `${y}%` }}>{ordinalRank(rank)}</span>)}
          {layout.spots.map(({ entry, label }) => (
            <figure
              key={entry.playerId}
              className={`contender${riding.has(entry.playerId) ? ' is-away' : ''}`}
              data-player-id={entry.playerId}
              data-player-slot={playerAccentSlot(entry.playerId)}
              style={{ left: `${label.x}%`, top: `${label.y}%`, maxWidth: `${label.width}%` }}
            >
              <figcaption>{entry.name}</figcaption>
            </figure>
          ))}
          {effects.map((effect) => (effect.flying ? (
            <span key={effect.id} className="bird-name" ref={(node) => { if (node) names.current.set(effect.id, node); else names.current.delete(effect.id); }}>{effect.name}</span>
          ) : null))}
          <ThrowNames effects={effects} />
        </div>
      ) : null}
    </div>
  );
}
