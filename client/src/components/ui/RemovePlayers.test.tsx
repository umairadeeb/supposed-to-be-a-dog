// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { RemovePlayers } from './RemovePlayers';

const send = vi.fn(() => true);
const players = [
  { id: 'me', name: 'Ada', score: 0, connected: true, spectator: false, isHost: true },
  { id: 'b', name: 'Bo', score: 0, connected: false, spectator: false, isHost: false }
];
vi.mock('../../app/GameProvider', () => ({ useGame: () => ({ snapshot: { players }, clientId: 'me', send }) }));

describe('RemovePlayers', () => {
  it('lists everyone but yourself and sends the removal', () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const box = document.createElement('div');
    act(() => createRoot(box).render(<RemovePlayers />));
    expect(box.textContent).toContain('Bo (offline)');
    expect(box.textContent).not.toContain('Ada');
    act(() => box.querySelector<HTMLButtonElement>('button[aria-label="Remove Bo"]')!.click());
    expect(send).toHaveBeenCalledWith({ type: 'kickPlayer', playerId: 'b' });
  });
});
