import type { GamePhase } from './protocol';
import { musicSceneForPhase, PartyMusic } from './music';

type CueName = 'join' | 'phase' | 'submit' | 'results' | 'correct' | 'fooled' | 'podium' | 'tick';
export type SoundScope = 'display' | 'controller';
export type SoundMode = 'off' | 'effects' | 'full';

/** Recorded effects (all CC0, see assets/sfx/CREDITS.md), keyed by file name. */
const SAMPLE_URLS: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('./assets/sfx/*.mp3', { eager: true, query: '?url', import: 'default' }))
    .map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -4), url])
);

interface CueStep {
  frequency: number;
  offset: number;
  duration: number;
  gain: number;
  type: OscillatorType;
}

const CUE_PATTERNS: Record<CueName, CueStep[]> = {
  join: [
    { frequency: 523, offset: 0, duration: 0.13, gain: 0.045, type: 'sine' },
    { frequency: 659, offset: 0.07, duration: 0.16, gain: 0.05, type: 'triangle' },
    { frequency: 784, offset: 0.15, duration: 0.18, gain: 0.04, type: 'sine' }
  ],
  phase: [
    { frequency: 392, offset: 0, duration: 0.15, gain: 0.04, type: 'triangle' },
    { frequency: 784, offset: 0.08, duration: 0.18, gain: 0.05, type: 'triangle' }
  ],
  submit: [
    { frequency: 659, offset: 0, duration: 0.1, gain: 0.04, type: 'sine' },
    { frequency: 880, offset: 0.05, duration: 0.14, gain: 0.045, type: 'sine' }
  ],
  results: [
    { frequency: 587, offset: 0, duration: 0.16, gain: 0.045, type: 'triangle' },
    { frequency: 740, offset: 0.08, duration: 0.18, gain: 0.05, type: 'triangle' },
    { frequency: 988, offset: 0.18, duration: 0.28, gain: 0.045, type: 'sine' }
  ],
  correct: [
    { frequency: 523, offset: 0, duration: 0.12, gain: 0.05, type: 'triangle' },
    { frequency: 659, offset: 0.08, duration: 0.14, gain: 0.055, type: 'sine' },
    { frequency: 784, offset: 0.16, duration: 0.22, gain: 0.05, type: 'triangle' }
  ],
  fooled: [
    { frequency: 392, offset: 0, duration: 0.12, gain: 0.045, type: 'sawtooth' },
    { frequency: 311, offset: 0.1, duration: 0.18, gain: 0.04, type: 'triangle' },
    { frequency: 466, offset: 0.22, duration: 0.16, gain: 0.045, type: 'sine' }
  ],
  podium: [
    { frequency: 523, offset: 0, duration: 0.14, gain: 0.05, type: 'triangle' },
    { frequency: 659, offset: 0.1, duration: 0.16, gain: 0.05, type: 'sine' },
    { frequency: 784, offset: 0.2, duration: 0.18, gain: 0.055, type: 'triangle' },
    { frequency: 1046, offset: 0.34, duration: 0.28, gain: 0.05, type: 'sine' }
  ],
  tick: [{ frequency: 880, offset: 0, duration: 0.06, gain: 0.035, type: 'square' }]
};

let audioContext: AudioContext | null = null;
let mode = readSoundPreference();
let scope: SoundScope = 'display';
let music: PartyMusic | null = null;
let phase: GamePhase | null = null;
let musicHost = false;
let unlocked = false;
const activeCues = new Map<OscillatorNode, GainNode>();
const playedKeys = new Set<string>();

function readSoundPreference(): SoundMode {
  try {
    const stored = localStorage.getItem('supposed-dog-audio');
    if (stored === 'off' || stored === 'effects' || stored === 'full') return stored;
    // Sound is on by default; only someone who switched it off stays silent.
    const legacy = localStorage.getItem('supposed-dog-sound');
    return legacy === 'off' ? 'off' : legacy === 'on' ? 'effects' : 'full';
  } catch {
    return 'full';
  }
}

function persistSoundPreference(value: SoundMode): void {
  try {
    localStorage.setItem('supposed-dog-audio', value);
    localStorage.setItem('supposed-dog-sound', value === 'off' ? 'off' : 'on');
  } catch {
    // Sound remains available for this session when storage is unavailable.
  }
}

