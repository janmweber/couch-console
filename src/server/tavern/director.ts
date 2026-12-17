import type { Beat, BeatKind } from "../../shared/tavern/types.ts";

export type Step = { kind: BeatKind; ms: number; seat?: number; run?: () => void };

// Zeitleiste am Server: Beats (Dramaturgie) und Eingabefristen teilen sich einen Timer.
// Ohne Fernseher pausiert alles und läuft mit der Restzeit weiter.
export class Director {
  paused = false;
  private timer?: NodeJS.Timeout;
  private due = 0;
  private left = 0;
  private next?: () => void;
  private pausedAt = 0;
  private beat?: Omit<Beat, "elapsed">;
  private beatStart = 0;
  private n = 0;
  private clock?: { total: number; due: number };
  private readonly notify: () => void;

  constructor(notify: () => void) {
    this.notify = notify;
  }

  private now() {
    return this.paused ? this.pausedAt : Date.now();
  }

  private at(ms: number, run: () => void) {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.next = run;
    this.due = Date.now() + ms;
    if (this.paused) this.left = ms;
    else this.timer = setTimeout(() => this.fire(), ms).unref();
  }

  private fire() {
    const run = this.next;
    this.next = undefined;
    this.timer = undefined;
    run?.();
  }

  // Spielt Schritte nacheinander ab. `run` ändert den Zustand zu Beginn des Beats.
  play(steps: Step[], done: () => void) {
    this.clock = undefined;
    let i = 0;
    const step = () => {
      if (i >= steps.length) return done();
      const s = steps[i++];
      s.run?.();
      this.beat = { n: ++this.n, kind: s.kind, seat: s.seat, ms: s.ms };
      this.beatStart = this.now();
      this.notify();
      this.at(s.ms, step);
    };
    step();
  }

  // Eingabefrist. Ablauf ruft `expire` wie eine Aktion auf.
  deadline(ms: number, expire: () => void) {
    this.clock = { total: ms, due: this.now() + ms };
    this.at(ms, () => {
      this.clock = undefined;
      expire();
    });
  }

  get waiting() {
    return !!this.clock;
  }

  cancel() {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.next = undefined;
    this.clock = undefined;
  }

  pause() {
    if (this.paused) return;
    this.pausedAt = Date.now();
    this.paused = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
      this.left = Math.max(0, this.due - this.pausedAt);
    }
  }

  resume() {
    if (!this.paused) return;
    const now = Date.now();
    const shift = now - this.pausedAt;
    this.paused = false;
    this.beatStart += shift;
    if (this.clock) this.clock.due += shift;
    if (this.next) {
      this.due = now + this.left;
      this.timer = setTimeout(() => this.fire(), this.left).unref();
    }
  }

  beatView(): Beat | undefined {
    if (!this.beat) return;
    return {
      ...this.beat,
      elapsed: Math.min(this.beat.ms, Math.max(0, this.now() - this.beatStart)),
    };
  }

  clockView() {
    if (!this.clock) return;
    return {
      left: Math.max(0, this.clock.due - this.now()),
      total: this.clock.total,
    };
  }
}
