// Original cartoon heads, drawn in a 100x100 box. Shared by the lobby picker and the podium.
import type { ReactNode } from 'react';
import { AVATARS } from '../../../../shared/avatars';

const INK = '#24123f';
const line = { stroke: INK, strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const eye = (x: number, y: number, r = 9, dx = 0, dy = 0) => (
  <g>
    <circle cx={x} cy={y} r={r} fill="#fff" {...line} />
    <circle cx={x + dx} cy={y + dy} r={r * 0.42} fill={INK} />
  </g>
);
const head = (fill: string, rx = 36, ry = 36, cy = 54) => <ellipse cx="50" cy={cy} rx={rx} ry={ry} fill={fill} {...line} />;
const path = (d: string, fill = 'none', extra: object = {}) => <path d={d} fill={fill} {...line} {...extra} />;

const FACES: Record<string, () => ReactNode> = {
  dog: () => (
    <>
      {path('M22 30 Q2 34 10 66 Q22 68 28 46Z', '#8a5a34')}
      {path('M78 30 Q98 34 90 66 Q78 68 72 46Z', '#8a5a34')}
      {head('#d99a5b')}
      {eye(37, 45, 9, 2, 2)}
      {eye(64, 43, 7, -3, -1)}
      <ellipse cx="50" cy="66" rx="19" ry="14" fill="#f4d3a8" {...line} />
      <ellipse cx="50" cy="59" rx="8" ry="6" fill={INK} />
      {path('M40 72 Q50 78 60 72')}
      {path('M50 76 Q52 92 60 80Z', '#ff6f91')}
    </>
  ),
  potato: () => (
    <>
      {path('M22 40 Q24 12 55 16 Q88 20 82 56 Q90 90 50 92 Q14 90 18 66Z', '#d6a45c')}
      <circle cx="28" cy="72" r="2.5" fill={INK} />
      <circle cx="74" cy="34" r="2" fill={INK} />
      {eye(38, 40, 11, 0, -2)}
      {eye(65, 42, 11, 0, -2)}
      <ellipse cx="51" cy="70" rx="14" ry="17" fill="#5a1730" {...line} />
      {path('M42 80 Q51 72 60 80', '#ff6f91')}
    </>
  ),
  granny: () => (
    <>
      <circle cx="50" cy="16" r="12" fill="#cfd4e6" {...line} />
      {head('#f2b897')}
      {path('M14 52 Q10 18 50 18 Q90 18 86 52 Q70 28 50 32 Q30 28 14 52Z', '#cfd4e6')}
      <circle cx="37" cy="50" r="10" fill="#fff" fillOpacity="0.5" {...line} />
      <circle cx="63" cy="50" r="10" fill="#fff" fillOpacity="0.5" {...line} />
      {path('M47 50 H53')}
      <circle cx="37" cy="51" r="2.5" fill={INK} />
      <circle cx="63" cy="51" r="2.5" fill={INK} />
      {path('M50 66 Q34 58 24 74 Q40 78 50 70 Q60 78 76 74 Q66 58 50 66Z', '#4a3b52')}
      {path('M42 80 Q50 85 58 80')}
    </>
  ),
  pickle: () => (
    <>
      {path('M30 20 Q52 0 70 20 Q84 50 76 78 Q64 100 42 92 Q22 80 26 52Z', '#74b83f')}
      <circle cx="36" cy="28" r="3" fill="#4f8a2a" />
      <circle cx="68" cy="72" r="4" fill="#4f8a2a" />
      <circle cx="34" cy="70" r="2.5" fill="#4f8a2a" />
      {eye(51, 42, 18, 4, 3)}
      {path('M34 20 Q50 12 68 22')}
      {path('M38 70 Q52 84 66 68Z', '#5a1730')}
      {path('M48 74 V80', '#fff', { strokeWidth: 6, stroke: '#fff' })}
    </>
  ),
  cat: () => (
    <>
      {path('M18 40 L16 6 L44 24Z', '#f59b42')}
      {path('M82 40 L84 6 L56 24Z', '#f59b42')}
      {head('#ffb457')}
      {eye(36, 48, 11, 5, 0)}
      {eye(64, 48, 11, -5, 0)}
      {path('M45 62 L55 62 L50 68Z', '#ff6f91')}
      {path('M50 68 Q44 78 36 72 M50 68 Q56 78 64 72')}
      {path('M12 60 L30 64 M14 74 L30 70 M88 60 L70 64 M86 74 L70 70')}
    </>
  ),
  toast: () => (
    <>
      {path('M20 36 Q4 14 34 14 Q50 6 66 14 Q96 14 80 36 V90 H20Z', '#c98a4b')}
      {path('M27 36 Q16 22 36 22 Q50 16 64 22 Q84 22 73 36 V83 H27Z', '#f6d79a', { strokeWidth: 2 })}
      {eye(39, 46, 10, 0, 0)}
      {eye(62, 46, 10, 0, 0)}
      {path('M36 30 L45 33 M66 30 L57 33')}
      <circle cx="51" cy="68" r="9" fill="#5a1730" {...line} />
      {path('M76 58 q8 6 0 12 q-8 -6 0 -12', '#ffe27a', { strokeWidth: 2 })}
    </>
  ),
  alien: () => (
    <>
      {path('M36 24 L22 6 M64 24 L78 6')}
      <circle cx="22" cy="7" r="6" fill="#ff5fa2" {...line} />
      <circle cx="78" cy="7" r="6" fill="#ff5fa2" {...line} />
      {path('M50 20 Q92 20 86 52 Q76 92 50 94 Q24 92 14 52 Q8 20 50 20Z', '#8ee36b')}
      {eye(30, 50, 11, 3, 2)}
      {eye(50, 40, 8, 0, 3)}
      {eye(70, 50, 11, -3, 2)}
      {path('M34 70 Q50 88 66 70Z', '#5a1730')}
      {path('M44 72 v7 h6 v-6', '#fff')}
    </>
  ),
  duck: () => (
    <>
      {head('#ffd93d')}
      {path('M14 36 Q50 -6 86 36 Q50 26 14 36Z', INK)}
      <circle cx="50" cy="20" r="5" fill="#fff" />
      {eye(36, 46, 9, 1, 1)}
      <ellipse cx="65" cy="46" rx="11" ry="10" fill={INK} />
      {path('M18 34 L84 54')}
      {path('M24 66 Q50 54 76 66 Q70 90 50 90 Q30 90 24 66Z', '#ff9f1c')}
      {path('M28 70 Q50 78 72 70')}
    </>
  ),
  wizard: () => (
    <>
      {head('#f4c29a', 32, 32, 60)}
      {path('M14 40 L58 0 L84 40Z', '#5b3fd1')}
      {path('M52 18 l3 7 7 1 -5 5 1 7 -6 -4 -6 4 1 -7 -5 -5 7 -1Z', '#ffe27a', { strokeWidth: 1.5 })}
      {eye(36, 50, 7, 3, 1)}
      {eye(66, 50, 7, -3, 1)}
      {path('M46 50 Q30 82 50 84 Q72 82 56 50', '#e79a78')}
      {path('M26 76 Q30 100 50 98 Q70 100 74 76 Q50 98 26 76Z', '#fff')}
    </>
  ),
  sloth: () => (
    <>
      {head('#a9805c')}
      <ellipse cx="50" cy="56" rx="27" ry="24" fill="#ecd7b4" {...line} />
      {path('M26 44 Q40 40 44 54 Q34 62 24 56Z', '#6d4c35')}
      {path('M74 44 Q60 40 56 54 Q66 62 76 56Z', '#6d4c35')}
      {path('M30 51 H40 M60 51 H70', 'none', { stroke: '#fff' })}
      <ellipse cx="50" cy="62" rx="6" ry="4" fill={INK} />
      {path('M40 70 Q50 76 60 70')}
      {path('M76 18 h10 l-10 10 h10 M88 6 h7 l-7 7 h7')}
    </>
  ),
  beaver: () => (
    <>
      <circle cx="22" cy="24" r="11" fill="#8a5a34" {...line} />
      <circle cx="78" cy="24" r="11" fill="#8a5a34" {...line} />
      {head('#b8794a')}
      {eye(38, 42, 8, 2, 0)}
      {eye(62, 42, 8, -2, 0)}
      <ellipse cx="50" cy="62" rx="22" ry="13" fill="#e8bd91" {...line} />
      <ellipse cx="50" cy="55" rx="8" ry="6" fill={INK} />
      {path('M38 70 H50 V94 H38Z', '#fff')}
      {path('M50 70 H62 V94 H50Z', '#fff')}
    </>
  ),
  frog: () => (
    <>
      <circle cx="30" cy="28" r="17" fill="#5ecf5a" {...line} />
      <circle cx="70" cy="28" r="17" fill="#5ecf5a" {...line} />
      {head('#5ecf5a', 40, 30, 60)}
      {path('M14 22 H46 L42 36 H18Z', INK)}
      {path('M54 22 H86 L82 36 H58Z', INK)}
      {path('M46 24 H54')}
      {path('M20 26 L28 26 M60 26 L68 26', 'none', { stroke: '#7df0ff' })}
      {path('M22 62 Q50 90 78 62Z', '#c2325a')}
      <circle cx="20" cy="60" r="5" fill="#ff9ec4" />
      <circle cx="80" cy="60" r="5" fill="#ff9ec4" />
    </>
  ),
  broccoli: () => (
    <>
      {path('M36 58 H64 L60 96 H40Z', '#a9d86e')}
      <circle cx="26" cy="42" r="19" fill="#2f8f46" {...line} />
      <circle cx="74" cy="42" r="19" fill="#2f8f46" {...line} />
      <circle cx="50" cy="28" r="23" fill="#38a454" {...line} />
      <circle cx="50" cy="52" r="22" fill="#38a454" {...line} />
      {eye(39, 46, 8, 1, 2)}
      {eye(62, 46, 8, -1, 2)}
      {path('M27 31 L47 41 M74 31 L54 41', 'none', { strokeWidth: 5 })}
      {path('M36 68 Q50 58 64 68 L60 74 Q50 68 40 74Z', '#fff')}
    </>
  ),
  egg: () => (
    <>
      <circle cx="18" cy="48" r="15" fill="#ff5a5f" {...line} />
      <circle cx="82" cy="48" r="15" fill="#3fa7ff" {...line} />
      {path('M50 10 Q82 16 82 62 Q80 94 50 94 Q20 94 18 62 Q18 16 50 10Z', '#fff8ea')}
      {path('M38 24 l5 -10 7 8 7 -8 5 10Z', '#ffd93d')}
      {path('M30 40 l12 10 M42 40 l-12 10')}
      {eye(63, 45, 9, 0, 2)}
      <circle cx="50" cy="60" r="9" fill="#ff3b30" {...line} />
      {path('M26 70 Q50 98 74 70 Q50 80 26 70Z', '#c2325a')}
    </>
  ),
  vampire: () => (
    <>
      {path('M6 96 L22 54 L50 90 L78 54 L94 96Z', '#c2325a')}
      {head('#cfe0d8', 30, 34, 50)}
      {path('M20 46 Q14 12 50 14 Q86 12 80 46 Q72 24 60 30 L50 46 L40 30 Q28 24 20 46Z', INK)}
      {eye(39, 50, 8, 2, 0)}
      {eye(61, 50, 8, -2, 0)}
      {path('M36 66 Q50 76 64 66Z', '#5a1730')}
      {path('M41 68 l3 9 3 -8Z M53 69 l3 8 3 -9Z', '#fff', { strokeWidth: 2 })}
    </>
  ),
  hamster: () => (
    <>
      <circle cx="50" cy="52" r="46" fill="#bfe8ff" {...line} />
      <circle cx="28" cy="28" r="9" fill="#e8a25c" {...line} />
      <circle cx="72" cy="28" r="9" fill="#e8a25c" {...line} />
      {head('#f2b76c', 31, 29, 54)}
      <circle cx="27" cy="64" r="13" fill="#fff0d8" {...line} />
      <circle cx="73" cy="64" r="13" fill="#fff0d8" {...line} />
      {eye(40, 46, 7, 1, 0)}
      {eye(60, 46, 7, -1, 0)}
      <circle cx="50" cy="58" r="4" fill="#ff6f91" />
      {path('M45 66 h10 v9 h-10Z M50 66 v9', '#fff', { strokeWidth: 2 })}
      {path('M16 34 Q22 16 40 10', 'none', { stroke: '#fff', strokeWidth: 5 })}
    </>
  ),
  banana: () => (
    <>
      {path('M58 6 Q92 40 74 74 Q56 102 18 90 Q48 80 52 56 Q56 30 46 10Z', '#ffd93d')}
      {path('M46 10 L58 6', 'none', { strokeWidth: 7 })}
      {eye(56, 38, 8, 1, 1)}
      {eye(73, 41, 7, -1, 1)}
      {path('M62 56 Q48 48 40 60 Q52 66 62 60 Q70 68 84 60 Q76 48 62 56Z', '#4a2b1a')}
      {path('M54 68 Q62 76 70 68')}
      {path('M28 30 Q56 16 92 24 L76 30 Q56 26 40 34Z', '#e23d57')}
    </>
  ),
  owl: () => (
    <>
      {path('M16 42 L12 8 L40 24 Q50 20 60 24 L88 8 L84 42 Q94 92 50 94 Q6 92 16 42Z', '#8d6cc9')}
      <circle cx="33" cy="46" r="18" fill="#fff" {...line} strokeWidth="5" />
      <circle cx="67" cy="46" r="18" fill="#fff" {...line} strokeWidth="5" />
      <circle cx="37" cy="48" r="6" fill={INK} />
      <circle cx="63" cy="48" r="6" fill={INK} />
      {path('M49 44 H51', 'none', { strokeWidth: 6 })}
      {path('M43 60 L57 60 L50 74Z', '#ff9f1c')}
      {path('M34 80 l6 6 6 -6 M54 80 l6 6 6 -6')}
    </>
  ),
  onion: () => (
    <>
      {path('M50 4 Q52 20 66 26 Q92 40 84 68 Q76 94 50 94 Q24 94 16 68 Q8 40 34 26 Q48 20 50 4Z', '#d9a0e8')}
      {path('M50 22 Q30 50 40 90 M50 22 Q70 50 60 90', 'none', { stroke: '#a866bd', strokeWidth: 2 })}
      {path('M28 48 q9 -10 18 0 M54 48 q9 -10 18 0')}
      {path('M32 52 Q24 74 32 82 Q40 74 37 52Z', '#6fd3ff', { strokeWidth: 2 })}
      {path('M63 52 Q60 74 68 82 Q76 74 68 52Z', '#6fd3ff', { strokeWidth: 2 })}
      {path('M38 74 Q50 62 62 74 Q50 70 38 74Z', '#5a1730')}
    </>
  ),
  pug: () => (
    <>
      {head('#e8c99b')}
      {path('M24 26 L4 32 Q8 52 22 48Z', '#4a3b35')}
      {path('M76 26 L96 32 Q92 52 78 48Z', '#4a3b35')}
      {path('M38 26 q12 6 24 0 M42 33 q8 4 16 0')}
      {eye(32, 46, 12, -3, 2)}
      {eye(68, 46, 12, 3, -2)}
      <ellipse cx="50" cy="68" rx="22" ry="15" fill="#4a3b35" {...line} />
      <ellipse cx="50" cy="61" rx="8" ry="5" fill={INK} />
      {path('M44 74 Q40 98 54 96 Q64 94 56 74Z', '#ff6f91')}
    </>
  ),
  llama: () => (
    <>
      {path('M28 36 Q16 6 30 6 Q40 14 40 30Z', '#f7ead6')}
      {path('M72 36 Q84 6 70 6 Q60 14 60 30Z', '#f7ead6')}
      {path('M44 28 L50 0 L57 28Z', '#ff8ad4')}
      {path('M28 48 Q28 22 50 24 Q72 22 72 48 Q84 90 50 94 Q16 90 28 48Z', '#f7ead6')}
      <circle cx="42" cy="26" r="8" fill="#f7ead6" {...line} />
      <circle cx="58" cy="26" r="8" fill="#f7ead6" {...line} />
      {path('M30 46 q8 -8 16 0 M54 46 q8 -8 16 0')}
      <ellipse cx="50" cy="70" rx="17" ry="13" fill="#e3c9a3" {...line} />
      {path('M44 66 v3 M56 66 v3')}
      {path('M40 76 Q52 86 64 72')}
      {path('M58 76 q10 4 8 14', 'none', { stroke: '#6fd3ff' })}
    </>
  ),
  marshmallow: () => (
    <>
      {path('M20 24 Q20 12 50 12 Q80 12 80 24 V80 Q80 94 50 94 Q20 94 20 80Z', '#d9f2d0')}
      <ellipse cx="50" cy="24" rx="30" ry="11" fill="#eefbe8" {...line} />
      {eye(37, 48, 12, 0, -4)}
      {eye(65, 52, 7, 2, 2)}
      {path('M32 74 l6 -5 6 6 6 -6 6 6 6 -5 6 4')}
      {path('M70 26 l-12 10 M62 27 l6 8 M58 30 l6 8')}
      {path('M26 62 q6 8 0 12 q-6 -4 0 -12', '#8ee36b', { strokeWidth: 2 })}
    </>
  ),
  walrus: () => (
    <>
      <circle cx="34" cy="18" r="13" fill="#fff" {...line} />
      <circle cx="66" cy="18" r="13" fill="#fff" {...line} />
      <circle cx="50" cy="13" r="14" fill="#fff" {...line} />
      {head('#b08a72', 38, 33, 58)}
      {path('M28 22 H72 V34 H28Z', '#fff')}
      {eye(36, 46, 6, 1, 1)}
      {eye(64, 46, 6, -1, 1)}
      <circle cx="39" cy="66" r="15" fill="#d7b49a" {...line} />
      <circle cx="61" cy="66" r="15" fill="#d7b49a" {...line} />
      <ellipse cx="50" cy="55" rx="7" ry="5" fill={INK} />
      {path('M37 76 L40 98 L47 78Z M63 76 L60 98 L53 78Z', '#fff')}
      {path('M30 64 h.1 M36 70 h.1 M64 70 h.1 M70 64 h.1', 'none', { strokeWidth: 4 })}
    </>
  ),
  robot: () => (
    <>
      {path('M50 20 V8')}
      <circle cx="50" cy="7" r="6" fill="#ff5a5f" {...line} />
      {path('M8 44 H18 V66 H8Z M82 44 H92 V66 H82Z', '#ffb457')}
      <rect x="18" y="20" width="64" height="70" rx="12" fill="#9fc4d6" {...line} />
      {eye(37, 44, 13, 0, 0)}
      {path('M56 36 L74 52 M74 36 L56 52', 'none', { strokeWidth: 5 })}
      <rect x="30" y="66" width="40" height="15" rx="4" fill={INK} />
      {path('M34 74 l5 -4 5 8 6 -9 5 9 5 -7 6 3', 'none', { stroke: '#8ee36b', strokeWidth: 2 })}
    </>
  )
};

export function avatarName(id: string | undefined): string {
  return AVATARS.find((avatar) => avatar.id === id)?.name ?? '';
}

/** The head as SVG children, for use inside a bigger drawing. */
export function faceArt(id: string | undefined): ReactNode {
  return (FACES[id ?? ''] ?? FACES.dog)();
}

export function AvatarFace({ id, className }: { id: string | undefined; className?: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      {faceArt(id)}
    </svg>
  );
}
