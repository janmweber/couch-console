// Ebbe & Flut: Bauten und Beiwerk des Schatz-Hafens – Holzstege, Klau-Stand, Boote, Kettenpfosten, Fässer und Zypressen.
import * as T from "three";
import { builder, chunk, fade, hash, meshOf, noise, wood, type Builder, type P3 } from "../craft.ts";
import type { Floor, Mark } from "../fields.ts";
import { crate } from "../stalls.ts";
import { slab } from "./facade.ts";
import { deckAt, onPier, pier, sea, type P2 } from "./layout.ts";

/* Holzstege über das Becken */

const slopeAt = (z: number) => Math.atan((deckAt(z + 0.05) - deckAt(z - 0.05)) / 0.1);

export function buildPiers(b: Builder) {
  const { half, long } = pier;
  const planks = 42,
    step = (2 * long) / planks;
  for (const side of [-1, 1]) {
    const cx = side * pier.x;
    for (let i = 0; i < planks; i++) {
      const z = -long + (i + 0.5) * step,
        seed = i + side * 50;
      const tone = ["#9a7a58", "#87684a", "#a68562", "#7b5e43", "#917150"][Math.floor(hash(seed + 2) * 5)];
      slab(b, tone, [2 * half + 0.14 * (hash(seed + 4) - 0.5), 0.08, step - 0.03], [cx + 0.05 * (hash(seed + 8) - 0.5), deckAt(z) - 0.04 + 0.012 * (hash(seed + 5) - 0.5), z], [-slopeAt(z), 0.02 * (hash(seed + 6) - 0.5), 0]);
    }
    const along = (x: number, lift: number): P3[] => [-1, -0.5, 0, 0.5, 1].map((s) => [x, deckAt(s * long) + lift, s * (long - 0.04)] as P3);
    for (const s of [-1, 1]) b.rope(wood.deep, along(cx + s * half * 0.72, -0.16), 0.08, 14);
    // Pfahlpaare mit Querbalken und Streben. Sie ragen als Pfosten über die Bohlen und halten das Seil.
    const posts = [-long + 0.12, -3.5, -1.72, 0, 1.72, 3.5, long - 0.12].map((z) => ({ z, end: Math.abs(z) > 4 }));
    for (const { z, end } of posts) {
      const top = deckAt(z);
      if (!end) b.box(wood.deep, [2 * half + 0.34, 0.13, 0.14], { at: [cx, top - 0.2, z] });
      for (const s of [-1, 1]) {
        const x = cx + s * (half + 0.09),
          high = end ? 0.5 : 0.36;
        const foot = end ? -0.1 : -2.6;
        b.tube(fade("#3d3a2c", "#8d6239", -1.4, 0.4), end ? 0.095 : 0.085, end ? 0.085 : 0.075, top + high - foot, { at: [x, (top + high + foot) / 2, z] }, 9);
        b.tube("#d8c6a2", end ? 0.1 : 0.088, 0.05, 0.05, { at: [x, top + high + 0.02, z] }, 9);
        for (const h of [0.1, 0.14]) b.add(new T.TorusGeometry(0.092, 0.018, 5, 12).rotateX(Math.PI / 2), "#d9c89f", { at: [x, top + high - h, z] });
        if (!end) b.rope(wood.deep, [[x, top - 0.25, z], [cx - s * half * 0.3, sea - 0.1, z]], 0.04, 1);
      }
    }
    // Durchhängende Seile, tief genug, dass kein Feld dahinter verschwindet
    for (const s of [-1, 1])
      posts.slice(1).forEach(({ z, end }, i) => {
        const from = posts[i],
          mid = (from.z + z) / 2,
          x = cx + s * (half + 0.09);
        b.rope("#d9c89f", [[x, deckAt(from.z) + (from.end ? 0.38 : 0.25), from.z], [x, deckAt(mid) + 0.1, mid], [x, deckAt(z) + (end ? 0.38 : 0.25), z]], 0.02, 9);
      });
  }
}

