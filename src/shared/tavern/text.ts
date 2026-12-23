import type { DeckRank, Suit, TableRank } from "./deck.ts";
import type { TavernMode } from "./types.ts";

export const title = "Zur letzten Kugel";

export const rankNames: Record<DeckRank, string> = {
  "2": "Zwei",
  "3": "Drei",
  "4": "Vier",
  "5": "Fünf",
  "6": "Sechs",
  "7": "Sieben",
  "8": "Acht",
  "9": "Neun",
  "10": "Zehn",
  jack: "Bube",
  ace: "Ass",
  king: "König",
  queen: "Dame",
  joker: "Joker",
  devil: "Teufel",
  master: "Meister",
  chaos: "Chaos",
};
export const rankLetters: Record<DeckRank, string> = {
  "2": "2",
  "3": "3",
  "4": "4",
  "5": "5",
  "6": "6",
  "7": "7",
  "8": "8",
  "9": "9",
  "10": "10",
  jack: "B",
  ace: "A",
  king: "K",
  queen: "D",
  joker: "★",
  devil: "T",
  master: "M",
  chaos: "C",
};

// Mehrzahl für die Tischansage im echten Deck („Tisch: KÖNIGE“).
export const rankPlurals: Record<TableRank, string> = {
  "2": "Zweien",
  "3": "Dreien",
  "4": "Vieren",
  "5": "Fünfen",
  "6": "Sechsen",
  "7": "Siebenen",
  "8": "Achten",
  "9": "Neunen",
  "10": "Zehnen",
  jack: "Buben",
  queen: "Damen",
  king: "Könige",
  ace: "Asse",
};
export const suitSymbols: Record<Suit, string> = { spades: "♠", hearts: "♥", diamonds: "♦", clubs: "♣" };
export const suitNames: Record<Suit, string> = { spades: "Pik", hearts: "Herz", diamonds: "Karo", clubs: "Kreuz" };
export const redSuit = (suit: Suit) => suit === "hearts" || suit === "diamonds";

export const modes: readonly {
  mode: TavernMode;
  name: string;
  info: string;
  variants: { id: string; name: string; info: string }[];
}[] = [
  {
    mode: "deck",
    name: "Kartenbluff",
    info: "Karten verdeckt legen, Lügner entlarven",
    variants: [
      { id: "basic", name: "Klassisch", info: "Mit Revolver · 1–3 Karten legen" },
      { id: "devil", name: "Teufelskarte", info: "Teufel aufgedeckt: alle schießen" },
      { id: "chaos", name: "Chaos", info: "12 Karten · auf Gegner schießen" },
      { id: "lies", name: "Lügen ohne Revolver", info: "Wer lügt, nimmt den Stapel" },
    ],
  },
  {
    mode: "dice",
    name: "Würfelbluff",
    info: "Bieten, zweifeln, Gift trinken",
    variants: [
      { id: "basic", name: "Klassisch", info: "Höher bieten oder anzweifeln" },
      { id: "traditional", name: "Traditionell", info: "Einsen sind Joker · Punktgenau" },
    ],
  },
  {
    mode: "poker",
    name: "Kugelpoker",
    info: "Hold'em mit Kugeln statt Chips",
    variants: [{ id: "holdem", name: "Hold'em", info: "2 Handkarten · Einsatz 1–6 Kugeln · Verlierer drücken ab" }],
  },
  { mode: "slots", name: "Bluff-Automat", info: "Herzen ansagen, Todesdrehung", variants: [] },
];

export function count(n: number, one: string, many: string) {
  return n + " " + (n === 1 ? one : many);
}
