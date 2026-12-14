import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ScoreEntry } from '../../protocol';
import { ScoresPanel } from './ScoresPanel';
import { standingsFor } from '../finale/Finale';

const game = vi.hoisted(() => ({ role: 'display' }));
vi.mock('../../app/GameProvider', () => ({
  useGame: () => ({ snapshot: null, role: game.role, clientId: '', soundOn: true, subscribeThrows: () => () => {} })
}));

describe('ScoresPanel', () => {
  it('gives tied scores one rank, one title and one step', () => {
    const entries = scores([['Ava', 400], ['Bo', 400], ['Cy', 200], ['Di', 200]]);
    expect(standingsFor(entries).map((e) => [e.rank, e.step, e.mood])).toEqual([
      [1, 0, 'champion'],
      [1, 0, 'champion'],
      [3, 1, 'cheer'],
      [3, 1, 'cheer']
    ]);
    const markup = renderToStaticMarkup(<ScoresPanel scores={entries} podium role="player" />);
    expect(markup.match(/>Champion</g)).toHaveLength(2);
    expect(markup.match(/>Third Place</g)).toHaveLength(2);
    expect(markup).not.toContain('Runner-up');
  });

  it('stands fourth place and below calmly beside the podium', () => {
    const entries = scores(Array.from({ length: 20 }, (_, i): [string, number] => [`Player ${i + 1}`, 2000 - i * 100]));
    const standings = standingsFor(entries);
    expect(standings.slice(0, 3).map((e) => e.mood)).toEqual(['champion', 'cheer', 'cheer']);
    expect(standings.slice(3).map((e) => e.mood).slice(0, 4)).toEqual(['stand', 'stand', 'stand', 'stand']);
    const markup = renderToStaticMarkup(<ScoresPanel scores={entries} podium role="display" />);
    expect(markup.match(/class="contender"/g)).toHaveLength(20);
    expect(markup.match(/class="scoreboard-face"/g)).toHaveLength(20);
    expect(markup).not.toContain('class="score-list"');
  });

  it('keeps a maximum-size tie on the top step', () => {
    const standings = standingsFor(scores(Array.from({ length: 20 }, (_, i): [string, number] => [`P${i}`, 0])));
    expect(standings.every((e) => e.step === 0 && e.rank === 1)).toBe(true);
  });

  it('presents practice as unscored instead of inventing a champion', () => {
    const markup = renderToStaticMarkup(
      <ScoresPanel scores={scores([['Ava', 0]])} podium role="player" practice />
    );

    expect(markup).toContain('Practice · scores off');
    expect(markup).toContain('Warm-up complete');
    expect(markup).not.toContain('Champion');
    expect(markup).not.toContain('podium-row');
    expect(markup).not.toContain('share-card-button');
  });

  it('keeps the podium cheer on phones and labels the TV export as a fallback', () => {
    const scoreEntries = scores([
      ['Ava', 400],
      ['Bo', 200]
    ]);
    const playerMarkup = renderToStaticMarkup(
      <ScoresPanel scores={scoreEntries} podium role="player" />
    );
    const cheeringMarkup = renderToStaticMarkup(
      <ScoresPanel scores={scoreEntries} podium role="display" />
    );
    const displayMarkup = renderToStaticMarkup(
      <ScoresPanel scores={scoreEntries} podium role="display" shareReady />
    );

    expect(playerMarkup).not.toContain('Download Podium');
    expect(playerMarkup).not.toContain('share-card-button');
    expect(playerMarkup).not.toContain('Final Podium');
    expect(playerMarkup).not.toContain('class="eyebrow"');
    expect(cheeringMarkup).not.toContain('Download Podium');
    expect(cheeringMarkup).not.toContain('share-card-button');
    expect(displayMarkup).not.toContain('Final Podium');
    expect(displayMarkup).toContain('aria-label="Download Podium from TV (fallback)"');
    expect(displayMarkup).toContain('>Download Podium</button>');
    expect(displayMarkup).not.toContain('>Download Podium from TV (fallback)<');
    expect(displayMarkup).toContain('tv-action-fallback');
    expect(displayMarkup).toContain('btn--ghost');
    expect(displayMarkup).not.toContain('encore-title');
    expect(displayMarkup).toContain('Ava won by 200');
  });

  it('offers throwables to phones only', () => {
    const entries = scores([['Ava', 300], ['Bo', 200]]);
    game.role = 'player';
    expect(renderToStaticMarkup(<ScoresPanel scores={entries} podium role="player" />)).toContain('throw-bar');
    game.role = 'display';
    expect(renderToStaticMarkup(<ScoresPanel scores={entries} podium role="display" />)).not.toContain('throw-bar');
  });

  it('renders no podium or avatars for a practice run', () => {
    const markup = renderToStaticMarkup(
      <ScoresPanel scores={scores([['Ava', 0]])} podium role="display" practice />
    );
    expect(markup).not.toContain('contender');
  });
});

function scores(entries: Array<[string, number]>): ScoreEntry[] {
  return entries.map(([name, score], index) => ({
    playerId: `p${index}`,
    name,
    score
  }));
}
