// Ebbe & Flut: die Häuser am Schatz-Hafen. Zwei- und dreistöckige Putzbauten stehen dicht an dicht, jedes anders hoch, breit und
// tief. Front und beide Seiten sind ausgebaut, denn die Kamera sieht schräg auf die Zeilen.
import { hash, type Builder, type P3 } from "../craft.ts";
import { awning, balcony, chimney, door, gableRoof, hipRoof, pane, slab, trim } from "./facade.ts";
import { span, type Panels } from "./stone.ts";

export type House = {
  x: number; // Mitte der Front
  z: number;
  turn: number; // wohin die Front zeigt
  w: number;
  d: number;
  floors: 2 | 3;
  wall: string;
  shutter: string;
  roof?: "gable" | "hip";
  shade?: string; // Markise im Erdgeschoss
  porch?: boolean; // Balkon im ersten Stock
  bloom?: boolean; // Bougainvillea an der Ecke
};
type Crew = { toy: Builder; lit: Builder; plaster: Panels; roofs: Panels };

const storey = 0.94,
  foot = 0.26; // Sockel aus Naturstein
const heightOf = ({ floors }: House) => foot + floors * storey;

export function buildHouse({ toy, lit, plaster, roofs }: Crew, house: House) {
  const { x, z, turn, w, d, floors, wall, shutter, roof = "gable", shade, porch, bloom } = house;
  const seed = x * 3.1 + z * 1.7;
  const high = heightOf(house),
    [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  // Punkt im Haus (Front bei z = 0, das Haus reicht bis −d) in die Welt
  const put = (px: number, y: number, pz: number): P3 => [x + px * cos + pz * sin, y, z - px * sin + pz * cos];
  const walls = [
    [[-w / 2, 0], [w / 2, 0]],
    [[w / 2, 0], [w / 2, -d]],
    [[w / 2, -d], [-w / 2, -d]],
    [[-w / 2, -d], [-w / 2, 0]],
  ] as const;
  // Putz, unten vom Wetter dunkler
  const low = shadeOf(wall, 0.72),
    knee = foot + 0.7;
  for (const [[ax, az], [bx, bz]] of walls) {
    plaster.slope([put(ax, 0, az), put(bx, 0, bz), put(bx, knee, bz), put(ax, knee, az)], span.plaster, low, wall);
    plaster.slope([put(ax, knee, az), put(bx, knee, bz), put(bx, high, bz), put(ax, high, az)], span.plaster, wall);
  }
  const rise = roof === "gable" ? d * 0.36 : Math.min(w, d) * 0.4;
  if (roof === "gable")
    for (const s of [1, -1]) plaster.slope([put((s * w) / 2, high, s > 0 ? 0 : -d), put((s * w) / 2, high, s > 0 ? -d : 0), put((s * w) / 2, high + rise * 0.92, -d / 2), put((s * w) / 2, high + rise * 0.92, -d / 2)], span.plaster, wall);

  const columns = w > 2.05 ? [-0.31, 0.02, 0.33] : [-0.24, 0.24];
  const entry = Math.floor(hash(seed) * columns.length);
  const both = (at: P3, angle: number, draw: () => void) => lit.group(at, angle, 1, () => toy.group(at, angle, 1, draw));
  both([x, 0, z], turn, () => {
    slab(toy, "#a89d89", [w + 0.1, foot, 0.12], [0, foot / 2, -0.01]);
    // Ecksteine, Gurtgesims und Traufe
    for (const s of [-1, 1]) for (let i = 0; i * 0.27 < high - foot - 0.3; i++) slab(toy, i % 2 ? "#cfc3ad" : "#ded3bf", [i % 2 ? 0.13 : 0.2, 0.2, 0.05], [s * (w / 2 - (i % 2 ? 0.055 : 0.09)), foot + 0.13 + i * 0.27, 0.005]);
    for (let f = 1; f < floors; f++) slab(toy, trim, [w + 0.03, 0.05, 0.06], [0, foot + f * storey, 0.005]);
    slab(toy, trim, [w + 0.1, 0.09, 0.12], [0, high - 0.05, 0.03]);
    for (let f = 0; f < floors; f++)
      columns.forEach((cx, i) => {
        const px = cx * w,
          y = foot + f * storey + 0.48,
          pick = hash(seed + f * 7 + i * 2);
        if (!f && i === entry) return door(toy, px, 0.06, 0.01, shutter, 0.38, 0.72);
        const tall = f === 1 && porch && i === (columns.length === 3 ? 1 : 0);
        if (tall) {
          pane(toy, lit, px, y - 0.06, 0.005, { w: 0.32, h: 0.6, shutter, glow: true });
          return balcony(toy, px, foot + storey + 0.04, 0.01, columns.length === 3 ? w * 0.52 : 0.9, Math.floor(pick * 5));
        }
        pane(toy, lit, px, y, 0.005, { w: 0.25, h: f ? 0.42 : 0.38, shutter, glow: pick > 0.68, box: f && pick < 0.5 ? Math.floor(pick * 12) : undefined });
      });
    if (shade) awning(toy, 0, foot + storey - 0.04, 0.02, w * 0.86, shade);
    if (bloom)
      for (let i = 0; i < 34; i++) {
        const up = i / 34;
        toy.ball(i % 3 ? ["#c93f86", "#e0559c"][i % 2] : "#4a7f3a", 0.075 + 0.05 * hash(seed + i), { at: [-w / 2 + 0.04 + 0.42 * hash(seed + i * 1.3) * (0.4 + up), 0.1 + up * (high - 0.3), 0.04 + 0.07 * hash(i)] });
      }
  });
  // Seiten: Sockel und je Stockwerk ein bis zwei Fenster
  for (const s of [1, -1])
    both(put((s * w) / 2, 0, -d / 2), turn + (s * Math.PI) / 2, () => {
      slab(toy, "#9c917d", [d + 0.08, foot, 0.1], [0, foot / 2, -0.01]);
      slab(toy, trim, [d + 0.06, 0.07, 0.08], [0, high - 0.04, 0.01]);
      for (let f = 0; f < floors; f++)
        for (const px of d > 1.9 ? [-0.24, 0.24] : [0]) {
          const pick = hash(seed + f * 5 + px * 9 + s);
          pane(toy, lit, px * d, foot + f * storey + 0.48, 0.005, { w: 0.23, h: 0.38, shutter, glow: pick > 0.72, box: pick < 0.25 ? 2 : undefined });
        }
    });

  // Dach mit Überstand
  const center = (px: number, y: number, pz: number) => put(px, y, pz - d / 2);
  (roof === "gable" ? gableRoof : hipRoof)(roofs, toy, center, w / 2 + (roof === "gable" ? 0.07 : 0.13), d / 2 + 0.16, high - 0.01, rise);
  const [cx, , cz] = center(w * (hash(seed + 3) > 0.5 ? 0.27 : -0.27), 0, -d * 0.2);
  chimney(toy, wall, cx, high + rise * 0.78, cz);
}

const shadeOf = (tone: string, k: number) =>
  "#" + [1, 3, 5].map((i) => Math.round(parseInt(tone.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
