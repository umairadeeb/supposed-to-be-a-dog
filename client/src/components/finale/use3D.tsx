import { Component, useCallback, useEffect, useState, type ReactNode } from 'react';
import { LEVELS } from '../finale3d/quality';

const FORCE_KEY = 'supposed-dog-stage';

/** Remembered until the page reloads: a device that was too slow once starts lower in the next game. */
let slowLevel = 0;

/** '2d' or '3d' picks the stage by hand (tests, support); '3d' also ignores slow frames. */
function forced(): string | null {
  try {
    return sessionStorage.getItem(FORCE_KEY);
  } catch {
    return null;
  }
}

function hasWebGl2(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}

interface Stage3DState {
  /** The 3D stage should be loaded and mounted. */
  wanted: boolean;
  /** It has drawn its first frame, so the flat stage can go. */
  ready: boolean;
  level: number;
  onReady: () => void;
  onFail: () => void;
  onSlow: () => void;
}

/** Decides between the 3D stage and the flat one. The flat one shows until 3D has drawn, and again after any failure. */
export function use3D(sharedScreen: boolean): Stage3DState {
  const [wanted, setWanted] = useState(false);
  const [ready, setReady] = useState(false);
  const [level, setLevel] = useState(() => Math.max(slowLevel, sharedScreen ? 0 : 1));

  useEffect(() => setWanted(slowLevel < LEVELS.length && forced() !== '2d' && hasWebGl2()), []);
  const onReady = useCallback(() => setReady(true), []);
  const onFail = useCallback(() => {
    setWanted(false);
    setReady(false);
  }, []);
  const onSlow = useCallback(() => {
    if (forced() === '3d') return;
    slowLevel = level + 1;
    if (slowLevel < LEVELS.length) setLevel(slowLevel);
    else onFail();
  }, [level, onFail]);
  return { wanted: wanted && level < LEVELS.length, ready: wanted && ready, level, onReady, onFail, onSlow };
}

/** A 3D stage that cannot load or crashes disappears, and `onFail` brings the flat one back. */
export class StageBoundary extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  componentDidCatch(error: unknown): void {
    console.warn('3D stage unavailable, showing the flat one', error);
    this.props.onFail();
  }
  render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}
