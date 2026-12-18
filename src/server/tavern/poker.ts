import { fullDeck, type Suit, type TableRank } from "../../shared/tavern/deck.ts";
import {
  ante,
  compare,
  evaluate,
  handName,
  holeCards,
  maxBullets,
  streetBoard,
  type PlayingCard,
  type Street,
} from "../../shared/tavern/poker.ts";
import {
  bangMs,
  betMs,
  boardMs,
  clickMs,
  foldMs,
  loadBaseMs,
  loadMs,
  offlineTurnMs,
  pokerDealMs,
  roundEndMs,
  showMs,
  spinMs,
  suspenseMs,
  triggerMs,
  verdictMs,
  victoryMs,
} from "../../shared/tavern/timing.ts";
import type {
  Legal,
  PokerMove,
  PokerTable,
  TavernPhase,
  TavernSeat,
} from "../../shared/tavern/types.ts";
import { pokerAutopilot } from "./autopilot.ts";
import type { Director, Step } from "./director.ts";
import { load, peek, pull } from "./revolver.ts";
import { shuffle, type Rng } from "./rng.ts";
import { nextSeat, seatFrom } from "./table.ts";

type PokerCard = { id: string; rank: TableRank; suit: Suit };
type Sit = {
  seat: number;
  name: string;
  character: number;
  alive: boolean;
  out?: "shot" | "forfeit";
  hand: PokerCard[];
  stake: number;
  folded: boolean;
  acted: boolean; // hat in dieser Hand schon gehandelt (Feiglingsausstieg nur davor)
  spoke: boolean; // hat in dieser Setzrunde schon gehandelt
  coward: boolean; // Feiglingsausstieg verbraucht (einmal pro Partie)
  swapped: boolean; // in dieser Hand getauscht
};
type ShotState = { shooter: number; bullets: number; result?: "click" | "bang" };

const streets: Street[] = ["preflop", "flop", "turn", "river"];

