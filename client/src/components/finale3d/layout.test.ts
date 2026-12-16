import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { standingsFor } from '../finale/Finale';
import { catRuns, layoutStage } from './layout';

const standings = (...scores: number[]) => standingsFor(scores.map((score, i) => ({ playerId: `p${i}`, name: 'Same Name', score })));
const ASPECTS = { 'upright phone': 0.85, 'sideways phone': 1.9, tv: 2.1 };
const CASES: Record<string, number[]> = {
  'one player': [5],
  'two players': [5, 3],
  'three players': [5, 3, 1],
  'four players': [5, 3, 2, 1],
  'eight players': [8, 7, 6, 5, 4, 3, 2, 1],
  'twenty players': Array.from({ length: 20 }, (_, i) => 20 - i),
  'eight tied': Array<number>(8).fill(5),
  'twenty tied': Array<number>(20).fill(5),
  'ties on every step': [9, 9, 9, 9, 8, 8, 8, 8, 8, 7, 7, 7, 7, 7, 7, 1, 1, 1, 1, 1]
};

describe.each(Object.entries(ASPECTS))('stage layout on %s', (_, aspect) => {
  it.each(Object.entries(CASES))('keeps everyone of %s inside the picture', (_, scores) => {
    const { spots, camera } = layoutStage(standings(...scores), aspect);
    expect(new Set(spots.map((spot) => spot.entry.playerId)).size).toBe(scores.length);
    for (const { at, scale, label } of spots) {
      for (const [dx, dy] of [[-0.6, 0], [0.6, 0], [0, 2.6], [0, 0]]) {
        const corner = new THREE.Vector3(at[0] + dx * scale, at[1] + dy * scale, at[2]).project(camera);
        expect(Math.abs(corner.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(corner.y)).toBeLessThanOrEqual(1);
      }
      expect(label.x - label.width / 2).toBeGreaterThan(-1);
      expect(label.x + label.width / 2).toBeLessThan(101);
      expect(label.y).toBeGreaterThan(0);
      expect(label.y).toBeLessThan(97);
    }
    const places = spots.map(({ at }) => at.map((n) => n.toFixed(2)).join());
    expect(new Set(places).size).toBe(scores.length);
  });
});

describe('stage layout', () => {
  it('puts tied players on the same step, the winner in the middle and highest', () => {
    const { spots, ranks } = layoutStage(standings(9, 9, 5, 2, 1), 1.8);
    const at = (id: number) => spots.find((spot) => spot.entry.playerId === `p${id}`)!.at;
    expect(at(0)[1]).toBe(at(1)[1]);
    expect(at(0)[0] + at(1)[0]).toBeGreaterThan(at(2)[0]);
    expect(at(2)[0]).toBeLessThan(at(0)[0]);
    expect(at(3)[0]).toBeGreaterThan(at(1)[0]);
    expect(at(4)[1]).toBe(0);
    expect(ranks.map(({ rank }) => rank)).toEqual([3, 1, 4]);
  });
});

describe('cat runs', () => {
  const layout = layoutStage(standings(5, 3, 1), 1.8);

  it('go only to the targets', () => {
    const runs = catRuns(layout, ['p1', 'p2', 'gone'], 1);
    expect(runs).toHaveLength(6);
    const winner = layout.spots.find((spot) => spot.entry.playerId === 'p0')!;
    expect(runs.every(({ at }) => at[1] !== winner.at[1])).toBe(true);
  });

  it('still cross the stage without targets', () => {
    const runs = catRuns(layout, [], 2);
    expect(runs).toHaveLength(6);
    expect(runs.every(({ at }) => at.every(Number.isFinite) && at[1] === 0)).toBe(true);
  });
});

it('does not let the crowd tower over the winner', () => {
  for (const aspect of Object.values(ASPECTS)) {
    for (const scores of [CASES['eight players'], CASES['twenty players']]) {
      const { spots } = layoutStage(standings(...scores), aspect);
      const feet = spots.filter((spot) => spot.mood === 'stand').map((spot) => spot.at[1]);
      expect(Math.max(...feet)).toBeLessThan(aspect < 1 ? 6 : 4);
    }
  }
});

it('spreads all six cats out when there is one target', () => {
  const runs = catRuns(layoutStage(standings(5, 3), 1.8), ['p1'], 1);
  const xs = runs.map(({ at }) => at[0]).sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i += 1) expect(xs[i] - xs[i - 1]).toBeGreaterThan(0.4);
});
