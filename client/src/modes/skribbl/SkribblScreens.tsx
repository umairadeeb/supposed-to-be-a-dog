import { useCallback, useEffect, useRef, useState } from 'react';
import { Send } from 'lucide';
import { useGame } from '../../app/GameProvider';
import type { DrawingPad } from '../../drawing';
import type { DrawingDoc } from '../../protocol';
import { Button } from '../../components/ui/Button';
import { Deadline } from '../../components/ui/Deadline';
import { DrawingCanvas, DrawingPadHost } from '../../components/ui/DrawingPadHost';
import { GlassPanel } from '../../components/ui/GlassPanel';
import { Shell } from '../../components/ui/Shell';
import { ModeFinal } from '../ModeFinal';

interface FeedEntry {
  name: string;
  text?: string;
  correct?: boolean;
}

interface SkribblView {
  stage: 'choose' | 'draw' | 'summary';
  artistId: string;
  artistName: string;
  turn: number;
  turns: number;
  seq: number;
  words?: string[];
  word?: string;
  mask?: string;
  feed?: FeedEntry[];
  correctCount?: number;
  guesserCount?: number;
  feedback?: 'wrong' | 'close' | 'correct' | null;
  isArtist?: boolean;
  drawing?: DrawingDoc;
  gained?: Array<{ name: string; points: number }>;
}

type Streamed =
  | { kind: 'batch'; seq: number; id: number; color: string; size: number; fill?: boolean; points: Array<[number, number]> }
  | { kind: 'clear'; seq: number }
  | { kind: 'sync'; seq: number; strokes: Array<{ id: number; color: string; size: number; fill?: boolean; points: Array<[number, number]> }> };

function useSkribblView(): SkribblView | null {
  const { snapshot } = useGame();
  const view = snapshot?.modeView as SkribblView | null | undefined;
  return view && typeof view === 'object' && 'stage' in view ? view : null;
}

/** Draws the strokes relayed by the server; asks for a catch-up when it missed some. */
function LiveCanvas({ view }: { view: SkribblView }): React.JSX.Element {
  const { subscribeStream, send } = useGame();
  const [doc, setDoc] = useState<DrawingDoc>({ width: 1024, height: 768, strokes: [] });
  const seqRef = useRef(0);
  const idsRef = useRef<number[]>([]);
  const syncAtRef = useRef(0);

  const requestSync = useCallback(() => {
    const now = Date.now();
    if (now - syncAtRef.current < 1000) return;
    syncAtRef.current = now;
    send({ type: 'modeAction', action: 'sync' });
  }, [send]);

  useEffect(() => {
    seqRef.current = 0;
    idsRef.current = [];
    setDoc({ width: 1024, height: 768, strokes: [] });
    requestSync();
  }, [view.turn, requestSync]);

  useEffect(
    () =>
      subscribeStream((data) => {
        const m = data as Streamed;
        if (!m || typeof m !== 'object') return;
        if (m.kind === 'sync') {
          if (m.seq < seqRef.current) return;
          seqRef.current = m.seq;
          idsRef.current = m.strokes.map((s) => s.id);
          setDoc({
            width: 1024,
            height: 768,
            strokes: m.strokes.map((s) => ({
              color: s.color,
              size: s.size,
              fill: s.fill,
              points: s.points.map(([x, y]) => ({ x, y }))
            }))
          });
        } else if (m.seq <= seqRef.current) {
          return;
        } else if (m.seq !== seqRef.current + 1) {
          requestSync();
        } else if (m.kind === 'clear') {
          seqRef.current = m.seq;
          idsRef.current = [];
          setDoc((d) => ({ ...d, strokes: [] }));
        } else {
          seqRef.current = m.seq;
          const points = m.points.map(([x, y]) => ({ x, y }));
          const sameStroke = idsRef.current[idsRef.current.length - 1] === m.id;
          if (!sameStroke) idsRef.current.push(m.id);
          setDoc((d) => {
            if (sameStroke && d.strokes.length > 0) {
              const last = d.strokes[d.strokes.length - 1];
              return { ...d, strokes: [...d.strokes.slice(0, -1), { ...last, points: [...last.points, ...points] }] };
            }
            return { ...d, strokes: [...d.strokes, { color: m.color, size: m.size, fill: m.fill, points }] };
          });
        }
      }),
    [subscribeStream, requestSync]
  );

  useEffect(() => {
    if (view.seq > seqRef.current) requestSync();
  }, [view.seq, requestSync]);

  return <DrawingCanvas drawing={doc} />;
}

function Feed({ view }: { view: SkribblView }): React.JSX.Element {
  return (
    <ul className="skribbl-feed" aria-live="polite">
      {(view.feed ?? []).slice(-12).map((entry, i) => (
        <li key={i} className={entry.correct ? 'is-correct' : undefined}>
          {entry.correct ? `${entry.name} got it!` : entry.text ? `${entry.name}: ${entry.text}` : `${entry.name} is close…`}
        </li>
      ))}
    </ul>
  );
}

function Summary({ view }: { view: SkribblView }): React.JSX.Element {
  return (
    <GlassPanel>
      <p className="eyebrow">
        Turn {view.turn} of {view.turns}
      </p>
      <h2>It was “{view.word}”</h2>
      <DrawingCanvas drawing={view.drawing} />
      <ul>
        {(view.gained ?? []).map((g, i) => (
          <li key={i}>
            {g.name} +{g.points}
          </li>
        ))}
      </ul>
    </GlassPanel>
  );
}

const WORD_FINDER_LABEL = 'Pick a word to draw';

