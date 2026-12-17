import {
  countDice,
  diceEach,
  higher,
  minBid,
  validBid,
  type Bid,
} from "../../shared/tavern/dice.ts";
import {
  accuseMs,
  bidMs,
  countMs,
  drinkMs,
  liftMs,
  offlineTurnMs,
  poisonedMs,
  rollMs,
  roundEndMs,
  surviveMs,
  verdictMs,
  victoryMs,
} from "../../shared/tavern/timing.ts";
import type {
  DiceTable,
  DiceVariant,
  Legal,
  TavernPhase,
  TavernSeat,
} from "../../shared/tavern/types.ts";
import { diceAutopilot } from "./autopilot.ts";
import type { Director, Step } from "./director.ts";
import { bottles, drink, type Poison } from "./poison.ts";
import type { Rng } from "./rng.ts";
import { nextSeat, seatFrom } from "./table.ts";

type Sit = {
  seat: number;
  name: string;
  character: number;
  alive: boolean;
  out?: "poison" | "forfeit";
  poison: Poison;
  dice: number[];
};

// Würfelbluff (Klassisch, Traditionell). Alle Eingaben sind bereits auf Spiel-ID und Zugzähler geprüft.
export class DiceGame {
  phase: TavernPhase = "deal";
  round = 0;
  turn = 1;
  actors: number[] = [];
  autopilot?: number;
  winner?: number | null;
  readonly sits: Sit[];
  readonly order: number[];
  readonly variant: DiceVariant;
  private bid?: Bid & { seat: number };
  private history: (Bid & { seat: number })[] = [];
  private reveal?: {
    call: "liar" | "spotOn";
    caller: number;
    bid: Bid & { seat: number };
    lifted: boolean;
    counted: number;
    judged: boolean;
    result: number;
    drinkers: number[];
  };
  private starter = 0;
  private readonly director: Director;
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  private readonly rng: Rng;
  private readonly clockMs: number;

  constructor(
    players: { seat: number; name: string; character: number }[],
    options: {
      director: Director;
      notify: () => void;
      online: (seat: number) => boolean;
      rng: Rng;
      clockMs: number;
      variant?: DiceVariant;
    },
  ) {
    this.director = options.director;
    this.notify = options.notify;
    this.online = options.online;
    this.rng = options.rng;
    this.clockMs = options.clockMs;
    this.variant = options.variant ?? "basic";
    this.sits = players.map(({ seat, name, character }) => ({
      seat,
      name,
      character,
      alive: true,
      poison: bottles(),
      dice: [],
    }));
    this.order = this.sits.map((s) => s.seat);
  }

  begin(starter?: number) {
    this.starter =
      starter !== undefined && this.order.includes(starter) ? starter : this.order[this.rng.int(this.order.length)];
    this.deal();
  }

  sit(seat: number) {
    return this.sits.find((s) => s.seat === seat);
  }
  private alive = (seat: number) => !!this.sit(seat)?.alive;
  get total() {
    return this.sits.reduce((n, s) => n + s.dice.length, 0);
  }

  private deal() {
    this.round++;
    this.turn++;
    this.phase = "deal";
    this.actors = [];
    this.bid = undefined;
    this.history = [];
    this.reveal = undefined;
    for (const s of this.sits) s.dice = s.alive ? Array.from({ length: diceEach }, () => 1 + this.rng.int(6)) : [];
    this.director.play([{ kind: "roll", ms: rollMs }], () => this.startTurn(this.starter));
  }

  private startTurn(seat: number) {
    this.phase = "turn";
    this.actors = [seat];
    this.turn++;
    const ms = this.clockMs || (this.online(seat) ? 0 : offlineTurnMs);
    if (ms) this.director.deadline(ms, () => this.expire(seat));
    else this.director.cancel();
    this.notify();
  }

  private expire(seat: number) {
    const s = this.sit(seat);
    if (!s || this.phase !== "turn" || this.actors[0] !== seat) return;
    const move = diceAutopilot(s.dice, this.bid, this.total, this.variant);
    this.autopilot = seat;
    if (move.type === "liar" && this.bid) this.call(seat, "liar");
    else if (move.type === "bid") this.place(seat, move.bid);
    else this.call(seat, "liar");
  }

  presence() {
    const actor = this.actors[0];
    if (this.phase === "turn" && actor !== undefined && !this.director.waiting && !this.online(actor)) {
      this.director.deadline(offlineTurnMs, () => this.expire(actor));
      this.notify();
    }
  }

  private myTurn(seat: number) {
    return this.phase === "turn" && this.actors[0] === seat;
  }

  bidAction(seat: number, input: unknown): boolean {
    if (!this.myTurn(seat)) return false;
    const bid = validBid(input, this.total);
    if (!bid || !higher(bid, this.bid)) return false;
    this.autopilot = undefined;
    this.place(seat, bid);
    return true;
  }

  private place(seat: number, bid: Bid) {
    this.bid = { ...bid, seat };
    this.history.push(this.bid);
    this.actors = [];
    this.turn++;
    this.director.cancel();
    this.director.play([{ kind: "bid", seat, ms: bidMs }], () => {
      const next = nextSeat(this.order, seat, this.alive);
      if (next === undefined || next === seat) return this.finish();
      this.startTurn(next);
    });
  }

  liar(seat: number): boolean {
    if (!this.myTurn(seat) || !this.bid) return false;
    this.autopilot = undefined;
    this.call(seat, "liar");
    return true;
  }

  spotOn(seat: number): boolean {
    if (!this.myTurn(seat) || !this.bid || this.variant !== "traditional") return false;
    this.autopilot = undefined;
    this.call(seat, "spotOn");
    return true;
  }

