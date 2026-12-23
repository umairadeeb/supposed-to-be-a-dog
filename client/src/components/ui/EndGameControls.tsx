import { useState } from 'react';
import { useGame } from '../../app/GameProvider';
import { isSelfHost } from '../../host';
import { Button } from './Button';
import { RemovePlayers } from './RemovePlayers';

/** The TV that opened the room, or the host phone, can stop a game at any point, including while paused. */
export function EndGameControls(): React.JSX.Element | null {
  const { snapshot, clientId, role, attachCode, send } = useGame();
  const [asking, setAsking] = useState(false);
  const controller =
    role === 'display' ? !attachCode : Boolean(snapshot && isSelfHost(snapshot.players, clientId ?? ''));
  if (!snapshot || snapshot.phase === 'lobby') return null;
  const paused = Boolean(snapshot.paused);
  if (!paused && !controller) return null;
  if (!paused && !asking) {
    return (
      <div className="end-game">
        <Button variant="secondary" onClick={() => setAsking(true)}>
          End game
        </Button>
      </div>
    );
  }
  const end = (close: boolean): void => {
    setAsking(false);
    send({ type: 'endGame', close });
  };
  return (
    <div className="end-game is-open" role="dialog" aria-modal="true" aria-label={paused ? 'Game paused' : 'End game'}>
      <p>{paused ? 'Game paused. Waiting for a player to come back.' : 'End the game for everyone?'}</p>
      {controller ? (
        <>
          <Button onClick={() => end(false)}>Back to lobby</Button>
          <Button variant="secondary" onClick={() => end(true)}>
            Main menu (closes room)
          </Button>
          <RemovePlayers />
        </>
      ) : null}
      {paused ? null : (
        <Button variant="secondary" onClick={() => setAsking(false)}>
          Keep playing
        </Button>
      )}
    </div>
  );
}
