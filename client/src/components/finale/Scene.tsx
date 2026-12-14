// Original art-themed backdrops. One is picked per game so every screen shows the same one.
import type { ReactNode } from 'react';
import { faceArt } from './faces';

const INK = '#24123f';

function frame(x: number, y: number, w: number, h: number, avatar: string, mat = '#fdf6e3'): ReactNode {
  const size = Math.min(w, h) - 24;
  return (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width={w} height={h} fill="#d9a520" stroke="#7a5200" strokeWidth="6" />
      <rect x={x + 10} y={y + 10} width={w - 20} height={h - 20} fill={mat} />
      <g transform={`translate(${x + (w - size) / 2} ${y + (h - size) / 2}) scale(${size / 100})`}>{faceArt(avatar)}</g>
    </g>
  );
}

/** A long gilded gallery with a glass ceiling, after the big Paris museums. */
function Gallery(): React.JSX.Element {
  return (
    <>
      <rect width="1600" height="900" fill="#8e2f3c" />
      <path d="M0 0 H1600 V250 Q800 -30 0 250Z" fill="#f3e6c8" />
      <path d="M260 0 H1340 L1120 150 Q800 40 480 150Z" fill="#bfe3ff" />
      {[420, 610, 800, 990, 1180].map((x) => (
        <path key={x} d={`M${x} 0 L${800 + (x - 800) * 0.6} 135`} stroke="#8a7550" strokeWidth="8" />
      ))}
      <path d="M0 250 Q800 -30 1600 250" fill="none" stroke="#d9a520" strokeWidth="20" />
      {frame(40, 290, 230, 290, 'granny')}
      {frame(310, 250, 180, 140, 'duck')}
      {frame(320, 430, 160, 180, 'onion')}
      {frame(530, 280, 150, 190, 'owl')}
      {frame(920, 280, 150, 190, 'llama')}
      {frame(1110, 250, 180, 140, 'frog')}
      {frame(1120, 430, 160, 180, 'toast')}
      {frame(1330, 290, 230, 290, 'walrus')}
      {frame(710, 230, 180, 230, 'dog')}
      <path d="M0 660 H1600 V900 H0Z" fill="#b0713c" />
      {Array.from({ length: 17 }, (_, i) => (
        <path key={i} d={`M${i * 100} 900 L${800 + (i * 100 - 800) * 0.45} 660`} stroke="#8a5328" strokeWidth="4" />
      ))}
      <rect y="640" width="1600" height="24" fill="#4a1c24" />
    </>
  );
}

function PaintFactory(): React.JSX.Element {
  const vats = ['#ff5fa2', '#33c4ff', '#ffb02e', '#6ee05a'];
  return (
    <>
      <rect width="1600" height="900" fill="#2b2d63" />
      <path d="M0 120 H600 V60 H1100 V180 H1600" fill="none" stroke="#8d93c9" strokeWidth="34" />
      {vats.map((color, i) => (
        <g key={color} transform={`translate(${80 + i * 400} 260)`} stroke={INK} strokeWidth="8">
          <path d="M0 0 H260 L230 330 H30Z" fill="#c9cde8" />
          <ellipse cx="130" cy="0" rx="130" ry="36" fill={color} />
          <path d="M40 10 q10 130 -8 150 q-24 -20 -4 -150 M190 20 q14 80 -6 96 q-22 -12 -8 -96" fill={color} stroke="none" />
          <circle cx="90" cy="180" r="22" fill="#fff" />
          <circle cx="170" cy="180" r="22" fill="#fff" />
          <circle cx="94" cy="184" r="8" fill={INK} />
          <circle cx="166" cy="184" r="8" fill={INK} />
          <path d="M80 240 q50 50 100 0" fill="none" />
        </g>
      ))}
      <rect y="640" width="1600" height="260" fill="#565a8f" />
      {[[200, 780, 90, '#ff5fa2'], [720, 830, 130, '#33c4ff'], [1280, 760, 110, '#6ee05a']].map(([cx, cy, r, fill]) => (
        <ellipse key={String(cx)} cx={cx} cy={cy} rx={r} ry={Number(r) * 0.25} fill={String(fill)} />
      ))}
    </>
  );
}

