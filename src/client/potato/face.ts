// Heiße Kartoffel: Umriss und Gesicht je Hitzestufe als Pfade (Fläche 120 × 100). 3D-Bühne, 2D-Ersatz und Handy zeichnen alle daraus.
// Wie alles hängt auch die Miene nur an der Stufe, nie an der Zeit darin.
import type { Heat } from "../../shared/potato.ts";

export const ink = "#2a1208";
export const outline =
  "M9 60C2 38 18 22 42 23C62 11 98 11 109 34C121 56 107 82 80 84C56 95 16 91 9 60Z";
export const skins: Record<Heat, string> = { 0: "#c08a50", 1: "#c98444", 2: "#d2703a", 3: "#d84a2c" };

export type Mark = { d: string; fill?: string; line?: number; color?: string }; // line: Strichstärke, ohne color in ink

export const sprout: Mark[] = [
  { d: "M64 18Q51 15 50 4Q62 4 64 18Z", fill: "#5fb44c", line: 3 },
  { d: "M64 18Q67 2 79 3Q78 15 64 18Z", fill: "#7ecb5c", line: 3 },
];

const oval = (x: number, y: number, rx: number, ry = rx) => `M${x - rx} ${y}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
const drop = (x: number, y: number): Mark => ({ d: `M${x} ${y}q7 9 0 14q-7 -5 0 -14Z`, fill: "#8fdcff", line: 2 });
const cheeks: Mark = { d: oval(33, 61, 7, 4.5) + oval(87, 61, 7, 4.5), fill: "#ff7a5c88" };
function eyes(r: number, pupil: number): Mark[] {
  const out: Mark[] = [];
  for (const x of [44, 76])
    out.push(
      { d: oval(x, 46, r, r * 1.12), fill: "#fff", line: 3 },
      { d: oval(x + (x < 60 ? 1.5 : -1.5), 47, pupil), fill: ink },
      { d: oval(x + (x < 60 ? 0 : -3), 44.5, pupil * 0.36), fill: "#fff" },
    );
  return out;
}

export const faces: Record<Heat, Mark[]> = {
  0: [
    cheeks,
    { d: oval(44, 47, 5, 6.5) + oval(76, 47, 5, 6.5), fill: ink },
    { d: oval(42.6, 44.5, 1.8) + oval(74.6, 44.5, 1.8), fill: "#fff" },
    { d: "M47 60Q60 73 73 60", line: 4 },
  ],
  1: [cheeks, ...eyes(8.5, 4.6), { d: "M35 32Q43 27 50 31M70 31Q77 27 85 32", line: 3.5 }, { d: "M49 66Q54.5 61 60 66T71 66", line: 4 }, drop(95, 33)],
  2: [
    ...eyes(11, 4),
    { d: "M31 34L49 27M71 27L89 34", line: 4 },
    { d: "M45 63H75Q77 76 60 77Q43 76 45 63Z", fill: "#fff", line: 3.5 },
    { d: "M53 63V76M60 63V77M67 63V76", line: 2.2 },
    drop(97, 32),
    drop(23, 38),
  ],
  3: [
    ...eyes(13, 3),
    { d: "M28 33L49 23M71 23L92 33", line: 5 },
    { d: oval(60, 73, 13, 10.5), fill: "#6d0f0a", line: 3.5 },
    { d: "M51 78Q60 71 69 78Q60 85 51 78Z", fill: "#ff8f7a" },
    drop(99, 28),
    drop(21, 34),
  ],
};

// Zackenstern der Explosion, Mitte bei 60, 46
const tips = [68, 54, 72, 58, 64, 74, 53, 69, 57, 73, 55, 66];
export const spikes =
  tips
    .flatMap((r, i) => [[r, i], [i % 3 ? 42 : 37, i + 0.5]])
    .map(([r, i], n) => {
      const a = (i / tips.length) * 2 * Math.PI;
      return (n ? "L" : "M") + (60 + Math.cos(a) * r).toFixed(1) + " " + (46 + Math.sin(a) * r).toFixed(1);
    })
    .join("") + "Z";

// Dieselben Pfade auf eine Canvas. Koordinaten wie oben, die Größe stellt der Aufrufer ein.
export function paint(c: CanvasRenderingContext2D, marks: Mark[]) {
  c.lineJoin = c.lineCap = "round";
  for (const { d, fill, line, color = ink } of marks) {
    const path = new Path2D(d);
    if (fill) {
      c.fillStyle = fill;
      c.fill(path);
    }
    if (line) {
      c.strokeStyle = color;
      c.lineWidth = line;
      c.stroke(path);
    }
  }
}
