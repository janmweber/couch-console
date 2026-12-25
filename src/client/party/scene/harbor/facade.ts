// Ebbe & Flut: Bauteile für Häuser und Türme am Schatz-Hafen – Fenster mit Läden, Türen, Markisen, Balkone und Ziegeldächer.
// Alles zeigt nach +z, die Wand liegt bei z = 0. Gedreht und versetzt wird über `group` des Baukastens.
import * as T from "three";
import { fade, hash, wood, type Builder, type P3 } from "../craft.ts";
import { span, type Panels } from "./stone.ts";

const cube = new T.BoxGeometry(1, 1, 1); // nur Vorlage, landet nie auf der Grafikkarte
type Paint = Parameters<Builder["add"]>[1];
// Scharfkantiges Brett. Viel sparsamer als `box`, dessen Kanten rund sind.
export const slab = (b: Builder, tone: Paint, size: P3, at: P3, turn: P3 = [0, 0, 0]) => b.add(cube, tone, { at, turn, scale: size });

export const trim = "#efe4cd",
  terracotta = "#b4562f",
  timber = "#6f4526",
  glass = "#41525f",
  warm = "#ffd489";

type Pane = { w?: number; h?: number; shutter?: string; glow?: boolean; box?: number; frame?: string };
// Sprossenfenster mit Sims. shutter: Farbe der Läden, box: Startwert für einen Blumenkasten
export function pane(b: Builder, lit: Builder, x: number, y: number, z: number, { w = 0.26, h = 0.38, shutter, glow, box, frame = trim }: Pane) {
  slab(b, frame, [w + 0.1, h + 0.1, 0.06], [x, y, z]);
  slab(glow ? lit : b, glow ? warm : glass, [w, h, 0.03], [x, y, z + 0.025]);
  slab(b, frame, [0.022, h, 0.02], [x, y, z + 0.042]);
  slab(b, frame, [w, 0.022, 0.02], [x, y + h * 0.12, z + 0.042]);
  slab(b, frame, [w + 0.18, 0.05, 0.12], [x, y - h / 2 - 0.06, z + 0.04]);
  if (shutter)
    for (const s of [-1, 1]) {
      const at = x + s * (w * 0.75 + 0.07),
        lean = s * -0.2;
      slab(b, shutter, [w * 0.52, h + 0.06, 0.035], [at, y, z + 0.045], [0, lean, 0]);
      for (let i = 0; i < 4; i++) slab(b, "#ffffff", [w * 0.38, 0.01, 0.01], [at, y - h * 0.33 + i * h * 0.22, z + 0.066], [0, lean, 0]);
    }
  if (box === undefined) return;
  slab(b, "#9c5230", [w + 0.14, 0.09, 0.12], [x, y - h / 2 - 0.02, z + 0.1]);
  for (let n = 0; n < 6; n++) b.ball(["#e8557c", "#4f8f3c", "#fff6f0", "#f0803e", "#5da04a", "#d94a5e"][(n + box) % 6], 0.045, { at: [x + (n - 2.5) * 0.06, y - h / 2 + 0.05 + 0.03 * hash(n + box), z + 0.12] });
}
// Bohlentür unter einem Rundbogen aus Stein
export function door(b: Builder, x: number, y: number, z: number, tone: string, w = 0.42, h = 0.72) {
  const arch = (color: string, r: number, out: number) => b.tube(color, r, r, 0.08, { at: [x, y + h, z + out], turn: [Math.PI / 2, 0, 0] }, 18);
  slab(b, "#cfc4b0", [w + 0.2, h, 0.08], [x, y + h / 2, z]);
  arch("#cfc4b0", w / 2 + 0.1, 0);
  slab(b, tone, [w, h, 0.08], [x, y + h / 2, z + 0.025]);
  arch(tone, w / 2, 0.025);
  for (const s of [-0.25, 0, 0.25]) slab(b, "#2a1a10", [0.014, h + 0.1, 0.01], [x + s * w, y + h / 2, z + 0.066]);
  for (const s of [0.25, 0.8]) slab(b, "#3a3330", [w * 0.86, 0.04, 0.014], [x, y + h * s, z + 0.068]);
  b.ball("#e0b04a", 0.026, { at: [x + w * 0.32, y + h * 0.52, z + 0.08] });
  slab(b, "#bdb29e", [w + 0.3, 0.09, 0.24], [x, y + 0.03, z + 0.1]);
}
// Kleine gestreifte Markise mit Bogenkante
export function awning(b: Builder, x: number, y: number, z: number, w: number, tone: string) {
  const count = Math.max(5, Math.round(w / 0.16)),
    each = w / count;
  for (let i = 0; i < count; i++) {
    const sx = x - w / 2 + (i + 0.5) * each,
      paint = i % 2 ? "#fbf1de" : tone;
    slab(b, paint, [each * 1.01, 0.03, 0.52], [sx, y, z + 0.23], [0.46, 0, 0]);
    b.tube(paint, each / 2, each / 2, 0.026, { at: [sx, y - 0.125, z + 0.47], turn: [Math.PI / 2, 0, 0] }, 10);
  }
  for (const s of [-1, 1]) b.rope("#5b4a3c", [[x + (s * w) / 2, y - 0.2, z], [x + (s * w) / 2, y - 0.12, z + 0.45]], 0.012, 1);
}
// Balkon mit Eisengeländer und Töpfen
export function balcony(b: Builder, x: number, y: number, z: number, w: number, seed: number) {
  slab(b, "#c9bda7", [w, 0.08, 0.42], [x, y, z + 0.2]);
  for (const s of [-1, 1]) slab(b, timber, [0.07, 0.16, 0.3], [x + s * w * 0.38, y - 0.11, z + 0.14]);
  const rail = "#39393c";
  slab(b, rail, [w, 0.03, 0.03], [x, y + 0.36, z + 0.39]);
  for (const s of [-1, 1]) slab(b, rail, [0.03, 0.03, 0.4], [x + (s * w) / 2, y + 0.36, z + 0.2]);
  const bars = Math.round(w / 0.1);
  for (let i = 0; i <= bars; i++) slab(b, rail, [0.014, 0.34, 0.014], [x - w / 2 + (i * w) / bars, y + 0.2, z + 0.39]);
  for (let i = 0; i < 5; i++) b.ball(["#4f8f3c", "#e8557c", "#5da04a", "#fff6f0", "#4f8f3c"][(i + seed) % 5], 0.07, { at: [x - w * 0.4 + i * w * 0.2, y + 0.4 + 0.04 * hash(i + seed), z + 0.42] });
}