// Worauf ein Pfeil liegt: Bohlen oder Pflaster
export function floor({ x, z, dz }: Mark): Floor {
  if (!onPier(x, z)) return { y: 0.004, tilt: 0, tone: "#efe3c8" };
  return { y: deckAt(z), tilt: slopeAt(z) * Math.sign(dz), tone: "#fbeccb" };
}

/* Uferkante */

// Eiserne Pfosten mit durchhängender Kette entlang einer Linie
export function chain(b: Builder, points: readonly P2[], apart = 1.35) {
  const iron = "#46443f";
  const spots: P2[] = points.slice(1).flatMap(([x, z], i) => {
    const [px, pz] = points[i];
    const count = Math.max(1, Math.round(Math.hypot(x - px, z - pz) / apart));
    return Array.from({ length: count }, (_, n): P2 => [px + ((x - px) * n) / count, pz + ((z - pz) * n) / count]);
  });
  spots.push(points[points.length - 1]);
  spots.forEach(([x, z], i) => {
    b.tube(iron, 0.085, 0.07, 0.08, { at: [x, 0.08, z] }, 10);
    b.tube(fade("#35332f", "#5b5850", -0.2, 0.2), 0.05, 0.042, 0.4, { at: [x, 0.24, z] }, 8);
    b.ball(iron, 0.07, { at: [x, 0.46, z] });
    const next = spots[i + 1];
    if (next) b.rope("#55524b", [[x, 0.38, z], [(x + next[0]) / 2, 0.2, (z + next[1]) / 2], [next[0], 0.38, next[1]]], 0.02, 8);
  });
}
// Alter Autoreifen als Fender an der Mauer. turn: wohin er zeigt
export function fender(b: Builder, x: number, z: number, turn: number) {
  b.group([x, sea + 0.52, z], turn, 1, () => {
    b.add(new T.TorusGeometry(0.2, 0.085, 8, 20), fade("#1c1d1f", "#3c3d40", -0.2, 0.25), { at: [0, 0, 0.1] });
    b.rope("#cdbb92", [[0, 0.22, 0.08], [0, 0.5, 0.12], [0, 0.62, -0.1]], 0.016, 5);
  });
}
// Bank aus Holzlatten mit eisernen Füßen
export function bench(b: Builder, x: number, z: number, turn: number) {
  b.group([x, 0, z], turn, 1, () => {
    for (const s of [-1, 1]) slab(b, "#3f3d3a", [0.05, 0.24, 0.34], [s * 0.36, 0.12, 0]);
    for (let i = 0; i < 3; i++) slab(b, i % 2 ? "#a87a4c" : "#94673c", [0.92, 0.035, 0.1], [0, 0.26, -0.11 + i * 0.115]);
    for (let i = 0; i < 2; i++) slab(b, i % 2 ? "#a87a4c" : "#94673c", [0.92, 0.09, 0.03], [0, 0.38 + i * 0.12, -0.19 - 0.02 * i], [-0.14, 0, 0]);
  });
}

// Wimpelkette von Haus zu Haus
export function bunting(b: Builder, from: P3, to: P3, sag: number) {
  const at = (s: number): P3 => [from[0] + (to[0] - from[0]) * s, from[1] + (to[1] - from[1]) * s - sag * 4 * s * (1 - s), from[2] + (to[2] - from[2]) * s];
  b.rope("#fff3da", [0, 0.25, 0.5, 0.75, 1].map(at), 0.012, 16);
  const count = Math.round(Math.hypot(to[0] - from[0], to[2] - from[2]) / 0.27);
  const pennant = new T.ExtrudeGeometry(new T.Shape([[-0.085, 0], [0.085, 0], [0, -0.2]].map(([x, y]) => new T.Vector2(x, y))), { depth: 0.012, bevelEnabled: false });
  for (let i = 1; i < count; i++) b.add(pennant, ["#e4573d", "#fff3da", "#2f86c9", "#ffc443"][i % 4], { at: at(i / count), turn: [0.12, 0, 0] });
}

