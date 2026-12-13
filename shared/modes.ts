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
    minPlayers: 2,
    maxPlayers: 20,
    // Drawful keeps its own room settings (rounds, timers, prompt pack).
    settings: []
  },
  {
    id: 'skribbl',
    name: 'Live Draw',
    description: 'One player draws live, everyone else races to guess the word.',
    minPlayers: 2,
    maxPlayers: 20,
    settings: [
      {
        key: 'difficulty',
        label: 'Words',
        type: 'select',
        options: [
          { value: 'easy', label: 'Easy (for kids)' },
          { value: 'medium', label: 'Medium' },
          { value: 'hard', label: 'Hard' },
          { value: 'mixed', label: 'Mixed' }
        ],
        default: 'easy'
      },
      { key: 'rounds', label: 'Rounds', type: 'number', min: 1, max: 5, step: 1, default: 2 },
      { key: 'drawSeconds', label: 'Drawing time', type: 'number', min: 30, max: 180, step: 10, default: 80, unit: 's' },
      { key: 'hints', label: 'Letter hints', type: 'boolean', default: true }
    ]
  },
  {
    id: 'chain',
    name: 'Draw Chain',
    description: 'Write, draw and guess in a chain. Watch how it drifts.',
    minPlayers: 2,
    maxPlayers: 20,
    settings: [
      {
        key: 'preset',
        label: 'Style',
        type: 'select',
        options: [
          { value: 'drawAndGuess', label: 'Draw and guess (short words)' },
          { value: 'whispers', label: 'Whispers (long sentences)' }
        ],
        default: 'drawAndGuess'
      },
      {
        key: 'difficulty',
        label: 'Suggested words (Draw and guess)',
        type: 'select',
        options: [
          { value: 'phrases', label: 'Party phrases' },
          { value: 'easy', label: 'Easy words (for kids)' },
          { value: 'medium', label: 'Medium words' },
          { value: 'hard', label: 'Hard words' },
          { value: 'mixed', label: 'Mixed words' }
        ],
        default: 'phrases'
      },
      { key: 'steps', label: 'Steps per chain', type: 'number', min: 3, max: 20, step: 1, default: 8 },
      { key: 'drawSeconds', label: 'Drawing time', type: 'number', min: 30, max: 180, step: 10, default: 75, unit: 's' },
      { key: 'writeSeconds', label: 'Writing time', type: 'number', min: 15, max: 120, step: 5, default: 40, unit: 's' },
      { key: 'revealSeconds', label: 'Reveal step (0 = host steps)', type: 'number', min: 0, max: 60, step: 1, default: 12, unit: 's' },
      { key: 'voteSeconds', label: 'Favourite vote (0 = no vote)', type: 'number', min: 0, max: 90, step: 5, default: 30, unit: 's' }
    ]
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