/* Dächer. put setzt einen Punkt des Hauses in die Welt. */

type Put = (x: number, y: number, z: number) => P3;
const low = "#d8b6a2";
// Firstziegel: kurze Pfannen, eine über der anderen
export function ridge(b: Builder, from: P3, to: P3, r = 0.062) {
  const v = new T.Vector3(...to).sub(new T.Vector3(...from)),
    long = v.length(),
    count = Math.max(2, Math.round(long / 0.2));
  const turn = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.clone().normalize()));
  for (let i = 0; i < count; i++) {
    const k = (i + 0.5) / count;
    b.tube(i % 2 ? terracotta : "#c4683c", r * 1.12, r * 0.92, (long / count) * 1.12, { at: [from[0] + v.x * k, from[1] + v.y * k, from[2] + v.z * k], turn: [turn.x, turn.y, turn.z] }, 8);
  }
}
// Satteldach, der First läuft quer zur Front: vorn und hinten eine Schräge, an den Seiten die Giebel
export function gableRoof(roofs: Panels, b: Builder, put: Put, hw: number, hd: number, y: number, rise: number) {
  const s = span.roof;
  roofs.slope([put(-hw, y, hd), put(hw, y, hd), put(hw, y + rise, 0), put(-hw, y + rise, 0)], s, low, "#ffffff");
  roofs.slope([put(hw, y, -hd), put(-hw, y, -hd), put(-hw, y + rise, 0), put(hw, y + rise, 0)], s, low, "#ffffff");
  ridge(b, put(-hw, y + rise + 0.01, 0), put(hw, y + rise + 0.01, 0));
  for (const e of [-1, 1]) for (const f of [-1, 1]) b.rope(terracotta, [put(e * hw, y, f * hd), put(e * hw, y + rise, 0)], 0.036, 1);
}
// Walmdach mit kurzem First, bei gleicher Breite und Tiefe eine Pyramide
export function hipRoof(roofs: Panels, b: Builder, put: Put, hw: number, hd: number, y: number, rise: number) {
  const s = span.roof,
    k = Math.max(0, hw - hd),
    q = Math.max(0, hd - hw);
  const [a, c, e, g] = [put(-hw, y, hd), put(hw, y, hd), put(hw, y, -hd), put(-hw, y, -hd)];
  const top = (x: number, z: number) => put(x, y + rise, z);
  roofs.slope([a, c, top(k, q), top(-k, q)], s, low, "#ffffff");
  roofs.slope([e, g, top(-k, -q), top(k, -q)], s, low, "#ffffff");
  roofs.slope([c, e, top(k, -q), top(k, q)], s, low, "#ffffff");
  roofs.slope([g, a, top(-k, q), top(-k, -q)], s, low, "#ffffff");
  ridge(b, a, top(-k, q), 0.05);
  ridge(b, c, top(k, q), 0.05);
  ridge(b, e, top(k, -q), 0.05);
  ridge(b, g, top(-k, -q), 0.05);
  if (k > 0.05) ridge(b, top(-k, 0), top(k, 0));
}
export function chimney(b: Builder, wall: string, x: number, y: number, z: number) {
  slab(b, fade(wall, "#fff4e0", -0.5, 1.2), [0.24, 0.52, 0.24], [x, y, z]);
  slab(b, terracotta, [0.32, 0.05, 0.32], [x, y + 0.27, z]);
  for (const s of [-1, 1]) b.tube("#8f4526", 0.045, 0.04, 0.12, { at: [x + s * 0.06, y + 0.34, z] }, 8);
}
// Fachwerk: Rahmen aus dunklen Balken mit einer Strebe
export function frame(b: Builder, w: number, y0: number, y1: number, z: number, thick = 0.07) {
  const h = y1 - y0,
    y = (y0 + y1) / 2;
  for (const s of [-1, 1]) slab(b, timber, [thick, h, 0.05], [s * (w / 2 - thick / 2), y, z]);
  for (const at of [y0 + thick / 2, y1 - thick / 2]) slab(b, wood.deep, [w, thick, 0.055], [0, at, z]);
  for (const s of [-1, 1]) slab(b, timber, [thick * 0.8, h * 0.62, 0.045], [s * w * 0.36, y0 + h * 0.33, z], [0, 0, s * 0.42]);
}
