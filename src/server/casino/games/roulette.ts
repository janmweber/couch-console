import { dropMs, historyLength, quoteOf, spinMs, spots, wheel, type RouletteView } from "../../../shared/casino/roulette.ts";
import { payoutOf, type Slip, type TableStage } from "../../../shared/casino/types.ts";
import type { Rng } from "../../tavern/rng.ts";
import type { TableModule, TableRound } from "./types.ts";

// Europäisches Roulette. Die Zahl entsteht erst, wenn die Kugel fällt. Vorher kennt sie auch der Server nicht.
class RouletteRound implements TableRound {
  readonly history: readonly number[]; // Zahlen der früheren Runden
  readonly rng: Rng;
  #slips: ReadonlyMap<number, Slip> = new Map();
  #beat?: { name: "spin" | "drop"; elapsed: number; total: number };
  #number?: number;

  constructor(rng: Rng, history: readonly number[]) {
    this.rng = rng;
    this.history = history;
  }

  // Zahlenfolge einschließlich dieser Runde, neueste zuerst.
  get numbers() {
    return this.#number === undefined ? this.history : [this.#number, ...this.history].slice(0, historyLength);
  }

  get voidable() {
    return this.#number === undefined;
  }

  start(slips: ReadonlyMap<number, Slip>) {
    this.#slips = slips;
    this.#beat = { name: "spin", elapsed: 0, total: spinMs };
  }

  tick(ms: number) {
    const beat = this.#beat;
    if (!beat) return "same";
    beat.elapsed += ms;
    if (beat.elapsed < beat.total) return "same";
    if (beat.name === "drop") return "done";
    this.#number = wheel[this.rng.int(wheel.length)];
    this.#beat = { name: "drop", elapsed: 0, total: dropMs };
    return "changed";
  }

  act() {
    return false;
  }

  payouts() {
    const n = this.#number;
    const out = new Map<number, number>();
    if (n === undefined) return out;
    for (const [seat, slip] of this.#slips)
      out.set(
        seat,
        slip.reduce((sum, bet) => sum + payoutOf(bet.amount, quoteOf(bet.spot, n)), 0),
      );
    return out;
  }

  view(seat: number, stage: TableStage): RouletteView {
    const beat = this.#beat;
    return {
      kind: "roulette",
      beat: stage === "play" && beat ? { name: beat.name, elapsed: beat.elapsed, total: beat.total } : undefined,
      number: seat === 0 || stage === "payout" ? this.#number : undefined,
      last: [...(stage === "payout" ? this.numbers : this.history)],
    };
  }
}

export const roulette: TableModule = {
  kind: "roulette",
  betMs: 40_000,
  spots: new Set(spots),
  exclusive: false,
  open: (ctx, previous) => new RouletteRound(ctx.rng, previous instanceof RouletteRound ? previous.numbers : []),
};
