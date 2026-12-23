import {
  effectOf,
  fullDeck,
  fullHits,
  fullRanks,
  shares,
  suits,
  truthful,
  variantRules,
  type DeckCards,
  type DeckRank,
  type Effect,
  type RevolverVariant,
  type Suit,
  type TableRank,
} from "../../shared/tavern/deck.ts";
import {
  accuseMs,
  aimMs,
  bangMs,
  chaosMs,
  clickMs,
  dealMs,
  devilMs,
  flipMs,
  forcedMs,
  offlineTurnMs,
  playMs,
  roundEndMs,
  spinMs,
  suspenseMs,
  triggerMs,
  turnToMs,
  verdictMs,
  victoryMs,
} from "../../shared/tavern/timing.ts";
import type {
  Card,
  DeckTable,
  Legal,
  TavernPhase,
  TavernSeat,
} from "../../shared/tavern/types.ts";
import type { Director, Step } from "./director.ts";
import { load, peek, pull, type Revolver } from "./revolver.ts";
import { shuffle, type Rng } from "./rng.ts";
import { nextSeat, seatFrom } from "./table.ts";
import { aimAutopilot, deckAutopilot } from "./autopilot.ts";

export type Sit = {
  seat: number;
  name: string;
  character: number;
  alive: boolean;
  out?: "shot" | "forfeit";
  hand: Card[];
  revolver: Revolver;
};
type ShotState = {
  shooter: number;
  target: number;
  revealed: boolean; // Ziel öffentlich (Selbstschuss sofort, Gegnerschuss ab Beat „aim“)
  result?: "click" | "bang";
  chamber?: number;
};

const rankOrder: DeckRank[] = ["ace", "king", "queen", "joker", "devil", "master", "chaos"];
// Echtes Deck: nach Wert (2 … Ass), dann Farbe; Joker ans Ende.
const fullValue = (c: Card) => (c.rank === "joker" ? 99 : fullRanks.indexOf(c.rank as TableRank));
function fullOrder(a: Card, b: Card) {
  return fullValue(a) - fullValue(b) || suits.indexOf(a.suit!) - suits.indexOf(b.suit!);
}

// Kartenbluff (Klassisch, Teufelskarte, Chaos). Alle Eingaben sind bereits auf Spiel-ID und Zugzähler geprüft.
export class DeckGame {
  phase: TavernPhase = "deal";
  round = 0;
  turn = 1;
  tableRank: TableRank = "ace";
  actors: number[] = [];
  forced = false;
  autopilot?: number;
  winner?: number | null;
  readonly sits: Sit[];
  readonly order: number[];
  private pile = 0;
  private last?: { seat: number; cards: Card[] };
  private reveal?: {
    seat: number;
    accuser: number;
    forced: boolean;
    cards: DeckRank[];
    suits?: (Suit | null)[];
    flipped: boolean;
    judged: boolean;
    truthful: boolean;
    effect?: Effect;
  };
  private shots?: ShotState[];
  private shotOrder: number[] = []; // Auflösungsreihenfolge der Schützen
  private starter = 0;
  private readonly director: Director;
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  private readonly rng: Rng;
  private readonly clockMs: number;
  readonly variant: RevolverVariant;
  // Echtes 52er-Deck (nur Klassisch): komplett verteilt, fester zufälliger Tischwert je Runde.
  readonly full: boolean;
  readonly jokers: boolean;