export function soundEnabled(): boolean {
  return mode !== 'off';
}

export function soundMode(): SoundMode { return mode; }

function syncMusic(): void {
  music?.setScene(mode === 'full' && (scope === 'display' || musicHost) && unlocked &&
    audioContext?.state === 'running' && !document.hidden ? musicSceneForPhase(phase) : null);
}

/** Call from a gesture. Blocked or missing audio is an optional enhancement failure. */
export function unlockSound(): void {
  if (!soundEnabled() || typeof AudioContext === 'undefined') return;
  if (unlocked && audioContext?.state === 'running') return;
  try {
    if (!audioContext || audioContext.state === 'closed') {
      audioContext = new AudioContext();
      music = new PartyMusic(audioContext);
    }
    unlocked = true;
    void audioContext.resume().then(syncMusic).catch(() => { unlocked = false; music?.stop(); });
  } catch {
    unlocked = false;
  }
}

export function setSoundMode(next: SoundMode): void {
  mode = next;
  persistSoundPreference(mode);
  if (mode === 'off') {
    stopSound();
  } else {
    unlockSound();
    syncMusic();
  }
}

export function setSoundEnabled(nextEnabled: boolean): void {
  setSoundMode(nextEnabled ? 'effects' : 'off');
}

export function setSoundScope(nextScope: SoundScope): void {
  scope = nextScope;
  syncMusic();
}

/** In a room without a shared screen the host phone plays the background music. */
export function setMusicHost(next: boolean): void {
  musicHost = next;
  syncMusic();
}

export function setSoundPhase(next: GamePhase | null): void {
  phase = next;
  syncMusic();
}

export function stopSound(): void {
  music?.stop();
  for (const [oscillator, envelope] of activeCues) {
    oscillator.onended = null;
    try { oscillator.stop(); } catch { /* A browser may reject a note before it starts. */ }
    oscillator.disconnect();
    envelope.disconnect();
  }
  activeCues.clear();
  stopSamples.forEach((stop) => stop());
}

export function playCue(name: CueName, key?: string): void {
  if (!soundEnabled() || !unlocked || phase === null || document.hidden ||
    (scope === 'controller' && name !== 'phase' && name !== 'submit') ||
    (key && playedKeys.has(key))) {
    return;
  }
  const context = audioContext;
  if (!context || context.state !== 'running') return;
  if (key) {
    playedKeys.add(key);
    if (playedKeys.size > 64) playedKeys.delete(playedKeys.values().next().value!);
  }
  music?.duck();
  const start = context.currentTime;
  try {
    CUE_PATTERNS[name].forEach((step) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const noteStart = start + step.offset;
      oscillator.type = step.type;
      oscillator.frequency.value = step.frequency;
      gain.gain.setValueAtTime(0, noteStart);
      gain.gain.linearRampToValueAtTime(step.gain, noteStart + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, noteStart + step.duration);
      oscillator.connect(gain).connect(context.destination);
      activeCues.set(oscillator, gain);
      oscillator.onended = () => {
        activeCues.delete(oscillator);
        oscillator.disconnect();
        gain.disconnect();
      };
      oscillator.start(noteStart);
      oscillator.stop(noteStart + step.duration + 0.02);
    });
  } catch {
    stopSound();
  }
}

// ---- Final results: crowd recording and synthesized effects ----

function liveContext(): AudioContext | null {
  return soundEnabled() && unlocked && !document.hidden && audioContext?.state === 'running' ? audioContext : null;
}

