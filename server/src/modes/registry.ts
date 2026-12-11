import type { ModeId } from '../../../shared/protocol';
import type { ModeDefinition } from './types';

// Drawful is built into Room; every other mode registers here.
const definitions = new Map<ModeId, ModeDefinition>();

export function registerMode(definition: ModeDefinition): void {
  definitions.set(definition.id, definition);
}

export function unregisterMode(id: ModeId): void {
  definitions.delete(id);
}

export function getModeDefinition(id: ModeId): ModeDefinition | undefined {
  return definitions.get(id);
}

export function modeAvailable(id: ModeId): boolean {
  return id === 'drawful' || definitions.has(id);
}
