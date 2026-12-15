import type { RoomSnapshot } from './protocol';

export const HEARTBEAT_FROM_MS = 20_000;

/** From a slow thump at 20 seconds to a racing one at zero. */
export function beatIntervalMs(remainingMs: number): number {
  const share = Math.min(1, Math.max(0, remainingMs / HEARTBEAT_FROM_MS));
  return Math.round(360 + 840 * share);
}

/** Whether this screen should feel the pressure: the TV during drawing and guessing, a phone only while it still has to act. */
export function needsToAct(snapshot: RoomSnapshot, display: boolean, clientId: string): boolean {
  if (snapshot.paused) return false;
  const view = snapshot.modeView as
    | { stage?: string; mine?: boolean; playing?: boolean; isArtist?: boolean; word?: string }
    | null
    | undefined;
  if (snapshot.phase === 'inGame') {
    if (view?.stage === 'step') return display || view.mine === false;
    if (view?.stage === 'draw' || view?.stage === 'choose') {
      if (display) return true;
      return Boolean(view.isArtist) || (view.stage === 'draw' && view.word === undefined);
    }
    return false;
  }
  if (snapshot.phase !== 'drawing' && snapshot.phase !== 'guessing') return false;
  if (display) return true;
  const self = snapshot.players.find((player) => player.id === clientId);
  if (!self || self.spectator) return false;
  if (snapshot.phase === 'drawing') return !snapshot.drawingSubmittedIds.includes(clientId);
  return snapshot.currentArtistId !== clientId && !snapshot.guessSubmittedIds.includes(clientId);
}
