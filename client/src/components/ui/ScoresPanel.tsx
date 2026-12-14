import type { ReactNode } from 'react';
import { competitionRank, finalWinnerText, podiumTitles, rematchPrompt } from '../../polish';
import type { ClientRole } from '../../app/GameProvider';
import type { GameAward, ScoreEntry } from '../../protocol';
import { GameAwards } from './GameAwards';
import { exportShareCard, podiumShareLabel } from '../../share-card';
import { Button } from './Button';
import { Confetti } from './Confetti';
import { GlassPanel } from './GlassPanel';
import { Finale } from '../finale/Finale';

interface ScoresPanelProps {
  scores: ScoreEntry[];
  podium: boolean;
  role: ClientRole;
  practice?: boolean;
  onShareFailed?: () => void;
  actions?: ReactNode;
  shareReady?: boolean;
  awards?: GameAward[];
  selfId?: string;
}

export function ScoresPanel({
  scores,
  podium,
  role,
  practice = false,
  onShareFailed,
  actions,
  shareReady = false,
  awards,
  selfId
}: ScoresPanelProps): React.JSX.Element {
  const showPodium = podium && !practice;
  const listedScores = practice || showPodium ? [] : scores;
  const titles = new Map(podiumTitles(scores).map((entry) => [entry.playerId, entry.title]));
  const shareLabel = podiumShareLabel();
  const displayShareFallback = role === 'display';
  const showShare = showPodium && displayShareFallback && shareReady;

  const extras = (
    <>
      {actions || showShare ? (
        <div className="tv-finale-actions">
          {showPodium ? <p className="rematch-invite">{rematchPrompt(scores)}</p> : null}
          {actions}
          {showShare ? (
            <Button
              variant="ghost"
              className="tv-action-fallback share-card-button"
              aria-label={`${shareLabel} from TV (fallback)`}
              onClick={() => {
                void exportShareCard(scores).then((result) => {
                  if (result === 'failed') {
                    onShareFailed?.();
                  }
                });
              }}
            >
              {shareLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
    </>
  );

  return (
    <GlassPanel className={`scores-panel${showPodium ? ' has-finale' : ''}${showPodium && awards?.length ? ' has-awards' : ''}`} id="scores-panel">
      {showPodium ? <Confetti variant="final" /> : null}
      {practice ? (
        <div className="winner-callout">
          <p className="eyebrow">Practice · scores off</p>
          <h2>Warm-up complete</h2>
        </div>
      ) : null}
      {listedScores.length > 0 ? (
        <div className="score-list">
          {listedScores.map((score) => {
            const title = titles.get(score.playerId);
            const rank = competitionRank(scores, score);
            return (
              <div
                key={score.playerId}
                className={`score-row ${rank === 1 ? 'winner' : ''}`}
              >
                <span>
                  {rank}. {score.name}
                  {title ? ` · ${title}` : ''}
                </span>
                <span className="pill">{score.score} pts</span>
              </div>
            );
          })}
        </div>
      ) : null}
      {showPodium ? (
        <Finale scores={scores} headline={scores.some((s) => s.score > 0) ? finalWinnerText(scores) : 'Everybody wins'}>
          {extras}
        </Finale>
      ) : extras}
      {/* Full width under the podium: three awards do not fit the slim scoreboard column. */}
      {showPodium && awards ? <GameAwards awards={awards} selfId={role === 'player' ? selfId : undefined} /> : null}
    </GlassPanel>
  );
}
