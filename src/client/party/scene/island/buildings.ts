// Ebbe & Flut: Bauten der Sonnen-Insel – Zollbrücke mit Schranken, Leuchtturm, Stege und der Fels der Ost-Insel.
import * as T from "three";
import { clamp, groundOf } from "../../motion.ts";
import { builder, fade, hash, meshOf, noise, wood, type Builder, type P3 } from "../craft.ts";
import { rock } from "../nature.ts";
import { beacon } from "./terrain.ts";

/* Zollbrücke */

export const half = 1.68; // halbe Länge: Die Bohlen enden vor den Platten am Ufer
const crownY = groundOf("island", "b1") - 0.085;
// Oberkante der Bohlen: flacher Bogen von Ufer zu Ufer
export const deckAt = (x: number) => 0.02 + (crownY - 0.02) * (1 - clamp(Math.abs(x) / half) ** 2);
const slopeAt = (x: number) => Math.atan((-2 * (crownY - 0.02) * x) / half ** 2);

export function buildBridge(b: Builder) {
  const planks = 12,
    step = (2 * half) / planks;
  for (let i = 0; i < planks; i++) {
    const x = -half + (i + 0.5) * step;
    const tone = [wood.light, wood.mid, "#cb8f50", "#b67a3e"][Math.floor(hash(i) * 4)];
    b.box(tone, [step - 0.028, 0.09, 3.74 + 0.1 * hash(i + 4)], { at: [x, deckAt(x) - 0.045, 0.03 * (hash(i + 8) - 0.5)], turn: [0, 0, slopeAt(x)] });
    for (const z of [-1.6, 1.6]) b.ball(wood.deep, 0.028, { at: [x, deckAt(x) + 0.002, z], scale: [1, 0.4, 1] });
  }
  for (const z of [-1.55, 0, 1.55]) {
    const line = [-1, -0.5, 0, 0.5, 1].map((s) => [s * (half - 0.05), deckAt(s * half) - 0.16, z] as P3);
    b.rope(wood.dark, line, 0.075);
  }
  for (const z of [-1.9, 1.9]) {
    const posts = [-half + 0.06, -0.72, 0.72, half - 0.06];
    for (const x of posts) {
      const top = deckAt(x) + (z > 0 ? 0.42 : 0.56);
      b.tube(fade(wood.deep, wood.mid, -0.6, 0.6), 0.085, 0.075, top + 1.3, { at: [x, top / 2 - 0.65, z] }, 10);
      b.ball("#fff0d2", 0.092, { at: [x, top + 0.02, z], scale: [1, 0.7, 1] });
    }
    posts.slice(1).forEach((x, i) => {
      const a = posts[i];
      for (const h of z > 0 ? [0.34] : [0.46, 0.24]) {
        const mid = (a + x) / 2;
        b.rope("#f0d9a8", [[a, deckAt(a) + h, z], [(a + mid) / 2, (deckAt(a) + deckAt(mid)) / 2 + h - 0.07, z], [mid, deckAt(mid) + h - 0.1, z], [(mid + x) / 2, (deckAt(x) + deckAt(mid)) / 2 + h - 0.07, z], [x, deckAt(x) + h, z]], 0.024, 14);
      }
    });
  }
  // Schild mit dem Preis, leicht zur Kamera geneigt
  for (const x of [-0.42, 0.42]) b.tube(wood.dark, 0.055, 0.05, 2.1, { at: [x, 0.25, -2.12] }, 8);
  b.box(wood.dark, [1.34, 0.84, 0.09], { at: [0, 1.2, -2.05], turn: [-0.3, 0, 0] });
  // Sockel der Schranken
  for (const s of [-1, 1]) {
    b.box("#f4e3c0", [0.24, 0.72, 0.24], { at: [s * gate.x, deckAt(gate.x) + 0.34, s * gate.z] });
    b.box("#d8483c", [0.28, 0.09, 0.28], { at: [s * gate.x, deckAt(gate.x) + 0.72, s * gate.z] });
  }
}
const gate = { x: 1.32, z: 1.84 };

