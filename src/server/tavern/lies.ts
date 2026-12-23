import {
  fullRanks,
  liesDeck,
  liesRanks,
  maxPlay,
  shares,
  suits,
  truthful,
  type DeckCards,
  type Suit,
  type TableRank,
} from "../../shared/tavern/deck.ts";
import {
  accuseMs,
  dealMs,
  flipMs,
  offlineTurnMs,
  playMs,
  setMs,
  takeMs,
  verdictMs,
  victoryMs,
} from "../../shared/tavern/timing.ts";
import type { Card, DeckTable, Legal, TavernPhase, TavernSeat } from "../../shared/tavern/types.ts";
import { liesAutopilot } from "./autopilot.ts";
import type { Director, Step } from "./director.ts";
import { shuffle, type Rng } from "./rng.ts";
import { nextSeat } from "./table.ts";

type Sit = {
  seat: number;
  name: string;
  character: number;
  alive: boolean; // false nur nach dem Aufgeben
  out?: "forfeit";
  hand: Card[];
};

const value = (c: Card) => fullRanks.indexOf(c.rank as TableRank);
const byValue = (a: Card, b: Card) => value(a) - value(b) || suits.indexOf(a.suit!) - suits.indexOf(b.suit!);

// Klassisches Lügen ohne Revolver: Alle Karten sind verteilt, ein Stapel wächst, bis jemand anzweifelt.
// Wer unrecht hatte, nimmt den Stapel; wer recht hatte, eröffnet neu und sagt einen Wert an.
// Vier Gleiche auf der Hand (Quartett) verlassen das Spiel. Wer zuerst keine Karten mehr hat, gewinnt –
// die letzten Karten werden immer aufgedeckt.
export class LiesGame {
  phase: TavernPhase = "deal";
  round = 0; // zählt die Stapel
  turn = 1;
  actors: number[] = [];
  autopilot?: number;
  winner?: number | null;
  readonly sits: Sit[];
  readonly order: number[];
  private rank?: TableRank; // Ansage des laufenden Stapels
  private pile: Card[] = []; // inklusive letztem Zug
  private last?: { seat: number; cards: Card[] };
  private reveal?: {
    seat: number;
    accuser: number;
    forced: boolean;
    cards: Card[];
    flipped: boolean;
    judged: boolean;
    truthful: boolean;
  };
  private take?: { seat: number; count: number };
  private set?: { seat: number; ranks: TableRank[] };
  private readonly gone: TableRank[] = []; // abgelegte Quartette
  private readonly cards: DeckCards;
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
      cards?: DeckCards;
    },
  ) {
    this.cards = options.cards ?? "classic";
    this.director = options.director;
    this.notify = options.notify;
    this.online = options.online;
    this.rng = options.rng;
    this.clockMs = options.clockMs;
    this.sits = players.map(({ seat, name, character }) => ({ seat, name, character, alive: true, hand: [] }));
    this.order = this.sits.map((s) => s.seat);
  }

  begin(starter?: number) {
    const first =
      starter !== undefined && this.order.includes(starter) ? starter : this.order[this.rng.int(this.order.length)];
    const cards = shuffle(this.rng, liesDeck(this.cards));
    // Zufällige IDs, unabhängig vom Wert: eine ID verrät nie die Karte.
    const ids = shuffle(
      this.rng,
      cards.map((_, i) => i),
    );
    const count = shares(cards.length, this.order.length);
    const start = this.order.indexOf(first);
    let k = 0;
    count.forEach((n, i) => {
      const s = this.sit(this.order[(start + i) % this.order.length])!;
      for (let j = 0; j < n; j++, k++) s.hand.push({ id: String(ids[k]), ...cards[k] });
      s.hand.sort(byValue);
    });
    this.round = 1;
    this.turn++;
    this.director.play([{ kind: "deal", ms: dealMs }], () => this.open(first));
  }

  sit(seat: number) {
    return this.sits.find((s) => s.seat === seat);
  }
  private alive = (seat: number) => !!this.sit(seat)?.alive;
  private ranks() {
    return liesRanks[this.cards].filter((r) => !this.gone.includes(r));
  }

  // Neuer Stapel: erst Quartette ablegen, dann eröffnet `seat` mit einer freien Ansage.
  private open(seat: number) {
    const steps: Step[] = [];
    for (const s of this.sits) {
      const ranks = this.ranks().filter((r) => s.hand.filter((c) => c.rank === r).length === suits.length);
      if (!ranks.length) continue;
      steps.push({
        kind: "set",
        seat: s.seat,
        ms: setMs,
        run: () => {
          this.phase = "resolve";
          this.actors = [];
          this.take = undefined;
          this.set = { seat: s.seat, ranks };
          this.gone.push(...ranks);
          s.hand = s.hand.filter((c) => !ranks.includes(c.rank as TableRank));
        },
      });
    }
    const next = () => {
      this.take = undefined;
      this.set = undefined;
      const empty = this.sits.find((s) => s.alive && !s.hand.length);
      if (empty) this.finish(empty.seat);
      else this.startTurn(seat);
    };
    if (!steps.length) return next();
    this.turn++;
    this.director.play(steps, next);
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

  // Zeitablauf im Zug: Autopilot spielt wie ein echter Zug.
  private expire(seat: number) {
    const s = this.sit(seat);
    if (!s || this.phase !== "turn" || this.actors[0] !== seat) return;
    const move = liesAutopilot(s.hand, this.rank, this.last?.cards.length ?? 0, this.rng);
    this.autopilot = seat;
    if (move.type === "liar") this.accuse(seat, false);
    else this.play(seat, move.cards, move.rank, true);
  }

  // Wird regelmäßig aufgerufen: Offline-Frist, wenn ohne Uhr gespielt wird.
  presence() {
    const actor = this.actors[0];
    if (this.phase === "turn" && actor !== undefined && !this.director.waiting && !this.online(actor)) {
      this.director.deadline(offlineTurnMs, () => this.expire(actor));
      this.notify();
    }
  }

  // `rank` ist die Ansage: Pflicht beim Eröffnen, danach gilt der Wert des Stapels.
  play(seat: number, cards: unknown, rank?: unknown, auto = false): boolean {
    if (this.phase !== "turn" || this.actors[0] !== seat) return false;
    const s = this.sit(seat)!;
    if (
      !Array.isArray(cards) ||
      cards.length < 1 ||
      cards.length > maxPlay ||
      new Set(cards).size !== cards.length ||
      !cards.every((id) => s.hand.some((c) => c.id === id))
    )
      return false;
    const said = this.rank ?? this.ranks().find((r) => r === rank);
    if (!said || (rank !== undefined && rank !== said)) return false;
    if (!auto) this.autopilot = undefined;
    this.rank = said;
    const played = s.hand.filter((c) => cards.includes(c.id));
    s.hand = s.hand.filter((c) => !cards.includes(c.id));
    this.last = { seat, cards: played };
    this.pile.push(...played);
    this.actors = [];
    this.turn++;
    this.director.cancel();
    this.director.play([{ kind: "play", seat, ms: playMs }], () => {
      const next = nextSeat(this.order, seat, this.alive)!;
      // Letzte Karten: Der Nächste prüft immer.
      if (this.last && !s.hand.length) this.accuse(next, true);
      else this.startTurn(next);
    });
    return true;
  }

  liar(seat: number): boolean {
    if (this.phase !== "turn" || this.actors[0] !== seat || !this.last) return false;
    this.autopilot = undefined;
    this.accuse(seat, false);
    return true;
  }

  private accuse(accuser: number, forced: boolean) {
    const { seat, cards } = this.last!;
    this.phase = "reveal";
    this.actors = [];
    this.turn++;
    this.director.cancel();
    const reveal: NonNullable<LiesGame["reveal"]> = (this.reveal = {
      seat,
      accuser,
      forced,
      cards,
      flipped: false,
      judged: false,
      truthful: truthful(
        cards.map((c) => c.rank),
        this.rank!,
      ),
    });
    const loser = reveal.truthful ? accuser : seat;
    this.director.play(
      [
        { kind: "accuse", seat, ms: accuseMs },
        { kind: "flip", seat, ms: flipMs * cards.length, run: () => (reveal.flipped = true) },
        { kind: "verdict", seat: loser, ms: verdictMs, run: () => (reveal.judged = true) },
      ],
      () => {
        if (reveal.truthful && !this.sit(seat)!.hand.length) return this.finish(seat);
        this.takePile(loser, reveal.truthful ? seat : accuser);
      },
    );
  }

  private takePile(loser: number, opener: number) {
    this.director.play(
      [
        {
          kind: "take",
          seat: loser,
          ms: takeMs,
          run: () => {
            const s = this.sit(loser)!;
            this.phase = "resolve";
            this.turn++;
            this.take = { seat: loser, count: this.pile.length };
            s.hand = [...s.hand, ...this.pile].sort(byValue);
            this.pile = [];
            this.last = undefined;
            this.reveal = undefined;
            this.rank = undefined;
          },
        },
      ],
      () => {
        this.round++;
        this.open(opener);
      },
    );
  }

  private finish(winner: number | null) {
    this.director.cancel();
    this.phase = "finished";
    this.actors = [];
    this.turn++;
    this.winner = winner;
    this.director.play([{ kind: "victory", seat: winner ?? undefined, ms: victoryMs }], () => {});
  }

  // Host lässt einen dauerhaft getrennten Spieler aufgeben. Dessen Karten verlassen verdeckt das Spiel.
  forfeit(seat: number): boolean {
    const s = this.sit(seat);
    if (!s?.alive || this.phase !== "turn") return false;
    s.alive = false;
    s.out = "forfeit";
    s.hand = [];
    const rest = this.sits.filter((x) => x.alive);
    if (rest.length <= 1) {
      this.finish(rest[0]?.seat ?? null);
      return true;
    }
    if (this.last?.seat === seat) this.last = undefined;
    const actor = this.actors[0];
    if (actor === undefined) this.notify(); // Karten fliegen gerade, der nächste Zug folgt
    else {
      this.director.cancel();
      this.startTurn(actor === seat ? nextSeat(this.order, seat, this.alive)! : actor);
    }
    return true;
  }

  // Öffentliche Sicht auf den Tisch: nur, was jeder sehen darf.
  table(): DeckTable {
    const r = this.reveal;
    return {
      tableRank: this.rank,
      pile: this.pile.length,
      last: this.last && { seat: this.last.seat, count: this.last.cards.length },
      reveal: r && {
        seat: r.seat,
        accuser: r.accuser,
        forced: r.forced,
        count: r.cards.length,
        cards: r.flipped ? r.cards.map((c) => c.rank) : undefined,
        suits: r.flipped ? r.cards.map((c): Suit | null => c.suit ?? null) : undefined,
        truthful: r.judged ? r.truthful : undefined,
      },
      lies: { gone: [...this.gone], take: this.take, set: this.set },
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
      cards: s.hand.length,
    }));
  }

  hand(seat: number): Card[] | undefined {
    return this.sit(seat)?.hand.map((c) => ({ ...c }));
  }

  legal(seat: number): Legal {
    if (this.phase !== "turn" || !this.actors.includes(seat)) return {};
    return {
      play: {
        min: 1,
        max: Math.min(maxPlay, this.sit(seat)!.hand.length),
        ...(!this.rank && { ranks: this.ranks() }),
      },
      liar: !!this.last,
    };
  }
}
