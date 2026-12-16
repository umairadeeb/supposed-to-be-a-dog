import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useGame } from '../../app/GameProvider';
import { BIRD_RIDE_MS, CAT_COOLDOWN_MS, MAX_BIRDS, MAX_CAT_ATTACKS, THROW_COOLDOWN_MS, THROW_ITEMS, type ThrowItem } from '../../protocol';
import { playSample, playThrowSound, unlockSound } from '../../sound';
import { BIRD_EFFECT_MS, birdLane, BirdRide, DROP_TIMES } from './Bird';
import { CAT_EFFECT_MS, CatAttack, type CatTarget } from './Cat';

const BUTTONS: Record<ThrowItem, { icon: string; label: string }> = {
  firework: { icon: '🎆', label: 'Fireworks' },
  tomato: { icon: '🍅', label: 'Tomatoes' },
  egg: { icon: '🥚', label: 'Eggs' },
  confetti: { icon: '🎉', label: 'Confetti gun' },
  bird: { icon: '🐦', label: 'Ride a bird' },
  cat: { icon: '🐱', label: 'Unleash the cats' }
};

const MAX_EFFECTS = 30;
const EFFECT_MS = 5000;
const COLORS = ['#ff5fa2', '#33c4ff', '#ffd93d', '#6ee05a', '#a06bff', '#fff'];

export interface Effect {
  id: number;
  /** Start, as a `performance.now()` time. */
  bornAt: number;
  playerId: string;
  avatar: string | undefined;
  /** A bird still in the sky (its rider is off the podium). */
  flying: boolean;
  /** Where each poop of a bird lands, in percent of the stage. */
  floors: number[];
  item: ThrowItem;
  name: string;
  /** Target, in percent of the stage. */
  x: number;
  y: number;
  /** Launch point along the bottom edge, in percent. */
  from: number;
  /** Who the cats go for: everyone standing on the stage except the sender. */
  targets: CatTarget[];
}

type Vars = CSSProperties & Record<`--${string}`, string | number>;

function particles(count: number, spread: (index: number) => [number, number]): React.JSX.Element[] {
  return Array.from({ length: count }, (_, i) => {
    const [dx, dy] = spread(i);
    const style: Vars = { '--dx': `${dx}cqw`, '--dy': `${dy}cqh`, '--spin': `${(i * 97) % 720}deg`, background: COLORS[i % COLORS.length] };
    return <i key={i} className="fx-bit" style={style} />;
  });
}

function EffectView({ effect }: { effect: Effect }): React.JSX.Element {
  const style: Vars = { '--x': `${effect.x}%`, '--y': `${effect.y}%`, '--from': `${effect.from}%` };
  return (
    <div className={`fx fx-${effect.item}`} style={style}>
      {effect.item === 'firework' ? (
        <>
          <span className="fx-rocket" />
          <span className="fx-burst">
            {particles(32, (i) => {
              const angle = (i / 32) * Math.PI * 2;
              const reach = i % 2 ? 16 : 10;
              return [Math.cos(angle) * reach, Math.sin(angle) * reach * 1.6];
            })}
          </span>
        </>
      ) : null}
      {effect.item === 'tomato' || effect.item === 'egg' ? (
        <>
          <span className="fx-shot">{BUTTONS[effect.item].icon}</span>
          <svg className="fx-splat" viewBox="0 0 100 130" aria-hidden="true">
            {effect.item === 'tomato' ? (
              <g fill="#e0261b">
                <path d="M50 8 L60 30 L86 16 L74 42 L98 50 L74 60 L88 86 L62 74 L58 104 Q50 120 46 100 L40 74 L14 88 L28 62 L2 52 L28 42 L14 14 L40 30Z" />
                <path className="fx-drip" d="M34 70 v34 a6 6 0 0 0 12 0 v-34Z M66 66 v22 a5 5 0 0 0 10 0 v-22Z" />
                <g fill="#ffd7a0"><circle cx="40" cy="46" r="3" /><circle cx="58" cy="54" r="3" /><circle cx="52" cy="38" r="2.5" /></g>
              </g>
            ) : (
              <>
                <path fill="#fffdf2" d="M48 14 Q70 6 74 30 Q98 34 86 56 Q100 82 70 80 Q64 108 46 90 Q16 100 22 70 Q0 56 22 42 Q18 14 48 14Z" />
                <path className="fx-drip" fill="#ffb300" d="M44 62 v38 a7 7 0 0 0 14 0 v-38Z" />
                <circle cx="50" cy="52" r="19" fill="#ffc21c" />
                <circle cx="44" cy="45" r="5" fill="#ffe89a" />
                <g fill="#f7e3c4" stroke="#8a6a45" strokeWidth="1.5">
                  <path d="M4 20 L22 10 L18 22 L30 24 L14 34Z" />
                  <path d="M80 98 L96 90 L92 112 L84 104 L74 112Z" />
                </g>
              </>
            )}
          </svg>
        </>
      ) : null}
      {effect.item === 'confetti' ? (
        <>
          {(['left', 'right'] as const).map((side) => (
            <span key={side} className={`fx-cannon fx-cannon-${side}`}>
              <span className="fx-barrel">🎉</span>
              {particles(30, (i) => [(side === 'left' ? 1 : -1) * (6 + ((i * 13) % 40)), -(30 + ((i * 29) % 60))])}
            </span>
          ))}
        </>
      ) : null}
      {effect.item === 'cat' ? <CatAttack targets={effect.targets} seed={effect.id} /> : null}
      {effect.item === 'bird' ? (
        <BirdRide
          playerId={effect.playerId}
          avatar={effect.avatar}
          name={effect.name}
          {...birdLane(effect.id)}
          floors={effect.floors}
          flying={effect.flying}
        />
      ) : null}
    </div>
  );
}

