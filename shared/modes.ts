// Game modes a room can run. The server registry (server/src/modes) implements the ones listed here.
export type ModeId = 'drawful' | 'skribbl' | 'chain';

/** One host-editable setting. Rendered generically by the lobby and validated by the server. */
export type ModeSettingDef =
  | { key: string; label: string; type: 'number'; min: number; max: number; step: number; default: number; unit?: string }
  | { key: string; label: string; type: 'select'; options: ReadonlyArray<{ value: string; label: string }>; default: string }
  | { key: string; label: string; type: 'boolean'; default: boolean };

export interface ModeMeta {
  id: ModeId;
  name: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  settings: readonly ModeSettingDef[];
}

export const DEFAULT_MODE_ID: ModeId = 'drawful';

/** Modes the server can run today; add an entry when a mode lands. */
export const MODES: readonly ModeMeta[] = [
  {
    id: 'drawful',
    name: 'Fake It',
    description: 'Draw a prompt, write fake answers, vote for the truth.',
    minPlayers: 3,
    maxPlayers: 20,
    // Drawful keeps its own room settings (rounds, timers, prompt pack).
    settings: []
  }
];

export function isModeId(value: unknown): value is ModeId {
  return typeof value === 'string' && MODES.some((mode) => mode.id === value);
}

export function modeMeta(id: ModeId): ModeMeta {
  const meta = MODES.find((mode) => mode.id === id);
  if (!meta) {
    throw new Error(`unknown mode ${id}`);
  }
  return meta;
}

/** Per-mode settings are flat primitives so every client can render them generically. */
export type ModeSettingValue = number | string | boolean;
export type ModeSettings = Record<string, ModeSettingValue>;

export function defaultModeSettings(id: ModeId): ModeSettings {
  return Object.fromEntries(modeMeta(id).settings.map((def) => [def.key, def.default]));
}

/** Keeps known keys only and clamps or defaults each value; never throws on bad input. */
export function normalizeModeSettings(id: ModeId, raw: unknown): ModeSettings {
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out: ModeSettings = {};
  for (const def of modeMeta(id).settings) {
    const value = input[def.key];
    if (def.type === 'number') {
      const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : def.default;
      out[def.key] = Math.min(def.max, Math.max(def.min, n));
    } else if (def.type === 'boolean') {
      out[def.key] = typeof value === 'boolean' ? value : def.default;
    } else {
      out[def.key] = def.options.some((o) => o.value === value) ? (value as string) : def.default;
    }
  }
  return out;
}