// Zwei Schlagbäume, je Spur einer am Anfang der Brücke. Sie öffnen sich, sobald jemand kommt.
export function createGates(toy: T.Material) {
  const root = new T.Group();
  const b = builder();
  for (let i = 0; i < 6; i++) b.tube(i % 2 ? "#fff8ea" : "#e0463a", 0.05, 0.05, 0.265, { at: [0, 0, 0.13 + i * 0.265], turn: [Math.PI / 2, 0, 0] }, 12);
  b.ball("#e0463a", 0.075, { at: [0, 0, 1.62] });
  b.box("#5a5f6e", [0.13, 0.16, 0.3], { at: [0, 0, -0.16] });
  const shape = b.build();
  const arms = [-1, 1].map((s) => {
    const arm = meshOf(shape, toy);
    arm.position.set(s * gate.x, deckAt(gate.x) + 0.62, s * gate.z);
    arm.rotation.order = "YXZ";
    arm.rotation.y = s < 0 ? 0 : Math.PI;
    root.add(arm);
    return { arm, side: s, open: 0 };
  });
  return {
    root,
    update(dt: number, guests: readonly { x: number; z: number }[]) {
      for (const g of arms) {
        const busy = guests.some((p) => Math.abs(p.x - g.side * 1.25) < 1.1 && p.z * g.side > 0 && Math.abs(p.z) < 1.9);
        g.open += ((busy ? 1 : 0) - g.open) * (1 - Math.exp(-dt * 11));
        g.arm.rotation.x = -1.3 * g.open;
      }
    },
  };
}

/* Leuchtturm */

export function buildLighthouse(b: Builder) {
  const { x, z } = beacon;
  // Zerklüftete Felsspitze
  const crag: [number, number, number, number, number][] = [
    [0, 0, 1.15, 0.75, 1], [-1.0, 0.45, 0.72, 1.0, 2], [0.95, 0.5, 0.75, 0.9, 4], [0.2, 1.02, 0.6, 0.75, 5], [-0.6, -0.75, 0.8, 1.2, 7],
    [0.85, -0.6, 0.7, 1.5, 8], [-1.35, -0.25, 0.42, 1.2, 10], [1.5, 0.1, 0.4, 1.0, 11], [-0.55, 1.25, 0.32, 0.8, 13], [0.95, 1.2, 0.3, 0.9, 14],
  ];
  for (const [dx, dz, s, tall, seed] of crag) rock(b, x + dx, 0.02 + (tall - 0.8) * 0.2, z + dz, s, seed, tall);
  b.group([x, 0.55, z], 0, 0.92, () => {
    b.tube("#efe0c4", 0.78, 0.7, 0.16, { at: [0, 0.02, 0] }, 32);
    const bands = 5,
      tall = 0.54;
    const wide = (h: number) => 0.62 - 0.225 * h + 0.05 * (1 - h) ** 3;
    for (let i = 0; i < bands; i++)
      b.tube(i % 2 ? "#fff6e4" : "#e5503c", wide(i / bands), wide((i + 1) / bands), tall, { at: [0, 0.1 + tall * (i + 0.5), 0] }, 36);
    const top = 0.1 + tall * bands;
    // Tür und Fenster zur Kamera
    b.box("#7a4a26", [0.3, 0.46, 0.08], { at: [0, 0.34, 0.61], turn: [-0.08, 0, 0] });
    b.tube("#7a4a26", 0.15, 0.15, 0.08, { at: [0, 0.56, 0.59], turn: [Math.PI / 2 - 0.08, 0, 0] }, 16);
    for (const [h, a] of [[1.45, 0.25], [2.2, -0.3]]) {
      const r = wide((h - 0.1) / (tall * bands));
      b.box("#4a3a3a", [0.17, 0.24, 0.06], { at: [Math.sin(a) * r, h, Math.cos(a) * r], turn: [-0.08, a, 0] });
      b.box("#ffe7a6", [0.1, 0.17, 0.08], { at: [Math.sin(a) * r, h, Math.cos(a) * r], turn: [-0.08, a, 0] });
    }
    // Galerie mit Geländer
    b.tube("#3f5470", 0.42, 0.62, 0.14, { at: [0, top + 0.05, 0] }, 32);
    b.tube("#f7ead0", 0.64, 0.64, 0.05, { at: [0, top + 0.14, 0] }, 32);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 2 * Math.PI;
      b.tube("#fff8ea", 0.018, 0.018, 0.26, { at: [Math.sin(a) * 0.59, top + 0.28, Math.cos(a) * 0.59] }, 6);
    }
    b.add(new T.TorusGeometry(0.59, 0.024, 8, 40), "#e5503c", { at: [0, top + 0.41, 0], turn: [Math.PI / 2, 0, 0] });
    // Laterne: Streben und Kuppel, das Glas leuchtet extra
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 2 * Math.PI;
      b.tube("#3f5470", 0.022, 0.022, 0.46, { at: [Math.sin(a) * 0.31, top + 0.4, Math.cos(a) * 0.31] }, 6);
    }
    b.tube("#3f5470", 0.4, 0.4, 0.05, { at: [0, top + 0.63, 0] }, 28);
    b.add(new T.SphereGeometry(0.37, 28, 12, 0, 2 * Math.PI, 0, Math.PI / 2), "#e5503c", { at: [0, top + 0.65, 0], scale: [1, 0.9, 1] });
    b.ball("#ffd36b", 0.075, { at: [0, top + 1.03, 0] });
  });
}

