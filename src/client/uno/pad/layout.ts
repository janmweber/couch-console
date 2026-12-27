// UNO: Lage der Handkarten am Handy (Spec 6), rein. Alles passt immer in die Fläche, es wird nie gescrollt.
import { colorIds, type HandCard } from "../../../shared/uno.ts";

export const cardLift = 14; // so weit steht eine spielbare Karte heraus, px
export const manyCards = 8; // darüber überlappen die Karten
const gap = 8;

export type Spot = { card: HandCard; x: number; y: number };

// Bis acht Karten ein oder zwei Reihen, darüber eine Reihe je Farbe und eine für wild. `hand` ist schon sortiert.
// Im Querformat ist wenig Höhe da: Dort reicht für acht Karten eine Reihe, wenn sie breit genug ist.
function rowsOf(hand: readonly HandCard[], width: number, height: number): HandCard[][] {
  if (hand.length <= 4) return hand.length ? [[...hand]] : [];
  if (hand.length <= manyCards) {
    if (height < 260 && width >= hand.length * 56) return [[...hand]];
    return [hand.slice(0, Math.ceil(hand.length / 2)), hand.slice(Math.ceil(hand.length / 2))];
  }
  return [...colorIds, undefined].map((color) => hand.filter((c) => c.color === color)).filter((row) => row.length);
}

export function layoutHand(hand: readonly HandCard[], width: number, height: number): { size: number; spots: Spot[] } {
  const rows = rowsOf(hand, width, height);
  if (!rows.length || width <= 0 || height <= cardLift) return { size: 0, spots: [] };
  const few = hand.length <= manyCards;
  const longest = Math.max(...rows.map((row) => row.length));
  // Wenige Karten möglichst groß und ganz sichtbar, viele überlappen auch senkrecht.
  const fits = few
    ? Math.min((width - gap * (longest - 1)) / longest, (height - cardLift - gap * (rows.length - 1)) / (1.5 * rows.length))
    : (height - cardLift) / (1.5 * (1 + 0.6 * (rows.length - 1)));
  // Nie höher als die Fläche, auch wenn es sehr eng wird.
  const size = Math.min(Math.max(few ? 72 : 56, Math.min(few ? 124 : 92, fits)), (height - cardLift) / 1.5, width);
  const high = size * 1.5;
  const down = rows.length > 1 ? Math.min(high + gap + cardLift / 2, (height - cardLift - high) / (rows.length - 1)) : 0;
  const top = cardLift + Math.max(0, (height - cardLift - high - down * (rows.length - 1)) / 2);
  const spots = rows.flatMap((row, r) => {
    const across = row.length > 1 ? Math.min(size + gap, (width - size) / (row.length - 1)) : 0;
    const left = (width - size - across * (row.length - 1)) / 2;
    return row.map((card, i) => ({ card, x: left + i * across, y: top + r * down }));
  });
  return { size, spots };
}
