import type { Slip, TableKind } from "../../shared/casino/types.ts";

// Einsatzzettel, geheim bis zum Ende der Setzphase. Nur view.ts macht daraus Ansichten.
export type Slips = {
  open: Map<number, Slip>; // einzelne Jetons in der Reihenfolge des Setzens
  last: Map<string, Slip>; // letzter gewerteter Zettel je Tisch und Platz
};

export const slipKey = (kind: TableKind, seat: number) => kind + ":" + seat;

// Fasst einzelne Jetons je Feld zusammen.
export function merge(slip: Slip): Slip {
  const sums = new Map<string, number>();
  for (const { spot, amount } of slip) sums.set(spot, (sums.get(spot) ?? 0) + amount);
  return [...sums].map(([spot, amount]) => ({ spot, amount }));
}
