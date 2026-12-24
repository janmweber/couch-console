// Augen auf!: Requisiten von Marktplatz und Stadtpark. Gleiche Regeln wie in Props.ts: Ursprung ist die Mitte der
// Standfläche, bei Wandstücken die Unterkante an der Wand, und jede Requisite hat eine eigene Silhouette.
import * as T from "three";
import type { EyesProp } from "../../../shared/eyes.ts";
import type { Kit } from "../../hunt/models.ts";

export type Build = (k: Kit, g: T.Group, tint: string) => void;
type V3 = readonly [x: number, y: number, z: number];

const ink = "#2b2036",
  gold = "#ffb52e",
  wood = "#a5663a",
  dark = "#6a3d25",
  cream = "#fff1d6",
  metal = "#b9c4d0",
  leaf = "#3c8f46";
const up = new T.Vector3(0, 1, 0);

// Dicke Schnur durch die Punkte, für Henkel, Ringe und Brezeln. `paint` färbt je Abschnitt.
export function cord(k: Kit, g: T.Object3D, paint: string | ((i: number) => string), points: readonly V3[], r: number) {
  for (let i = 0; i + 1 < points.length; i++) {
    const a = new T.Vector3(...points[i]);
    const way = new T.Vector3(...points[i + 1]).sub(a);
    const length = way.length();
    const at = a.addScaledVector(way, 0.5);
    const m = k.tube(g, typeof paint === "string" ? paint : paint(i), at.x, at.y, at.z, r, length + r * 0.5, r, 10);
    m.quaternion.setFromUnitVectors(up, way.normalize());
  }
}
const smooth = (points: readonly V3[], n: number): V3[] =>
  new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))).getPoints(n).map((p) => [p.x, p.y, p.z]);
// Geschlossener Ring, aufrecht (`flat` = 0) oder liegend mit Tiefe `flat`.
const loop = (n: number, y: number, z: number, rx: number, ry: number, flat = 0): V3[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * 2 * Math.PI;
    return [Math.cos(a) * rx, y + (flat ? 0 : Math.sin(a) * ry), z + (flat ? Math.sin(a) * flat : 0)];
  });
// Bogen über der Mitte von links nach rechts.
const arch = (y: number, rx: number, ry: number, z = 0): V3[] =>
  Array.from({ length: 11 }, (_, i) => {
    const a = Math.PI * (1 - i / 10);
    return [Math.cos(a) * rx, y + Math.sin(a) * ry, z];
  });
const front = (m: T.Mesh) => ((m.rotation.x = Math.PI / 2), m);

