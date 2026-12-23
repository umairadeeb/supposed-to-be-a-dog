import { useGame } from '../../app/GameProvider';
import { Button } from './Button';

/** For the TV and the host phone: send someone back to the join screen. They may join again, so there is no "are you sure". */
export function RemovePlayers(): React.JSX.Element | null {
  const { snapshot, clientId, send } = useGame();
  const others = snapshot?.players.filter((player) => player.id !== clientId) ?? [];
  if (!others.length) return null;
  return (
    <details className="remove-players">
      <summary>Remove a player</summary>
      <ul>
        {others.map((player) => (
          <li key={player.id}>
            <span>{player.name}{player.connected ? '' : ' (offline)'}</span>
            <Button variant="secondary" aria-label={`Remove ${player.name}`} onClick={() => send({ type: 'kickPlayer', playerId: player.id })}>
              Remove
            </Button>
          </li>
        ))}
      </ul>
    </details>
  );
}
