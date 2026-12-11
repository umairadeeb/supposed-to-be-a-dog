import { describe, expect, it } from 'vitest';
import type { ScoreEvent, VoteBreakdown } from '../../../shared/protocol';
import { gameAwards, presentation, recordAwards, type AwardStats } from '../show';

// Port of the inline tests at the bottom of server/src/show.rs.
function option(id: string, votes: number, truth: boolean): VoteBreakdown {
  return {
    optionId: id,
    optionText: id,
    voterNames: Array.from({ length: votes }, (_, n) => `Voter ${n}`),
    isCorrect: truth,
    authorName: truth ? null : 'Ava & Bo'
  };
}

describe('presentation', () => {
  it('spotlight uses ballot order for ties and never spotlights truth', () => {
    const ballot = [option('truth', 7, true), option('first', 2, false), option('second', 2, false)];
    const { show, deadline } = presentation(ballot, 1_000, 12);
    expect(show.spotlightOptionId).toBe('first');
    expect(deadline).toBe(13_000);
    expect(show.tallyAtMs).toBeLessThan(show.spotlightAtMs);
    expect(show.truthAtMs).toBeLessThan(show.scoresAtMs);
    const empty = presentation([option('truth', 0, true), option('fake', 0, false)], 1_000, 12);
    expect(empty.show.spotlightOptionId).toBeNull();
    expect(empty.deadline).toBe(10_600);
  });
});

describe('awards', () => {
  it('shared fakes use awarded points and resolve current names', () => {
    const stats = new Map<string, AwardStats>();
    const events: ScoreEvent[] = ['a', 'b'].map((id) => ({
      kind: 'fooledPlayer',
      playerId: id,
      name: 'Old name',
      points: 25,
      relatedPlayerId: 'c',
      relatedPlayerName: 'Cy'
    }));
    recordAwards(stats, events);
    const scores = [
      { playerId: 'a', name: 'Ava', score: 25 },
      { playerId: 'b', name: 'Bo', score: 25 }
    ];
    const awards = gameAwards(stats, scores);
    expect(awards).toHaveLength(1);
    expect(awards[0].value).toBe(25);
    expect(awards[0].winners).toHaveLength(2);
    expect(awards[0].winners[0].name).toBe('Ava');
  });
});