function ArtistPad({ view }: { view: SkribblView }): React.JSX.Element {
  const { send } = useGame();
  const padRef = useRef<DrawingPad | null>(null);
  const queueRef = useRef<Array<Record<string, unknown>>>([]);
  const sentRef = useRef(0);
  const nextIdRef = useRef(1);
  const onReadyChange = useCallback(() => undefined, []);

  // Batches leave at most about 16 times a second, under the server limit.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = queueRef.current.shift();
      if (next) send({ type: 'modeAction', action: next.action as string, payload: next.payload });
    }, 60);
    return () => window.clearInterval(timer);
  }, [send]);

  const onDrawingChange = useCallback((drawing: DrawingDoc) => {
    const queue = queueRef.current;
    if (drawing.strokes.length < sentRef.current) {
      // Undo or clear: reset the viewers and send everything again.
      queue.push({ action: 'clear' });
      sentRef.current = 0;
    }
    for (const stroke of drawing.strokes.slice(sentRef.current)) {
      const id = nextIdRef.current++;
      for (let i = 0; i < stroke.points.length; i += 64) {
        queue.push({
          action: 'stroke',
          payload: {
            id,
            color: stroke.color,
            size: stroke.size,
            fill: stroke.fill,
            points: stroke.points.slice(i, i + 64).map((p) => [p.x, p.y])
          }
        });
      }
    }
    sentRef.current = drawing.strokes.length;
  }, []);

  return (
    <GlassPanel className="play-panel">
      <div className="turn-header">
        <div className="prompt">{view.word}</div>
        <Deadline />
      </div>
      <p className="muted">
        {view.correctCount} of {view.guesserCount} guessed
      </p>
      <DrawingPadHost padRef={padRef} onReadyChange={onReadyChange} onDrawingChange={onDrawingChange} />
      <Feed view={view} />
    </GlassPanel>
  );
}

function Guesser({ view }: { view: SkribblView }): React.JSX.Element {
  const { send } = useGame();
  const [text, setText] = useState('');
  const correct = view.feedback === 'correct';
  return (
    <GlassPanel className="play-panel">
      <div className="turn-header">
        <div className="prompt" aria-label="Word hint">
          {view.word ?? view.mask}
        </div>
        <Deadline />
      </div>
      <p className="muted">{view.artistName} is drawing</p>
      <div className="skribbl-play">
        <LiveCanvas view={view} />
        {correct ? (
          <p role="status">You got it! Keep quiet about the word.</p>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!text.trim()) return;
              send({ type: 'modeAction', action: 'guess', payload: { text } });
              setText('');
            }}
          >
            <input
              className="text-input"
              value={text}
              maxLength={40}
              placeholder="Your guess"
              aria-label="Your guess"
              onChange={(event) => setText(event.target.value)}
              autoComplete="off"
            />
            <Button type="submit" wide icon={Send} disabled={!text.trim()}>
              Guess
            </Button>
            {view.feedback === 'close' ? <p role="status">So close!</p> : null}
          </form>
        )}
        <Feed view={view} />
      </div>
    </GlassPanel>
  );
}

function Choose({ view, mine }: { view: SkribblView; mine: boolean }): React.JSX.Element {
  const { send } = useGame();
  return (
    <GlassPanel>
      <p className="eyebrow">
        Turn {view.turn} of {view.turns}
      </p>
      {mine && view.words ? (
        <>
          <h2>{WORD_FINDER_LABEL}</h2>
          {view.words.map((word, index) => (
            <Button key={word} wide onClick={() => send({ type: 'modeAction', action: 'chooseWord', payload: { index } })}>
              {word}
            </Button>
          ))}
          <Deadline />
        </>
      ) : (
        <h2>{view.artistName} is choosing a word…</h2>
      )}
    </GlassPanel>
  );
}

export function SkribblPlayer(): React.JSX.Element {
  const { snapshot, clientId } = useGame();
  const view = useSkribblView();
  if (snapshot?.phase === 'finalScores') {
    return (
      <Shell title="Live Draw">
        <ModeFinal title="Game over" />
      </Shell>
    );
  }
  if (!view) {
    return <Shell title="Live Draw"><GlassPanel /></Shell>;
  }
  const mine = view.artistId === clientId;
  return (
    <Shell title="Live Draw">
      {view.stage === 'choose' ? (
        <Choose view={view} mine={mine} />
      ) : view.stage === 'summary' ? (
        <Summary view={view} />
      ) : mine ? (
        <ArtistPad key={view.turn} view={view} />
      ) : (
        <Guesser key={view.turn} view={view} />
      )}
    </Shell>
  );
}

export function SkribblDisplay(): React.JSX.Element {
  const { snapshot } = useGame();
  const view = useSkribblView();
  if (snapshot?.phase === 'finalScores') {
    return (
      <Shell title="Live Draw">
        <ModeFinal title="Game over" />
      </Shell>
    );
  }
  if (!view) {
    return <Shell title="Live Draw"><GlassPanel /></Shell>;
  }
  return (
    <Shell title="Live Draw">
      {view.stage === 'choose' ? (
        <Choose view={view} mine={false} />
      ) : view.stage === 'summary' ? (
        <Summary view={view} />
      ) : (
        <GlassPanel>
          <div className="turn-header">
            <div className="prompt">{view.mask}</div>
            <Deadline />
          </div>
          <p className="muted">{view.artistName} is drawing</p>
          <div className="skribbl-play">
            <LiveCanvas view={view} />
            <Feed view={view} />
          </div>
        </GlassPanel>
      )}
    </Shell>
  );
}