/** Where each other player stands, read from the stage so the cats go for real people. */
export function catTargets(senderId: string): CatTarget[] {
  const stage = document.querySelector('.finale-stage');
  if (!stage) return [];
  const box = stage.getBoundingClientRect();
  if (!box.width || !box.height) return [];
  return [...stage.querySelectorAll<HTMLElement>('.contender[data-player-id]')]
    .filter((node) => node.dataset.playerId !== senderId && !node.classList.contains('is-away'))
    .map((node) => {
      const rect = node.getBoundingClientRect();
      return {
        id: node.dataset.playerId ?? '',
        x: ((rect.left + rect.width / 2 - box.left) / box.width) * 100,
        y: ((rect.top + rect.height * 0.55 - box.top) / box.height) * 100
      };
    });
}

export function createEffect(id: number, { playerId, name, item }: { playerId: string; name: string; item: ThrowItem }, avatar: string | undefined): Effect {
  return {
    id,
    bornAt: performance.now(),
    playerId,
    avatar,
    flying: item === 'bird',
    floors: DROP_TIMES.map(() => 62 + Math.random() * 34),
    item,
    name,
    x: 12 + Math.random() * 76,
    y: item === 'firework' ? 14 + Math.random() * 28 : 30 + Math.random() * 45,
    from: 10 + Math.random() * 80,
    targets: item === 'cat' ? catTargets(playerId) : []
  };
}

/** Everything flying at the podium right now, with its sounds. */
export function useThrowEffects(): Effect[] {
  const { subscribeThrows, snapshot } = useGame();
  const [effects, setEffects] = useState<Effect[]>([]);
  const nextId = useRef(0);
  const playersRef = useRef(snapshot?.players);
  playersRef.current = snapshot?.players;

  useEffect(() => {
    const timers = new Set<number>();
    const later = (ms: number, run: () => void) => {
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        run();
      }, ms);
      timers.add(timer);
    };
    const unsubscribe = subscribeThrows((burst) => {
      const id = ++nextId.current;
      const bird = burst.item === 'bird';
      const effect = createEffect(id, burst, playersRef.current?.find((player) => player.id === burst.playerId)?.avatar);
      setEffects((current) => [...current, effect].slice(-MAX_EFFECTS));
      playThrowSound(burst.item);
      if (burst.item === 'cat') later(700, () => playSample('catfight'));
      if (bird) {
        DROP_TIMES.forEach((time) => later(time * BIRD_RIDE_MS, () => playSample('fart')));
        later(BIRD_RIDE_MS, () => {
          setEffects((current) => current.map((entry) => (entry.id === id ? { ...entry, flying: false } : entry)));
        });
      }
      later(bird ? BIRD_EFFECT_MS : burst.item === 'cat' ? CAT_EFFECT_MS : EFFECT_MS, () => {
        setEffects((current) => current.filter((entry) => entry.id !== id));
      });
    });
    return () => {
      unsubscribe();
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [subscribeThrows]);

  return effects;
}

/** Who threw what, along the bottom edge. A bird carries its own name tag. */
export function ThrowNames({ effects }: { effects: Effect[] }): React.JSX.Element {
  return (
    <>
      {effects.filter((effect) => effect.item !== 'bird').map((effect) => (
        <span key={effect.id} className="fx-name" style={{ '--from': `${effect.from}%` } as Vars}>{effect.name} {BUTTONS[effect.item].icon}</span>
      ))}
    </>
  );
}

export function ThrowLayer({ effects }: { effects: Effect[] }): React.JSX.Element {
  return (
    <div className="fx-layer" aria-hidden="true">
      {effects.map((effect) => <EffectView key={effect.id} effect={effect} />)}
      <ThrowNames effects={effects} />
    </div>
  );
}

export function ThrowBar({ effects }: { effects: Effect[] }): React.JSX.Element {
  const { send, haptic, clientId } = useGame();
  const flying = effects.filter((effect) => effect.flying);
  // One bird each, five in the sky: the server enforces it, this just greys the button.
  const birdBlocked = flying.length >= MAX_BIRDS || flying.some((effect) => effect.playerId === clientId);
  const attacks = effects.filter((effect) => effect.item === 'cat').length;
  const [cooling, setCooling] = useState<ReadonlySet<ThrowItem>>(new Set());
  const timers = useRef(new Set<number>());

  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);

  const launch = (item: ThrowItem) => {
    unlockSound();
    if (!send({ type: 'throwItem', item })) return;
    haptic(12);
    setCooling((current) => new Set(current).add(item));
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      setCooling((current) => {
        const next = new Set(current);
        next.delete(item);
        return next;
      });
    }, item === 'bird' ? BIRD_RIDE_MS + THROW_COOLDOWN_MS : item === 'cat' ? CAT_COOLDOWN_MS : THROW_COOLDOWN_MS);
    timers.current.add(timer);
  };

  return (
    <div className="throw-bar" role="group" aria-label="Throw something at the podium">
      {THROW_ITEMS.map((item) => (
        <button
          key={item}
          type="button"
          className={`throw-button${cooling.has(item) ? ' is-cooling' : ''}`}
          aria-label={BUTTONS[item].label}
          title={BUTTONS[item].label}
          disabled={cooling.has(item) || (item === 'bird' && birdBlocked) || (item === 'cat' && attacks >= MAX_CAT_ATTACKS)}
          onClick={() => launch(item)}
        >
          <span aria-hidden="true">{BUTTONS[item].icon}</span>
        </button>
      ))}
    </div>
  );
}