/* Klau-Stand: Schmugglerbude mit schiefer Markise, Fässern und Beute */

export function buildSmuggler(b: Builder, x: number, z: number, turn: number) {
  b.group([x, 0, z], turn, 0.86, () => {
    b.box("#5a3a26", [1.3, 0.46, 0.4], { at: [0, 0.24, 0.14], turn: [0, 0, 0.02] });
    for (let i = 0; i < 6; i++) b.box(i % 2 ? "#7a5234" : "#6a452c", [0.19, 0.42, 0.03], { at: [-0.54 + i * 0.215, 0.24, 0.35], turn: [0, 0, 0.03 * (hash(i) - 0.5)] });
    b.box("#8d6240", [1.44, 0.07, 0.54], { at: [0, 0.5, 0.16], turn: [0, 0, 0.02] });
    b.box("#2c2140", [1.28, 0.86, 0.05], { at: [0, 0.62, -0.34] });
    for (const [sx, sz, tall] of [[-0.66, 0.4, 1.06], [0.66, 0.4, 0.98], [-0.64, -0.34, 1.34], [0.64, -0.34, 1.26]] as const) b.tube("#4b2e1c", 0.045, 0.038, tall, { at: [sx, tall / 2, sz] }, 8);
    const stripes = 8,
      w = 1.56 / stripes;
    for (let i = 0; i < stripes; i++) {
      const sx = -0.78 + (i + 0.5) * w,
        dip = 0.04 * Math.sin(i * 1.1) - 0.05 * (i / stripes),
        tone = i % 2 ? "#e9dcf2" : "#6d4299";
      b.box(tone, [w * 1.02, 0.05, 1.04], { at: [sx, 1.18 + dip, 0.06], turn: [0.32, 0, -0.05] });
      b.tube(tone, w / 2, w / 2, 0.035, { at: [sx, 1.0 + dip, 0.56], turn: [Math.PI / 2, 0, 0], scale: [1, 1, 1.2] }, 14);
    }
    // Schatzkiste mit Goldmünzen auf der Theke
    b.box("#6a3b1e", [0.4, 0.17, 0.26], { at: [0.3, 0.62, 0.14] });
    b.tube("#7d4a27", 0.13, 0.13, 0.4, { at: [0.3, 0.76, 0.02], turn: [0, 0, Math.PI / 2] }, 14);
    for (const dx of [-0.14, 0.14]) b.box("#d9a83a", [0.035, 0.185, 0.275], { at: [0.3 + dx, 0.62, 0.14] });
    for (let i = 0; i < 9; i++) b.tube("#ffc93a", 0.05, 0.05, 0.022, { at: [0.18 + 0.03 * i, 0.72 + 0.012 * (i % 3), 0.16 + 0.05 * (hash(i) - 0.5)], turn: [0.5 * hash(i + 2), 0, 0.4 * hash(i + 4)] }, 12);
    // Beutesack
    b.ball(fade("#a98350", "#e2c08a", -0.2, 0.2), 0.2, { at: [-0.3, 0.7, 0.16], scale: [1, 0.95, 1] });
    b.tube("#c9a36a", 0.055, 0.1, 0.11, { at: [-0.3, 0.92, 0.16] }, 10);
    b.tube("#e0463a", 0.064, 0.064, 0.035, { at: [-0.3, 0.88, 0.16] }, 10);
  });
}

/* Beiwerk */

