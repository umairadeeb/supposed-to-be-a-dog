/**
 * Steps a mode through its reveal items, one at a time. The host steps, goes back or skips;
 * with a step time set, the cursor also advances by itself so a reveal never stalls on a
 * host who walked away.
 */
export class RevealCursor {
  index = 0;
  private deadlineMs: number | null = null;

  constructor(
    readonly count: number,
    private readonly stepMs: number | null = null,
  ) {}

  get done(): boolean {
    return this.index >= this.count;
  }

  get deadline(): number | null {
    return this.done ? null : this.deadlineMs;
  }

  start(nowMs: number): void {
    this.index = 0;
    this.arm(nowMs);
  }

  next(nowMs: number): void {
    if (this.done) return;
    this.index += 1;
    this.arm(nowMs);
  }

  back(nowMs: number): void {
    if (this.index === 0) return;
    this.index -= 1;
    this.arm(nowMs);
  }

  skip(): void {
    this.index = this.count;
    this.deadlineMs = null;
  }

  shift(ms: number): void {
    if (this.deadlineMs !== null) this.deadlineMs += ms;
  }

  /** True when the timer moved the cursor. */
  tick(nowMs: number): boolean {
    if (this.done || this.deadlineMs === null || nowMs < this.deadlineMs) return false;
    this.next(nowMs);
    return true;
  }

  private arm(nowMs: number): void {
    this.deadlineMs = this.stepMs === null || this.done ? null : nowMs + this.stepMs;
  }
}
