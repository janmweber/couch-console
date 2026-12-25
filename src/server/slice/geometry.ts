// Perfect Slice: exakte Zerlegung eines Vielecks an einer Geraden (Spec 2.3). Steht nur am Server, damit kein Client
// selbst einen Anteil ausrechnet.
import { sideOf, type Pt, type SliceLine } from "../../shared/slice.ts";

// Gaußsche Trapezformel, unabhängig vom Umlaufsinn.
export function area(poly: readonly Pt[]): number {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

// Sutherland-Hodgman an einer Halbebene. Zerfällt eine konkave Figur, verbinden Kanten auf der Schnittlinie die Stücke.
// Sie heben sich in area() auf, die Fläche bleibt also exakt. Zum Zeichnen taugt das Ergebnis deshalb nicht.
export function clip(poly: readonly Pt[], line: SliceLine, side: 1 | -1): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = side * sideOf(line, a);
    const db = side * sideOf(line, b);
    if (da >= 0) out.push(a);
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db);
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
  }
  return out;
}

// Anteil der positiven Seite in Promille. 0 und 1000 heißen: daneben.
export const split = (poly: readonly Pt[], line: SliceLine) => Math.round((1000 * area(clip(poly, line, 1))) / area(poly));
