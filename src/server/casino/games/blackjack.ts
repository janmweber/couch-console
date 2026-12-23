import {
  blackjackQuote,
  dealerStands,
  dealMs,
  handValue,
  isBlackjack,
  turnMs,
  type BlackjackView,
  type Card,
  type HandState,
} from "../../../shared/casino/blackjack.ts";
import { awayTurnMs, payoutOf, slipSum, type Slip, type TableStage } from "../../../shared/casino/types.ts";
import { fullRanks, suits } from "../../../shared/tavern/deck.ts";
import { shuffle } from "../../tavern/rng.ts";
import type { TableCtx, TableModule, TableRound } from "./types.ts";

type Hand = { seat: number; cards: Card[]; stake: number; doubled: boolean; state: HandState };
type BeatName = NonNullable<BlackjackView["beat"]>["name"];

const settleMs = 900; // Pause zwischen zwei Händen, damit die letzte Karte zu sehen ist
const revealMs = 900; // Schritt des Croupiers: aufdecken oder ziehen
const closeMs = 1_500; // letzter Blick auf den Croupier vor der Auszahlung

// Blackjack „21“ ohne Teilen: je Runde ein frisch gemischtes Deck. Verdeckte Karte und Stapel bleiben hier.
class BlackjackRound implements TableRound {
  readonly ctx: TableCtx;
  #deck: Card[] = [];
  #dealer: Card[] = [];
  #open = false; // zweite Karte des Croupiers aufgedeckt
  #hands: Hand[] = [];
  #beat?: { name: BeatName; elapsed: number; total: number };
  #dealt = 0;
  #turn?: { n: number; hand: Hand; left: number };
  #turns = 0;
  #pause = 0;

  constructor(ctx: TableCtx) {
    this.ctx = ctx;
  }

  get voidable() {
    return this.#beat?.name !== "dealer";
  }

