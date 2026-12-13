import { playerAccentSlot } from '../../player-identity';
import { faceArt } from './faces';

export type Mood = 'champion' | 'cheer' | 'cry' | 'angry';

const SHIRTS = ['#ff5fa2', '#33c4ff', '#ffb02e', '#6ee05a', '#a06bff', '#ff6a4d', '#24d3b5', '#ffd93d'];
const INK = '#24123f';
const SKIN = '#ffd9b3';

/** An arm hanging from the shoulder; the CSS mood classes swing it around that point. */
function Arm({ side, shirt }: { side: 'left' | 'right'; shirt: string }): React.JSX.Element {
  const x = side === 'left' ? 38 : 82;
  return (
    <g className={`ch-arm ch-arm-${side}`} style={{ transformOrigin: `${x}px 106px` }}>
      <path d={`M${x} 106 V142`} stroke={INK} strokeWidth="15" strokeLinecap="round" />
      <path d={`M${x} 106 V142`} stroke={shirt} strokeWidth="9" strokeLinecap="round" />
      <circle cx={x} cy="146" r="8" fill={SKIN} stroke={INK} strokeWidth="3" />
    </g>
  );
}

function Trophy(): React.JSX.Element {
  return (
    <g transform="translate(0 -14)">
    <g className="ch-trophy" stroke="#7a5200" strokeWidth="3" strokeLinejoin="round">
      <path d="M44 -34 H76 V-20 Q76 -2 60 -2 Q44 -2 44 -20Z" fill="#ffd23f" />
      <path d="M44 -28 Q30 -28 34 -18 Q38 -10 47 -12 M76 -28 Q90 -28 86 -18 Q82 -10 73 -12" fill="none" />
      <path d="M55 -2 H65 V8 H55Z M46 8 H74 V16 H46Z" fill="#ffb300" />
      <path d="M52 -28 Q50 -18 54 -12" fill="none" stroke="#fff" />
    </g>
    </g>
  );
}

export function Character({ playerId, avatar, mood }: { playerId: string; avatar: string | undefined; mood: Mood }): React.JSX.Element {
  const shirt = SHIRTS[playerAccentSlot(playerId)];
  return (
    <svg className={`character is-${mood}`} viewBox="0 -54 120 236" data-mood={mood} aria-hidden="true">
      <g className="ch-all">
        <g stroke={INK} strokeLinecap="round">
          <path className="ch-leg ch-leg-left" d="M49 140 V172" strokeWidth="15" style={{ transformOrigin: '49px 140px' }} />
          <path className="ch-leg ch-leg-right" d="M71 140 V172" strokeWidth="15" style={{ transformOrigin: '71px 140px' }} />
          <path d="M40 176 H52 M68 176 H80" strokeWidth="10" />
        </g>
        <path d="M38 100 Q60 90 82 100 L78 146 Q60 152 42 146Z" fill={shirt} stroke={INK} strokeWidth="3" />
        <g className="ch-head">
          <g transform="translate(0 -12) scale(1.2)">{faceArt(avatar)}</g>
          {mood === 'angry' ? (
            <g className="ch-steam" fill="none" stroke="#ff3b30" strokeWidth="4" strokeLinecap="round">
              <path d="M16 20 l-8 -8 M14 34 l-12 -2 M104 20 l8 -8 M106 34 l12 -2" />
              <circle cx="60" cy="52" r="46" fill="#ff3b30" opacity="0.25" stroke="none" />
            </g>
          ) : null}
          {mood === 'cry' ? (
            <g fill="#6fd3ff" stroke="#1d7fb8" strokeWidth="1.5">
              {[0, 1, 2].map((i) => (
                <g key={i} className="ch-tear" style={{ animationDelay: `${i * 0.35}s` }}>
                  <path d="M42 56 q7 10 0 14 q-7 -4 0 -14" />
                  <path d="M78 58 q7 10 0 14 q-7 -4 0 -14" />
                </g>
              ))}
            </g>
          ) : null}
        </g>
        <Arm side="left" shirt={shirt} />
        <Arm side="right" shirt={shirt} />
        {mood === 'champion' ? <Trophy /> : null}
      </g>
    </svg>
  );
}
