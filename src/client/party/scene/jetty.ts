// Ebbe & Flut: Holzsteg auf Pfählen, für jedes Brett mit Wasser.
import { fade, hash, wood, type Builder } from "./craft.ts";

// Beginnt bei (x, z) und führt in Richtung `turn` hinaus, y ist die Oberkante der Bohlen.
export function buildJetty(b: Builder, x: number, z: number, turn: number, long: number, wide: number, y: number) {
  b.group([x, y, z], turn, 1, () => {
    const count = Math.round(long / 0.27);
    for (let i = 0; i < count; i++)
      b.box([wood.light, wood.mid, "#cb8f50"][i % 3], [wide * (0.96 + 0.08 * hash(i + x)), 0.07, 0.24], { at: [0.03 * (hash(i + 3) - 0.5), -0.035, (i + 0.5) * 0.27], turn: [0, 0.05 * (hash(i + 7) - 0.5), 0] });
    for (const s of [-1, 1]) {
      b.box(wood.dark, [0.07, 0.09, long], { at: [s * wide * 0.36, -0.11, long / 2] });
      for (const at of [long * 0.42, long - 0.1]) {
        b.tube(fade(wood.deep, wood.mid, -0.6, 0.6), 0.07, 0.062, 1.5, { at: [s * wide * 0.5, -0.52, at] }, 9);
        b.ball("#fff0d2", 0.072, { at: [s * wide * 0.5, 0.24, at], scale: [1, 0.6, 1] });
      }
    }
  });
}