function CrayonGarden(): React.JSX.Element {
  const crayons: Array<[number, number, string]> = [
    [60, 420, '#ff5a5f'], [190, 320, '#ffb02e'], [330, 480, '#3fa7ff'],
    [1180, 460, '#6ee05a'], [1310, 300, '#a06bff'], [1450, 400, '#ff5fa2']
  ];
  return (
    <>
      <rect width="1600" height="900" fill="#8fd6ff" />
      <circle cx="1350" cy="140" r="80" fill="#ffd93d" stroke="#e59500" strokeWidth="10" />
      <path d="M1315 125 h.1 M1385 125 h.1 M1310 165 q40 40 80 0" stroke={INK} strokeWidth="14" strokeLinecap="round" fill="none" />
      <path d="M120 150 q20 -70 100 -40 q40 -60 100 0 q80 -10 50 60 H140Z M700 120 q20 -60 90 -30 q50 -40 90 10 q60 0 40 50 H720Z" fill="#fff" />
      <path d="M0 620 Q400 480 800 610 Q1200 500 1600 600 V900 H0Z" fill="#62c755" />
      {crayons.map(([x, top, color]) => (
        <g key={x} stroke={INK} strokeWidth="6">
          <path d={`M${x} ${top + 70} L${x + 45} ${top} L${x + 90} ${top + 70}Z`} fill={color} />
          <rect x={x} y={top + 70} width="90" height={690 - top - 70} fill={color} />
          <rect x={x} y={top + 110} width="90" height="40" fill="#fff" opacity="0.7" />
        </g>
      ))}
      <path d="M0 700 Q800 640 1600 700 V900 H0Z" fill="#4fb043" />
    </>
  );
}

function FridgeMuseum(): React.JSX.Element {
  return (
    <>
      <rect width="1600" height="900" fill="#ffe1a8" />
      {Array.from({ length: 16 }, (_, i) => <rect key={i} x={i * 100} width="50" height="660" fill="#ffd48a" />)}
      <rect x="360" y="40" width="880" height="640" rx="50" fill="#e8f4fb" stroke={INK} strokeWidth="10" />
      <path d="M360 260 H1240" stroke={INK} strokeWidth="10" />
      <rect x="400" y="90" width="30" height="130" rx="14" fill="#9fb4c2" />
      <rect x="400" y="310" width="30" height="200" rx="14" fill="#9fb4c2" />
      <g transform="rotate(-6 620 150)">{frame(540, 80, 170, 150, 'cat', '#fff')}</g>
      <g transform="rotate(5 940 160)">{frame(860, 90, 170, 150, 'egg', '#fff')}</g>
      <g transform="rotate(4 600 430)">{frame(500, 340, 210, 230, 'broccoli', '#fff')}</g>
      <g transform="rotate(-5 1050 450)">{frame(940, 360, 220, 220, 'pug', '#fff')}</g>
      {[[620, 70, '#ff5a5f'], [950, 80, '#3fa7ff'], [600, 330, '#6ee05a'], [1050, 350, '#a06bff'], [800, 320, '#ff5fa2']].map(([cx, cy, fill]) => (
        <circle key={String(cx)} cx={cx} cy={cy} r="20" fill={String(fill)} stroke={INK} strokeWidth="5" />
      ))}
      <rect y="660" width="1600" height="240" fill="#c7864d" />
      {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${i * 200} 660 V900`} stroke="#a5683a" strokeWidth="6" />)}
    </>
  );
}

export const SCENES = [Gallery, PaintFactory, CrayonGarden, FridgeMuseum];

export function sceneIndex(seed: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % SCENES.length;
}

export function Scene({ seed }: { seed: string }): React.JSX.Element {
  const index = sceneIndex(seed);
  const Art = SCENES[index];
  return (
    <svg className="finale-scene" data-scene={index} viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <Art />
    </svg>
  );
}
