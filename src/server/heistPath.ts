// Raster-Wegfindung für den Museums-Einbruch. Nur am Server.
import { depth, width, type Cell } from "../shared/heist.ts";

export type Walkable = (col: number, row: number) => boolean;
const steps = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

function neighbours(col: number, row: number, walk: Walkable) {
  const out: [number, number, number][] = [];
  for (const [dc, dr] of steps) {
    const c = col + dc,
      r = row + dr;
    if (!walk(c, r)) continue;
    // Diagonal nur, wenn beide Orthogonalnachbarn frei sind: kein Eckenschneiden.
    if (dc && dr && (!walk(col + dc, row) || !walk(col, row + dr))) continue;
    out.push([c, r, dc && dr ? Math.SQRT2 : 1]);
  }
  return out;
}

// A* mit Oktil-Heuristik. Gleichstand: kleineres f, dann kleineres h, dann kleinerer Index.
// Liefert die Kacheln nach dem Start bis einschließlich Ziel, [] wenn Start = Ziel, sonst undefined.
export function findPath(from: Cell, to: Cell, walk: Walkable) {
  if (!walk(to.col, to.row)) return undefined;
  const n = width * depth;
  const g = new Float64Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const open = new Set<number>();
  const start = from.row * width + from.col,
    goal = to.row * width + to.col;
  const h = (i: number) => {
    const dc = Math.abs((i % width) - to.col),
      dr = Math.abs(Math.floor(i / width) - to.row);
    return Math.max(dc, dr) + (Math.SQRT2 - 1) * Math.min(dc, dr);
  };
  g[start] = 0;
  open.add(start);
  while (open.size) {
    let best = -1,
      bf = Infinity,
      bh = Infinity;
    for (const i of open) {
      const hi = h(i),
        f = g[i] + hi;
      if (
        f < bf - 1e-9 ||
        (Math.abs(f - bf) <= 1e-9 && (hi < bh - 1e-9 || (Math.abs(hi - bh) <= 1e-9 && i < best)))
      ) {
        best = i;
        bf = f;
        bh = hi;
      }
    }
    open.delete(best);
    if (best === goal) break;
    closed[best] = 1;
    for (const [c, r, cost] of neighbours(best % width, Math.floor(best / width), walk)) {
      const j = r * width + c;
      if (closed[j]) continue;
      const next = g[best] + cost;
      if (next < g[j] - 1e-9) {
        g[j] = next;
        parent[j] = best;
        open.add(j);
      }
    }
  }
  if (g[goal] === Infinity) return undefined;
  const path: Cell[] = [];
  for (let i = goal; i !== start; i = parent[i])
    path.unshift({ col: i % width, row: Math.floor(i / width) });
  return path;
}

// Alle von `from` erreichbaren Kacheln (4-Nachbarschaft genügt für Erreichbarkeit).
export function reachable(from: Cell, walk: Walkable) {
  const seen = new Uint8Array(width * depth);
  const queue = [from.row * width + from.col];
  seen[queue[0]] = 1;
  while (queue.length) {
    const i = queue.pop()!;
    const c = i % width,
      r = Math.floor(i / width);
    for (const [dc, dr] of steps.slice(0, 4)) {
      const nc = c + dc,
        nr = r + dr;
      const j = nr * width + nc;
      if (walk(nc, nr) && !seen[j]) {
        seen[j] = 1;
        queue.push(j);
      }
    }
  }
  return seen;
}
