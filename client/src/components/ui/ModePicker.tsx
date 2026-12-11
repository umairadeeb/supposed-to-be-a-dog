import { MODES, defaultModeSettings, modeMeta, type ModeId, type ModeSettings } from '../../../../shared/modes';
import type { ClientMessage, RoomSnapshot } from '../../protocol';
import { Field, TextInput, TextSelect } from './Field';
import { GlassPanel } from './GlassPanel';

interface ModePickerProps {
  readonly snapshot: RoomSnapshot;
  readonly send: (message: ClientMessage) => void;
}

/** Host-only: choose the game and tune its settings. Hidden while only one mode exists. */
export function ModePicker({ snapshot, send }: ModePickerProps): React.JSX.Element | null {
  const modeId: ModeId = snapshot.modeId ?? 'drawful';
  if (MODES.length < 2) {
    return null;
  }
  const meta = modeMeta(modeId);
  const saved: ModeSettings = snapshot.modeSettings?.[modeId] ?? defaultModeSettings(modeId);
  const change = (key: string, value: number | string | boolean) =>
    send({ type: 'updateModeSettings', modeId, settings: { ...saved, [key]: value } });

  return (
    <GlassPanel className="settings-panel mode-picker" tone="soft">
      <div className="settings-presets" role="group" aria-label="Game mode">
        {MODES.map((mode) => (
          <button
            key={mode.id}
            type="button"
            className={`settings-preset ${mode.id === modeId ? 'is-selected' : ''}`}
            aria-pressed={mode.id === modeId}
            title={mode.description}
            onClick={() => send({ type: 'setMode', modeId: mode.id })}
          >
            <span className="settings-preset-label">{mode.name}</span>
          </button>
        ))}
      </div>
      <p className="muted panel-subtitle">{meta.description}</p>
      {meta.settings.map((def) => {
        const value = saved[def.key] ?? def.default;
        return (
          <Field key={def.key} label={def.label}>
            {def.type === 'number' ? (
              <TextInput
                type="number"
                inputMode="numeric"
                min={def.min}
                max={def.max}
                step={def.step}
                value={Number(value)}
                onChange={(event) => change(def.key, Number(event.target.value))}
              />
            ) : def.type === 'select' ? (
              <TextSelect value={String(value)} onChange={(event) => change(def.key, event.target.value)}>
                {def.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </TextSelect>
            ) : (
              <input
                type="checkbox"
                checked={Boolean(value)}
                onChange={(event) => change(def.key, event.target.checked)}
              />
            )}
          </Field>
        );
      })}
    </GlassPanel>
  );
}
