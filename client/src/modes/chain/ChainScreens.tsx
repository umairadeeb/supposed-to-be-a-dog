import { useCallback, useRef, useState } from 'react';
import { Send } from 'lucide';
import { useGame } from '../../app/GameProvider';
import { isSelfHost } from '../../host';
import type { DrawingPad } from '../../drawing';
import type { DrawingDoc } from '../../protocol';
import { Button } from '../../components/ui/Button';
import { Deadline } from '../../components/ui/Deadline';
import { DrawingCanvas, DrawingPadHost } from '../../components/ui/DrawingPadHost';
import { GlassPanel } from '../../components/ui/GlassPanel';
import { Shell } from '../../components/ui/Shell';

type ChainItem =
  | { kind: 'text'; authorName: string; text: string }
  | { kind: 'drawing'; authorName: string; drawing: DrawingDoc }
  | { kind: 'blank' | 'autoText'; authorName: string };

type ChainView =
  | {
      stage: 'step';
      step: number;
      steps: number;
      kind: 'text' | 'drawing';
      submitted: number;
      total: number;
      mine?: boolean;
      playing?: boolean;
      previous?: ChainItem | null;
      textLimit?: number;
      suggestion?: string | null;
    }
  | {
      stage: 'reveal';
      chainIndex: number;
      chains: number;
      ownerName: string;
      items: ChainItem[];
      index: number;
      count: number;
      canControl: boolean;
    };

function useChainView(): ChainView | null {
  const { snapshot } = useGame();
  const view = snapshot?.modeView as ChainView | null | undefined;
  return view && typeof view === 'object' && 'stage' in view ? view : null;
}

function ItemCard({ item }: { item: ChainItem }): React.JSX.Element {
  switch (item.kind) {
    case 'text':
      return (
        <div className="chain-item chain-text">
          <strong>{item.text}</strong>
          <span className="muted"> — {item.authorName}</span>
        </div>
      );
    case 'drawing':
      return (
        <div className="chain-item chain-drawing">
          <DrawingCanvas drawing={item.drawing} />
          <span className="muted">{item.authorName}</span>
        </div>
      );
    case 'blank':
      return <div className="chain-item muted">{item.authorName} did not draw in time.</div>;
    default:
      return <div className="chain-item muted">{item.authorName} did not write in time.</div>;
  }
}

function Reveal({ view, controls }: { view: Extract<ChainView, { stage: 'reveal' }>; controls: boolean }) {
  const { send } = useGame();
  return (
    <GlassPanel className="chain-reveal">
      <p className="eyebrow">
        Chain {view.chainIndex + 1} of {view.chains} — started by {view.ownerName}
      </p>
      <div className="chain-items">
        {view.items.map((item, i) => (
          <ItemCard key={i} item={item} />
        ))}
      </div>
      {controls && view.canControl ? (
        <div className="chain-controls">
          <Button variant="ghost" onClick={() => send({ type: 'modeAction', action: 'revealBack' })}>
            Back
          </Button>
          <Button onClick={() => send({ type: 'startGame' })}>
            {view.index + 1 >= view.count ? 'Finish' : 'Next'}
          </Button>
          <Button variant="ghost" onClick={() => send({ type: 'modeAction', action: 'revealSkip' })}>
            Skip to end
          </Button>
        </div>
      ) : controls ? (
        <p className="muted">The host steps through the reveal.</p>
      ) : null}
    </GlassPanel>
  );
}

function Finished(): React.JSX.Element {
  const { snapshot, clientId, send } = useGame();
  const host = snapshot ? isSelfHost(snapshot.players, clientId ?? '') : false;
  return (
    <GlassPanel>
      <h2>That was the chain.</h2>
      {host ? <Button onClick={() => send({ type: 'startGame' })}>Play again</Button> : <p className="muted">The host can start another game.</p>}
    </GlassPanel>
  );
}

