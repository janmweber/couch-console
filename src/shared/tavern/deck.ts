// Kartenbluff: Ränge, Deck und Wahrheitsprüfung. Rein, ohne IO – Server und Clients nutzen dasselbe.
import type { DeckVariant } from "./types.ts";

// Werte des echten 52er-Blatts, aufsteigend. Klassisch nutzt davon nur Ass, König und Dame.
export const fullRanks = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "jack", "queen", "king", "ace"] as const;
export type TableRank = (typeof fullRanks)[number];
export type DeckRank = TableRank | "joker" | "devil" | "master" | "chaos";
export const tableRanks: readonly TableRank[] = ["ace", "king", "queen"];

// Echtes Deck: vier Farben, je ein Exemplar pro Wert – also genau vier echte Treffer je Tischwert.
export type Suit = "spades" | "hearts" | "diamonds" | "clubs";
export const suits: readonly Suit[] = ["spades", "hearts", "diamonds", "clubs"];
export type DeckCards = "classic" | "full";
export const fullHits = suits.length;
export const fullSeats = { min: 2, max: 6 };
export function fullDeck(jokers = false): { rank: DeckRank; suit?: Suit }[] {
  const cards: { rank: DeckRank; suit?: Suit }[] = [];
  for (const suit of suits) for (const rank of fullRanks) cards.push({ rank, suit });
  if (jokers) cards.push({ rank: "joker" }, { rank: "joker" });
  return cards;
}
// Klassisches Lügen: Skatblatt (Sieben bis Ass) oder das ganze 52er-Blatt, jeweils ohne Joker.
export const liesRanks: Record<DeckCards, readonly TableRank[]> = {
  classic: fullRanks.slice(fullRanks.indexOf("7")),
  full: fullRanks,
};
export function liesDeck(cards: DeckCards) {
  return suits.flatMap((suit) => liesRanks[cards].map((rank) => ({ rank, suit })));
}
// Kartenzahl je Platz beim kompletten Verteilen: ab dem Startspieler je eine mehr, Differenz höchstens 1.
export function shares(total: number, players: number): number[] {
  return Array.from({ length: players }, (_, i) => Math.floor(total / players) + (i < total % players ? 1 : 0));
}
export const handSize = 5; // Klassisch und Teufelskarte
export const maxPlay = 3;
export const deckSeats = { min: 2, max: 4 };

// Sonderkarten mit eigener Wirkung, wenn sie aufgedeckt werden.
export type Effect = "devil" | "master" | "chaos";
export function effectOf(cards: readonly DeckRank[]): Effect | undefined {
  return cards.find((c): c is Effect => c === "devil" || c === "master" || c === "chaos");
}

// Varianten mit Revolver; „lies“ hat eigene Regeln (`src/server/tavern/lies.ts`).
export type RevolverVariant = Exclude<DeckVariant, "lies">;
export const variantRules: Record<
  RevolverVariant,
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

export function deckFor(variant: RevolverVariant = "basic"): DeckRank[] {
  return variantRules[variant].deck();
}

export function matches(rank: DeckRank, table: TableRank) {
  return rank === table || rank === "joker";
}

export function truthful(cards: readonly DeckRank[], table: TableRank) {
  return cards.every((c) => matches(c, table));
}
