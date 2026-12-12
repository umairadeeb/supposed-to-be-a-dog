import { useRef, useState } from 'react';
import { PACK_MAX_BYTES, PACK_MIN_ENTRIES, cleanPack, parsePackText } from '../../../../shared/packs';
import type { ClientMessage, RoomSnapshot } from '../../protocol';
import { readSavedPack, writeSavedPack } from '../../saved-pack';
import { Button } from './Button';
import { Field, TextSelect } from './Field';
import { GlassPanel } from './GlassPanel';

interface PromptPackPanelProps {
  readonly snapshot: RoomSnapshot;
  readonly send: (message: ClientMessage) => void;
}

/** Host-only: pick where prompts come from, paste or import a custom pack, and re-use the saved one. */
export function PromptPackPanel({ snapshot, send }: PromptPackPanelProps): React.JSX.Element {
  const source = snapshot.promptSource ?? { choice: 'none', mix: false, customCount: 0, customDropped: 0, server: [] };
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const saved = readSavedPack();

  const submit = (raw: unknown[]) => {
    const { entries } = cleanPack(raw);
    if (entries.length < PACK_MIN_ENTRIES) {
      setMessage(`Add at least ${PACK_MIN_ENTRIES} different entries (one per line). You have ${entries.length}.`);
      return;
    }
    setMessage('');
    writeSavedPack(entries);
    send({ type: 'setCustomPack', entries });
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > PACK_MAX_BYTES) {
      setMessage('That file is too large. Keep a pack under 32 KB.');
      return;
    }
    setText(await file.text());
  };

  return (
    <GlassPanel className="settings-panel prompt-pack-panel" tone="soft">
      <h3>Prompts</h3>
      <Field label="Prompt pack">
        <TextSelect
          value={source.choice}
          onChange={(event) => send({ type: 'setPromptSource', choice: event.target.value, mix: source.mix })}
        >
          <option value="none">Built-in</option>
          {source.customCount > 0 ? <option value="custom">My pack ({source.customCount})</option> : null}
          {source.server.map((pack) => (
            <option key={pack.id} value={pack.id}>
              {pack.name} ({pack.count})
            </option>
          ))}
        </TextSelect>
      </Field>
      {source.choice !== 'none' ? (
        <label className="join-host-screen">
          <input
            type="checkbox"
            checked={source.mix}
            onChange={(event) => send({ type: 'setPromptSource', choice: source.choice, mix: event.target.checked })}
          />{' '}
          Also use built-in prompts
        </label>
      ) : null}
      {source.customCount > 0 && source.customDropped > 0 ? (
        <p className="muted">
          Kept {source.customCount}, left out {source.customDropped} blank or repeated.
        </p>
      ) : null}
      <Field label="Your own prompts (one per line)">
        <textarea
          className="text-input"
          rows={5}
          value={text}
          placeholder={'Grandma on a scooter\nA very sad pizza'}
          onChange={(event) => setText(event.target.value)}
        />
      </Field>
      <input
        ref={fileRef}
        type="file"
        accept=".txt,.json,text/plain,application/json"
        hidden
        onChange={(event) => void importFile(event.target.files?.[0])}
      />
      <div className="chain-controls">
        <Button variant="ghost" onClick={() => fileRef.current?.click()}>
          Import file
        </Button>
        <Button onClick={() => submit(parsePackText(text))}>Use these prompts</Button>
        {saved.length >= PACK_MIN_ENTRIES ? (
          <Button variant="ghost" onClick={() => submit(saved)}>
            Use saved pack ({saved.length})
          </Button>
        ) : null}
      </div>
      {message ? (
        <p className="error" role="alert">
          {message}
        </p>
      ) : null}
    </GlassPanel>
  );
}
