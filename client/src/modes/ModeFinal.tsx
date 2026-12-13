import { useGame } from '../app/GameProvider';
import { isSelfHost } from '../host';
import { Button } from '../components/ui/Button';
import { ScoresPanel } from '../components/ui/ScoresPanel';

/** End screen for Live Draw and Draw Chain: the shared finale plus play again. */
export function ModeFinal({ title }: { title: string }): React.JSX.Element {
  const { snapshot, clientId, send, role, startOver } = useGame();
  const host = snapshot ? isSelfHost(snapshot.players, clientId ?? '') : false;
  const present = (snapshot?.players ?? []).filter((p) => p.connected && !p.spectator).length;
  const minPlayers = snapshot?.minPlayers ?? 2;
  const actions = (
    <>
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
    </>
  );
  return (
    <>
      <h2 className="visually-hidden">{title}</h2>
      <ScoresPanel scores={snapshot?.finalScores ?? []} podium role={role} actions={actions} />
    </>
  );
}
