import type { DeckRank } from "./deck.ts";
import type { TavernMode } from "./types.ts";

export const title = "Zur letzten Kugel";

export const rankNames: Record<DeckRank, string> = {
  ace: "Ass",
  king: "König",
  queen: "Dame",
  joker: "Joker",
  devil: "Teufel",
  master: "Meister",
  chaos: "Chaos",
};
export const rankLetters: Record<DeckRank, string> = {
  ace: "A",
  king: "K",
  queen: "D",
  joker: "★",
  devil: "T",
  master: "M",
  chaos: "C",
};

export const modes: readonly {
  mode: TavernMode;
  name: string;
  info: string;
  variants: { id: string; name: string; info: string }[];
}[] = [
  {
    mode: "deck",
    name: "Kartenbluff",
    info: "Karten verdeckt legen, Lügner entlarven, Revolver",
    variants: [
      { id: "basic", name: "Klassisch", info: "20 Karten · 5 auf die Hand · 1–3 legen" },
      { id: "devil", name: "Teufelskarte", info: "Wer den Teufel aufdeckt, lässt alle schießen" },
      { id: "chaos", name: "Chaos", info: "12 Karten · auf Gegner schießen" },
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
  { mode: "poker", name: "Kugelpoker", info: "Kugeln statt Chips", variants: [] },
  { mode: "slots", name: "Bluff-Automat", info: "Herzen ansagen, Todesdrehung", variants: [] },
];

export function count(n: number, one: string, many: string) {
  return n + " " + (n === 1 ? one : many);
}
