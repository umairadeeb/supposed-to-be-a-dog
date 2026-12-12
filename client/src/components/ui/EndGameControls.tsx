import { useState } from 'react';
import { useGame } from '../../app/GameProvider';
import { isSelfHost } from '../../host';
import { Button } from './Button';

/** The TV that opened the room, or the host phone, can stop a game at any point. */
export function EndGameControls(): React.JSX.Element | null {
  const { snapshot, clientId, role, attachCode, send } = useGame();
  const [asking, setAsking] = useState(false);
  const controller =
    role === 'display' ? !attachCode : Boolean(snapshot && isSelfHost(snapshot.players, clientId ?? ''));
  if (!snapshot || snapshot.phase === 'lobby' || !controller) return null;
  if (!asking) {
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
    <div className="end-game is-open" role="dialog" aria-modal="true" aria-label="End game">
      <p className="muted">End the game for everyone?</p>
      <Button onClick={() => end(false)}>Back to lobby</Button>
      <Button variant="secondary" onClick={() => end(true)}>
        Main menu (closes room)
      </Button>
      <Button variant="secondary" onClick={() => setAsking(false)}>
        Keep playing
      </Button>
    </div>
  );
}