  constructor(
    players: { seat: number; name: string; character: number }[],
    options: {
      director: Director;
      notify: () => void;
      online: (seat: number) => boolean;
      rng: Rng;
      clockMs: number;
      variant?: RevolverVariant;
      cards?: DeckCards;
      jokers?: boolean;
    },
  ) {
    this.variant = options.variant ?? "basic";
    this.full = this.variant === "basic" && options.cards === "full";
    this.jokers = this.full && !!options.jokers;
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
      revolver: load(this.rng),
    }));
    this.order = this.sits.map((s) => s.seat);
  }

  begin(starter?: number) {
    this.starter =
      starter !== undefined && this.order.includes(starter)
        ? starter
        : this.order[this.rng.int(this.order.length)];
    this.deal();
  }

  sit(seat: number) {
    return this.sits.find((s) => s.seat === seat);
  }
  private alive = (seat: number) => !!this.sit(seat)?.alive;
  private holding = (seat: number) => {
    const s = this.sit(seat);
    return !!s?.alive && s.hand.length > 0;
  };

  private deal() {
    this.round++;
    this.turn++;
    this.phase = "deal";
    this.actors = [];
    this.forced = false;
    this.last = undefined;
    this.reveal = undefined;
    this.shots = undefined;
    this.pile = 0;
    if (this.full) this.dealFull();
    else this.dealClassic();
    this.director.play([{ kind: "deal", ms: dealMs }], () =>
      this.startTurn(this.starter),
    );
  }

  private dealClassic() {
    const rules = variantRules[this.variant];
    this.tableRank = rules.ranks[this.rng.int(rules.ranks.length)];
    const ranks = shuffle(this.rng, rules.deck());
    // Zufällige IDs, unabhängig vom Rang: eine ID verrät nie die Karte.
    const ids = shuffle(
      this.rng,
      ranks.map((_, i) => i),
    );
    let k = 0;
    for (const s of this.sits) {
      s.hand = [];
      if (!s.alive) continue;
      for (let j = 0; j < rules.hand; j++, k++)
        s.hand.push({ id: this.round + "." + ids[k], rank: ranks[k] });
      s.hand.sort(
        (a, b) => rankOrder.indexOf(a.rank) - rankOrder.indexOf(b.rank),
      );
    }
  }

  // Echtes Deck: alle Karten gemischt und reihum komplett verteilt, ab dem Startspieler je eine mehr.
  private dealFull() {
    this.tableRank = fullRanks[this.rng.int(fullRanks.length)];
    const cards = shuffle(this.rng, fullDeck(this.jokers));
    const ids = shuffle(
      this.rng,
      cards.map((_, i) => i),
    );
    const start = this.order.indexOf(this.starter);
    const players = this.order
      .map((_, i) => this.order[(start + i) % this.order.length])
      .filter(this.alive);
    const count = shares(cards.length, players.length);
    for (const s of this.sits) s.hand = [];
    let k = 0;
    players.forEach((seat, i) => {
      const s = this.sit(seat)!;
      for (let j = 0; j < count[i]; j++, k++)
        s.hand.push({ id: this.round + "." + ids[k], rank: cards[k].rank, suit: cards[k].suit });
      s.hand.sort(fullOrder);
    });
  }

  private startTurn(seat: number) {
    this.phase = "turn";
    this.actors = [seat];
    this.turn++;
    const others = this.sits.some(
      (s) => s.alive && s.seat !== seat && s.hand.length > 0,
    );
    this.forced = !!this.last && !others;
    const ms = this.forced
      ? forcedMs
      : this.clockMs || (this.online(seat) ? 0 : offlineTurnMs);
    if (ms) this.director.deadline(ms, () => this.expire(seat));
    else this.director.cancel();
    this.notify();
  }

  // Zeitablauf im Zug: Autopilot spielt wie ein echter Zug.
  private expire(seat: number) {
    const s = this.sit(seat);
    if (!s || this.phase !== "turn" || this.actors[0] !== seat) return;
    const move = deckAutopilot(s.hand, this.tableRank, this.forced, this.rng, !!this.last);
    this.autopilot = seat;
    if (move.type === "liar" && this.last) this.accuse(seat, this.forced);
    else if (move.type === "play") this.play(seat, move.cards, true);
  }

  // Wird regelmäßig aufgerufen: Offline-Frist, wenn ohne Uhr gespielt wird.
  presence() {
    const actor = this.actors[0];
    if (
      this.phase === "turn" &&
      actor !== undefined &&
      !this.director.waiting &&
      !this.online(actor)
    ) {
      this.director.deadline(offlineTurnMs, () => this.expire(actor));
      this.notify();
    }
  }

  play(seat: number, cards: unknown, auto = false): boolean {
    if (this.phase !== "turn" || this.actors[0] !== seat || this.forced)
      return false;
    const s = this.sit(seat)!;
    if (
      !Array.isArray(cards) ||
      cards.length < 1 ||
      cards.length > variantRules[this.variant].maxPlay ||
      new Set(cards).size !== cards.length ||
      !cards.every((id) => s.hand.some((c) => c.id === id))
    )
      return false;
    // Der Teufel darf nur allein gelegt werden.
    if (cards.length > 1 && s.hand.some((c) => c.rank === "devil" && cards.includes(c.id))) return false;
    if (!auto) this.autopilot = undefined;
    const played = s.hand.filter((c) => cards.includes(c.id));
    s.hand = s.hand.filter((c) => !cards.includes(c.id));
    this.last = { seat, cards: played };
    this.pile += played.length;
    this.actors = [];
    this.turn++;
    this.director.cancel();
    this.director.play([{ kind: "play", seat, ms: playMs }], () =>
      this.advance(seat),
    );
    return true;
  }

  // Nach einem Zug: nächster Spieler mit Karten, sonst Pflichtprüfung.
  private advance(from: number) {
    const next = nextSeat(this.order, from, this.holding);
    if (next !== undefined) return this.startTurn(next);
    if (this.last) {
      const accuser = nextSeat(this.order, this.last.seat, this.alive);
      if (accuser !== undefined) return this.accuse(accuser, true);
    }
    this.endRound(from);
  }

  liar(seat: number): boolean {
    if (this.phase !== "turn" || this.actors[0] !== seat || !this.last)
      return false;
    this.autopilot = undefined;
    this.accuse(seat, this.forced);
    return true;
  }

  private accuse(accuser: number, forced: boolean) {
    const last = this.last!;
    this.phase = "reveal";
    this.actors = [];
    this.forced = false;
    this.turn++;
    this.director.cancel();
    const cards = last.cards.map((c) => c.rank);
    const effect = this.variant === "basic" ? undefined : effectOf(cards);
    const reveal: NonNullable<DeckGame["reveal"]> = (this.reveal = {
      seat: last.seat,
      accuser,
      forced,
      cards,
      suits: this.full ? last.cards.map((c) => c.suit ?? null) : undefined,
      flipped: false,
      judged: false,
      truthful: truthful(cards, this.tableRank),
      effect,
    });
    const steps: Step[] = [
      { kind: "accuse", seat: last.seat, ms: accuseMs },
      {
        kind: "flip",
        seat: last.seat,
        ms: flipMs * cards.length,
        run: () => (reveal.flipped = true),
      },
    ];
    // Wer nach dem Aufdecken schießt – in Sitzreihenfolge ab dem Ausspielenden.
    const fromPlayer = this.order
      .map((_, i) => this.order[(this.order.indexOf(last.seat) + i) % this.order.length])
      .filter(this.alive);
    if (effect === "devil") {
      // Alle anderen Lebenden drücken auf sich selbst ab, auch der Ankläger.
      steps.push({ kind: "devil", seat: last.seat, ms: devilMs });
      return this.director.play(steps, () => this.arm(fromPlayer.filter((s) => s !== last.seat)));
    }
    if (effect === "chaos") {
      steps.push({ kind: "chaos", seat: last.seat, ms: chaosMs });
      return this.director.play(steps, () => this.aimAt(fromPlayer));
    }
    if (effect === "master") {
      steps.push({ kind: "verdict", seat: last.seat, ms: verdictMs, run: () => (reveal.judged = true) });
      return this.director.play(steps, () => this.aimAt([last.seat]));
    }
    // Klassisch: wahr ⇒ Ankläger schießt auf sich. Chaos: wahr ⇒ Beschuldigter schießt auf einen Gegner,
    // gelogen ⇒ Ankläger schießt auf einen Gegner. [Annahme A4]
    const chaos = this.variant === "chaos";
    const shooter = reveal.truthful !== chaos ? accuser : last.seat;
    steps.push({ kind: "verdict", seat: shooter, ms: verdictMs, run: () => (reveal.judged = true) });
    this.director.play(steps, () => (chaos ? this.aimAt([shooter]) : this.arm([shooter])));
  }

  // Selbstschüsse: alle Schützen halten gleichzeitig ab, aufgelöst wird in der gegebenen Reihenfolge.
  private arm(shooters: number[]) {
    const ready = shooters.filter(this.alive);
    if (!ready.length) return this.endRound(shooters[0] ?? this.order[0]);
    this.phase = "trigger";
    this.actors = [...ready];
    this.shotOrder = [...ready];
    this.shots = ready.map((s) => ({ shooter: s, target: s, revealed: true }));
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

  // Chaos: Schützen wählen geheim je ein lebendes Ziel und drücken damit zugleich ab.
  private aimAt(shooters: number[]) {
    const ready = shooters.filter(this.alive);
    if (!ready.length || this.sits.filter((s) => s.alive).length < 2)
      return this.endRound(shooters[0] ?? this.order[0]);
    this.phase = "aim";
    this.actors = [...ready];
    this.shotOrder = [...ready];
    this.shots = [];
    this.turn++;
    this.director.deadline(aimMs, () => {
      this.autopilot = this.actors[0];
      for (const seat of this.actors)
        this.shots!.push({ shooter: seat, target: aimAutopilot(this.targets(seat), this.rng), revealed: false });
      this.actors = [];
      this.resolve();
    });
    this.notify();
  }

  private targets(seat: number) {
    return this.order.filter((s) => s !== seat && this.alive(s));
  }

  aim(seat: number, target: unknown): boolean {
    if (this.phase !== "aim" || !this.actors.includes(seat)) return false;
    if (typeof target !== "number" || !this.targets(seat).includes(target)) return false;
    this.autopilot = undefined;
    this.shots!.push({ shooter: seat, target, revealed: false });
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
    const shots = [...(this.shots ?? [])].sort(
      (a, b) => this.shotOrder.indexOf(a.shooter) - this.shotOrder.indexOf(b.shooter),
    );
    this.shots = shots;
    this.phase = "resolve";
    this.actors = [];
    this.turn++;
    const steps: Step[] = [];
    const [lo, hi] = suspenseMs;
    for (const shot of shots) {
      const shooter = this.sit(shot.shooter)!;
      const result = peek(shooter.revolver);
      if (shot.target === shot.shooter) steps.push({ kind: "spin", seat: shot.target, ms: spinMs });
      // Schuss auf Gegner: der Schütze dreht sich zum Ziel, erst jetzt wird das Ziel öffentlich.
      else steps.push({ kind: "aim", seat: shot.shooter, ms: turnToMs, run: () => (shot.revealed = true) });
      steps.push(
        { kind: "suspense", seat: shot.target, ms: lo + this.rng.int(hi - lo + 1) },
        {
          kind: result,
          seat: shot.target,
          ms: result === "bang" ? bangMs : clickMs,
          run: () => {
            shot.result = pull(shooter.revolver);
            if (shot.result !== "bang") return;
            shot.chamber = shooter.revolver.pulls;
            // Wer auf einen Gegner gefeuert hat, lädt neu: frische Kugel, Trommel von vorn. [Annahme A9]
            if (shot.target !== shot.shooter) shooter.revolver = load(this.rng);
            const target = this.sit(shot.target)!;
            if (!target.alive) return;
            target.alive = false;
            target.out = "shot";
            target.hand = [];
          },
        },
      );
    }
    this.director.play(steps, () => {
      const r = this.reveal;
      // Startspieler der nächsten Runde (6.3): nach dem Teufel der Nächste nach dem Ausspielenden,
      // sonst der (letzte) Getroffene bzw. Schütze.
      const ref =
        r?.effect === "devil"
          ? (nextSeat(this.order, r.seat, this.alive) ?? r.seat)
          : (shots.at(-1)?.target ?? this.order[0]);
      this.endRound(ref);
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
    this.forced = false;
    this.turn++;
    this.winner = alive.length === 1 ? alive[0].seat : null;
    this.director.play(
      [{ kind: "victory", seat: this.winner ?? undefined, ms: victoryMs }],
      () => {},
    );
  }

  // Host lässt einen dauerhaft getrennten Spieler aufgeben (nur in Eingabephasen).
  forfeit(seat: number): boolean {
    const s = this.sit(seat);
    if (!s?.alive || (this.phase !== "turn" && this.phase !== "trigger" && this.phase !== "aim"))
      return false;
    s.alive = false;
    s.out = "forfeit";
    s.hand = [];
    if (this.sits.filter((x) => x.alive).length <= 1) {
      this.finish();
      return true;
    }
    if (this.phase === "trigger" || this.phase === "aim") {
      this.actors = this.actors.filter((a) => a !== seat);
      this.shots = this.shots?.filter((x) => x.shooter !== seat && x.target !== seat);
      if (!this.actors.length) {
        this.director.cancel();
        if (this.shots?.length) this.resolve();
        else this.endRound(seat);
      } else this.notify();
      return true;
    }
    if (this.last?.seat === seat) this.last = undefined;
    const actor = this.actors[0];
    if (actor === undefined) this.notify(); // Karten fliegen gerade, `advance` folgt
    else {
      this.director.cancel();
      if (actor === seat) this.advance(seat);
      else this.startTurn(actor);
    }
    return true;
  }

  // Öffentliche Sicht auf den Tisch: nur, was jeder sehen darf.
  table(): DeckTable {
    const r = this.reveal;
    return {
      tableRank: this.tableRank,
      pile: this.pile,
      full: this.full ? { hits: fullHits, jokers: this.jokers ? 2 : 0 } : undefined,
      last: this.last && { seat: this.last.seat, count: this.last.cards.length },
      reveal: r && {
        seat: r.seat,
        accuser: r.accuser,
        forced: r.forced,
        count: r.cards.length,
        cards: r.flipped ? [...r.cards] : undefined,
        suits: r.flipped && r.suits ? [...r.suits] : undefined,
        truthful: r.judged && !r.effect ? r.truthful : undefined,
        effect: r.flipped ? r.effect : undefined,
      },
      shots: this.shots?.map((s) => ({
        shooter: s.shooter,
        target: s.revealed ? s.target : undefined,
        result: s.result,
        chamber: s.chamber,
      })),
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
      pulls: s.revolver.pulls,
      cards: s.hand.length,
    }));
  }

  // Eigenes Ziel – nur für den Schützen selbst.
  aimOf(seat: number): number | undefined {
    return this.shots?.find((s) => s.shooter === seat)?.target;
  }

  hand(seat: number): Card[] | undefined {
    return this.sit(seat)?.hand.map((c) => (c.suit ? { id: c.id, rank: c.rank, suit: c.suit } : { id: c.id, rank: c.rank }));
  }

  legal(seat: number): Legal {
    if (!this.actors.includes(seat)) return {};
    if (this.phase === "trigger") return { trigger: true };
    if (this.phase === "aim") return { aim: this.targets(seat) };
    if (this.phase !== "turn") return {};
    if (this.forced) return { liar: true, forcedLiar: true };
    const cards = this.sit(seat)!.hand.length;
    return {
      play: {
        min: 1,
        max: Math.min(variantRules[this.variant].maxPlay, cards),
        ...(this.variant === "devil" && { devilAlone: true }),
      },
      liar: !!this.last,
    };
  }
}