export function barrel(b: Builder, x: number, y: number, z: number, s = 1, lying = false) {
  b.group([x, y, z], hash(x + z) * 3, s, () => {
    const turn: P3 = lying ? [Math.PI / 2, 0, 0] : [0, 0, 0],
      up = lying ? 0.19 : 0.21;
    const along = (h: number): P3 => (lying ? [0, up, h] : [0, up + h, 0]);
    b.tube(fade(wood.dark, wood.light, -0.2, 0.2), 0.15, 0.185, 0.21, { at: along(-0.105), turn }, 16);
    b.tube(fade(wood.mid, wood.light, -0.2, 0.2), 0.185, 0.15, 0.21, { at: along(0.105), turn }, 16);
    for (const h of [-0.15, 0, 0.15]) b.tube("#7a7f88", h ? 0.17 : 0.193, h ? 0.17 : 0.193, 0.032, { at: along(h), turn }, 16);
  });
}
// Holzpoller mit Tau, wahlweise läuft es über die Kante zum Wasser
export function bollard(b: Builder, x: number, z: number, seed: number, rope?: P3) {
  b.tube(fade("#4a3a28", "#8a6440", -0.2, 0.2), 0.12, 0.1, 0.36, { at: [x, 0.22, z] }, 12);
  b.tube("#cdbb98", 0.115, 0.11, 0.05, { at: [x, 0.41, z] }, 12);
  for (const h of [0.14, 0.18, 0.22]) b.add(new T.TorusGeometry(0.115, 0.022, 6, 16).rotateX(Math.PI / 2), "#e8d2a0", { at: [x, h, z], turn: [0.08 * Math.sin(seed + h * 40), 0, 0.08 * Math.cos(seed)] });
  if (rope) b.rope("#e8d2a0", [[x, 0.18, z], [(x * 2 + rope[0]) / 3, 0.06, (z * 2 + rope[2]) / 3], [(x + rope[0] * 2) / 3, (rope[1] - 0.25) * 0.7, (z + rope[2] * 2) / 3], rope], 0.02, 14);
}
// Aufgeschossenes Tau
export function coil(b: Builder, x: number, z: number, r: number) {
  for (let i = 0; i < 3; i++) b.add(new T.TorusGeometry(r * (1 - i * 0.12), 0.034, 6, 22).rotateX(Math.PI / 2), i % 2 ? "#d8bf8b" : "#ead6a8", { at: [x, 0.04 + i * 0.05, z], turn: [0.06 * (i - 1), i, 0] });
}
// Fischernetz über einer Stange mit Schwimmern
export function net(b: Builder, x: number, z: number, turn: number) {
  b.group([x, 0, z], turn, 1, () => {
    for (const s of [-0.55, 0.55]) b.tube(wood.dark, 0.035, 0.03, 0.86, { at: [s, 0.42, 0] }, 7);
    b.tube(wood.mid, 0.026, 0.026, 1.24, { at: [0, 0.82, 0], turn: [0, 0, Math.PI / 2] }, 7);
    for (let i = 0; i <= 8; i++) {
      const px = -0.5 + i * 0.125;
      b.rope("#5fa3a0", [[px, 0.82, 0.02], [px + 0.04, 0.45, 0.1 + 0.04 * Math.sin(i)], [px, 0.1, 0.2]], 0.009, 5);
    }
    for (const h of [0.2, 0.38, 0.56, 0.72]) b.rope("#5fa3a0", [[-0.52, h, 0.17 - h * 0.17], [0, h - 0.05, 0.2 - h * 0.17], [0.52, h, 0.17 - h * 0.17]], 0.009, 8);
    for (let i = 0; i < 5; i++) b.ball(i % 2 ? "#fff3da" : "#f07a3c", 0.05, { at: [-0.44 + i * 0.22, 0.08, 0.22] });
  });
}
export function fishBox(b: Builder, x: number, z: number, turn: number) {
  b.group([x, 0, z], turn, 1, () => {
    b.box("#5f9fc4", [0.5, 0.15, 0.34], { at: [0, 0.075, 0] });
    b.box("#e9f6fb", [0.44, 0.05, 0.28], { at: [0, 0.14, 0] });
    for (let i = 0; i < 4; i++) {
      const at: P3 = [-0.15 + i * 0.1, 0.18, 0.02 * (i % 2)];
      b.ball(fade("#8fb4c8", "#eef7fb", -0.05, 0.05), 0.05, { at, scale: [0.8, 0.6, 2.3], turn: [0, 0.2 * (i % 2), 0] });
      b.tube("#7ea6bd", 0.045, 0.004, 0.06, { at: [at[0], at[1], 0.13], turn: [-Math.PI / 2, 0, 0], scale: [1, 1, 0.4] }, 6);
    }
  });
}
// Straßenlaterne, das Licht kommt in den leuchtenden Baukasten.
export function lantern(b: Builder, lit: Builder, x: number, z: number, tall = 1.5) {
  b.tube("#3c4652", 0.09, 0.05, 0.16, { at: [x, 0.08, z] }, 10);
  b.tube("#3c4652", 0.03, 0.024, tall, { at: [x, tall / 2, z] }, 8);
  lit.tube("#ffdf9a", 0.065, 0.09, 0.17, { at: [x, tall + 0.09, z] }, 6);
  b.tube("#3c4652", 0.125, 0.015, 0.1, { at: [x, tall + 0.22, z] }, 6);
  b.tube("#3c4652", 0.05, 0.075, 0.03, { at: [x, tall, z] }, 6);
}
// Zypresse: schlanke Säule aus versetzten Büscheln
export function cypress(b: Builder, x: number, z: number, tall: number, seed: number) {
  b.tube(wood.deep, 0.06, 0.05, 0.3, { at: [x, 0.12, z] }, 7);
  const g = new T.SphereGeometry(1, 14, 16);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [px, py, pz] = [p.getX(i), p.getY(i), p.getZ(i)];
    const u = (py + 1) / 2; // 0 unten, 1 an der Spitze
    const r = (0.62 + 0.5 * Math.sin(Math.PI * Math.min(1, u * 1.25 + 0.05))) * (1 - 0.32 * u) * (0.8 + 0.42 * noise(px * 3.2 + seed, pz * 3.2 + py * 5));
    p.setXYZ(i, px * r, py, pz * r);
  }
  g.computeVertexNormals();
  b.add(g, fade("#1d4f34", "#5f9a4a", -0.9, 1), { at: [x, 0.16 + tall / 2, z], scale: [tall * 0.17, tall / 2, tall * 0.17], turn: [0.03 * Math.sin(seed), seed, 0.03 * Math.cos(seed)], facet: true });
}
// Kübel mit Oleander
export function planter(b: Builder, x: number, z: number, tone: string) {
  b.tube(fade("#9c4a26", "#d07a4a", -0.15, 0.15), 0.14, 0.2, 0.28, { at: [x, 0.14, z] }, 14);
  b.tube("#d98a58", 0.215, 0.215, 0.045, { at: [x, 0.28, z] }, 14);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      r = 0.05 + 0.13 * hash(i + x);
    b.ball(i % 3 === 2 ? tone : i % 2 ? "#3f8f4a" : "#5aa94c", 0.075 + 0.04 * hash(i), { at: [x + Math.sin(a) * r, 0.36 + 0.2 * hash(i + z), z + Math.cos(a) * r] });
  }
}
// Sitzende Möwe
export function gull(b: Builder, x: number, y: number, z: number, turn: number) {
  b.group([x, y, z], turn, 1, () => {
    b.ball("#ffffff", 0.11, { at: [0, 0.13, 0], scale: [0.8, 0.8, 1.35] });
    for (const s of [-1, 1]) b.ball("#9fb0bd", 0.1, { at: [s * 0.055, 0.15, -0.04], scale: [0.45, 0.62, 1.5] });
    b.ball("#ffffff", 0.066, { at: [0, 0.25, 0.1] });
    b.tube("#ffb02e", 0.022, 0.003, 0.08, { at: [0, 0.24, 0.19], turn: [Math.PI / 2, 0, 0] }, 6);
    for (const s of [-1, 1]) b.ball("#1d1a2c", 0.012, { at: [s * 0.045, 0.265, 0.145] });
    for (const s of [-1, 1]) b.tube("#ffb02e", 0.01, 0.01, 0.08, { at: [s * 0.035, 0.03, 0] }, 5);
  });
}
// Bruchsteine am Mauerfuß
export function rubble(b: Builder, x: number, z: number, size: number, seed: number) {
  for (let i = 0; i < 4; i++) {
    const a = seed + i * 1.9,
      s = size * (i ? 0.5 + 0.2 * hash(seed + i) : 1),
      off = i ? size * 1.05 : 0;
    b.add(chunk(Math.floor(seed) + i), fade("#6f7355", "#dcc79c", -0.6, 0.7), { at: [x + Math.sin(a) * off, sea - 0.02 - (i ? 0.08 : 0), z + Math.cos(a) * off], turn: [hash(a), seed + i, hash(i)], scale: [s, s * 0.72, s * 0.9], facet: true });
  }
}
export function goods(b: Builder, x: number, z: number, turn: number) {
  crate(b, x, 0, z, 1, turn);
  crate(b, x + 0.02, 0.28, z - 0.02, 0.86, turn - 0.35);
  barrel(b, x + 0.46, 0, z + 0.05);
}