// Glas und zwei gegenüberliegende Lichtkegel, die langsam kreisen
export function createLamp() {
  const root = new T.Group();
  root.position.set(beacon.x, 0.55 + 0.92 * (0.1 + 2.7 + 0.4), beacon.z);
  root.add(new T.Mesh(new T.CylinderGeometry(0.26, 0.26, 0.4, 20), new T.MeshBasicMaterial({ color: "#fff0b0", toneMapped: false })));
  const long = 5.2;
  const beam = new T.CylinderGeometry(0.95, 0.12, long, 28, 12, true).translate(0, long / 2 + 0.2, 0).rotateX(Math.PI / 2);
  const at = beam.attributes.position;
  const color = new Float32Array(at.count * 4).fill(1); // Deckkraft läuft nach außen aus
  for (let i = 0; i < at.count; i++) color[i * 4 + 3] = clamp(1 - at.getZ(i) / (long + 0.2)) ** 1.5;
  beam.setAttribute("color", new T.BufferAttribute(color, 4));
  const light = new T.MeshBasicMaterial({ color: "#ffe9a8", vertexColors: true, transparent: true, opacity: 0.34, depthWrite: false, side: T.DoubleSide, toneMapped: false });
  const turn = new T.Group();
  for (const s of [0, Math.PI]) {
    const cone = new T.Mesh(beam, light);
    cone.rotation.set(0.1, s, 0, "YXZ");
    cone.renderOrder = 3;
    turn.add(cone);
  }
  root.add(turn);
  return { root, update: (t: number) => (turn.rotation.y = 1.15 + t * 0.32) };
}

/* Stege */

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

/* Fels der Ost-Insel: Stufen mit kantiger Wand und Grasdecke */

