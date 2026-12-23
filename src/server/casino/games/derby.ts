import {
  derbyHistory,
  derbySpots,
  gateMs,
  photoMs,
  raceMs,
  runnerOf,
  sectionMs,
  sections,
  type DerbyView,
  type TrackPoint,
} from "../../../shared/casino/derby.ts";
import { payoutOf, type Slip, type TableStage } from "../../../shared/casino/types.ts";
import { shuffle, type Rng } from "../../tavern/rng.ts";
import type { TableModule, TableRound } from "./types.ts";

// Quotenblätter in Hundertsteln. Die Gewinnchance ist proportional zu 1 / Quote, damit hat jede Wette eines Blatts
// denselben Rückfluss (95,6 bis 96,1 %).
const sheets = [
  [250, 700, 750, 800, 800, 850], // klarer Favorit
  [300, 500, 700, 800, 800, 850], // Favorit mit Verfolger
  [350, 400, 700, 800, 800, 850], // Zweikampf
  [400, 450, 500, 750, 850, 850], // offenes Feld
];

const between = (rng: Rng, low: number, high: number) => low + ((high - low) * rng.int(1_000_001)) / 1_000_000;

function drawWinner(rng: Rng, odds: readonly number[]) {
  const weights = odds.map((quote) => Math.floor(1e9 / quote));
  let pick = rng.int(weights.reduce((sum, w) => sum + w, 0));
  return weights.findIndex((w) => (pick -= w) < 0);
}

// x(u) = e · u + A · sin(πu) · sin(2πf·u + φ), läuft nie rückwärts. Tempo je Abschnitt aus der Ableitung.
function curve(rng: Rng, e: number): TrackPoint[] {
  const a = between(rng, 0.02, 0.05);
  const f = between(rng, 0.5, 1);
  const phase = between(rng, 0, Math.PI * 2);
  const w = 2 * Math.PI * f;
  const round = (x: number) => Math.round(x * 1e5) / 1e5;
  return Array.from({ length: sections + 1 }, (_, i): TrackPoint => {
    const u = i / sections;
    const bow = Math.sin(Math.PI * u);
    const x = e * u + a * bow * Math.sin(w * u + phase);
    const v = e + a * (Math.PI * Math.cos(Math.PI * u) * Math.sin(w * u + phase) + bow * w * Math.cos(w * u + phase));
    return [round(x), round(v / sections)];
  });
}

// Derby. Quoten sind ab der Setzphase öffentlich, Sieger und Rennverlauf entstehen erst mit dem Startschuss.
class DerbyRound implements TableRound {
  readonly history: readonly number[]; // Sieger früherer Runden
  readonly rng: Rng;
  readonly odds: readonly number[];
  #slips: ReadonlyMap<number, Slip> = new Map();
  #race?: { winner: number; track: TrackPoint[][] };
  #beat?: { name: "gate" | "race" | "photo"; elapsed: number; total: number };

  constructor(rng: Rng, history: readonly number[]) {
    this.rng = rng;
    this.history = history;
    this.odds = shuffle(rng, sheets[rng.int(sheets.length)]);
  }

  get winners() {
    return this.#race ? [this.#race.winner, ...this.history].slice(0, derbyHistory) : this.history;
  }

  get voidable() {
    return this.#beat?.name === "gate";
  }

  start(slips: ReadonlyMap<number, Slip>) {
    this.#slips = slips;
    this.#beat = { name: "gate", elapsed: 0, total: gateMs };
  }

  tick(ms: number) {
    const beat = this.#beat;
    if (!beat) return "same";
    beat.elapsed += ms;
    if (beat.elapsed < beat.total) return beat.name === "race" && beat.elapsed % sectionMs < ms ? "changed" : "same";
    if (beat.name === "photo") return "done";
    if (beat.name === "gate") {
      this.#race = this.run();
      this.#beat = { name: "race", elapsed: 0, total: raceMs };
    } else this.#beat = { name: "photo", elapsed: 0, total: photoMs };
    return "changed";
  }

  act() {
    return false;
  }

  payouts() {
    const race = this.#race;
    const out = new Map<number, number>();
    if (!race) return out;
    for (const [seat, slip] of this.#slips)
      out.set(
        seat,
        slip.reduce((sum, bet) => {
          const runner = runnerOf(bet.spot);
          return sum + (runner === race.winner ? payoutOf(bet.amount, this.odds[runner]) : 0);
        }, 0),
      );
    return out;
  }

  view(seat: number, stage: TableStage): DerbyView {
    const beat = this.#beat;
    const race = this.#race;
    const tv = seat === 0;
    // Während des Rennens geht nur der nächste Stützpunkt mit, höchstens eine Sekunde im Voraus.
    const known = beat?.name === "race" ? Math.floor(beat.elapsed / sectionMs) + 2 : sections + 1;
    return {
      kind: "derby",
      beat: stage === "play" && beat ? { name: beat.name, elapsed: beat.elapsed, total: beat.total } : undefined,
      odds: [...this.odds],
      track: tv && race ? race.track.map((points) => points.slice(0, known).map(([x, v]): TrackPoint => [x, v])) : undefined,
      winner: race && (stage === "payout" || (tv && beat?.name === "photo")) ? race.winner : undefined,
      last: [...(stage === "payout" ? this.winners : this.history)],
    };
  }

  private run() {
    const winner = drawWinner(this.rng, this.odds);
    const others = shuffle(
      this.rng,
      this.odds.map((_, i) => i).filter((i) => i !== winner),
    );
    const track = this.odds.map((_, i) =>
      curve(
        this.rng,
        i === winner ? 1 : i === others[0] ? between(this.rng, 0.98, 0.992) : between(this.rng, 0.85, 0.97),
      ),
    );
    return { winner, track };
  }
}

export const derby: TableModule = {
  kind: "derby",
  betMs: 30_000,
  spots: new Set(derbySpots),
  exclusive: true,
  open: (ctx, previous) => new DerbyRound(ctx.rng, previous instanceof DerbyRound ? previous.winners : []),
};