/* Boote */

type BoatLook = { long: number; beam: number; hull: string; stripe: string; inside: string; sail?: string };
// Rumpf aus Spanten: Bug und Heck laufen spitz zu, die Bordwand steigt zu den Enden hin an. Der Bug zeigt nach +z.
function buildBoat(b: Builder, { long, beam, hull, stripe, inside, sail }: BoatLook) {
  const along = 18,
    around = 12,
    depth = 0.2;
  const half = (u: number) => (beam / 2) * (1 - Math.abs(u) ** (u > 0 ? 2.1 : 3.6)) ** 0.75 + 0.012;
  const side = (u: number) => 0.2 + 0.15 * u * u + (u > 0 ? 0.08 * u ** 3 : 0);
  const shell = (shrink: number): T.BufferGeometry => {
    const at: number[] = [],
      index: number[] = [];
    for (let i = 0; i <= along; i++)
      for (let j = 0; j <= around; j++) {
        const u = -1 + (2 * i) / along,
          a = (j / around - 0.5) * Math.PI;
        const top = side(u),
          low = shrink < 1 ? 0.02 : -depth * (1 - 0.65 * u * u); // innen liegt der Boden über dem Wasserspiegel
        at.push(Math.sin(a) * half(u) * shrink, top - (top - low) * Math.cos(a) ** 0.7, (u * long * (shrink < 1 ? 0.97 : 1)) / 2);
      }
    for (let i = 0; i < along; i++)
      for (let j = 0; j < around; j++) {
        const p = i * (around + 1) + j,
          q = p + around + 1;
        index.push(p, p + 1, q, p + 1, q + 1, q);
      }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  };
  const tones = { hull: new T.Color(hull), stripe: new T.Color(stripe), keel: new T.Color("#a8432c") };
  b.add(shell(1), (p) => (p.y > side((2 * p.z) / long) - 0.085 ? tones.stripe : p.y < 0.015 ? tones.keel : tones.hull));
  b.add(shell(0.9), inside);
  for (const s of [-1, 1]) b.rope(wood.light, Array.from({ length: 9 }, (_, i): P3 => { const u = -1 + i / 4; return [s * half(u), side(u) + 0.008, (u * long) / 2]; }), 0.026, 24);
  for (const s of [-1, 0, 1]) b.box(wood.mid, [beam * 0.2, 0.03, long * 0.6], { at: [s * beam * 0.21, 0.045, 0] });
  for (const u of [-0.42, 0.12]) b.box(wood.light, [2 * half(u) * 0.94, 0.04, 0.16], { at: [0, 0.15, (u * long) / 2] });
  b.tube(wood.dark, 0.03, 0.028, 0.16, { at: [0, side(0.93) + 0.04, 0.46 * long] }, 7);
  if (!sail) {
    // Ruder, Korb und Netz im Boot
    for (const s of [-1, 1]) {
      b.rope(wood.light, [[s * beam * 0.62, 0.27, -0.42 * long * 0.5], [s * beam * 0.2, 0.24, 0.34 * long]], 0.02, 1);
      b.box(wood.light, [0.1, 0.025, 0.26], { at: [s * beam * 0.63, 0.275, -0.27 * long], turn: [0, -s * 0.3, 0] });
    }
    b.tube(fade("#a87a45", "#dcb878", -0.08, 0.08), 0.11, 0.14, 0.15, { at: [0.04, 0.13, -0.33 * long] }, 12);
    b.ball("#5fa3a0", 0.13, { at: [-0.02, 0.1, 0.3 * long], scale: [1, 0.55, 1.2] });
    return;
  }
  const mast = long * 0.92;
  b.tube(wood.mid, 0.034, 0.022, mast, { at: [0, mast / 2, 0.12 * long] }, 8);
  b.tube(wood.mid, 0.02, 0.02, long * 0.52, { at: [0, 0.42, -0.13 * long], turn: [Math.PI / 2, 0, 0] }, 7);
  // Großsegel aus Bahnen, leicht gebaucht, dazu eine Fock
  const bands = 6,
    foot = long * 0.5,
    high = mast - 0.56;
  const sheet = (v: number, u: number): P3 => [0.13 * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v + 0.12)), 0.46 + v * high, 0.12 * long - 0.03 - u * foot * (1 - v)];
  for (let i = 0; i < bands; i++) {
    const at: number[] = [];
    for (let j = 0; j < 6; j++) {
      const [p, q, r, s] = [sheet(i / bands, j / 6), sheet(i / bands, (j + 1) / 6), sheet((i + 1) / bands, (j + 1) / 6), sheet((i + 1) / bands, j / 6)];
      at.push(...p, ...q, ...r, ...p, ...r, ...s);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
    g.computeVertexNormals();
    b.add(g, i % 2 ? sail : "#fff6e6");
  }
  const jib = new T.BufferGeometry();
  jib.setAttribute("position", new T.Float32BufferAttribute([0, 0.4, 0.46 * long, 0.05, 0.42, 0.16 * long, 0, mast * 0.86, 0.13 * long], 3));
  jib.computeVertexNormals();
  b.add(jib, "#fff6e6");
  b.rope("#e8d2a0", [[0, side(1), 0.49 * long], [0, mast * 0.97, 0.12 * long]], 0.01, 1);
}

