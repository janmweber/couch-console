import { randomInt, randomUUID } from "node:crypto";
import { duelRounds, type DuelState } from "../shared/protocol.ts";

export class Duel {
  readonly state: DuelState;
  private timer?: NodeJS.Timeout;
  private signalAt = 0;
  private readonly notify: () => void;

  constructor(players: { name: string; seat: number }[], notify: () => void) {
    this.notify = notify;
    this.state = {
      id: randomUUID(),
      round: 1,
      phase: "waiting",
      scores: players.map(({ seat, name }) => ({
        seat,
        name,
        points: 0,
        early: false,
      })),
    };
    this.wait();
  }

  private wait() {
    const state = this.state;
    state.phase = "waiting";
    delete state.winner;
    delete state.elapsedMs;
    for (const player of state.scores) player.early = false;
    this.timer = setTimeout(
      () => {
        state.phase = "go";
        this.signalAt = performance.now();
        this.timer = setTimeout(() => this.finishRound(), 5000).unref();
        this.notify();
      },
      randomInt(2000, 5001),
    ).unref();
  }

  view(): DuelState {
    return this.state.phase === "go"
      ? {
          ...this.state,
          elapsedMs: Math.min(
            5000,
            Math.floor(performance.now() - this.signalAt),
          ),
        }
      : this.state;
  }

  press(seat: number, id: string, round: number) {
    const state = this.state;
    if (state.id !== id || state.round !== round) return;
    const player = state.scores.find((p) => p.seat === seat);
    if (!player || player.early) return;
    if (state.phase === "waiting") {
      player.early = true;
      if (state.scores.every((p) => p.early)) this.finishRound();
      else this.notify();
    } else if (state.phase === "go") {
      const elapsed = performance.now() - this.signalAt;
      if (elapsed < 5000) {
        state.elapsedMs = Math.round(elapsed);
        player.points++;
        state.winner = seat;
      }
      this.finishRound();
    }
  }

  // Vorzeitiges Ende durch den Host: alle Timer anhalten.
  dispose() {
    clearTimeout(this.timer);
  }

  private finishRound() {
    clearTimeout(this.timer);
    const state = this.state;
    // Die letzte Runde geht ohne Zwischenstand in den Endstand über.
    if (state.round >= duelRounds) state.phase = "finished";
    else {
      state.phase = "result";
      this.timer = setTimeout(() => {
        state.round++;
        this.wait();
        this.notify();
      }, 2400).unref();
    }
    this.notify();
  }
}
