import { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react';
import { useGame } from '../../app/GameProvider';
import crowdUrl from '../../assets/crowd.mp3';
import { competitionRank, ordinalRank, podiumTitles } from '../../polish';
import type { ScoreEntry } from '../../protocol';
import { playerAccentSlot } from '../../player-identity';
import { playFinaleSound, unlockSound } from '../../sound';
import '../../design/finale.css';
import { Character, type Mood } from './Character';
import { AvatarFace } from './faces';
import { Scene } from './Scene';
import { ThrowBar, ThrowLayer, useThrowEffects } from './Throwables';
import { StageBoundary, use3D } from './use3D';

const Stage3D = lazy(() => import('../finale3d/Stage3D'));

export interface Standing extends ScoreEntry {
  rank: number;
  mood: Mood;
  /** 0 = top step, 1 = left, 2 = right, 3 = standing beside the podium. */
  step: 0 | 1 | 2 | 3;
}

/**
 * Highest score takes the top step and the trophy; the next two score groups flank it and cheer;
 * everyone else stands calmly beside the podium. Ties share a step.
 */
export function standingsFor(scores: ScoreEntry[]): Standing[] {
  const sorted = [...scores].sort((a, b) => b.score - a.score);
  const groups = [...new Set(sorted.map((entry) => entry.score))];
  return sorted.map((entry) => {
    const step = Math.min(3, groups.indexOf(entry.score)) as Standing['step'];
    const mood: Mood = step === 0 ? 'champion' : step < 3 ? 'cheer' : 'stand';
    return { ...entry, rank: competitionRank(sorted, entry), step, mood };
  });
}

function Contender({ entry, away, mauled }: { entry: Standing; away: boolean; mauled: boolean }): React.JSX.Element {
  return (
    <figure className={`contender${away ? ' is-away' : ''}${mauled ? ' is-mauled' : ''}`} data-player-id={entry.playerId} data-player-slot={playerAccentSlot(entry.playerId)}>
      <Character playerId={entry.playerId} avatar={entry.avatar} mood={entry.mood} />
      <figcaption>{entry.name}</figcaption>
    </figure>
  );
}

/** Animated podium on the left, big scoreboard on the right, and (on phones) things to throw. */
export function Finale({ scores, headline, children }: {
  scores: ScoreEntry[];
  headline: string;
  /** Shown under the scoreboard (awards, rematch buttons). */
  children?: ReactNode;
}): React.JSX.Element {
  const { snapshot, role, soundOn, selectSoundMode } = useGame();
  const standings = standingsFor(scores);
  const titles = new Map(podiumTitles(scores).map((entry) => [entry.playerId, entry.title]));
  const seed = `${snapshot?.roomCode ?? ''}:${snapshot?.turnToken ?? 0}`;
  const effects = useThrowEffects();
  const { wanted, ready, ...stage } = use3D(role === 'display');
  const riding = new Set(effects.filter((effect) => effect.flying).map((effect) => effect.playerId));
  const mauled = new Set(effects.flatMap((effect) => effect.targets.map((target) => target.id)));
  const playedRef = useRef('');

  useEffect(() => {
    if (!soundOn || playedRef.current === seed) return;
    let stop: (() => void) | null = null;
    // The audio context resumes asynchronously after the tap that enabled sound.
    const timer = window.setTimeout(() => {
      stop = playFinaleSound(crowdUrl);
      if (stop) playedRef.current = seed;
    }, 250);
    return () => {
      window.clearTimeout(timer);
      stop?.();
      if (stop) playedRef.current = '';
    };
  }, [soundOn, seed]);

  const step = (index: 0 | 1 | 2) => {
    const members = standings.filter((entry) => entry.step === index);
    // A step grows with the number of players tied on it.
    const crowded = members.length > 5 ? ' is-crowded' : '';
    return (
      <div className={`step-column step-${index}${crowded}`} style={{ flexGrow: Math.max(1, members.length) }}>
        <div className="step-members">
          {members.map((entry) => <Contender key={entry.playerId} entry={entry} away={riding.has(entry.playerId)} mauled={mauled.has(entry.playerId)} />)}
        </div>
        <div className="step-block" aria-hidden="true">{members.length ? ordinalRank(members[0].rank) : ''}</div>
      </div>
    );
  };
  // The rest stand calmly at the sides of the podium, shared out left and right.
  const rest = standings.filter((entry) => entry.step === 3);
  const sideline = (side: 'left' | 'right') => {
    const members = rest.filter((_, i) => i % 2 === (side === 'left' ? 0 : 1));
    return (
      <div className={`sideline sideline-${side}${members.length > 4 ? ' is-crowded' : ''}`}>
        {members.map((entry) => <Contender key={entry.playerId} entry={entry} away={riding.has(entry.playerId)} mauled={mauled.has(entry.playerId)} />)}
      </div>
    );
  };

  return (
    <div className="finale">
      <div className="finale-show">
        <div className={`finale-stage${rest.length ? ' has-sides' : ''}${standings.length > 8 ? ' is-packed' : ''}`} aria-hidden="true">
          <Scene seed={seed} ground={!ready} />
          {ready ? null : (
            <>
              <div className="stage-ground">
                {rest.length ? sideline('left') : null}
                <div className="podium-row">
                  {step(1)}
                  {step(0)}
                  {step(2)}
                </div>
                {rest.length ? sideline('right') : null}
              </div>
              <ThrowLayer effects={effects} />
            </>
          )}
          {wanted ? (
            <StageBoundary onFail={stage.onFail}>
              <Suspense fallback={null}>
                <Stage3D standings={standings} effects={effects} seed={seed} {...stage} />
              </Suspense>
            </StageBoundary>
          ) : null}
        </div>
        {role === 'player' ? <ThrowBar effects={effects} /> : null}
        {!soundOn ? (
          <button
            type="button"
            className="finale-sound"
            onClick={() => {
              selectSoundMode('full');
              unlockSound();
            }}
          >
            🔊 Turn on sound
          </button>
        ) : null}
      </div>
      <div className="finale-side">
      <div className="scoreboard">
        <h2 className="scoreboard-title">{headline}</h2>
        <ol className={standings.length > 10 ? 'is-long' : ''} aria-label="Final standings">
          {standings.map((entry) => (
            <li key={entry.playerId} className={entry.rank === 1 ? 'winner' : ''} data-player-slot={playerAccentSlot(entry.playerId)}>
              <span className="scoreboard-rank">{entry.rank}</span>
              <AvatarFace id={entry.avatar} className="scoreboard-face" />
              <span className="scoreboard-name">
                <strong>{entry.name}</strong>
                {titles.get(entry.playerId) ? <small>{titles.get(entry.playerId)}</small> : null}
              </span>
              <span className="scoreboard-score">{entry.score}<small> pts</small></span>
            </li>
          ))}
        </ol>
      </div>
      {children}
      </div>
    </div>
  );
}
