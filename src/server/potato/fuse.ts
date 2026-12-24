// Zündzeit: vier unabhängig gezogene Abschnitte, einer je Hitzestufe (Spec 1.3). Ein Stufenwechsel verrät deshalb nichts
// über das, was noch kommt.
import type { Heat, PotatoMode } from "../../shared/potato.ts";
import type { Rng } from "../tavern/rng.ts";

export type Fuse = readonly [number, number, number, number]; // Ticks zu 100 ms

const hurry = 0.75; // im K.O. kürzer, damit Ausgeschiedene nicht zu lange warten

export function makeFuse(rng: Rng, mode: PotatoMode): Fuse {
  // Stufe 3: nach 2 s ist die Gefahr in jedem Tick gleich groß, bis zur Obergrenze von 12 s.
  let extra = 0;
  while (extra < 100 && rng.int(40) !== 0) extra++;
  const parts: Fuse = [60 + rng.int(71), 50 + rng.int(61), 40 + rng.int(61), 20 + extra];
  if (mode === "single") return parts;
  const [a, b, c, d] = parts;
  const short = (ticks: number) => Math.round(ticks * hurry);
  return [short(a), short(b), short(c), short(d)];
}

export function heatAt([a, b, c]: Fuse, burnt: number): Heat {
  return burnt < a ? 0 : burnt < a + b ? 1 : burnt < a + b + c ? 2 : 3;
}

export const isOver = (fuse: Fuse, burnt: number) => burnt >= fuse.reduce((sum, part) => sum + part, 0);
