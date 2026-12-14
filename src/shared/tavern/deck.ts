// Kartenbluff: Ränge, Deck und Wahrheitsprüfung. Rein, ohne IO – Server und Clients nutzen dasselbe.
import type { DeckVariant } from "./types.ts";

export type TableRank = "ace" | "king" | "queen";
export type DeckRank = TableRank | "joker" | "devil" | "master" | "chaos";
export const tableRanks: readonly TableRank[] = ["ace", "king", "queen"];
export const handSize = 5; // Klassisch und Teufelskarte
export const maxPlay = 3;
export const deckSeats = { min: 2, max: 4 };

// Sonderkarten mit eigener Wirkung, wenn sie aufgedeckt werden.
export type Effect = "devil" | "master" | "chaos";
export function effectOf(cards: readonly DeckRank[]): Effect | undefined {
  return cards.find((c): c is Effect => c === "devil" || c === "master" || c === "chaos");
}

export const variantRules: Record<
  DeckVariant,
  { hand: number; maxPlay: number; ranks: readonly TableRank[]; deck: () => DeckRank[] }
> = {
  basic: { hand: handSize, maxPlay, ranks: tableRanks, deck: () => classic() },
  // Der Teufel kommt zum Klassik-Deck dazu (21 Karten); zu viert bleibt eine Karte ungeteilt. [Annahme A3]
  devil: { hand: handSize, maxPlay, ranks: tableRanks, deck: () => [...classic(), "devil"] },
  chaos: {
    hand: 3,
    maxPlay: 1,
    ranks: ["king", "queen"],
    deck: () => [
      ...Array<DeckRank>(5).fill("king"),
      ...Array<DeckRank>(5).fill("queen"),
      "master",
      "chaos",
    ],
  },
};

function classic(): DeckRank[] {
  return [
    ...Array<DeckRank>(6).fill("ace"),
    ...Array<DeckRank>(6).fill("king"),
    ...Array<DeckRank>(6).fill("queen"),
    "joker",
    "joker",
  ];
}

export function deckFor(variant: DeckVariant = "basic"): DeckRank[] {
  return variantRules[variant].deck();
}

export function matches(rank: DeckRank, table: TableRank) {
  return rank === table || rank === "joker";
}

export function truthful(cards: readonly DeckRank[], table: TableRank) {
  return cards.every((c) => matches(c, table));
}
