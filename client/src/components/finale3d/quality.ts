export const LEVELS = [
  { label: 'High', ratio: 1.5, shadows: true, particles: 1 },
  { label: 'Medium', ratio: 1.25, shadows: false, particles: 0.5 },
  { label: 'Low', ratio: 1, shadows: false, particles: 0.25 }
] as const;

const WINDOW_SECONDS = 2;
const MIN_FPS = 30;

/** Watches the frame times and says when the current quality is too much for this device. */
export class FrameGuard {
  private frames = 0;
  private time = 0;
  private slowWindows = 0;
  private skipNext = true;

  /** The next frame carries the time spent hidden or switching, so it must not count. */
  reset(): void {
    this.frames = this.time = this.slowWindows = 0;
    this.skipNext = true;
  }

  /** Returns true once, when two windows in a row were slow. */
  frame(seconds: number): boolean {
    if (this.skipNext) {
      this.skipNext = false;
      return false;
    }
    this.frames += 1;
    this.time += seconds;
    if (this.time < WINDOW_SECONDS) return false;
    this.slowWindows = this.frames / this.time < MIN_FPS ? this.slowWindows + 1 : 0;
    this.frames = this.time = 0;
    if (this.slowWindows < 2) return false;
    this.reset();
    return true;
  }
}
