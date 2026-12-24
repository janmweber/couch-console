import { randomInt, randomUUID } from "node:crypto";
import { duelGrace, duelRounds, minPlayers, type DuelState } from "../shared/protocol.ts";

export class Duel {
  readonly state: DuelState;
  private timer?: NodeJS.Timeout;
  private signalAt = 0;
  private readonly roster: () => { name: string; seat: number }[];
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;

  constructor(
    roster: () => { name: string; seat: number }[],
    notify: () => void,
    online: (seat: number) => boolean,
  ) {
    this.roster = roster;
    this.notify = notify;
    this.online = online;
    this.state = { id: randomUUID(), round: 1, phase: "setup", scores: [] };
  }

  private entries(players = this.roster()) {
    return players.map(({ seat, name }) => ({ seat, name, points: 0, early: false }));
  }

  // Vom Fernseher, nur in der Vorphase. `seat` kommt aus der Sitzung, alles andere ist ungeprüft.
  command(seat: number, id: unknown, action: unknown) {
    if (seat !== 0 || id !== this.state.id) return;
    if ((action as { type?: unknown } | null)?.type === "begin") this.begin();
  }

  // Wer jetzt verbunden ist, spielt mit.
  begin() {
    if (this.state.phase !== "setup") return;
    const players = this.roster().filter((p) => this.online(p.seat));
    if (players.length < minPlayers) return;
    this.state.scores = this.entries(players);
    this.wait();
    this.notify();
  }

  private wait() {
    const state = this.state;
    state.phase = "waiting";
    delete state.winner;
    delete state.elapsedMs;
    for (const player of state.scores) {
      player.early = false;
      delete player.ms;
    }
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
    // In der Vorphase kommen und gehen noch Leute.
    if (this.state.phase === "setup") return { ...this.state, scores: this.entries() };
    return this.state.phase === "go" && this.state.winner === undefined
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
    if (!player || player.early || player.ms !== undefined) return;
    if (state.phase === "waiting") {
      player.early = true;
      if (state.scores.every((p) => p.early)) this.finishRound();
      else this.notify();
    } else if (state.phase === "go") {
      const elapsed = performance.now() - this.signalAt;
      if (elapsed >= 5000) return this.finishRound();
      player.ms = Math.round(elapsed);
      if (state.winner === undefined) {
        state.elapsedMs = player.ms;
        player.points++;
        state.winner = seat;
        // Der Sieg steht fest. Die anderen drücken noch für ihre eigene Zeit.
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.finishRound(), Math.min(duelGrace, 5000 - elapsed)).unref();
      }
      if (state.scores.every((p) => p.early || p.ms !== undefined || !this.online(p.seat))) this.finishRound();
      else this.notify();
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