  // Alle Becher heben, passende Würfel nacheinander zählen, dann wird getrunken.
  private call(caller: number, call: "liar" | "spotOn") {
    const bid = this.bid!;
    this.phase = "reveal";
    this.actors = [];
    this.turn++;
    this.director.cancel();
    const all = this.sits.flatMap((s) => s.dice);
    const result = countDice(all, bid.face, this.variant);
    const others = this.order.filter((s) => s !== caller && this.alive(s));
    const drinkers =
      call === "liar" ? [result >= bid.count ? caller : bid.seat] : result === bid.count ? others : [caller];
    const reveal: NonNullable<DiceGame["reveal"]> = (this.reveal = {
      call,
      caller,
      bid,
      lifted: false,
      counted: 0,
      judged: false,
      result,
      drinkers: drinkers.filter(this.alive),
    });
    const steps: Step[] = [
      { kind: "accuse", seat: bid.seat, ms: accuseMs },
      { kind: "lift", ms: liftMs, run: () => (reveal.lifted = true) },
    ];
    // Ein Beat je passendem Würfel; ohne Treffer ein kurzer Leerlauf.
    if (!result) steps.push({ kind: "count", ms: countMs * 2 });
    for (let i = 0; i < result; i++) steps.push({ kind: "count", ms: countMs, run: () => (reveal.counted = i + 1) });
    steps.push({ kind: "verdict", seat: reveal.drinkers[0], ms: verdictMs, run: () => (reveal.judged = true) });
    this.director.play(steps, () => this.drinkAll());
  }

  private drinkAll() {
    const reveal = this.reveal!;
    this.phase = "resolve";
    this.turn++;
    const steps: Step[] = [];
    for (const seat of reveal.drinkers) {
      const s = this.sit(seat)!;
      const fatal = s.poison.lives <= 1;
      steps.push(
        { kind: "drink", seat, ms: drinkMs },
        {
          kind: fatal ? "poisoned" : "survive",
          seat,
          ms: fatal ? poisonedMs : surviveMs,
          run: () => {
            if (drink(s.poison) !== "dead") return;
            s.alive = false;
            s.out = "poison";
          },
        },
      );
    }
    this.director.play(steps, () => {
      // Startspieler: wer zuletzt getrunken hat; bei PUNKTGENAU-Treffer der Rufer (7.3).
      const ref = reveal.call === "spotOn" && reveal.drinkers[0] !== reveal.caller ? reveal.caller : reveal.drinkers.at(-1);
      this.endRound(ref ?? reveal.caller);
    });
  }

  private endRound(ref: number) {
    this.director.play(
      [
        {
          kind: "roundEnd",
          ms: roundEndMs,
          run: () => {
            this.phase = "roundEnd";
            this.actors = [];
            this.turn++;
          },
        },
      ],
      () => {
        if (this.sits.filter((s) => s.alive).length <= 1) return this.finish();
        this.starter = seatFrom(this.order, ref, this.alive)!;
        this.deal();
      },
    );
  }

  private finish() {
    this.director.cancel();
    const alive = this.sits.filter((s) => s.alive);
    this.phase = "finished";
    this.actors = [];
    this.turn++;
    this.winner = alive.length === 1 ? alive[0].seat : null;
    this.director.play([{ kind: "victory", seat: this.winner ?? undefined, ms: victoryMs }], () => {});
  }

  forfeit(seat: number): boolean {
    const s = this.sit(seat);
    if (!s?.alive || this.phase !== "turn") return false;
    s.alive = false;
    s.out = "forfeit";
    s.dice = [];
    if (this.sits.filter((x) => x.alive).length <= 1) {
      this.finish();
      return true;
    }
    // Ein Gebot über mehr Würfel als noch im Spiel sind, bleibt stehen – es ist dann eben gelogen.
    const actor = this.actors[0];
    if (actor === undefined) this.notify();
    else {
      this.director.cancel();
      if (actor === seat) {
        const next = nextSeat(this.order, seat, this.alive)!;
        this.startTurn(next);
      } else this.startTurn(actor);
    }
    return true;
  }

  // Öffentliche Sicht: Würfel erst ab „lift“, Zählung und Trinker erst mit ihren Beats.
  table(): DiceTable {
    const r = this.reveal;
    return {
      total: this.total,
      bid: this.bid && { ...this.bid },
      history: this.history.map((b) => ({ ...b })),
      reveal: r && {
        call: r.call,
        caller: r.caller,
        bid: { ...r.bid },
        dice: r.lifted ? this.sits.filter((s) => s.dice.length).map((s) => ({ seat: s.seat, faces: [...s.dice] })) : undefined,
        counted: r.lifted ? r.counted : undefined,
        result: r.judged ? r.result : undefined,
        drinkers: r.judged ? [...r.drinkers] : undefined,
      },
    };
  }

  seats(online: (seat: number) => boolean): TavernSeat[] {
    return this.sits.map((s) => ({
      seat: s.seat,
      name: s.name,
      character: s.character,
      online: online(s.seat),
      alive: s.alive,
      out: s.out,
      pulls: 0,
      cards: 0,
      lives: s.poison.lives,
      dice: s.dice.length,
    }));
  }

  diceOf(seat: number): number[] | undefined {
    return this.sit(seat)?.dice.slice();
  }

  legal(seat: number): Legal {
    if (!this.myTurn(seat)) return {};
    const min = minBid(this.bid, this.total);
    return {
      bid: min && { min, maxCount: this.total },
      liar: !!this.bid,
      spotOn: this.variant === "traditional" && !!this.bid,
      forcedLiar: !min || undefined,
    };
  }
}
