// Ebbe & Flut: Felszacken des Vulkans – der gezackte Kranz um den Krater, die Rückseite und die Flanken.
import { hash, type Builder } from "../craft.ts";
import { crater, lavaAt, nearTemple, spanAt } from "./layout.ts";
import { crag } from "./rock.ts";
import { ceiling, survey } from "./terrain.ts";

// top: gewünschte Höhe der Spitze. Verdeckt sie etwas, wird sie niedriger.
export const crags: readonly (readonly [x: number, z: number, top: number, r: number])[] = [
  // Kranz um den Krater, hinten am höchsten
  [-2.2, -2.55, 5.75, 0.46], [-1.5, -2.45, 5.2, 0.32], [-2.9, -2.95, 4.9, 0.3], [-3.3, -0.8, 4.95, 0.24], [-2.92, -0.05, 4.65, 0.2], [-1.5, 0.25, 4.4, 0.2],
  // neben und hinter dem Tempel
  [3.3, -1.7, 5.0, 0.4], [3.35, -0.6, 4.6, 0.28], [2.7, -3.5, 4.1, 0.36], [-0.6, -3.6, 4.1, 0.34], [1.0, -3.7, 3.9, 0.3],
  // Rückseite: mal ein Paar, mal ein einzelner, dazwischen Lücken
  [-9.5, -4.7, 4.9, 0.6], [-8.5, -5.6, 3.3, 0.42], [-6.5, -6.4, 3.5, 0.44], [-4.7, -7.1, 4.0, 0.46], [2.3, -7.6, 3.0, 0.4], [3.1, -7.4, 4.1, 0.52], [7.3, -6.3, 4.2, 0.54], [8.4, -5.7, 2.9, 0.42],
  // Flanken
  [-10.3, -2.6, 4.0, 0.46], [-10.2, -0.6, 3.4, 0.38], [-9.0, 2.0, 2.3, 0.34], [11.0, -3.4, 3.3, 0.46], [12.0, -0.6, 2.4, 0.36], [4.0, 1.4, 3.6, 0.34],
];

// Jeder Zacken steht in einer kleinen Gruppe mit niedrigeren Nachbarn.
export function buildCrags(stone: Builder) {
  crags.forEach(([x, z, top, r], i) => {
    for (let k = 0; k < 4; k++) {
      const a = i * 1.9 + k * 2.2,
        off = k ? r * (1.0 + 0.35 * hash(i * 5 + k)) : 0;
      const px = x + Math.cos(a) * off,
        pz = z + Math.sin(a) * off,
        wish = k ? r * (0.62 + 0.4 * hash(i * 7 + k)) : r * 1.4;
      const { near, lava, bed } = survey(px, pz);
      const own = Math.min(wish, near - 1);
      if (own < 0.14 || lavaAt(px, pz).d < own * 0.5 || spanAt(px, pz, 0.3) || nearTemple(px, pz, own * 0.6)) continue;
      if (Math.hypot(px - crater.x, pz - crater.z) < crater.lake + own * 0.8) continue;
      // Breite Zacken brauchen auch an den Seiten und hinten freie Sicht auf den Weg.
      const free = Math.min(...[-1, 0, 1].map((side) => ceiling(px + side * own * 0.7, pz - own * 0.6)), ceiling(px, pz));
      const tall = Math.min(k ? bed + (top - bed) * (0.35 + 0.35 * hash(i * 3 + k)) : top, free + 0.1);
      if (tall > bed + 0.2 && lava.d > 0) crag(stone, px, pz, tall, own, i * 4 + k + 1, k ? 0.22 : 0.1);
    }
  });
}
