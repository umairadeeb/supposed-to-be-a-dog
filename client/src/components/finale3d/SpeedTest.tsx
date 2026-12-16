// Speed test for the 3D finale, opened with ?finale3d. It shows the real stage with made-up standings and needs
// no room, so any device can be measured on its own. Quality never drops by itself here.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AVATARS } from '../../../../shared/avatars';
import { THROW_ITEMS } from '../../protocol';
import '../../design/finale.css';
import { standingsFor } from '../finale/Finale';
import { Scene } from '../finale/Scene';
import { createEffect, type Effect } from '../finale/Throwables';
import { LEVELS } from './quality';
import Stage3D from './Stage3D';

const nothing = (): void => {};

export function SpeedTest(): React.JSX.Element {
  const [count, setCount] = useState(20);
  const [level, setLevel] = useState(() => (window.matchMedia('(pointer: coarse)').matches ? 1 : 0));
  const [effects, setEffects] = useState<Effect[]>([]);
  const [reading, setReading] = useState('Measuring…');
  const total = useRef({ frames: 0, time: 0, slowest: 0 });
  const nextId = useRef(0);
  const standings = useMemo(
    () => standingsFor(AVATARS.slice(0, count).map(({ id, name }, i) => ({ playerId: id, name, avatar: id, score: 100 - i }))),
    [count]
  );
  useEffect(() => {
    setReading('Measuring…');
    total.current = { frames: 0, time: 0, slowest: 0 };
  }, [count, level]);

  const onFrame = (seconds: number) => {
    const sum = total.current;
    sum.frames += 1;
    sum.time += seconds;
    sum.slowest = Math.max(sum.slowest, seconds);
    if (sum.time < 2) return;
    setReading(`${Math.round(sum.frames / sum.time)} fps, slowest frame ${Math.round(sum.slowest * 1000)} ms`);
    total.current = { frames: 0, time: 0, slowest: 0 };
  };
  const throwAll = () => {
    const thrown = THROW_ITEMS.map((item, i) => createEffect(++nextId.current, { playerId: AVATARS[i % count].id, name: AVATARS[i % count].name, item }, AVATARS[i % count].id));
    setEffects((current) => [...current, ...thrown].slice(-30));
    window.setTimeout(() => setEffects((current) => current.filter((effect) => !thrown.some(({ id }) => id === effect.id))), 8000);
  };

  return (
    <main className="finale3d-test">
      <div className="finale-stage" style={{ height: '100%', borderRadius: 0 }}>
        <Scene seed="speed" ground={false} />
        <Stage3D standings={standings} effects={effects} seed="speed" level={level} onReady={nothing} onFail={() => setReading('This browser cannot draw 3D.')} onSlow={nothing} onFrame={onFrame} />
      </div>
      <div className="finale3d-test-bar">
        <strong role="status">{reading}</strong>
        {[3, 20].map((n) => (
          <button key={n} type="button" aria-pressed={count === n} onClick={() => setCount(n)}>{n} characters</button>
        ))}
        {LEVELS.map(({ label }, i) => (
          <button key={label} type="button" aria-pressed={level === i} onClick={() => setLevel(i)}>{label}</button>
        ))}
        <button type="button" onClick={throwAll}>Throw everything</button>
      </div>
    </main>
  );
}
