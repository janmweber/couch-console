// Ebbe & Flut: Maße des Vulkan-Gipfels, abgeleitet aus dem Graphen – Strecken, Hängebrücken, Lava, Rastplätze. Gelände,
// Bauten und Lava lesen alle hier, damit Planken, Felsen und Glut zusammenpassen.
import { volcano, summit } from "../../../../shared/partyBoards/volcano.ts";
import type { PartyNode } from "../../../../shared/party.ts";
import { clamp } from "../../motion.ts";
import { mix, type P3 } from "../craft.ts";

export const fields = [...volcano.fields.values()];
export const at = (id: PartyNode) => volcano.fields.get(id)!;
export const plateDrop = 0.075; // so viel liegt der Boden unter der Oberkante einer Platte

/* Hängebrücken: Das Risiko-Feld in der Mitte liegt auf den Planken, die Enden auf den Felsen davor und dahinter. */

export type Span = {
  id: PartyNode;
  x: number;
  z: number;
  ux: number; // Laufrichtung
  uz: number;
  half: number; // halbe Länge
  low: number; // Oberkante der Planken am Anfang und am Ende
  high: number;
  sag: number;
};
function span(from: PartyNode, id: PartyNode, to: PartyNode, half: number): Span {
  const a = at(from),
    m = at(id),
    b = at(to);
  const long = Math.hypot(b.x - a.x, b.z - a.z),
    ux = (b.x - a.x) / long,
    uz = (b.z - a.z) / long;
  const before = Math.hypot(m.x - ux * half - a.x, m.z - uz * half - a.z),
    after = Math.hypot(m.x + ux * half - b.x, m.z + uz * half - b.z);
  const total = before + 2 * half + after;
  const low = mix(a.y, b.y, before / total) - 0.06,
    high = mix(b.y, a.y, after / total) - 0.06;
  // Die Mitte hängt genau so tief, dass die Platte auf den Planken aufliegt.
  return { id, x: m.x, z: m.z, ux, uz, half, low, high, sag: (low + high) / 2 - (m.y - 0.085) };
}
export const spans: readonly Span[] = [span("g1", "g2", "v8", 1.9), span("v13", "h1", "h2", 1.66)];

// s: −1 am Anfang bis 1 am Ende
export const deckY = ({ low, high, sag }: Span, s: number) => mix(low, high, (s + 1) / 2) - sag * (1 - s * s);
// Brücke unter einem Punkt, mit seiner Lage darauf
export function spanAt(x: number, z: number, margin = 0) {
  for (const span of spans) {
    const dx = x - span.x,
      dz = z - span.z;
    const s = (dx * span.ux + dz * span.uz) / span.half;
    if (Math.abs(s) * span.half <= span.half + margin && Math.abs(dx * span.uz - dz * span.ux) <= 1 + margin) return { span, s: clamp(s, -1, 1) };
  }
}

/* Strecken: Mittellinien der Wege auf festem Grund */

export type Lane = { ax: number; ay: number; az: number; bx: number; by: number; bz: number; risk: boolean };
type End = { x: number; y: number; z: number };
const lane = (a: End, b: End, risk: boolean): Lane => ({ ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, risk });
export const stairFoot: End = { x: 1.76, y: 4.17, z: 1.12 };
export const lanes: readonly Lane[] = fields.flatMap((a) =>
  a.next.flatMap((to) => {
    const b = at(to);
    const risk = a.zone === "risk" || b.zone === "risk";
    if (to === summit) return [lane(a, stairFoot, false)];
    const into = spans.find((s) => s.id === to),
      out = spans.find((s) => s.id === a.id);
    if (into) return [lane(a, { x: into.x - into.ux * into.half, y: into.low + 0.06, z: into.z - into.uz * into.half }, risk)];
    if (out) return [lane({ x: out.x + out.ux * out.half, y: out.high + 0.06, z: out.z + out.uz * out.half }, b, risk)];
    return [lane(a, b, risk)];
  }),
);

/* Gipfel */

export const plateau = { ax: -2.1, az: -1.1, bx: 1.5, bz: -0.75, y: 4.12, r: 1.5 };
// Das Gipfel-Feld liegt vorn auf der obersten Stufe, der Altar mit der Perle genau dahinter in der Mitte. `front` und
// `back` sind die Kanten der obersten Stufe, `half` ihre halbe Breite.
const top = at(summit);
export const temple = { x: top.x, z: -1.3, half: 1.5, front: 0.34, back: -2.92, top: top.y - plateDrop, altar: { z: -2.2, y: top.y - plateDrop + 0.42 } };
export const nearTemple = (x: number, z: number, margin: number) =>
  Math.abs(x - temple.x) < temple.half + 0.36 + margin && z < temple.front + 0.78 + margin && z > temple.back - 0.12 - margin;
export const crater = { x: -2.2, z: -1.1, lake: 0.8, rim: 1.12, foot: 1.6, high: 4.55, y: 4.3 };

/* Lava: Becken unter den Brücken und im Krater, dazu Rinnen. `y` ist die Oberfläche. */

