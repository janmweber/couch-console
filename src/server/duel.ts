import { randomInt, randomUUID } from "node:crypto";
import { rounds, type DuelState } from "../shared/protocol.ts";

export class Duel {
  readonly state: DuelState;
  private timer?: NodeJS.Timeout;
  private deadline = 0;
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
    for (const player of state.scores) player.early = false;
    this.timer = setTimeout(
      () => {
        state.phase = "go";
        this.deadline = performance.now() + 5000;
        this.timer = setTimeout(() => this.finishRound(), 5000).unref();
        this.notify();
      },
      randomInt(2000, 5001),
    ).unref();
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
      if (performance.now() < this.deadline) {
        player.points++;
        state.winner = seat;
      }
      this.finishRound();
    }
  }

  private finishRound() {
    clearTimeout(this.timer);
    const state = this.state;
    state.phase = "result";
    this.timer = setTimeout(() => {
      if (state.round === rounds) state.phase = "finished";
      else {
        state.round++;
        this.wait();
      }
      this.notify();
    }, 2400).unref();
    this.notify();
  }
}
