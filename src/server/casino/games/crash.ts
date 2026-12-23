import {
  countdownMs,
  crashedMs,
  crashHistory,
  moon100,
  moonMs,
  multiplierAt,
  type CrashOut,
  type CrashView,
} from "../../../shared/casino/crash.ts";
import { awayFlightMs, payoutOf, slipSum, type Slip, type TableStage } from "../../../shared/casino/types.ts";
import type { TableCtx, TableModule, TableRound } from "./types.ts";

const syncMs = 1_000; // so oft gleicht der Server die Flugzeit ab

// Crash-Rakete. Der Absturzpunkt entsteht mit dem Abheben und verlässt diese Klasse erst nach dem Flug.
class CrashRound implements TableRound {
  readonly history: readonly number[]; // Absturzwerte früherer Runden
  readonly ctx: TableCtx;
  #crash100 = 0;
  #stakes = new Map<number, number>();
  #outs: CrashOut[] = [];
  #end?: NonNullable<CrashView["end"]>;
  #beat?: { name: "countdown" | "flight" | "crashed"; elapsed: number; total: number };

  constructor(ctx: TableCtx, history: readonly number[]) {
    this.ctx = ctx;
    this.history = history;
  }

  get values() {
    return this.#end ? [this.#end.crash100, ...this.history].slice(0, crashHistory) : this.history;
  }

  get voidable() {
    return this.#beat?.name === "countdown";
  }

  start(slips: ReadonlyMap<number, Slip>) {
    this.#stakes = new Map([...slips].map(([seat, slip]) => [seat, slipSum(slip)]));
    this.#beat = { name: "countdown", elapsed: 0, total: countdownMs };
  }

  tick(ms: number) {
    const beat = this.#beat;
    if (!beat) return "same";
    beat.elapsed += ms;
    if (beat.name === "flight") {
      const m = multiplierAt(beat.elapsed);
      if (m > this.#crash100) this.finish("boom", this.#crash100);
      else if (m >= moon100) {
        for (const seat of this.#stakes.keys()) this.cashOut(seat, moon100);
        this.finish("moon", moon100);
      } else if (!this.rescue(m)) return beat.elapsed % syncMs < ms ? "changed" : "same";
      return "changed";
    }
    if (beat.elapsed < beat.total) return "same";
    if (beat.name === "crashed") return "done";
    const u = this.ctx.rng.int(1_000_000);
    this.#crash100 = Math.min(moon100, Math.max(100, Math.floor(96_000_000 / (1_000_000 - u))));
    this.#beat = { name: "flight", elapsed: 0, total: moonMs };
    return "changed";
  }

  // Es zählt der Eingang am Server mit dem Multiplikator des letzten Takts.
  act(seat: number, move: unknown) {
    const beat = this.#beat;
    if (beat?.name !== "flight" || !move || typeof move !== "object") return false;
    if ((move as Record<string, unknown>).type !== "cashout") return false;
    const m = multiplierAt(beat.elapsed);
    if (!this.cashOut(seat, m)) return false;
    this.landIfEmpty(m);
    return true;
  }

  payouts() {
    return new Map(this.#outs.map((out) => [out.seat, out.payout]));
  }

  view(_seat: number, stage: TableStage): CrashView {
    const beat = this.#beat;
    const end = this.#end;
    return {
      kind: "crash",
      beat: stage === "play" && beat ? { name: beat.name, elapsed: beat.elapsed, total: beat.total } : undefined,
      outs: this.#outs.map(({ seat, at100, payout }) => ({ seat, at100, payout })),
      end: end && { how: end.how, crash100: end.crash100, reached100: end.reached100 },
      last: [...this.values],
    };
  }

  // Wer zu lange getrennt ist, steigt zum aktuellen Multiplikator aus.
  private rescue(m: number) {
    let any = false;
    for (const seat of this.#stakes.keys())
      if (this.ctx.away(seat) >= awayFlightMs && this.cashOut(seat, m)) any = true;
    if (any) this.landIfEmpty(m);
    return any;
  }

  private landIfEmpty(m: number) {
    if (this.#outs.length === this.#stakes.size) this.finish("safe", m);
  }

  private cashOut(seat: number, at100: number) {
    const stake = this.#stakes.get(seat);
    if (!stake || this.#outs.some((out) => out.seat === seat)) return false;
    this.#outs.push({ seat, at100, payout: payoutOf(stake, at100) });
    return true;
  }

  private finish(how: "boom" | "safe" | "moon", reached100: number) {
    this.#end = { how, crash100: this.#crash100, reached100 };
    this.#beat = { name: "crashed", elapsed: 0, total: crashedMs };
  }
}

export const crash: TableModule = {
  kind: "crash",
  betMs: 20_000,
  spots: new Set(["rocket"]),
  exclusive: false,
  open: (ctx, previous) => new CrashRound(ctx, previous instanceof CrashRound ? previous.values : []),
};