export type Pool = { x: number; y: number; z: number; rx: number; rz: number };
export const pools: readonly Pool[] = [
  { x: 6.3, y: 0.85, z: -1.4, rx: 2.4, rz: 1.25 },
  { x: -4.85, y: 2.25, z: -2.45, rx: 1.9, rz: 1.15 },
];
export type Run = { points: readonly P3[]; half: number; face?: readonly [x: number, z: number] }; // face: wohin die Wand zeigt, sonst zur Kamera
export const runs: readonly Run[] = [
  // Rinne am Fuß der vorderen Steilwand, fließt nach Westen
  { points: [[3.0, 0.58, 3.8], [2.2, 0.5, 4.0], [0.4, 0.38, 4.3], [-1.6, 0.25, 4.35], [-3.4, 0.1, 4.05], [-5.0, 0.0, 3.8]], half: 0.42 },
  // Quelle hinter dem Tempel, läuft in das östliche Becken
  { points: [[3.95, 2.52, -3.0], [4.3, 2.46, -2.45]], half: 0.3 },
  // Überlauf des Kraters in das westliche Becken
  { points: [[-2.6, 4.3, -1.3], [-3.12, 4.24, -1.6]], half: 0.26 },
];
// Fälle: Rinnsale, die sich über den Fels hinabwinden und teilen. `half` ist die größte halbe Breite.
export const falls: readonly Run[] = [
  // Vorderwand, Hauptarm mit zwei Nebenarmen
  { points: [[-1.05, 3.12, 3.7], [-1.28, 2.75, 3.86], [-1.02, 2.2, 3.94], [-1.34, 1.5, 4.02], [-1.12, 0.85, 4.1], [-1.3, 0.2, 4.24]], half: 0.3 },
  { points: [[-1.08, 2.3, 3.94], [-0.72, 1.9, 3.98], [-0.8, 1.35, 4.03], [-0.5, 0.8, 4.1], [-0.58, 0.26, 4.22]], half: 0.13 },
  { points: [[-1.3, 1.55, 4.02], [-1.68, 1.15, 4.06], [-1.6, 0.7, 4.12], [-1.9, 0.18, 4.24]], half: 0.12 },
  { points: [[1.42, 3.1, 3.3], [1.26, 2.6, 3.5], [1.46, 1.9, 3.6], [1.24, 1.1, 3.72], [1.36, 0.4, 3.9]], half: 0.16 },
  // Von der Quelle in das östliche Becken
  { points: [[4.25, 2.47, -2.5], [4.48, 2.42, -2.22], [4.42, 1.95, -2.04], [4.74, 1.4, -1.92], [4.66, 1.05, -1.8], [4.9, 0.82, -1.55]], half: 0.28, face: [0.55, 0.835] },
  // Vom Krater in das westliche Becken
  { points: [[-3.05, 4.26, -1.56], [-3.3, 4.0, -1.72], [-3.38, 3.4, -1.86], [-3.62, 2.85, -1.86], [-3.6, 2.5, -2.0], [-3.8, 2.22, -2.05]], half: 0.24, face: [-0.84, -0.543] },
];

// Abstand zur nächsten Lava (innen negativ) und deren Höhe. Fälle zählen nicht, sie graben nichts.
export function lavaAt(x: number, z: number) {
  let d = 99,
    y = 0;
  for (const p of pools) {
    const dx = x - p.x,
      dz = z - p.z;
    const r = Math.hypot(dx / p.rx, dz / p.rz),
      far = Math.hypot(dx, dz);
    const a = Math.atan2(dz / p.rz, dx / p.rx);
    const edge = far < 0.01 ? -Math.min(p.rx, p.rz) : (r - 1 - 0.05 * Math.sin(3 * a + p.x) - 0.03 * Math.sin(5 * a)) * (far / r);
    if (edge < d) [d, y] = [edge, p.y];
  }
  const turn = Math.atan2(z - crater.z, x - crater.x);
  const inner = Math.hypot(x - crater.x, z - crater.z) - crater.lake * (1 + 0.1 * Math.sin(3 * turn + 1) + 0.07 * Math.sin(5 * turn + 2));
  if (inner < d) [d, y] = [inner, crater.y];
  for (const { points, half } of runs)
    for (let i = 1; i < points.length; i++) {
      const [ax, ay, az] = points[i - 1],
        [bx, by, bz] = points[i];
      const ux = bx - ax,
        uz = bz - az;
      const k = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz));
      // Das Ufer der Rinnen ist ausgefranst.
      const edge = Math.hypot(x - ax - ux * k, z - az - uz * k) - half * (1 + 0.24 * Math.sin(x * 2.3 + z * 1.7) + 0.16 * Math.sin(x * 5.1 - z * 3.3));
      if (edge < d) [d, y] = [edge, mix(ay, by, k)];
    }
  return { d, y };
}

// Abstand zum nächsten Lavafall, damit keine Säule davor steht
export function fallAt(x: number, z: number) {
  let d = 99;
  for (const { points, half } of falls)
    for (const [px, , pz] of points) d = Math.min(d, Math.hypot(x - px, z - pz) - half);
  return d;
}

/* Rastplätze: flache Absätze für Stände und Camp */

export type Pad = { x: number; y: number; z: number; r: number };
export const pads = {
  shopEast: { x: 7.75, y: 1.46, z: 1.6, r: 0.8 },
  shopWest: { x: -6.7, y: 3.36, z: -0.35, r: 0.75 },
  denSouth: { x: -7.6, y: 0.3, z: 3.1, r: 0.72 },
  denNorth: { x: -2.6, y: 2.7, z: -7.35, r: 0.85 },
  camp: { x: -12.0, y: 0.1, z: 0.9, r: 1.1 },
} satisfies Record<string, Pad>;
