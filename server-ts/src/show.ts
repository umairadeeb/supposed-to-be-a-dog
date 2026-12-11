import type {
  AwardKind,
  GameAward,
  ResultPresentation,
  ScoreEntry,
  ScoreEvent,
  VoteBreakdown
} from '../../shared/protocol';

export interface AwardStats {
  bluffPoints: number;
  truthsFound: number;
  artistCorrectVotes: number;
}

export function presentation(
  breakdown: VoteBreakdown[],
  nowMs: number,
  seconds: number
): { show: ResultPresentation; deadline: number } {
  // Keep the first ballot option on ties, independent of names or map ordering.
  let spotlight: VoteBreakdown | null = null;
  for (const option of breakdown) {
    if (
      !option.isCorrect &&
      option.voterNames.length > 0 &&
      (spotlight === null || option.voterNames.length > spotlight.voterNames.length)
    ) {
      spotlight = option;
    }
  }
  const duration = seconds * 1000;
  const skipped = spotlight === null ? Math.trunc(duration / 5) : 0;
  const at = (percent: number, skip: number): number => nowMs + Math.trunc((duration * percent) / 100) - skip;
  return {
    show: {
      startedAtMs: nowMs,
      tallyAtMs: at(4, 0),
      spotlightAtMs: at(20, 0),
      truthAtMs: at(40, skipped),
      scoresAtMs: at(65, skipped),
      continueAtMs: at(90, skipped),
      spotlightOptionId: spotlight ? spotlight.optionId : null
    },
    deadline: at(100, skipped)
  };
}

/** Only aggregate scored events: no drawing history or extra scoring rules. */
export function recordAwards(stats: Map<string, AwardStats>, events: ScoreEvent[]): void {
  for (const event of events) {
    if (event.points <= 0) {
      continue;
    }
    let entry = stats.get(event.playerId);
    if (!entry) {
      entry = { bluffPoints: 0, truthsFound: 0, artistCorrectVotes: 0 };
      stats.set(event.playerId, entry);
    }
    switch (event.kind) {
      case 'fooledPlayer':
        entry.bluffPoints += event.points;
        break;
      case 'foundTruth':
        entry.truthsFound += 1;
        break;
      case 'artistClarity':
        entry.artistCorrectVotes += 1;
        break;
      default:
        break;
    }
  }
}

export function gameAwards(stats: Map<string, AwardStats>, scores: ScoreEntry[]): GameAward[] {
  const kinds: AwardKind[] = ['masterBluffer', 'truthDetective', 'picturePerfect'];
  const awards: GameAward[] = [];
  for (const kind of kinds) {
    const valueFor = (id: string): number => {
      const entry = stats.get(id);
      if (!entry) {
        return 0;
      }
      return kind === 'masterBluffer'
        ? entry.bluffPoints
        : kind === 'truthDetective'
          ? entry.truthsFound
          : entry.artistCorrectVotes;
    };
    if (scores.length === 0) {
      continue;
    }
    const value = Math.max(...scores.map((score) => valueFor(score.playerId)));
    if (value === 0) {
      continue;
    }
    const winners = scores
      .filter((score) => valueFor(score.playerId) === value)
      .map((score) => ({ playerId: score.playerId, name: score.name }));
    awards.push({ kind, value, winners });
  }
  return awards;
}