function TextStep({ view }: { view: Extract<ChainView, { stage: 'step' }> }): React.JSX.Element {
  const { send } = useGame();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const limit = view.textLimit ?? 40;
  return (
    <GlassPanel className="play-panel chain-step">
      <div className="turn-header">
        <p className="eyebrow">
          Step {view.step + 1} of {view.steps}
        </p>
        <Deadline />
      </div>
      {view.previous ? (
        <>
          <p>What is this?</p>
          <ItemCard item={view.previous} />
        </>
      ) : (
        <p>Write something for someone else to draw.</p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!text.trim() || sending) return;
          setSending(true);
          send({ type: 'modeAction', action: 'submitText', payload: { text } });
        }}
      >
        <input
          className="text-input"
          value={text}
          maxLength={limit}
          placeholder={view.suggestion ? `Try: ${view.suggestion}` : 'Type here'}
          onChange={(event) => setText(event.target.value)}
          autoFocus
          aria-label="Your text"
        />
        <Button type="submit" wide icon={Send} disabled={sending || !text.trim()}>
          {sending ? 'Sent' : 'Submit'}
        </Button>
      </form>
    </GlassPanel>
  );
}

function DrawStep({ view }: { view: Extract<ChainView, { stage: 'step' }> }): React.JSX.Element {
  const { send, setErrorMessage } = useGame();
  const padRef = useRef<DrawingPad | null>(null);
  const [ready, setReady] = useState(false);
  const [sending, setSending] = useState(false);
  const onReadyChange = useCallback((next: boolean) => setReady(next), []);
  const word = view.previous && view.previous.kind === 'text' ? view.previous.text : null;
  return (
    <GlassPanel className="play-panel chain-step">
      <div className="turn-header">
        <div className="prompt">{word ?? 'Draw anything you like.'}</div>
        <Deadline />
      </div>
      <DrawingPadHost padRef={padRef} onReadyChange={onReadyChange} locked={sending}>
        {ready ? (
          <div className="submit-dock is-ready">
            <Button
              wide
              icon={Send}
              disabled={sending}
              onClick={() => {
                const pad = padRef.current;
                if (!pad?.hasInk()) {
                  setErrorMessage('Draw at least one stroke before submitting.');
                  return;
                }
                setSending(true);
                pad.setLocked(true);
                send({ type: 'modeAction', action: 'submitDrawing', payload: { drawing: pad.getDrawing() } });
              }}
            >
              {sending ? 'Sent' : 'Submit Drawing'}
            </Button>
          </div>
        ) : null}
      </DrawingPadHost>
    </GlassPanel>
  );
}

export function ChainPlayer(): React.JSX.Element {
  const { snapshot } = useGame();
  const view = useChainView();
  if (snapshot?.phase === 'finalScores') {
    return (
      <Shell title="Draw Chain">
        <Finished />
      </Shell>
    );
  }
  if (!view) {
    return <Shell title="Draw Chain"><GlassPanel /></Shell>;
  }
  if (view.stage === 'reveal') {
    return (
      <Shell title="Draw Chain">
        <Reveal view={view} controls />
      </Shell>
    );
  }
  if (view.mine) {
    return (
      <Shell title="Draw Chain">
        <GlassPanel>
          <p role="status">
            Sent. Waiting for {view.total - view.submitted} more…
          </p>
        </GlassPanel>
      </Shell>
    );
  }
  // key resets local state (text, pad) on every step
  return (
    <Shell title="Draw Chain">
      {view.kind === 'drawing' ? <DrawStep key={view.step} view={view} /> : <TextStep key={view.step} view={view} />}
    </Shell>
  );
}

export function ChainDisplay(): React.JSX.Element {
  const { snapshot } = useGame();
  const view = useChainView();
  if (snapshot?.phase === 'finalScores') {
    return (
      <Shell title="Draw Chain">
        <Finished />
      </Shell>
    );
  }
  if (!view) {
    return <Shell title="Draw Chain"><GlassPanel /></Shell>;
  }
  if (view.stage === 'reveal') {
    return (
      <Shell title="Draw Chain">
        <Reveal view={view} controls={false} />
      </Shell>
    );
  }
  return (
    <Shell title="Draw Chain">
      <GlassPanel>
        <p className="eyebrow">
          Step {view.step + 1} of {view.steps}
        </p>
        <h2>{view.kind === 'drawing' ? 'Draw!' : 'Write!'}</h2>
        <Deadline />
        <p>
          {view.submitted} of {view.total} done
        </p>
      </GlassPanel>
    </Shell>
  );
}
