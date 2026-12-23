import { numberOf } from "../../../shared/casino/roulette.ts";

// Maße des Tableaus in Szeneneinheiten, Ursprung oben links. Oben ist die Seite des Croupiers. Ohne three, damit
// auch eine flache 2D-Bühne darauf zeichnen kann.
export const board = { w: 6.2, h: 2.7 };
const zero = 0.5;
const cell = { w: (board.w - zero) / 12, h: 0.56 };
const dozenH = 0.5;
const outerY = 3 * cell.h + dozenH;
const outer = ["low", "even", "red", "black", "odd", "high"];

export type Rect = { x: number; y: number; w: number; h: number };
export function rectOf(spot: string): Rect {
  const n = numberOf(spot);
  if (n === 0) return { x: 0, y: 0, w: zero, h: 3 * cell.h };
  if (n !== undefined)
    return { x: zero + Math.floor((n - 1) / 3) * cell.w, y: (2 - ((n - 1) % 3)) * cell.h, w: cell.w, h: cell.h };
  if (spot[0] === "d" && spot.length === 2)
    return { x: zero + (Number(spot[1]) - 1) * 4 * cell.w, y: 3 * cell.h, w: 4 * cell.w, h: dozenH };
  return { x: zero + outer.indexOf(spot) * 2 * cell.w, y: outerY, w: 2 * cell.w, h: board.h - outerY };
}
