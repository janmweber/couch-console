import type { Suit, TableRank } from "../tavern/deck.ts";
import type { Beat } from "./types.ts";

export type Card = { rank: TableRank; suit: Suit };
export type HandState = "wait" | "turn" | "stand" | "bust" | "blackjack";
export type BlackjackHand = { seat: number; cards: Card[]; stake: number; doubled: boolean; state: HandState };

export type BlackjackView = {
  kind: "blackjack";
  beat?: Beat<"deal" | "turns" | "dealer">; // nur play; im Croupierzug je Schritt neu, die Zahl der Schritte bleibt offen
  hands: BlackjackHand[]; // nur bereits ausgeteilte Karten
  dealer: (Card | null)[]; // null = verdeckt, der Server hat den Wert noch nicht verraten
  turn?: { n: number; seat: number; left: number; total: number; double: boolean };
};

export const dealMs = 2_500;
export const turnMs = 12_000;
export const dealerStands = 17;

// Kartenwert einer Hand. `soft`: Ein Ass zählt gerade 11.
export function handValue(cards: readonly Card[]) {
  let sum = 0;
  let ace = false;
  for (const { rank } of cards) {
    if (rank === "ace") ace = true;
    sum += rank === "ace" ? 1 : Number(rank) || 10;
  }
  const soft = ace && sum <= 11;
  return { sum: soft ? sum + 10 : sum, soft };
}
export const isBlackjack = (cards: readonly Card[]) => cards.length === 2 && handValue(cards).sum === 21;

// „17“, „weich 18“, „Blackjack“, „überkauft“
export function handText(cards: readonly Card[]) {
  if (isBlackjack(cards)) return "Blackjack";
  const { sum, soft } = handValue(cards);
  return sum > 21 ? "überkauft" : (soft && sum < 21 ? "weich " : "") + sum;
}

// Quote in Hundertsteln inklusive Einsatz.
export function blackjackQuote(hand: readonly Card[], dealer: readonly Card[]) {
  const own = handValue(hand).sum;
  const house = handValue(dealer).sum;
  if (own > 21) return 0;
  if (isBlackjack(hand)) return isBlackjack(dealer) ? 100 : 250;
  if (isBlackjack(dealer)) return 0;
  return house > 21 || own > house ? 200 : own === house ? 100 : 0;
}
