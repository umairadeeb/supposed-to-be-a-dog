// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { catTargets, createEffect } from './Throwables';

function stage(players: Record<string, string>): void {
  document.body.innerHTML = `<div class="finale-stage">${Object.entries(players)
    .map(([id, extra]) => `<figure class="contender ${extra}" data-player-id="${id}"></figure>`)
    .join('')}</div>`;
  const box = { left: 0, top: 0, width: 100, height: 100 } as DOMRect;
  document.querySelectorAll('*').forEach((node) => { node.getBoundingClientRect = () => box; });
}

afterEach(() => { document.body.innerHTML = ''; });

describe('cat targets', () => {
  it('leaves out the sender and everyone riding a bird', () => {
    stage({ me: '', bo: '', cy: 'is-away', di: '' });
    expect(catTargets('me').map(({ id }) => id)).toEqual(['bo', 'di']);
  });

  it('is empty when the sender is alone or there is no stage', () => {
    stage({ me: '' });
    expect(catTargets('me')).toEqual([]);
    document.body.innerHTML = '';
    expect(catTargets('me')).toEqual([]);
  });

  it('only go into a cat attack', () => {
    stage({ me: '', bo: '' });
    const targets = (item: 'cat' | 'egg') => createEffect(1, { playerId: 'me', name: 'Me', item }, undefined).targets.length;
    expect([targets('cat'), targets('egg')]).toEqual([1, 0]);
  });
});
