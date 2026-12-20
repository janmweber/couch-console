import { randomUUID } from "node:crypto";
import {
  bestOption,
  categories,
  clocks,
  diceCount,
  dudMs,
  emptySheet,
  entryMs,
  lengths,
  maxRolls,
  maxSeats,
  minSeats,
  options,
  playableModes,
  rollMs,
  stealMs,
  totals,
  turnsFor,
  usable,
  type Category,
  type KniffelLast,
  type KniffelPhase,
  type KniffelSetup,
  type KniffelView,
  type Options,
} from "../shared/kniffel.ts";
import { cryptoRng, type Rng } from "./tavern/rng.ts";

type Candidate = { seat: number; name: string; character: number };
type Die = { value: number | null; held: boolean };

const tickMs = 100;
const freshDice = (): Die[] => Array.from({ length: diceCount }, () => ({ value: null, held: false }));

// Klau-Kniffel: Vorphase und Partie. Ein fester Takt zählt alle Fristen herunter; ohne Fernseher steht er still.
export class Kniffel {
  readonly id = randomUUID();
  phase: KniffelPhase = "setup";
  setup: KniffelSetup;
  readonly sheet = emptySheet();
  private readonly candidates: Candidate[];
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  private readonly rng: Rng;
  private timer?: NodeJS.Timeout;
  private paused = false;
  private step = 0;
  private first = 0; // Tischindex des Startspielers
  private taken = 0; // abgeschlossene Züge
  private rolls = 0;
  private dice = freshDice();
  private clockLeft = 0;
  private autopilot = false;
  private beat?: { n: number; ms: number; elapsed: number };
  private beats = 0;
  private last?: KniffelLast;

  constructor(
    players: Candidate[],
    notify: () => void,
    online: (seat: number) => boolean,
    previous?: KniffelSetup,
    rng: Rng = cryptoRng,
  ) {
    this.candidates = players.map(({ seat, name, character }) => ({ seat, name, character }));
    this.notify = notify;
    this.online = online;
    this.rng = rng;
    const known = this.candidates.map((c) => c.seat);
    const kept = previous?.seats.filter((s) => known.includes(s)) ?? [];
    this.setup = {
      mode: previous?.mode ?? "steal",
      clock: previous?.clock ?? 30,
      length: previous?.length ?? "standard",
      seats: kept.length >= minSeats ? kept : known.slice(0, maxSeats),
    };
  }

  private get order() {
    return this.setup.seats;
  }
  private get rounds() {
    return turnsFor(this.setup.length, this.order.length);
  }
  private get actor() {
    return this.order[(this.first + this.taken) % this.order.length];
  }
  private options(): Options {
    return options(
      this.dice.map((d) => d.value ?? 0),
      this.sheet,
      this.actor,
    );
  }

  // Einziger Eingang. `seat` kommt aus der Sitzung, alles andere ist untrusted.
  act(seat: number, step: unknown, action: unknown) {
    if (!action || typeof action !== "object" || step !== this.step) return;
    const a = action as Record<string, unknown>;
    if (seat === 0) {
      if (this.phase !== "setup") return;
      if (a.type === "setup") this.configure(a.setup);
      else if (a.type === "begin") this.begin();
      return;
    }
    if (this.phase !== "turn" || this.paused || this.autopilot || seat !== this.actor) return;
    if (a.type === "hold") this.hold(a.die);
    else if (a.type === "roll") this.roll();
    else if (a.type === "enter" && this.rolls && categories.includes(a.category as Category)) {
      const category = a.category as Category;
      if (usable(this.options()[category])) this.enter(category);
    }
  }

  private configure(input: unknown) {
    if (!input || typeof input !== "object") return;
    const s = input as Record<string, unknown>;
    const seats = s.seats;
    const known = this.candidates.map((c) => c.seat);
    if (
      !playableModes.includes(s.mode as KniffelSetup["mode"]) ||
      !clocks.includes(s.clock as KniffelSetup["clock"]) ||
      !lengths.includes(s.length as KniffelSetup["length"]) ||
      !Array.isArray(seats) ||
      seats.length > maxSeats ||
      new Set(seats).size !== seats.length ||
      !seats.every((x) => known.includes(x))
    )
      return;
    this.setup = {
      mode: s.mode as KniffelSetup["mode"],
      clock: s.clock as KniffelSetup["clock"],
      length: s.length as KniffelSetup["length"],
      seats: known.filter((x) => seats.includes(x)),
    };
    this.notify();
  }

  private begin() {
    if (this.order.length < minSeats || !this.order.every((s) => this.online(s))) return;
    this.first = this.rng.int(this.order.length);
    this.timer = setInterval(() => this.tick(), tickMs);
    this.timer.unref();
    this.startTurn();
  }

  private startTurn() {
    this.step++;
    this.phase = "turn";
    this.beat = undefined;
    this.rolls = 0;
    this.dice = freshDice();
    this.autopilot = false;
    this.clockLeft = this.setup.clock * 1000;
    this.notify();
  }

