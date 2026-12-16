import type { CSSProperties } from 'react';
import { BIRD_RIDE_MS } from '../../protocol';
import { Character } from './Character';

export const BIRD_EFFECT_MS = BIRD_RIDE_MS + 3000;

/** Flight path as [time 0..1, x %, y %]. The `bird-fly` keyframes in finale.css follow the same points. */
const PATH: ReadonlyArray<readonly [number, number, number]> = [
  [0, -14, 55],
  [0.12, 18, 24],
  [0.32, 82, 14],
  [0.52, 16, 30],
  [0.72, 84, 20],
  [0.88, 42, 40],
  [1, 114, 8]
];
export const DROP_TIMES = [0.16, 0.27, 0.41, 0.5, 0.63, 0.7, 0.83];

export function pathAt(time: number): [number, number] {
  const next = Math.max(1, PATH.findIndex(([t]) => t >= time));
  const [t0, x0, y0] = PATH[next - 1];
  const [t1, x1, y1] = PATH[next];
  const share = (time - t0) / (t1 - t0);
  return [x0 + (x1 - x0) * share, y0 + (y1 - y0) * share];
}

/** Birds alternate sides and fly at different heights, so five at once do not overlap. */
export function birdLane(id: number): { mirrored: boolean; lane: number } {
  return { mirrored: id % 2 === 0, lane: (id % 5) * 5 - 6 };
}

type Vars = CSSProperties & Record<`--${string}`, string | number>;

interface BirdProps {
  playerId: string;
  avatar: string | undefined;
  name: string;
  /** Start from the right instead of the left. */
  mirrored: boolean;
  /** Shift of the whole path, in percent of the stage height. */
  lane: number;
  /** Where each poop lands, in percent of the stage height. */
  floors: number[];
  flying: boolean;
}

export function BirdRide({ playerId, avatar, name, mirrored, lane, floors, flying }: BirdProps): React.JSX.Element {
  const flip = (x: number) => (mirrored ? 100 - x : x);
  return (
    <>
      {DROP_TIMES.map((time, i) => {
        const [x, y] = pathAt(time);
        const style: Vars = {
          '--x': `${flip(x)}%`,
          '--y': `${y + lane + 8}%`,
          '--floor': `${floors[i]}%`,
          animationDelay: `${(time * BIRD_RIDE_MS) / 1000}s`
        };
        return <span key={time} className="bird-poop" style={style} />;
      })}
      {flying ? (
        <div className={`bird${mirrored ? ' is-mirrored' : ''}`} style={{ '--lane': `${lane}cqh` } as Vars}>
          <div className="bird-body">
            <Character playerId={playerId} avatar={avatar} mood="cheer" />
            <svg className="bird-art" viewBox="0 0 200 110" aria-hidden="true">
              <g stroke="#24123f" strokeWidth="4" strokeLinejoin="round">
                <path d="M46 62 L6 40 L20 64 L4 82 L50 78Z" fill="#2f8fd6" />
                <ellipse cx="96" cy="70" rx="62" ry="30" fill="#4fb4ff" />
                <circle cx="156" cy="48" r="26" fill="#4fb4ff" />
                <path d="M178 46 L198 56 L176 62Z" fill="#ffb02e" />
                <circle cx="163" cy="40" r="7" fill="#fff" />
                <circle cx="165" cy="41" r="2.5" fill="#24123f" />
                <path className="bird-wing" d="M112 66 Q80 112 40 96 Q62 62 112 66Z" fill="#2f8fd6" />
              </g>
            </svg>
          </div>
          <span className="bird-name">{name}</span>
        </div>
      ) : null}
    </>
  );
}
