import type { CSSProperties } from 'react';
import { CAT_ATTACK_MS, CATS_PER_ATTACK } from '../../protocol';

export const CAT_EFFECT_MS = CAT_ATTACK_MS + 600;

interface Coat {
  fur: string;
  stripe: string;
  belly: string;
}

/** Gray and white stripes first, then a few others so the pack looks mixed. */
const COATS: readonly Coat[] = [
  { fur: '#8d93a1', stripe: '#4f5563', belly: '#ffffff' },
  { fur: '#8d93a1', stripe: '#4f5563', belly: '#ffffff' },
  { fur: '#f0922b', stripe: '#b45a0c', belly: '#ffe2bd' },
  { fur: '#8d93a1', stripe: '#4f5563', belly: '#ffffff' },
  { fur: '#33303b', stripe: '#1c1a22', belly: '#6b6675' },
  { fur: '#fbfbfb', stripe: '#c9c9d3', belly: '#ffffff' }
];
export const CAT_COATS = COATS;

const INK = '#24123f';

/** A furious cat seen from the front, claws up. */
export function CatArt({ coat }: { coat: Coat }): React.JSX.Element {
  return (
    <svg className="cat-art" viewBox="0 0 100 100" aria-hidden="true">
      <path d="M72 80 Q98 76 92 50 Q90 44 84 48" fill="none" stroke={INK} strokeWidth="13" strokeLinecap="round" />
      <path d="M72 80 Q98 76 92 50 Q90 44 84 48" fill="none" stroke={coat.fur} strokeWidth="8" strokeLinecap="round" />
      <ellipse cx="50" cy="72" rx="27" ry="22" fill={coat.fur} stroke={INK} strokeWidth="4" />
      <ellipse cx="50" cy="78" rx="14" ry="15" fill={coat.belly} />
      <path d="M26 64 Q32 66 34 74 M74 64 Q68 66 66 74 M28 78 Q33 78 35 84 M72 78 Q67 78 65 84" fill="none" stroke={coat.stripe} strokeWidth="4" strokeLinecap="round" />
      <g className="cat-paw cat-paw-left" style={{ transformOrigin: '30px 62px' }}>
        <path d="M30 62 L16 38" stroke={INK} strokeWidth="14" strokeLinecap="round" />
        <path d="M30 62 L16 38" stroke={coat.fur} strokeWidth="8" strokeLinecap="round" />
        <path d="M8 26 L12 38 M15 24 L17 37 M22 27 L21 39" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      </g>
      <g className="cat-paw cat-paw-right" style={{ transformOrigin: '70px 62px' }}>
        <path d="M70 62 L84 38" stroke={INK} strokeWidth="14" strokeLinecap="round" />
        <path d="M70 62 L84 38" stroke={coat.fur} strokeWidth="8" strokeLinecap="round" />
        <path d="M92 26 L88 38 M85 24 L83 37 M78 27 L79 39" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      </g>
      <path d="M26 36 L24 8 L44 22Z M74 36 L76 8 L56 22Z" fill={coat.fur} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <path d="M29 28 L28 15 L38 22Z M71 28 L72 15 L62 22Z" fill="#ff9db5" />
      <ellipse cx="50" cy="40" rx="27" ry="23" fill={coat.fur} stroke={INK} strokeWidth="4" />
      <path d="M50 18 V28 M42 19 L43 27 M58 19 L57 27" stroke={coat.stripe} strokeWidth="4" strokeLinecap="round" />
      <ellipse cx="50" cy="50" rx="13" ry="10" fill={coat.belly} />
      <g stroke={INK} strokeWidth="3" strokeLinecap="round">
        <path d="M32 31 L44 36 M68 31 L56 36" />
      </g>
      <ellipse cx="40" cy="39" rx="5.5" ry="6" fill="#fff" stroke={INK} strokeWidth="2.5" />
      <ellipse cx="60" cy="39" rx="5.5" ry="6" fill="#fff" stroke={INK} strokeWidth="2.5" />
      <ellipse cx="41" cy="40" rx="1.8" ry="4.6" fill={INK} />
      <ellipse cx="59" cy="40" rx="1.8" ry="4.6" fill={INK} />
      <path d="M46 47 H54 L50 52Z" fill="#ff7a9c" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M40 54 Q50 66 60 54Z" fill="#7a1230" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M43 54 L45 59 L47 54 M53 54 L55 59 L57 54" fill="#fff" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M22 44 L8 41 M22 49 L8 51 M78 44 L92 41 M78 49 L92 51" stroke={INK} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

type Vars = CSSProperties & Record<`--${string}`, string | number>;

export interface CatTarget {
  id: string;
  /** Centre of a standing player, in percent of the stage. */
  x: number;
  y: number;
}

/** Six cats run in from the sides, each at one of the other players on the stage. */
export function CatAttack({ targets, seed }: { targets: CatTarget[]; seed: number }): React.JSX.Element {
  return (
    <>
      {Array.from({ length: CATS_PER_ATTACK }, (_, i) => {
        const target = targets[i % Math.max(1, targets.length)] ?? { id: '', x: 25 + ((i * 37) % 50), y: 62 };
        const fromLeft = (i + seed) % 2 === 0;
        const x = Math.min(92, Math.max(8, target.x + ((i * 13) % 21) - 10));
        const style: Vars = {
          '--x': `${x}%`,
          '--y': `${Math.min(94, target.y + 10 + (i % 3) * 3)}%`,
          '--sx': `${fromLeft ? -(x + 14) : 114 - x}cqw`,
          '--face': fromLeft ? 1 : -1,
          animationDelay: `${i * 0.16}s`
        };
        return (
          <span key={i} className="cat" style={style}>
            <CatArt coat={COATS[i % COATS.length]} />
          </span>
        );
      })}
    </>
  );
}
