// Kugelpoker: Handbewertung und Ansagen. Rein, ohne IO – Server, TV und Handy nutzen dasselbe.
import { fullRanks, type Suit, type TableRank } from "./deck.ts";
import { rankNames, rankPlurals } from "./text.ts";

export const ante = 1; // Kugeln, die jeder zu Beginn einer Hand einlegt
export const maxBullets = 6; // mehr passt nicht in die Trommel
export const holeCards = 2;
export const boardCards = 5;
export const pokerSeats = { min: 2, max: 6 };

export type PlayingCard = { rank: TableRank; suit: Suit };
export type Street = "preflop" | "flop" | "turn" | "river" | "showdown";
// Wie viele Gemeinschaftskarten nach dieser Setzrunde liegen.
export const streetBoard: Record<Street, number> = { preflop: 0, flop: 3, turn: 4, river: 5, showdown: 5 };
export const streetNames: Record<Street, string> = {
  preflop: "Vor dem Flop",
  flop: "Flop",
  turn: "Turn",
  river: "River",
  showdown: "Showdown",
};

// Kategorien aufsteigend. Ein Ergebnis vergleicht sich lexikografisch über `score`.
export const categories = [
  "Höchste Karte",
  "Paar",
  "Zwei Paare",
  "Drilling",
  "Straße",
  "Flush",
  "Full House",
  "Vierling",
  "Straight Flush",
] as const;

export type HandValue = {
  category: number; // Index in `categories`
  score: number[]; // [Kategorie, Wertungen absteigend …] – größer ist besser
  best: number[]; // Indizes der Eingabekarten, die die Wertung bilden (höchstens fünf)
};

const value = (rank: TableRank) => fullRanks.indexOf(rank) + 2; // 2 … 14 (Ass)
const rankOf = (v: number) => fullRanks[(v === 1 ? 14 : v) - 2];

// Bewertung von höchstens fünf Karten. Straße und Flush brauchen genau fünf.
function rate(cards: readonly PlayingCard[], index: readonly number[]): HandValue {
  const vals = cards.map((c) => value(c.rank));
  const groups = new Map<number, number[]>();
  vals.forEach((v, i) => groups.set(v, [...(groups.get(v) ?? []), index[i]]));
  // Gruppen nach Größe, dann Wert sortiert: [[Wert, Indizes], …]
  const sorted = [...groups].sort((a, b) => b[1].length - a[1].length || b[0] - a[0]);
  const sizes = sorted.map((g) => g[1].length);
  const order = sorted.map((g) => g[0]);
  const five = cards.length === 5;
  const flush = five && cards.every((c) => c.suit === cards[0].suit);
  const distinct = [...new Set(vals)].sort((a, b) => b - a);
  let straight = 0;
  if (five && distinct.length === 5) {
    if (distinct[0] - distinct[4] === 4) straight = distinct[0];
    else if (distinct.join() === "14,5,4,3,2") straight = 5; // Ass unten: A-2-3-4-5
  }
  const all = [...index];
  if (straight && flush) return { category: 8, score: [8, straight], best: all };
  if (sizes[0] === 4) return { category: 7, score: [7, ...order], best: all };
  if (sizes[0] === 3 && sizes[1] === 2) return { category: 6, score: [6, ...order], best: all };
  if (flush) return { category: 5, score: [5, ...distinct], best: all };
  if (straight) return { category: 4, score: [4, straight], best: all };
  // Bei Drilling, Paaren und hoher Karte zählen nur die Gruppen; Beikarten entscheiden als Kicker.
  const used = (n: number) => sorted.slice(0, n).flatMap((g) => g[1]);
  if (sizes[0] === 3) return { category: 3, score: [3, ...order], best: used(1) };
  if (sizes[0] === 2 && sizes[1] === 2) return { category: 2, score: [2, ...order], best: used(2) };
  if (sizes[0] === 2) return { category: 1, score: [1, ...order], best: used(1) };
  return { category: 0, score: [0, ...order], best: used(1) };
}

export function compare(a: HandValue, b: HandValue) {
  for (let i = 0; i < Math.max(a.score.length, b.score.length); i++) {
    const d = (a.score[i] ?? 0) - (b.score[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

// Beste Fünferkombination aus bis zu sieben Karten (bei weniger Karten: alle).
export function evaluate(cards: readonly PlayingCard[]): HandValue {
  const n = cards.length;
  if (n <= 5) return rate(cards, cards.map((_, i) => i));
  let best: HandValue | undefined;
  const pick = (start: number, chosen: number[]) => {
    if (chosen.length === 5) {
      const v = rate(
        chosen.map((i) => cards[i]),
        chosen,
      );
      if (!best || compare(v, best) > 0) best = v;
      return;
    }
    for (let i = start; i <= n - (5 - chosen.length); i++) pick(i + 1, [...chosen, i]);
  };
  pick(0, []);
  return best!;
}

// Deutsche Ansage: „Zwei Paare: Damen und Fünfen“, „Straße bis Zehn“.
export function handName(v: HandValue): string {
  const [cat, a, b] = v.score;
  const one = (x: number) => rankNames[rankOf(x)];
  const many = (x: number) => rankPlurals[rankOf(x)];
  switch (cat) {
    case 0:
      return "Höchste Karte: " + one(a);
    case 1:
      return "Paar " + many(a);
    case 2:
      return "Zwei Paare: " + many(a) + " und " + many(b);
    case 3:
      return "Drilling " + many(a);
    case 4:
      return "Straße bis " + one(a);
    case 5:
      return "Flush, " + one(a) + " hoch";
    case 6:
      return "Full House: " + many(a) + " über " + many(b);
    case 7:
      return "Vierling " + many(a);
    default:
      return a === 14 ? "Royal Flush" : "Straight Flush bis " + one(a);
  }
}

// Chance, dass ein frisch geladener Revolver mit `bullets` Kugeln feuert.
export function risk(bullets: number) {
  return bullets >= maxBullets ? "sicherer Tod" : bullets + " zu 6";
}
