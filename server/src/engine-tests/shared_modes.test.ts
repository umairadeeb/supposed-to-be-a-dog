import { describe, expect, it } from 'vitest';
import { MODES, defaultModeSettings, isModeId, modeMeta, normalizeModeSettings, type ModeMeta } from '../../../shared/modes';

describe('shared mode metadata', () => {
  it('knows drawful and rejects unknown ids', () => {
    expect(isModeId('drawful')).toBe(true);
    expect(isModeId('nope')).toBe(false);
    expect(modeMeta('drawful').maxPlayers).toBe(20);
  });

  it('normalizes settings: clamps numbers, falls back on bad select values, drops unknown keys', () => {
    const meta: ModeMeta = {
      id: 'skribbl',
      name: 'T',
      description: '',
      minPlayers: 3,
      maxPlayers: 20,
      settings: [
        { key: 'n', label: 'N', type: 'number', min: 2, max: 5, step: 1, default: 3 },
        { key: 's', label: 'S', type: 'select', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], default: 'a' },
        { key: 'b', label: 'B', type: 'boolean', default: false }
      ]
    };
    (MODES as ModeMeta[]).unshift(meta);
    try {
      expect(defaultModeSettings('skribbl')).toEqual({ n: 3, s: 'a', b: false });
      expect(normalizeModeSettings('skribbl', { n: 99, s: 'zzz', b: true, extra: 1 })).toEqual({ n: 5, s: 'a', b: true });
      expect(normalizeModeSettings('skribbl', { n: -4 })).toEqual({ n: 2, s: 'a', b: false });
      expect(normalizeModeSettings('skribbl', 'garbage')).toEqual({ n: 3, s: 'a', b: false });
      expect(normalizeModeSettings('skribbl', { n: NaN }).n).toBe(3);
    } finally {
      (MODES as ModeMeta[]).shift();
    }
  });
});