function envelope(context: AudioContext, start: number, duration: number, peak: number): GainNode {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(peak, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  gain.connect(context.destination);
  return gain;
}

function tone(context: AudioContext, start: number, duration: number, from: number, to: number, peak: number, type: OscillatorType): void {
  const oscillator = context.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
  oscillator.connect(envelope(context, start, duration, peak));
  oscillator.start(start);
  oscillator.stop(start + duration + 0.05);
}

function noise(context: AudioContext, start: number, duration: number, cutoff: number, peak: number): void {
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  source.connect(filter).connect(envelope(context, start, duration, peak));
  source.start(start);
}

const sampleBuffers = new Map<string, Promise<AudioBuffer>>();
const stopSamples = new Set<() => void>();
let lastFartAt = -1;

/** Plays a recorded effect. Returns a stop function, or null when this screen is silent. */
export function playSample(name: string, delaySeconds = 0): (() => void) | null {
  const context = liveContext();
  const url = SAMPLE_URLS[name];
  if (!context || !url) return null;
  const at = context.currentTime + delaySeconds;
  // Five birds drop at once; one fart at a time is funnier than a wall of them.
  if (name === 'fart') {
    if (lastFartAt >= 0 && Math.abs(at - lastFartAt) < 0.45) return null;
    lastFartAt = at;
  }
  let stopped = false;
  let source: AudioBufferSourceNode | null = null;
  const stop = () => {
    stopped = true;
    stopSamples.delete(stop);
    try { source?.stop(); } catch { /* never started */ }
  };
  stopSamples.add(stop);
  music?.duck();
  let buffer = sampleBuffers.get(name);
  if (!buffer) {
    buffer = fetch(url).then((response) => response.arrayBuffer()).then((bytes) => context.decodeAudioData(bytes));
    sampleBuffers.set(name, buffer);
  }
  void buffer.then((audio) => {
    if (stopped) return;
    source = context.createBufferSource();
    source.buffer = audio;
    source.connect(context.destination);
    source.onended = () => stopSamples.delete(stop);
    source.start(Math.max(context.currentTime, at));
  }).catch(() => { sampleBuffers.delete(name); stopSamples.delete(stop); });
  return stop;
}

export type ThrowSound = 'firework' | 'tomato' | 'egg' | 'confetti' | 'bird' | 'cat';

/** Sample and the moment the thing lands. */
const THROW_SAMPLES: Record<ThrowSound, [string, number]> = {
  firework: ['firework', 0.45],
  tomato: ['splat', 0.55],
  egg: ['egg', 0.55],
  confetti: ['popper', 0],
  bird: ['whistle', 0],
  cat: ['hiss', 0]
};

export function playThrowSound(item: ThrowSound): void {
  const [name, delay] = THROW_SAMPLES[item];
  playSample(name, delay);
}

/** Two soft thumps, pitched high enough for a phone speaker to reproduce. */
export function playHeartbeat(): void {
  const context = liveContext();
  if (!context) return;
  const t = context.currentTime;
  try {
    tone(context, t, 0.16, 130, 60, 0.32, 'triangle');
    tone(context, t + 0.18, 0.14, 110, 55, 0.22, 'triangle');
  } catch {
    // Effects are decoration.
  }
}

let crowdBuffer: Promise<AudioBuffer> | null = null;

/** Drum roll, brass fanfare and a cheering crowd. Returns a stop function. */
export function playFinaleSound(crowdUrl: string): (() => void) | null {
  const context = liveContext();
  if (!context) return null;
  let stopped = false;
  let crowd: AudioBufferSourceNode | null = null;
  music?.duck();
  playSample('applause', 3.5);
  const t = context.currentTime;
  try {
    for (let i = 0; i < 24; i += 1) noise(context, t + i * 0.045, 0.06, 500, 0.05 + i * 0.008);
    noise(context, t + 1.1, 1.2, 5000, 0.25);
    [[392, 0], [523, 0.16], [659, 0.32], [784, 0.48], [659, 0.75], [784, 0.9]].forEach(([frequency, offset]) => {
      tone(context, t + 1.1 + offset, offset > 0.8 ? 1.3 : 0.25, frequency, frequency, 0.09, 'sawtooth');
      tone(context, t + 1.1 + offset, offset > 0.8 ? 1.3 : 0.25, frequency / 2, frequency / 2, 0.08, 'triangle');
    });
    crowdBuffer ??= fetch(crowdUrl).then((response) => response.arrayBuffer()).then((bytes) => context.decodeAudioData(bytes));
    void crowdBuffer.then((buffer) => {
      if (stopped) return;
      crowd = context.createBufferSource();
      crowd.buffer = buffer;
      crowd.connect(context.destination);
      crowd.start(context.currentTime + 0.9);
    }).catch(() => { crowdBuffer = null; });
  } catch {
    // Same as above.
  }
  return () => {
    stopped = true;
    try { crowd?.stop(); } catch { /* never started */ }
  };
}
