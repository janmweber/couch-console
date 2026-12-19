import { randomUUID } from "node:crypto";
import { key, spawn, goal, stepMs, tile, world, type PlatformerView } from "../shared/platformer.ts";
import { createRunner, input, resetInput, step } from "./platformerPhysics.ts";

export class Platformer {
  readonly id = randomUUID();
  readonly seat: number;
  phase: PlatformerView["phase"] = "brief";
  private notify: () => void;
  private online: (seat: number) => boolean;
  private runner = createRunner();
  private safe = { x: this.runner.x, y: this.runner.y };
  private attemptId = randomUUID();
  private lives = 5;
  private attempt = 1;
  private tick = 0;
  private elapsed = 0;
  private countdown = 300 * 60;
  private score = 0;
  private reserve = true;
  private drop?: PlatformerView["drop"];
  private bump?: PlatformerView["bump"];
  private remaining = 0;
  private timer?: ReturnType<typeof setInterval>;
  private last = 0;
  private sent = 0;
  droppedSteps = 0;

  constructor(seat: number, notify: () => void, online: (seat: number) => boolean) {
    this.seat = seat;
    this.notify = notify;
    this.online = online;
  }

  get paused() {
    return !this.online(0) || !this.online(this.seat);
  }

  view(seat: number): PlatformerView {
    const { x, y, vx, grounded, jumps } = this.runner;
    return {
      id: this.id, seat: this.seat, level: world.id, phase: this.phase,
      paused: this.paused, attemptId: this.attemptId, attempt: this.attempt,
      reserve: this.reserve, drop: this.drop && { ...this.drop }, bump: this.bump,
      seconds: Math.ceil(this.countdown / 60), score: this.score,
      lives: this.lives, tick: this.tick, time: this.elapsed / 60, jumps,
      runner: seat === 0 || seat === this.seat ? { x, y, vx, grounded } : undefined,
    };
  }

  begin() {
    if (this.phase !== "brief" || this.paused) return;
    this.phase = "running";
    this.connectionChanged(this.seat);
    this.notify();
  }

  connectionChanged(seat: number) {
    if (seat !== 0 && seat !== this.seat) return;
    resetInput(this.runner);
    if (seat === this.seat && !this.online(seat) && this.phase === "running") {
      // Beim Wiederbeitritt darf kein Sprung über einem Abgrund fortlaufen.
      Object.assign(this.runner, this.safe, {
        grounded: true, vx: 0, vy: 0, leftAt: -Infinity,
      });
    }
    this.stop();
    if (this.paused || this.phase === "brief" || this.phase === "finished") return;
    this.last = this.sent = performance.now();
    this.timer = setInterval(() => this.advance(), 8);
    this.timer.unref();
  }

  // Vorzeitiges Ende durch den Host: Takt anhalten.
  dispose() {
    this.stop();
  }

  private stop() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  private advance() {
    const now = performance.now();
    const due = Math.floor((now - this.last) / stepMs);
    if (!due) return;
    const count = Math.min(5, due);
    this.droppedSteps += due - count;
    this.last += due * stepMs;
    for (let i = 0; i < count; i++) {
      const before = this.phase;
      this.tick++;
      this.simulate();
      if (before !== this.phase) {
        this.sent = now;
        this.notify();
        return;
      }
    }
    if (now - this.sent >= 40) {
      this.sent += Math.floor((now - this.sent) / 40) * 40;
      this.notify();
    }
  }

  input(seat: number, id: string, attempt: string, mask: number) {
    if (seat !== this.seat || id !== this.id || attempt !== this.attemptId ||
        this.phase !== "running" || this.paused ||
        !Number.isInteger(mask) || mask < 0 || mask > 63) return;
    const offset = Math.min(stepMs * 5, performance.now() - this.last);
    if ((mask & (key.up | key.down)) === key.up && !(this.runner.mask & key.up))
      this.release();
    input(this.runner, mask, this.tick * stepMs + offset);
  }

  private release() {
    if (!this.reserve) return;
    this.reserve = false;
    this.drop = { x: this.runner.x, y: 38 };
  }

  private simulate() {
    if (this.phase !== "running") {
      if (--this.remaining > 0) return;
      if (this.phase === "clear") {
        this.phase = "finished";
        this.stop();
      } else {
        this.runner = createRunner();
        this.safe = { x: this.runner.x, y: this.runner.y };
        this.countdown = 300 * 60;
        this.bump = undefined;
        this.drop = undefined;
        this.release();
        this.attempt++;
        this.attemptId = randomUUID();
        this.phase = "running";
      }
      return;
    }
    this.elapsed++;
    const b = this.runner;
    const hit = step(b, this.tick * stepMs);
    if (hit !== undefined) this.bump = { x: hit, tick: this.tick };
    if (this.drop) {
      this.drop.y += 1.5;
      if (Math.abs(this.drop.x - b.x) < 13 && Math.abs(this.drop.y - b.y + 8) < 15) {
        this.countdown += 30 * 60;
        this.drop = undefined;
      } else if (this.drop.y > 248) this.drop = undefined;
    }
    if (b.grounded && world.grid[b.y / tile]?.[Math.floor(b.x / tile)] === "#")
      this.safe = { x: b.x, y: b.y };
    this.score = Math.max(this.score, (Math.floor(b.x / tile) - spawn.x) * 10);
    this.countdown--;
    if (b.y > world.deathY * tile || this.countdown === 0) {
      if (--this.lives === 0) {
        this.phase = "finished";
        this.stop();
      } else {
        this.phase = "retry";
        this.remaining = 120;
      }
    } else if (Math.abs(b.x - goal.x * tile) <= 7 &&
               b.y >= (goal.y - 6) * tile && b.y <= goal.y * tile + 15) {
      this.phase = "clear";
      this.remaining = 120;
    }
  }
}