  private hold(die: unknown) {
    if (!this.rolls || this.rolls >= maxRolls || !Number.isInteger(die)) return;
    const d = this.dice[die as number];
    if (!d) return;
    d.held = !d.held;
    this.notify();
  }

  private roll() {
    if (this.rolls >= maxRolls || this.dice.every((d) => d.held)) return;
    for (const d of this.dice) if (!d.held) d.value = this.rng.int(6) + 1;
    this.rolls++;
    this.show("rolling", rollMs);
  }

  private show(phase: "rolling" | "entry", ms: number) {
    this.step++;
    this.phase = phase;
    this.beat = { n: ++this.beats, ms, elapsed: 0 };
    this.notify();
  }

  // Ohne Kategorie: Niete, der Block bleibt unverändert.
  private enter(category?: Category) {
    const seat = this.actor;
    const option = category && this.options()[category];
    if (category && option) {
      this.sheet[category] = { seat, points: option.points };
      this.last = {
        n: this.beats + 1,
        kind: option.kind as KniffelLast["kind"],
        seat,
        category,
        points: option.points,
        from: option.from,
        old: option.old,
      };
    } else this.last = { n: this.beats + 1, kind: "dud", seat, points: 0 };
    const kind = this.last.kind;
    this.show("entry", kind === "dud" ? dudMs : kind === "steal" || kind === "crack" ? stealMs : entryMs);
  }

  private tick() {
    // Ohne Fernseher sieht niemand die Würfel: Alles bleibt mit der Restzeit stehen.
    const paused = !this.online(0);
    if (paused !== this.paused) {
      this.paused = paused;
      this.notify();
    }
    if (paused) return;
    if (this.phase === "turn") {
      if (!this.setup.clock) return;
      this.clockLeft -= tickMs;
      if (this.clockLeft > 0) return;
      // Zeit abgelaufen: notfalls einmal würfeln, dann das Beste eintragen.
      this.clockLeft = 0;
      this.autopilot = true;
      if (this.rolls) this.enter(bestOption(this.options()));
      else this.roll();
      return;
    }
    const beat = this.beat;
    if (!beat) return;
    beat.elapsed += tickMs;
    if (beat.elapsed < beat.ms) return;
    if (this.phase === "rolling") {
      const best = bestOption(this.options());
      if (this.autopilot || (this.rolls >= maxRolls && !best)) return this.enter(best);
      this.beat = undefined;
      this.phase = "turn";
      this.step++;
      this.notify();
    } else if (this.phase === "entry") {
      this.taken++;
      if (this.taken < this.rounds * this.order.length) return this.startTurn();
      this.step++;
      this.phase = "finished";
      this.beat = undefined;
      this.autopilot = false;
      this.dispose();
      this.notify();
    }
  }

  dispose() {
    clearInterval(this.timer);
  }

  private winners() {
    const table = this.order.map((seat) => ({ seat, ...totals(this.sheet, seat) }));
    const points = Math.max(...table.map((t) => t.points));
    const top = table.filter((t) => t.points === points);
    const fields = Math.max(...top.map((t) => t.fields));
    return top.filter((t) => t.fields === fields).map((t) => t.seat);
  }

  view(seat: number): KniffelView {
    const setup = this.phase === "setup";
    const live = !setup && this.phase !== "finished";
    const playing = this.phase === "turn" || this.phase === "rolling";
    return {
      id: this.id,
      step: this.step,
      phase: this.phase,
      paused: this.paused,
      setup: { ...this.setup, seats: [...this.order] },
      candidates: setup ? this.candidates.map((c) => ({ ...c, online: this.online(c.seat) })) : undefined,
      seats: this.candidates
        .filter((c) => this.order.includes(c.seat))
        .map((c) => ({ ...c, online: this.online(c.seat), ...totals(this.sheet, c.seat) })),
      actor: live ? this.actor : undefined,
      round: live ? Math.floor(this.taken / this.order.length) + 1 : this.rounds,
      rounds: this.rounds,
      rolls: this.rolls,
      // Zielwerte rollender Würfel kennt nur der Fernseher, sonst verrät das Handy den Wurf.
      dice: this.dice.map((d) => ({
        held: d.held,
        value: seat !== 0 && this.phase === "rolling" && !d.held ? null : d.value,
      })),
      clock: playing && this.setup.clock ? { left: this.clockLeft, total: this.setup.clock * 1000 } : undefined,
      autopilot: this.autopilot,
      beat: this.beat && { ...this.beat },
      sheet: { ...this.sheet },
      options: this.phase === "turn" && this.rolls ? this.options() : undefined,
      last: this.last,
      winners: this.phase === "finished" ? this.winners() : undefined,
      me: seat ? { seat, spectator: !this.order.includes(seat) } : undefined,
    };
  }
}