export type Mooring = { x: number; z: number; turn: number; look: BoatLook };
// Boote an ihren Liegeplätzen. Jedes schaukelt in seinem eigenen Takt.
export function createBoats(moorings: readonly Mooring[]) {
  const root = new T.Group();
  const paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: T.DoubleSide }),
    foam = new T.MeshBasicMaterial({ color: "#eef8f6", transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }),
    ripple = new T.RingGeometry(0.86, 1.04, 40).rotateX(-Math.PI / 2);
  const boats = moorings.map(({ x, z, turn, look }, i) => {
    const b = builder();
    buildBoat(b, look);
    const mesh = meshOf(b.build(), paint);
    mesh.position.set(x, sea, z);
    mesh.rotation.order = "YXZ";
    // Feiner Schaumsaum an der Bordwand
    const seam = new T.Mesh(ripple, foam);
    seam.position.set(x, sea, z);
    seam.scale.set(look.beam * 0.54, 1, look.long * 0.53);
    root.add(mesh, seam);
    return { mesh, seam, x, z, turn, own: i * 2.1 };
  });
  return {
    root,
    update(t: number, level: number, moving: boolean) {
      for (const { mesh, seam, x, z, turn, own } of boats) {
        const s = moving ? 1 : 0;
        mesh.position.set(x + s * 0.03 * Math.sin(t * 0.4 + own), level + 0.06 + s * 0.035 * Math.sin(t * 1.15 + own), z + s * 0.03 * Math.cos(t * 0.33 + own));
        mesh.rotation.set(s * 0.035 * Math.sin(t * 0.9 + own * 1.7), turn + s * 0.035 * Math.sin(t * 0.3 + own), s * 0.06 * Math.sin(t * 1.25 + own * 0.6));
        seam.position.set(mesh.position.x, level + 0.03, mesh.position.z);
        seam.rotation.y = mesh.rotation.y;
      }
    },
  };
}