export const goods = {
  // --- Marktplatz ---------------------------------------------------------------------------------
  brezel(k, g) {
    k.tube(g, wood, 0, 0.035, 0, 0.44, 0.07, 0.42, 28);
    k.tube(g, cream, 0, 0.075, 0, 0.38, 0.02, 0.38, 28);
    const half: V3[] = [[0.17, 0.52, 0.03], [0.33, 0.62, 0], [0.43, 0.5, 0], [0.39, 0.32, 0], [0.24, 0.18, 0], [0, 0.13, 0]];
    const mirror = half.slice(0, -1).reverse().map(([x, y, z]): V3 => [-x, y, -z]);
    const line = smooth([[-0.21, 0.2, 0.06], [0, 0.38, 0.05], ...half, ...mirror, [0, 0.38, -0.02], [0.21, 0.2, 0.06]], 42);
    cord(k, g, "#a4551f", line, 0.062);
    for (const i of [6, 10, 13, 17, 21, 25, 29, 32, 36]) {
      const [x, y, z] = line[i];
      k.box(g, "#ffffff", x, y, z + 0.06, 0.035, 0.035, 0.03);
    }
  },
  kuerbis(k, g) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 2 * Math.PI;
      k.ball(g, i % 2 ? "#f2791c" : "#e5660f", Math.cos(a) * 0.17, 0.27, Math.sin(a) * 0.17, 0.19, 0.26, 0.19);
    }
    k.tube(g, leaf, 0.02, 0.58, 0, 0.055, 0.2, 0.035, 8).rotation.z = -0.25;
  },
  kaeserad(k, g) {
    k.tube(g, "#ffcb3d", 0, 0.16, 0, 0.37, 0.32, 0.37, 32);
    k.tube(g, "#d8482f", 0, 0.03, 0, 0.385, 0.06, 0.385, 32);
    for (const [a, y, r] of [[-0.75, 0.2, 0.055], [-0.25, 0.14, 0.045], [0.15, 0.24, 0.06], [0.6, 0.15, 0.05]])
      k.ball(g, "#c98a17", Math.sin(a) * 0.36, y, Math.cos(a) * 0.36, r, r, 0.04);
    // Ein Stück liegt obenauf.
    k.tube(g, "#ffe08a", 0, 0.42, 0, 0.22, 0.2, 0.22, 3).rotation.y = 0.5;
  },
  waage(k, g, tint) {
    k.box(g, tint, 0, 0.23, 0, 0.56, 0.4, 0.4, true);
    front(k.tube(g, cream, 0, 0.25, 0.2, 0.155, 0.05, 0.155, 24));
    k.box(g, "#e0552d", 0.03, 0.29, 0.235, 0.03, 0.13, 0.02).rotation.z = -0.5;
    k.tube(g, metal, 0, 0.5, 0, 0.05, 0.16);
    k.tube(g, metal, 0, 0.62, 0, 0.22, 0.09, 0.37, 28);
    k.tube(g, "#7f8b99", 0, 0.666, 0, 0.32, 0.01, 0.32, 28);
  },
  giesskanne(k, g, tint) {
    k.tube(g, tint, -0.03, 0.24, 0, 0.24, 0.46, 0.21, 24);
    k.tube(g, ink, -0.03, 0.472, 0, 0.17, 0.01, 0.17, 24);
    k.tube(g, tint, 0.27, 0.4, 0, 0.055, 0.42, 0.04, 12).rotation.z = -0.75;
    k.tube(g, gold, 0.42, 0.56, 0, 0.05, 0.08, 0.1, 14).rotation.z = -0.75;
    cord(k, g, tint, smooth([[-0.22, 0.44, 0], [-0.4, 0.4, 0], [-0.4, 0.2, 0], [-0.24, 0.12, 0]], 9), 0.035);
    cord(k, g, tint, arch(0.46, 0.17, 0.24).map(([x, y, z]): V3 => [x - 0.03, y, z]), 0.03);
  },
  blumentopf(k, g, tint) {
    k.tube(g, tint, 0, 0.14, 0, 0.16, 0.28, 0.22, 24);
    k.tube(g, tint, 0, 0.3, 0, 0.25, 0.08, 0.25, 24);
    k.tube(g, dark, 0, 0.342, 0, 0.21, 0.01, 0.21, 20);
    k.tube(g, leaf, 0, 0.45, 0, 0.022, 0.24);
    for (const s of [-1, 1]) k.ball(g, leaf, s * 0.13, 0.42, 0.02, 0.12, 0.04, 0.06).rotation.z = s * 0.5;
    // Eine große Sonnenblume.
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 2 * Math.PI;
      k.ball(g, "#ffc21a", Math.cos(a) * 0.14, 0.65 + Math.sin(a) * 0.14, 0.02, 0.085, 0.085, 0.035);
    }
    k.ball(g, dark, 0, 0.65, 0.05, 0.1, 0.1, 0.04);
  },
  milchkanne(k, g) {
    k.tube(g, metal, 0, 0.25, 0, 0.24, 0.5, 0.24, 28);
    k.tube(g, metal, 0, 0.56, 0, 0.24, 0.13, 0.14, 28);
    k.tube(g, metal, 0, 0.67, 0, 0.14, 0.12, 0.15, 24);
    k.tube(g, "#8794a3", 0, 0.75, 0, 0.19, 0.06, 0.17, 24);
    k.ball(g, "#8794a3", 0, 0.81, 0, 0.05);
    for (const y of [0.09, 0.42]) k.tube(g, "#8794a3", 0, y, 0, 0.25, 0.04, 0.25, 28);
    for (const s of [-1, 1]) cord(k, g, "#8794a3", smooth([[s * 0.17, 0.6, 0], [s * 0.31, 0.56, 0], [s * 0.24, 0.42, 0]], 6), 0.028);
  },
  apfelkorb(k, g) {
    k.tube(g, "#b9793f", 0, 0.15, 0, 0.27, 0.3, 0.35, 24);
    for (const [y, r] of [[0.07, 0.3], [0.17, 0.33], [0.29, 0.37]]) k.tube(g, dark, 0, y, 0, r, 0.035, r, 24);
    for (const [x, y, z, red] of [[-0.19, 0.36, 0.1, 1], [0.02, 0.38, 0.17, 1], [0.2, 0.36, 0.08, 0], [-0.08, 0.4, -0.1, 0], [0.13, 0.4, -0.12, 1], [0.02, 0.5, 0.02, 1]] as const) {
      k.ball(g, red ? "#d8202c" : "#8fc63d", x, y, z, 0.115);
      k.tube(g, dark, x, y + 0.13, z, 0.014, 0.06);
    }
    cord(k, g, "#8a5530", arch(0.29, 0.35, 0.5), 0.028);
  },
  kranz(k, g) {
    const ring = loop(18, 0.46, 0.1, 0.33, 0.33);
    cord(k, g, (i) => (i % 2 ? "#2f7d3c" : "#3f9a4a"), ring, 0.1);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 2 * Math.PI + 0.2;
      const [x, y] = [Math.cos(a) * 0.33, 0.46 + Math.sin(a) * 0.33];
      k.ball(g, ["#ff7fb0", "#fff1d6", "#ff8a3c"][i % 3], x, y, 0.2, 0.085, 0.085, 0.05);
      k.ball(g, gold, x, y, 0.25, 0.035, 0.035, 0.02);
    }
  },
  sonnenschirm(k, g, tint) {
    k.tube(g, "#8d97a6", 0, 0.05, 0, 0.27, 0.1, 0.24, 24);
    k.tube(g, cream, 0, 0.75, 0, 0.035, 1.4);
    k.tube(g, tint, 0, 1.42, 0, 0.58, 0.4, 0.05, 10);
    k.tube(g, tint, 0, 1.18, 0, 0.58, 0.09, 0.58, 10);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 2 * Math.PI;
      k.ball(g, cream, Math.cos(a) * 0.55, 1.12, Math.sin(a) * 0.55, 0.075);
    }
    k.ball(g, gold, 0, 1.65, 0, 0.055);
  },
  schubkarre(k, g, tint) {
    k.box(g, tint, 0.04, 0.58, 0, 0.78, 0.34, 0.62, true);
    k.box(g, dark, 0.04, 0.745, 0, 0.66, 0.03, 0.5);
    for (const [x, z, r] of [[-0.16, 0.05, 0.2], [0.12, -0.06, 0.24], [0.27, 0.08, 0.16]]) k.ball(g, "#e8c25a", x, 0.8, z, r, r * 0.8, r);
    front(k.tube(g, ink, 0.42, 0.2, 0, 0.2, 0.12, 0.2, 24));
    front(k.tube(g, gold, 0.42, 0.2, 0, 0.09, 0.14, 0.09, 16));
    for (const s of [-1, 1]) {
      k.box(g, wood, -0.12, 0.44, s * 0.24, 1.1, 0.06, 0.06).rotation.z = -0.3;
      k.box(g, ink, -0.24, 0.22, s * 0.22, 0.06, 0.44, 0.06);
      k.ball(g, ink, -0.64, 0.6, s * 0.24, 0.055);
    }
  },
  drehorgel(k, g, tint) {
    for (const x of [-0.3, 0.3]) {
      front(k.tube(g, ink, x, 0.25, 0.24, 0.25, 0.08, 0.25, 24));
      front(k.tube(g, gold, x, 0.25, 0.27, 0.12, 0.06, 0.12, 18));
    }
    k.box(g, tint, 0, 0.72, 0, 0.88, 0.58, 0.52, true);
    k.box(g, cream, 0, 0.72, 0.26, 0.66, 0.36, 0.03);
    for (const x of [-0.2, 0, 0.2]) k.ball(g, tint, x, 0.72, 0.28, 0.07, 0.12, 0.03);
    k.box(g, dark, 0, 1.04, 0, 0.96, 0.07, 0.6);
    [0.34, 0.46, 0.56, 0.46, 0.34].forEach((h, i) => {
      k.tube(g, gold, (i - 2) * 0.16, 1.07 + h / 2, 0, 0.06, h, 0.06, 14);
      k.box(g, ink, (i - 2) * 0.16, 1.17, 0.055, 0.06, 0.04, 0.02);
    });
    k.box(g, metal, 0.5, 0.78, 0, 0.12, 0.05, 0.05);
    k.box(g, metal, 0.55, 0.68, 0, 0.04, 0.24, 0.05);
    k.ball(g, "#e0552d", 0.55, 0.56, 0.06, 0.06);
  },
  fass(k, g) {
    k.tube(g, wood, 0, 0.27, 0, 0.35, 0.54, 0.43, 28);
    k.tube(g, wood, 0, 0.81, 0, 0.43, 0.54, 0.35, 28);
    for (const [y, r] of [[0.12, 0.38], [0.42, 0.43], [0.66, 0.43], [0.96, 0.38]]) k.tube(g, "#4b4f5e", 0, y, 0, r, 0.07, r, 28);
    k.tube(g, dark, 0, 1.085, 0, 0.3, 0.02, 0.3, 28);
    front(k.tube(g, gold, 0, 0.27, 0.45, 0.045, 0.2, 0.045));
    k.box(g, gold, 0, 0.36, 0.5, 0.16, 0.04, 0.04);
  },

  // --- Stadtpark -----------------------------------------------------------------------------------
  melone(k, g) {
    k.ball(g, "#1f7a3a", 0, 0.28, -0.06, 0.42, 0.28, 0.29);
    // Helle Streifen: schmale Scheiben, die knapp aus der Schale schauen.
    for (const turn of [-1.1, -0.55, 0, 0.55, 1.1]) k.ball(g, "#8fd05a", 0, 0.28, -0.06, 0.426, 0.29, 0.05).rotation.x = turn;
    k.tube(g, dark, -0.4, 0.36, -0.06, 0.02, 0.12).rotation.z = 0.9;
    // Davor eine Scheibe mit Kernen.
    k.ball(g, "#1f7a3a", 0.17, 0.13, 0.27, 0.23, 0.2, 0.04);
    k.ball(g, "#ff4a55", 0.17, 0.15, 0.285, 0.19, 0.17, 0.045);
    for (const [x, y] of [[0.09, 0.16], [0.17, 0.22], [0.25, 0.16]]) k.ball(g, ink, x, y, 0.325, 0.018, 0.026, 0.01);
  },
  picknickkorb(k, g) {
    k.box(g, "#c98c4c", 0, 0.21, 0, 0.7, 0.42, 0.46, true);
    for (const y of [0.1, 0.22, 0.34]) k.box(g, "#94592b", 0, y, 0, 0.72, 0.035, 0.48);
    // Rot kariertes Tuch schaut unter dem Deckel hervor.
    for (let i = 0; i < 6; i++) k.box(g, i % 2 ? cream : "#e23b3b", -0.275 + i * 0.11, 0.38, 0.235, 0.11, 0.14, 0.03);
    k.box(g, "#c98c4c", 0, 0.46, 0, 0.74, 0.08, 0.5, true);
    cord(k, g, "#94592b", arch(0.44, 0.3, 0.36), 0.032);
  },
  thermoskanne(k, g, tint) {
    k.tube(g, tint, 0, 0.27, 0, 0.17, 0.54, 0.17, 24);
    k.tube(g, metal, 0, 0.05, 0, 0.18, 0.06, 0.18, 24);
    k.tube(g, metal, 0, 0.55, 0, 0.18, 0.05, 0.14, 24);
    k.tube(g, cream, 0, 0.68, 0, 0.13, 0.22, 0.15, 24);
    cord(k, g, ink, smooth([[0.15, 0.46, 0], [0.31, 0.43, 0], [0.31, 0.2, 0], [0.15, 0.16, 0]], 9), 0.03);
  },
  kamera(k, g) {
    k.box(g, "#3b4056", 0, 0.27, 0, 0.72, 0.42, 0.26, true);
    k.box(g, metal, 0, 0.45, 0, 0.74, 0.1, 0.27, true);
    k.box(g, metal, -0.05, 0.53, 0, 0.26, 0.12, 0.2, true);
    front(k.tube(g, ink, 0.02, 0.26, 0.2, 0.18, 0.2, 0.16, 28));
    k.ball(g, "#7fc9f2", 0.02, 0.26, 0.29, 0.11, 0.11, 0.04);
    k.ball(g, "#ffffff", -0.02, 0.31, 0.32, 0.03, 0.03, 0.015);
    k.tube(g, "#e0552d", 0.26, 0.53, 0, 0.055, 0.06);
    k.box(g, "#fff6c9", -0.26, 0.4, 0.14, 0.12, 0.08, 0.03);
  },
  limonade(k, g) {
    k.tube(g, "#ffe169", 0, 0.24, 0, 0.19, 0.46, 0.23, 24);
    k.tube(g, "#e9f6fb", 0, 0.52, 0, 0.23, 0.12, 0.25, 24);
    cord(k, g, "#cfe6ee", smooth([[-0.21, 0.5, 0], [-0.4, 0.46, 0], [-0.38, 0.22, 0], [-0.2, 0.16, 0]], 9), 0.032);
    // Zitronenscheibe am Rand und ein Trinkhalm.
    front(k.tube(g, "#ffc800", 0.2, 0.58, 0.08, 0.14, 0.04, 0.14, 24));
    front(k.tube(g, "#fff6b8", 0.2, 0.58, 0.1, 0.105, 0.03, 0.105, 24));
    k.tube(g, "#ff5f8f", -0.05, 0.66, 0, 0.025, 0.42).rotation.z = 0.25;
  },
  vogelhaus(k, g) {
    k.box(g, "#e2a45c", 0, 0.34, 0.2, 0.5, 0.52, 0.36);
    for (const s of [-1, 1]) k.box(g, "#b8402f", s * 0.18, 0.72, 0.22, 0.54, 0.07, 0.5).rotation.z = -s * 0.75;
    front(k.tube(g, ink, 0, 0.42, 0.385, 0.11, 0.02, 0.11, 24));
    front(k.tube(g, dark, 0, 0.23, 0.44, 0.02, 0.16));
    k.box(g, dark, 0, 0.06, 0.24, 0.6, 0.05, 0.46);
  },
  rettungsring(k, g) {
    cord(k, g, (i) => (i % 6 < 3 ? "#f04a3a" : "#ffffff"), loop(24, 0.46, 0.13, 0.32, 0.32), 0.115);
    cord(k, g, "#c9a36a", loop(16, 0.46, 0.13, 0.45, 0.45), 0.016);
  },
  fussball(k, g) {
    k.ball(g, "#ffffff", 0, 0.42, 0, 0.42);
    const t = (1 + Math.sqrt(5)) / 2;
    for (const a of [-1, 1])
      for (const b of [-t, t])
        for (const p of [[0, a, b], [a, b, 0], [b, 0, a]]) {
          const n = new T.Vector3(p[0], p[1], p[2]).normalize();
          const patch = k.ball(g, ink, n.x * 0.39, 0.42 + n.y * 0.39, n.z * 0.39, 0.125, 0.045, 0.125);
          patch.quaternion.setFromUnitVectors(up, n);
        }
  },
  regenschirm(k, g, tint) {
    k.tube(g, wood, 0, 0.72, 0, 0.03, 1.3);
    cord(k, g, wood, smooth([[0, 0.12, 0], [0.03, 0.03, 0], [0.14, 0.03, 0], [0.18, 0.13, 0]], 8), 0.035);
    k.tube(g, tint, 0, 1.2, 0, 0.6, 0.24, 0.44, 8);
    k.tube(g, tint, 0, 1.42, 0, 0.44, 0.2, 0.05, 8);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 2 * Math.PI;
      k.ball(g, cream, Math.sin(a) * 0.6, 1.07, Math.cos(a) * 0.6, 0.045);
    }
    k.tube(g, wood, 0, 1.57, 0, 0.03, 0.16, 0.01);
  },
  laterne(k, g) {
    k.tube(g, ink, 0, 0.06, 0, 0.24, 0.12, 0.16, 20);
    k.tube(g, ink, 0, 0.6, 0, 0.05, 1);
    k.tube(g, ink, 0, 1.12, 0, 0.1, 0.06, 0.2, 6);
    k.tube(g, "#ffe27a", 0, 1.33, 0, 0.17, 0.36, 0.24, 6);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 2 * Math.PI;
      k.box(g, ink, Math.sin(a) * 0.21, 1.33, Math.cos(a) * 0.21, 0.035, 0.38, 0.035);
    }
    k.tube(g, ink, 0, 1.58, 0, 0.32, 0.16, 0.04, 6);
    k.ball(g, gold, 0, 1.68, 0, 0.045);
  },
  angel(k, g) {
    k.tube(g, "#7f93ad", -0.18, 0.2, 0, 0.2, 0.4, 0.26, 24);
    k.tube(g, "#3f8fc4", -0.18, 0.392, 0, 0.23, 0.02, 0.23, 24);
    cord(k, g, "#c9762e", smooth([[-0.3, 0.05, 0.1], [-0.05, 0.85, 0.08], [0.18, 1.4, 0.06], [0.42, 1.66, 0.04]], 10), 0.03);
    front(k.tube(g, ink, -0.2, 0.52, 0.16, 0.09, 0.08, 0.09, 18));
    k.tube(g, "#f3f6fa", 0.42, 1.24, 0.04, 0.009, 0.84);
    // Der Fang des Tages
    k.ball(g, "#ff8a3c", 0.42, 0.72, 0.04, 0.1, 0.19, 0.06);
    for (const s of [-1, 1]) k.ball(g, "#ff8a3c", 0.42 + s * 0.06, 0.51, 0.04, 0.045, 0.085, 0.025).rotation.z = s * 0.5;
    k.ball(g, ink, 0.45, 0.82, 0.1, 0.02);
  },
  schlauchboot(k, g, tint) {
    k.tube(g, cream, 0, 0.12, 0, 0.6, 0.06, 0.6, 28).scale.z = 0.36;
    cord(k, g, tint, loop(26, 0.2, 0, 0.58, 0, 0.36), 0.15);
    k.box(g, cream, 0.02, 0.3, 0, 0.18, 0.07, 0.62, true);
    const paddle = k.box(g, wood, 0.05, 0.42, 0.12, 1.2, 0.05, 0.05);
    paddle.rotation.set(0, 0.35, 0.12);
    for (const s of [-1, 1]) k.ball(g, gold, s * 0.6, 0.42 + s * 0.07, 0.12 - s * 0.21, 0.15, 0.03, 0.09);
  },
  segelboot(k, g, tint) {
    k.box(g, wood, 0, 0.16, 0, 0.8, 0.2, 0.36, true);
    for (const s of [-1, 1]) k.ball(g, wood, s * 0.4, 0.18, 0, 0.2, 0.1, 0.17);
    k.box(g, cream, 0, 0.27, 0, 0.86, 0.04, 0.38, true);
    k.tube(g, dark, 0, 0.68, 0, 0.025, 0.86);
    // Flach gedrückte Kegel als Segel
    k.tube(g, tint, 0.22, 0.68, 0, 0.27, 0.72, 0.01, 16).scale.z = 0.03;
    k.tube(g, cream, -0.19, 0.6, 0, 0.2, 0.54, 0.01, 16).scale.z = 0.03;
    k.box(g, tint, 0.09, 1.06, 0, 0.18, 0.09, 0.02);
  },
} satisfies Partial<Record<EyesProp, Build>> as Partial<Record<EyesProp, Build>>;
