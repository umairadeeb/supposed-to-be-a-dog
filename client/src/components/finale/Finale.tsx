import { useEffect, useRef } from 'react';
import { useGame } from '../../app/GameProvider';
import crowdUrl from '../../assets/crowd.mp3';
import { competitionRank, ordinalRank, podiumTitles } from '../../polish';
import type { ScoreEntry } from '../../protocol';
import { isSelfHost } from '../../host';
import { playerAccentSlot } from '../../player-identity';
import { playFinaleSound, unlockSound } from '../../sound';
import '../../design/finale.css';
import { Character, type Mood } from './Character';
import { AvatarFace } from './faces';
import { Scene } from './Scene';
import { ThrowBar, ThrowLayer } from './Throwables';

export interface Standing extends ScoreEntry {
  rank: number;
  mood: Mood;
  /** 0 = top step, 1 = left, 2 = right, 3 = on the floor below. */
  step: 0 | 1 | 2 | 3;
}

/**
 * Highest score takes the top step and the trophy; the next two score groups flank it and cheer;
 * everyone else sulks below, alternately crying and fuming. Ties share a step.
 */
export function standingsFor(scores: ScoreEntry[]): Standing[] {
  const sorted = [...scores].sort((a, b) => b.score - a.score);
  const groups = [...new Set(sorted.map((entry) => entry.score))];
  let sulking = 0;
  return sorted.map((entry) => {
    const step = Math.min(3, groups.indexOf(entry.score)) as Standing['step'];
    const mood: Mood = step === 0 ? 'champion' : step < 3 ? 'cheer' : sulking++ % 2 === 0 ? 'cry' : 'angry';
    return { ...entry, rank: competitionRank(sorted, entry), step, mood };
  });
}

function Contender({ entry }: { entry: Standing }): React.JSX.Element {
  return (
    <figure className="contender" data-player-slot={playerAccentSlot(entry.playerId)}>
      <Character playerId={entry.playerId} avatar={entry.avatar} mood={entry.mood} />
      <figcaption>{entry.name}</figcaption>
    </figure>
  );
}

/** Animated podium on the left, big scoreboard on the right, and (on phones) things to throw. */
export function Finale({ scores, headline }: { scores: ScoreEntry[]; headline: string }): React.JSX.Element {
  const { snapshot, role, clientId, soundOn, selectSoundMode } = useGame();
  const standings = standingsFor(scores);
  const titles = new Map(podiumTitles(scores).map((entry) => [entry.playerId, entry.title]));
  const seed = `${snapshot?.roomCode ?? ''}:${snapshot?.turnToken ?? 0}`;
  const playsCrowd = role === 'display' || (!snapshot?.screenAttached && isSelfHost(snapshot?.players ?? [], clientId ?? ''));
  const playedRef = useRef('');

  useEffect(() => {
    if (!playsCrowd || !soundOn || playedRef.current === seed) return;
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
  }, [playsCrowd, soundOn, seed]);

  const step = (index: 0 | 1 | 2) => {
    const members = standings.filter((entry) => entry.step === index);
    // A step grows with the number of players tied on it.
    const crowded = members.length > 5 ? ' is-crowded' : '';
    return (
      <div className={`step-column step-${index}${crowded}`} style={{ flexGrow: Math.max(1, members.length) }}>
        <div className="step-members">
          {members.map((entry) => <Contender key={entry.playerId} entry={entry} />)}
        </div>
        <div className="step-block" aria-hidden="true">{members.length ? ordinalRank(members[0].rank) : ''}</div>
      </div>
    );
  };
  const floor = standings.filter((entry) => entry.step === 3);

  return (
    <div className="finale">
      <div className="finale-show">
        <div className={`finale-stage${floor.length ? ' has-floor' : ''}${standings.length > 8 ? ' is-packed' : ''}`} aria-hidden="true">
          <Scene seed={seed} />
          <div className="podium-row">
            {step(1)}
            {step(0)}
            {step(2)}
          </div>
          {floor.length ? (
            <div className="floor-row">{floor.map((entry) => <Contender key={entry.playerId} entry={entry} />)}</div>
          ) : null}
          <ThrowLayer />
        </div>
        {role === 'player' ? <ThrowBar /> : null}
        {!soundOn ? (
          <button
            type="button"
            className="finale-sound"
            onClick={() => {
              selectSoundMode('effects');
              unlockSound();
            }}
          >
            🔊 Turn on sound
          </button>
        ) : null}
      </div>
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
    </div>
  );
}
