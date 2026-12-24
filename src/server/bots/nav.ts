// Wegsuche und kleine Geometrie für die Bots der Echtzeitspiele. Arbeitet nur mit den öffentlichen Rasterkarten.
import { clearLine, type Solid } from "../../shared/heist.ts";
import type { Rng } from "../tavern/rng.ts";

export type Spot = { x: number; z: number };
export const far = 65_535; // nicht erreichbar

export const gap = (a: Spot, b: Spot) => Math.hypot(b.x - a.x, b.z - a.z);
export const heading = (from: Spot, to: Spot) => Math.atan2(to.z - from.z, to.x - from.x);
// Zufälliger Fehler zwischen −max und +max, damit kein Bot perfekt zielt.
export const spread = (rng: Rng, max: number) => ((rng.int(2001) - 1000) / 1000) * max;
// Stick mit voller Auslenkung von `from` nach `to` (oben am Handy = −z).
export function push(from: Spot, to: Spot) {
  const d = gap(from, to);
  return d < 1e-6 ? { x: 0, y: 0 } : { x: (to.x - from.x) / d, y: (to.z - from.z) / d };
}

const steps = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

export class Nav {
  readonly cells: readonly number[]; // begehbare Kacheln
  readonly solid: Solid;
  private readonly width: number;
  private readonly depth: number;
  private readonly open: readonly boolean[];
  private readonly fields = new Map<number, Uint16Array>(); // je Ziel, die Karten ändern sich nie

  constructor(width: number, depth: number, solid: Solid) {
    this.width = width;
    this.depth = depth;
    this.solid = solid;
    this.open = Array.from({ length: width * depth }, (_, i) => !solid(i % width, Math.floor(i / width)));
    this.cells = this.open.flatMap((free, i) => (free ? [i] : []));
  }

  cell({ x, z }: Spot) {
    const col = Math.min(this.width - 1, Math.max(0, Math.floor(x)));
    return Math.min(this.depth - 1, Math.max(0, Math.floor(z))) * this.width + col;
  }

  center(cell: number): Spot {
    return { x: (cell % this.width) + 0.5, z: Math.floor(cell / this.width) + 0.5 };
  }

  free(spot: Spot) {
    return this.open[this.cell(spot)];
  }

  // Schritte von jeder Kachel nach `to`. `to` selbst darf fest sein, etwa der Geist über einem Möbel.
  field(to: number) {
    let field = this.fields.get(to);
    if (field) return field;
    field = new Uint16Array(this.open.length).fill(far);
    field[to] = 0;
    const queue = [to];
    for (const cell of queue)
      for (const next of this.around(cell))
        if (this.open[next] && field[next] === far) {
          field[next] = field[cell] + 1;
          queue.push(next);
        }
    this.fields.set(to, field);
    return field;
  }

  // Nächster Punkt auf dem kürzesten Weg, höchstens `reach` Kacheln voraus und nur so weit die Luftlinie frei ist.
  toward(from: Spot, to: number, reach = 1): Spot {
    const field = this.field(to);
    let cell = this.cell(from);
    let best = this.center(cell);
    for (let n = 0; n < reach && cell !== to; n++) {
      const next = this.around(cell).reduce((a, b) => (field[b] < field[a] ? b : a), cell);
      if (next === cell) break;
      const point = this.center(next);
      if (n && !clearLine(from.x, from.z, point.x, point.z, this.solid)) break;
      best = point;
      cell = next;
    }
    return best;
  }

  private around(cell: number) {
    const col = cell % this.width,
      row = Math.floor(cell / this.width);
    return steps.flatMap(([dc, dr]) => {
      const c = col + dc,
        r = row + dr;
      return c < 0 || r < 0 || c >= this.width || r >= this.depth ? [] : [r * this.width + c];
    });
  }
}

// Eine Karte je Schlüssel, geteilt von allen Räumen.
export function navs<K extends string>(build: (key: K) => Nav) {
  const known = new Map<K, Nav>();
  return (key: K) => {
    let nav = known.get(key);
    if (!nav) known.set(key, (nav = build(key)));
    return nav;
  };
}