function terrace(b: Builder, turf: Builder, cx: number, cz: number, rx: number, rz: number, low: number, high: number, seed: number) {
  const n = 44;
  const reach = (i: number) => {
    const a = (i / n) * 2 * Math.PI;
    return 1 + 0.07 * Math.sin(3 * a + seed) + 0.05 * Math.sin(5 * a + seed * 2) + 0.03 * Math.sin(8 * a);
  };
  const loop = (r: number, y: number, rough: number, i: number): P3 => {
    const a = ((i % n) / n) * 2 * Math.PI;
    const s = reach(i % n) * (r + rough * (noise((i % n) * 0.9 + seed * 5, y * 6 + seed) - 0.5));
    return [cx + Math.cos(a) * rx * s, y, cz + Math.sin(a) * rz * s];
  };
  const skin = (to: Builder, rings: readonly (readonly [number, number, number])[], paint: Parameters<Builder["add"]>[1], facet: boolean) => {
    const at: number[] = [],
      index: number[] = [];
    rings.forEach(([r, y, rough]) => {
      for (let i = 0; i <= n; i++) at.push(...loop(r, y, rough, i));
    });
    for (let k = 0; k < rings.length - 1; k++)
      for (let i = 0; i < n; i++) {
        const a = k * (n + 1) + i,
          c = a + n + 1;
        index.push(a, c, a + 1, a + 1, c, c + 1);
      }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    to.add(g, paint, { facet });
  };
  const tall = high - low;
  skin(b, [[1.1, low - 0.12, 0.1], [1.06, low + tall * 0.3, 0.16], [0.99, low + tall * 0.62, 0.14], [0.98, high - 0.03, 0.04]], fade("#6e5b4d", "#cdb28a", low, high), true);
  // Die Grasdecke trägt den Rasen des Geländes. Statt einer Farbe steht je Ecke, wie weit sie von der Kante weg liegt.
  const zone = new T.Color();
  const skirt = [[1.0, high - 0.085, 0.09], [1.035, high - 0.045, 0.02], [1.0, high, 0], [0.9, high + 0.025, 0], [0, high + 0.04, 0]] as const;
  skin(turf, skirt, ({ y }) => zone.setRGB(y > high + 0.01 ? 1 : 0.06 + (y - high + 0.085) * 1.6, -1, 0, T.LinearSRGBColorSpace), false);
}
export const hill = { x: 8.25, z: -0.35, high: 1.02, low: 0.6 } as const;
export function buildHill(b: Builder) {
  const turf = builder();
  terrace(b, turf, hill.x, hill.z, 1.95, 1.2, 0.18, hill.low, 1.2);
  terrace(b, turf, hill.x + 0.12, hill.z - 0.22, 1.15, 0.72, hill.low, hill.high, 3.1);
  // Quellstein auf dem Gipfel
  for (const [dx, dz, s, seed] of [[-0.42, -0.3, 0.3, 21], [0.5, -0.34, 0.36, 22], [0.05, -0.5, 0.24, 24]] as const) rock(b, hill.x + 0.12 + dx, hill.high + s * 0.35, hill.z - 0.2 + dz, s, seed, 1);
  // Steine säumen den Bach
  for (const [dx, dz, s] of [[-0.26, 0.42, 0.09], [0.27, 0.36, 0.1], [-0.3, 0.95, 0.1], [0.28, 1.02, 0.12], [-0.25, 1.24, 0.08]] as const) rock(b, 8.38 + dx, (dz < 0.7 ? hill.high : hill.low) + 0.05, hill.z + (dz < 0.7 ? dz - 0.15 : dz), s, dz * 40, 0.8);
  const caps = turf.build();
  caps.setAttribute("zone", caps.getAttribute("color"));
  caps.deleteAttribute("color");
  return caps;
}
// Weg des Wassers von der Quelle in den Teich
export const cascade: readonly P3[] = [
  [8.38, hill.high + 0.055, -0.45], [8.38, hill.high + 0.08, 0.18], [8.38, hill.high - 0.04, 0.35], [8.38, hill.low + 0.14, 0.4],
  [8.38, hill.low + 0.055, 0.5], [8.37, hill.low + 0.055, 0.9], [8.36, hill.low - 0.08, 1.06], [8.35, 0.07, 1.17],
];

