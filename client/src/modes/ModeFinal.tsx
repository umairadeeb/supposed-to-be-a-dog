import { useGame } from '../app/GameProvider';
import { isSelfHost } from '../host';
import { Button } from '../components/ui/Button';
import { GlassPanel } from '../components/ui/GlassPanel';

/** End screen for modes without their own: final scores (when the mode scores) and play again. */
export function ModeFinal({ title }: { title: string }): React.JSX.Element {
  const { snapshot, clientId, send, role, startOver } = useGame();
  const players = [...(snapshot?.players ?? [])].filter((p) => !p.spectator).sort((a, b) => b.score - a.score);
  const scored = players.some((p) => p.score > 0);
  const host = snapshot ? isSelfHost(snapshot.players, clientId ?? '') : false;
  const present = (snapshot?.players ?? []).filter((p) => p.connected && !p.spectator).length;
  const minPlayers = snapshot?.minPlayers ?? 2;
  return (
    <GlassPanel>
      <h2>{title}</h2>
      {scored ? (
        <ol className="mode-final-scores">
          {players.map((p) => (
            <li key={p.id}>
              {p.name} — {p.score}
            </li>
          ))}
        </ol>
      ) : null}
      {role === 'display' && present === 0 ? (
        <p className="muted">Everyone left.</p>
      ) : host && present >= minPlayers ? (
        <Button onClick={() => send({ type: 'startGame' })}>Play again</Button>
      ) : host ? (
        <p className="muted">Waiting for another player to play again.</p>
      ) : (
        <p className="muted">The host can start another game.</p>
      )}
      <Button variant="secondary" onClick={startOver}>
        {role === 'display' ? 'New room' : 'Leave room'}
      </Button>
    </GlassPanel>
  );
}