// Kugelpoker (Hold'em, Einsatz in Kugeln). Alle Eingaben sind bereits auf Spiel-ID und Zugzähler geprüft.
export class PokerGame {
  phase: TavernPhase = "deal";
  round = 0;
  turn = 1;
  actors: number[] = [];
  autopilot?: number;
  winner?: number | null;
  street: Street = "preflop";
  bet = ante;
  readonly sits: Sit[];
  readonly order: number[];
  private deck: PokerCard[] = [];
  private board: PokerCard[] = [];
  private last?: { seat: number; move: PokerMove; stake: number };
  private showdown?: {
    hands: { seat: number; cards: PlayingCard[]; name: string; best: number[] }[];
    winners: number[];
    revealed: boolean;
    judged: boolean;
  };
  private winners?: number[];
  private shots?: ShotState[];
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
    },
  ) {
    this.director = options.director;
    this.notify = options.notify;
    this.online = options.online;
    this.rng = options.rng;
    this.clockMs = options.clockMs;
    this.sits = players.map(({ seat, name, character }) => ({
      seat,
      name,
      character,
      alive: true,
      hand: [],
      stake: 0,
      folded: false,
      acted: false,
      spoke: false,
      coward: false,
      swapped: false,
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
  // Noch in der Hand: lebt und ist nicht ausgestiegen.
  private inHand = (seat: number) => {
    const s = this.sit(seat);
    return !!s?.alive && !s.folded;
  };
  private live() {
    return this.order.filter(this.inHand);
  }

  // Neue Hand: frisch gemischt, zwei Karten je Lebendem, jeder legt eine Kugel ein.
  private deal() {
    this.round++;
    this.turn++;
    this.phase = "deal";
    this.actors = [];
    this.street = "preflop";
    this.bet = ante;
    this.last = undefined;
    this.showdown = undefined;
    this.winners = undefined;
    this.shots = undefined;
    this.board = [];
    const cards = shuffle(this.rng, fullDeck(false));
    // Zufällige IDs, unabhängig von Wert und Farbe.
    const ids = shuffle(
      this.rng,
      cards.map((_, i) => i),
    );
    this.deck = cards.map((c, i) => ({ id: this.round + "." + ids[i], rank: c.rank as TableRank, suit: c.suit! }));
    const start = this.order.indexOf(this.starter);
    const players = this.order.map((_, i) => this.order[(start + i) % this.order.length]);
    for (const s of this.sits) {
      s.hand = [];
      s.folded = false;
      s.acted = false;
      s.spoke = false;
      s.swapped = false;
      s.stake = s.alive ? ante : 0;
    }
    for (let k = 0; k < holeCards; k++)
      for (const seat of players) {
        const s = this.sit(seat)!;
        if (s.alive) s.hand.push(this.deck.shift()!);
      }
    this.director.play([{ kind: "deal", ms: pokerDealMs }], () => this.openStreet());
  }

  // Setzrunde beginnt beim Startspieler (bzw. dem nächsten, der noch in der Hand ist).
  private openStreet() {
    for (const s of this.sits) s.spoke = false;
    const live = this.live();
    if (live.length <= 1) return this.award(live[0]);
    // Alle halten sechs Kugeln: nichts mehr zu setzen, die restlichen Karten kommen direkt.
    if (this.bet >= maxBullets && live.every((s) => this.sit(s)!.stake === this.bet)) return this.nextStreet();
    this.startTurn(seatFrom(this.order, this.starter, this.inHand)!);
  }

  private startTurn(seat: number) {
    this.phase = "turn";
    this.actors = [seat];
    this.shots = undefined;
    this.turn++;
    const ms = this.clockMs || (this.online(seat) ? 0 : offlineTurnMs);
    if (ms) this.director.deadline(ms, () => this.expire(seat));
    else this.director.cancel();
    this.notify();
  }

  private expire(seat: number) {
    const s = this.sit(seat);
    if (!s || !this.myTurn(seat)) return;
    this.autopilot = seat;
    this.move(seat, pokerAutopilot(s.stake === this.bet).type, true);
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

  // Schieben, Mitgehen, Erhöhen (um genau eine Kugel), All-in.
  move(seat: number, move: unknown, auto = false): boolean {
    if (!this.myTurn(seat)) return false;
    const s = this.sit(seat)!;
    let to: number;
    if (move === "check" && s.stake === this.bet) to = s.stake;
    else if (move === "call" && s.stake < this.bet) to = this.bet;
    else if (move === "raise" && this.bet < maxBullets) to = this.bet + 1;
    else if (move === "allin" && this.bet < maxBullets) to = maxBullets;
    else return false;
    if (!auto) this.autopilot = undefined;
    s.stake = to;
    this.bet = Math.max(this.bet, to);
    s.acted = s.spoke = true;
    this.last = { seat, move: move as PokerMove, stake: to };
    this.actors = [];
    this.turn++;
    this.director.cancel();
    this.director.play([{ kind: "bet", seat, ms: betMs }], () => this.next(seat));
    return true;
  }

  // Nach einer Aktion: wer muss noch? Sonst nächste Karten bzw. Showdown.
  private next(from: number) {
    const live = this.live();
    if (live.length <= 1) return this.award(live[0]);
    const pending = (seat: number) => {
      const s = this.sit(seat)!;
      return this.inHand(seat) && (!s.spoke || s.stake < this.bet);
    };
    const seat = nextSeat(this.order, from, pending);
    if (seat !== undefined) return this.startTurn(seat);
    this.nextStreet();
  }

  private nextStreet() {
    if (this.street === "river") return this.reveal();
    const next = streets[streets.indexOf(this.street) + 1];
    const add = streetBoard[next] - streetBoard[this.street];
    this.street = next;
    this.phase = "turn";
    this.actors = [];
    this.turn++;
    this.director.cancel();
    this.director.play(
      [{ kind: "board", ms: boardMs, run: () => this.board.push(...this.deck.splice(0, add)) }],
      () => this.openStreet(),
    );
  }

  // Aussteigen: sofort mit dem eigenen Einsatz abdrücken, dann geht die Setzrunde weiter.
  fold(seat: number): boolean {
    if (!this.myTurn(seat)) return false;
    const s = this.sit(seat)!;
    this.autopilot = undefined;
    s.folded = true;
    s.acted = s.spoke = true;
    this.last = { seat, move: "fold", stake: s.stake };
    this.phase = "resolve";
    this.actors = [];
    this.turn++;
    this.director.cancel();
    const shot: ShotState = { shooter: seat, bullets: s.stake };
    this.shots = [shot];
    this.director.play([{ kind: "fold", seat, ms: foldMs }, ...this.shotSteps(shot)], () => this.next(seat));
    return true;
  }

  // Feiglingsausstieg: einmal pro Partie, nur im ersten eigenen Zug einer Hand, ohne Schuss.
  coward(seat: number): boolean {
    if (!this.myTurn(seat)) return false;
    const s = this.sit(seat)!;
    if (s.acted || s.coward) return false;
    this.autopilot = undefined;
    s.coward = s.folded = s.acted = s.spoke = true;
    this.last = { seat, move: "coward", stake: s.stake };
    this.actors = [];
    this.turn++;
    this.director.cancel();
    this.director.play([{ kind: "fold", seat, ms: foldMs }], () => this.next(seat));
    return true;
  }

  // Tausch: eine Handkarte gegen die oberste Deckkarte, einmal pro Hand, vor dem River. Der Zug geht weiter.
  swap(seat: number, card: unknown): boolean {
    if (!this.myTurn(seat) || this.street === "river") return false;
    const s = this.sit(seat)!;
    const i = s.hand.findIndex((c) => c.id === card);
    if (s.swapped || typeof card !== "string" || i < 0 || !this.deck.length) return false;
    this.autopilot = undefined;
    s.hand[i] = this.deck.shift()!;
    s.swapped = true;
    this.last = { seat, move: "swap", stake: s.stake };
    this.turn++; // alte Doppel-Taps verfallen, die Zuguhr läuft weiter
    this.notify();
    return true;
  }

  // Frisch geladene Trommel mit `bullets` Kugeln, gedreht – Ergebnis erst mit seinem Beat.
  private shotSteps(shot: ShotState): Step[] {
    const revolver = load(this.rng, shot.bullets);
    const result = peek(revolver);
    const [lo, hi] = suspenseMs;
    const seat = shot.shooter;
    return [
      { kind: "load", seat, ms: loadBaseMs + loadMs * shot.bullets },
      { kind: "spin", seat, ms: spinMs },
      { kind: "suspense", seat, ms: lo + this.rng.int(hi - lo + 1) },
      {
        kind: result,
        seat,
        ms: result === "bang" ? bangMs : clickMs,
        run: () => {
          shot.result = pull(revolver);
          if (shot.result !== "bang") return;
          const s = this.sit(seat)!;
          s.alive = false;
          s.out = "shot";
          s.hand = [];
        },
      },
    ];
  }

  // Showdown: alle, die noch in der Hand sind, decken auf. Die beste Hand ist sicher, alle anderen schießen.
  private reveal() {
    this.street = "showdown";
    this.phase = "reveal";
    this.actors = [];
    this.turn++;
    this.director.cancel();
    const board = this.board.map((c) => ({ rank: c.rank, suit: c.suit }));
    const rated = this.live().map((seat) => {
      const cards = this.sit(seat)!.hand.map((c) => ({ rank: c.rank, suit: c.suit }));
      return { seat, cards, value: evaluate([...cards, ...board]) };
    });
    const top = rated.reduce((a, b) => (compare(b.value, a.value) > 0 ? b : a)).value;
    const winners = rated.filter((r) => compare(r.value, top) === 0).map((r) => r.seat);
    const sd: NonNullable<PokerGame["showdown"]> = (this.showdown = {
      hands: rated.map((r) => ({ seat: r.seat, cards: r.cards, name: handName(r.value), best: r.value.best })),
      winners,
      revealed: false,
      judged: false,
    });
    this.director.play(
      [
        { kind: "flip", ms: showMs * rated.length, run: () => (sd.revealed = true) },
        { kind: "verdict", seat: winners[0], ms: verdictMs, run: () => (sd.judged = true) },
      ],
      () => this.arm(rated.map((r) => r.seat).filter((s) => !winners.includes(s))),
    );
  }

  // Verlierer halten gleichzeitig ab; aufgelöst wird in Sitzreihenfolge.
  private arm(losers: number[]) {
    if (!losers.length) return this.endHand();
    this.phase = "trigger";
    this.actors = [...losers];
    this.shots = losers.map((s) => ({ shooter: s, bullets: this.bet }));
    this.turn++;
    this.director.deadline(triggerMs, () => {
      this.autopilot = this.actors[0];
      this.resolve();
    });
    this.notify();
  }

  trigger(seat: number): boolean {
    if (this.phase !== "trigger" || !this.actors.includes(seat)) return false;
    this.autopilot = undefined;
    this.actors = this.actors.filter((s) => s !== seat);
    if (this.actors.length) {
      this.notify();
      return true;
    }
    this.director.cancel();
    this.resolve();
    return true;
  }

  private resolve() {
    this.phase = "resolve";
    this.actors = [];
    this.turn++;
    const steps = (this.shots ?? []).flatMap((shot) => this.shotSteps(shot));
    this.director.play(steps, () => this.endHand());
  }

  // Nur noch einer in der Hand: er gewinnt sie, ohne aufzudecken.
  private award(seat: number | undefined) {
    this.winners = seat === undefined ? [] : [seat];
    this.endHand();
  }

  private endHand() {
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
        // Startspieler rotiert zum nächsten Lebenden.
        this.starter = nextSeat(this.order, this.starter, this.alive)!;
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

  // Host lässt einen dauerhaft getrennten Spieler aufgeben (nur in Eingabephasen).
  forfeit(seat: number): boolean {
    const s = this.sit(seat);
    if (!s?.alive || (this.phase !== "turn" && this.phase !== "trigger")) return false;
    s.alive = false;
    s.out = "forfeit";
    s.folded = true;
    s.hand = [];
    if (this.sits.filter((x) => x.alive).length <= 1) {
      this.finish();
      return true;
    }
    if (this.phase === "trigger") {
      this.actors = this.actors.filter((a) => a !== seat);
      this.shots = this.shots?.filter((x) => x.shooter !== seat);
      if (!this.actors.length) {
        this.director.cancel();
        if (this.shots?.length) this.resolve();
        else this.endHand();
      } else this.notify();
      return true;
    }
    const actor = this.actors[0];
    if (actor === undefined) this.notify(); // ein Beat läuft, danach wird neu geprüft
    else {
      this.director.cancel();
      if (actor === seat) this.next(seat);
      else if (this.live().length <= 1) this.award(this.live()[0]);
      else this.startTurn(actor);
    }
    return true;
  }

  // Öffentliche Sicht: Gemeinschaftskarten erst mit ihrem Beat, Hände erst am Showdown.
  table(): PokerTable {
    const sd = this.showdown;
    return {
      street: this.street,
      board: this.board.map((c) => ({ rank: c.rank, suit: c.suit })),
      bet: this.bet,
      last: this.last && { ...this.last },
      showdown: sd && {
        hands: sd.revealed
          ? sd.hands.map((h) => ({ seat: h.seat, cards: h.cards.map((c) => ({ ...c })), name: h.name, best: [...h.best] }))
          : undefined,
        winners: sd.judged ? [...sd.winners] : undefined,
      },
      winners: this.winners && [...this.winners],
      shots: this.shots?.map((s) => ({ shooter: s.shooter, target: s.shooter, bullets: s.bullets, result: s.result })),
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
      cards: s.folded ? 0 : s.hand.length,
      stake: s.alive ? s.stake : 0,
      folded: s.folded,
      coward: s.coward,
      swapped: s.swapped,
    }));
  }

  hand(seat: number) {
    return this.sit(seat)?.hand.map((c) => ({ id: c.id, rank: c.rank, suit: c.suit }));
  }

  legal(seat: number): Legal {
    if (this.phase === "trigger" && this.actors.includes(seat)) return { trigger: true };
    if (!this.myTurn(seat)) return {};
    const s = this.sit(seat)!;
    return {
      poker: {
        check: s.stake === this.bet,
        call: s.stake < this.bet,
        raise: this.bet < maxBullets,
        allin: this.bet < maxBullets,
        fold: s.stake,
        coward: !s.acted && !s.coward,
        swap: !s.swapped && this.street !== "river" && this.deck.length > 0,
      },
    };
  }
}