  start(slips: ReadonlyMap<number, Slip>) {
    this.#deck = shuffle(
      this.ctx.rng,
      suits.flatMap((suit) => fullRanks.map((rank): Card => ({ rank, suit }))),
    );
    this.#hands = [...slips]
      .sort(([a], [b]) => a - b)
      .map(([seat, slip]) => ({ seat, cards: [], stake: slipSum(slip), doubled: false, state: "wait" }));
    this.enter("deal", dealMs);
  }

  tick(ms: number) {
    const beat = this.#beat;
    if (!beat) return "same";
    beat.elapsed += ms;
    if (beat.name === "deal") return this.deal(beat.elapsed, beat.total);
    if (beat.name === "turns") return this.wait(ms);
    if (beat.elapsed < beat.total) return "same";
    return this.dealerStep();
  }

  act(seat: number, move: unknown) {
    const turn = this.#turn;
    if (!turn || turn.hand.seat !== seat || !move || typeof move !== "object") return false;
    const { type, turn: n } = move as Record<string, unknown>;
    if (n !== turn.n) return false; // Doppeltipp oder verspätete Eingabe
    const { hand } = turn;
    if (type === "stand") hand.state = "stand";
    else if (type === "hit") this.draw(hand);
    else if (type === "double") {
      if (hand.cards.length !== 2 || !this.ctx.raise(seat, hand.stake)) return false;
      hand.stake *= 2;
      hand.doubled = true;
      this.draw(hand);
      if (hand.state === "turn") hand.state = "stand";
    } else return false;
    if (hand.state === "turn") this.ask(hand);
    else this.release();
    return true;
  }

  payouts() {
    return new Map(this.#hands.map((h) => [h.seat, payoutOf(h.stake, blackjackQuote(h.cards, this.#dealer))]));
  }

  view(_seat: number, stage: TableStage): BlackjackView {
    const beat = this.#beat;
    const turn = this.#turn;
    return {
      kind: "blackjack",
      beat: stage === "play" && beat ? { name: beat.name, elapsed: beat.elapsed, total: beat.total } : undefined,
      hands: this.#hands.map((h) => ({
        seat: h.seat,
        cards: h.cards.map(({ rank, suit }) => ({ rank, suit })),
        stake: h.stake,
        doubled: h.doubled,
        state: h.state,
      })),
      dealer: this.#dealer.map((card, i) => (i === 1 && !this.#open ? null : { rank: card.rank, suit: card.suit })),
      turn:
        stage === "play" && turn
          ? { n: turn.n, seat: turn.hand.seat, left: turn.left, total: turnMs, double: this.canDouble(turn.hand) }
          : undefined,
    };
  }

  private enter(name: BeatName, total: number) {
    this.#beat = { name, elapsed: 0, total };
  }

  private canDouble(hand: Hand) {
    return hand.cards.length === 2 && this.ctx.free(hand.seat) >= hand.stake;
  }

  // Zweimal reihum, der Croupier jeweils zuletzt. Jede Karte wird erst mit ihrem Austeilen bekannt.
  private deal(elapsed: number, total: number) {
    const count = this.#hands.length + 1;
    const due = Math.min(count * 2, 1 + Math.floor((elapsed / (total - 500)) * count * 2));
    if (this.#dealt < due) {
      for (; this.#dealt < due; this.#dealt++) {
        const hand = this.#hands[this.#dealt % count];
        (hand?.cards ?? this.#dealer).push(this.#deck.pop()!);
      }
      return "changed";
    }
    if (elapsed < total) return "same";
    for (const hand of this.#hands) if (isBlackjack(hand.cards)) hand.state = "blackjack";
    // Bei offenem Ass oder Zehnerwert prüft der Croupier sofort, dann endet die Runde ohne Züge.
    if (isBlackjack(this.#dealer)) this.enter("dealer", revealMs);
    else {
      this.enter("turns", turnMs);
      this.next();
    }
    return "changed";
  }

  private wait(ms: number) {
    const turn = this.#turn;
    if (turn) {
      turn.left -= ms;
      if (turn.left > 0 && this.ctx.away(turn.hand.seat) < awayTurnMs) return "same";
      turn.hand.state = "stand"; // Zeit abgelaufen oder Handy zu lange getrennt
      this.release();
      return "changed";
    }
    this.#pause -= ms;
    if (this.#pause > 0) return "same";
    this.next();
    return "changed";
  }

  private next() {
    const hand = this.#hands.find((h) => h.state === "wait");
    if (hand) {
      hand.state = "turn";
      this.ask(hand);
    } else this.enter("dealer", revealMs);
  }

  private ask(hand: Hand) {
    this.#turn = { n: ++this.#turns, hand, left: turnMs };
    this.enter("turns", turnMs);
  }

  private release() {
    this.#turn = undefined;
    this.#pause = settleMs;
  }

  private draw(hand: Hand) {
    hand.cards.push(this.#deck.pop()!);
    const { sum } = handValue(hand.cards);
    if (sum > 21) hand.state = "bust";
    else if (sum === 21) hand.state = "stand";
  }

  private dealerStep() {
    if (!this.#open) {
      this.#open = true;
      this.enter("dealer", this.dealerDraws() ? revealMs : closeMs);
      return "changed";
    }
    if (!this.dealerDraws()) return "done";
    this.#dealer.push(this.#deck.pop()!);
    this.enter("dealer", this.dealerDraws() ? revealMs : closeMs);
    return "changed";
  }

  // Bis 17, aber nur, wenn noch eine Hand davon abhängt.
  private dealerDraws() {
    return this.#hands.some((h) => h.state === "stand") && handValue(this.#dealer).sum < dealerStands;
  }
}

export const blackjack: TableModule = {
  kind: "blackjack",
  betMs: 20_000,
  spots: new Set(["hand"]),
  exclusive: false,
  open: (ctx) => new BlackjackRound(ctx),
};
