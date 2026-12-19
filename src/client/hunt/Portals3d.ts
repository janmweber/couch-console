// Lampionjagd: Torbögen an den Zonenübergängen und Lampionketten über den Wegen (Spec 3.3). Pfosten stecken in den
// Wänden, alles andere bleibt über 2,9 m: über den Köpfen und über der Kamera.
import * as T from "three";
import { depth, width, zoneOf, zones, type HuntGrid, type Solid, type Zone } from "../../shared/hunt.ts";
import type { Tall } from "./cameras.ts";
import { surface, type V3 } from "./geometry.ts";
import { garland, paperLantern } from "./Lanterns.ts";
import type { Look } from "./looks.ts";
import type { Kit } from "./models.ts";
import { postsOf, type Portal } from "./portals.ts";
import { signCell, signOrder, signTexture } from "./textures.ts";
import { proud } from "./Walls.ts";

export const postWidth = 0.28;
const tie = 3.0, // Unterkante des Querriegels
  high = 3.72; // Ansatz des Dachbalkens
const cream = "#fff2d6";

// Riegel, Schilder und Dachbalken als Reihe von Zylindern, dazu die Pfosten: was die Fang-Zeitlupe meiden soll.
export const tallOf = (p: Portal): Tall[] => {
  const n = Math.ceil(p.span * 2) + 2;
  const beam = Array.from({ length: n + 1 }, (_, i) => (i / n - 0.5) * (p.span + 1));
  return [
    ...beam.map((s) => ({ x: p.x + p.dz * s, z: p.z + p.dx * s, r: 0.2, from: tie, to: high + 0.3 })),
    ...postsOf(p, postWidth, proud).map((post) => ({ ...post, r: postWidth / 2, from: 0, to: high })),
  ];
};

export function buildPortals(k: Kit, look: Look, portals: Portal[]) {
  const lit = new T.Group(),
    glow = new T.Group();
  const signs = surface();
  const white = new T.Color("#ffffff");
  const { light, mid, dark } = look.wood;
  for (const p of portals) {
    for (const post of postsOf(p, postWidth, proud)) {
      const { x, z } = post;
      k.box(lit, look.stone, x, 0.27, z, postWidth + 0.02, 0.54, postWidth + 0.02);
      k.box(lit, mid, x, (0.5 + high) / 2, z, postWidth - 0.02, high - 0.5, postWidth - 0.02, true);
      for (const y of [0.62, 2.75]) k.box(lit, dark, x, y, z, postWidth, 0.09, postWidth);
    }
    // Lokales Gerüst: x entlang des Balkens, z in Laufrichtung.
    const g = new T.Group();
    g.position.set(p.x, 0, p.z);
    g.rotation.y = p.dx ? -Math.PI / 2 : 0;
    lit.add(g);
    const shine = new T.Group();
    shine.position.copy(g.position);
    shine.rotation.copy(g.rotation);
    glow.add(shine);
    const w = p.span / 2;
    k.box(g, mid, 0, tie + 0.06, 0, p.span + 0.9, 0.12, 0.14, true);
    for (const s of [-1, 1]) k.box(g, dark, s * (w + 0.47), tie + 0.06, 0, 0.06, 0.16, 0.18, true);
    // Geschwungener Dachbalken mit dunkler Deckschindel, an den Enden leicht hochgezogen.
    const reach = w + 0.52,
      parts = 8;
    const lift = (x: number) => 0.2 * (x / reach) ** 2 + 0.06 * (x / reach) ** 6;
    for (let i = 0; i < parts; i++) {
      const x0 = -reach + (2 * reach * i) / parts,
        x1 = x0 + (2 * reach) / parts;
      const a = Math.atan2(lift(x1) - lift(x0), x1 - x0),
        x = (x0 + x1) / 2,
        y = high + (lift(x0) + lift(x1)) / 2,
        l = Math.hypot(x1 - x0, lift(x1) - lift(x0)) + 0.02;
      k.box(g, light, x, y + 0.05, 0, l, 0.14, 0.26).rotation.z = a;
      k.box(g, dark, x, y + 0.155, 0, l, 0.08, 0.38).rotation.z = a;
      k.box(g, mid, x, y + 0.21, 0, l, 0.05, 0.22).rotation.z = a;
    }
    // Schräge Streben nehmen dem Rahmen die rechten Winkel.
    for (const s of [-1, 1]) k.box(g, light, s * (w - 0.1), tie + 0.24, 0, 0.5, 0.07, 0.08).rotation.z = s * 0.75;

    // Namensschilder zwischen Riegel und Dachbalken, je Seite eines oder zwei.
    const boards = (dir: 1 | -1, list: { at: number; zone: Zone }[]) => {
      const merged = list.every((b) => b.zone === list[0].zone) ? [{ at: 0, zone: list[0].zone }] : list;
      const size = Math.min(2, merged.length > 1 ? (p.span + 0.7) / 2 - 0.06 : p.span + 0.3);
      const tall = (size * signCell.height) / signCell.width;
      for (const b of merged) {
        const at = merged.length > 1 ? Math.sign(b.at) * (p.span > 2 ? p.span / 4 : size / 2 + 0.03) : 0;
        const y = (tie + 0.12 + high) / 2 + 0.01;
        // Welt: entlang des Balkens (dz, dx), Blick gegen die Laufrichtung.
        const out = 0.1;
        const corner = (s: number, v: number): V3 => {
          // rechts aus Sicht des Läufers
          const r = s * dir * (size / 2);
          return [p.x - p.dx * dir * out + p.dz * (at - r), y + v * (tall / 2), p.z - p.dz * dir * out + p.dx * (at + r)];
        };
        const i = signOrder.indexOf(b.zone);
        const v1 = 1 - (i * signCell.height) / 1024,
          v0 = 1 - ((i + 1) * signCell.height) / 1024;
        signs.add([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], [-p.dx * dir, 0, -p.dz * dir], white, [[0, v0], [1, v0], [1, v1], [0, v1]]);
        // Holzkern hinter dem Schild.
        k.box(lit, dark, p.x + p.dz * at, y, p.z + p.dx * at, p.dx ? 0.17 : size - 0.02, tall - 0.02, p.dx ? size - 0.02 : 0.17);
        for (const s of [-1, 1])
          for (const [from, to] of [[y + tall / 2, high + 0.02]])
            k.box(lit, dark, p.x + p.dz * (at + s * size * 0.36), (from + to) / 2, p.z + p.dx * (at + s * size * 0.36), 0.04, to - from, 0.04);
      }
    };
    boards(1, p.signs.map((s) => ({ at: s.at, zone: s.ahead })));
    boards(-1, p.signs.map((s) => ({ at: s.at, zone: s.back })));

    // Lampions: zwei große an den Balkenenden, eine kurze Girlande unter dem Dach.
    const near = new Set(p.signs.flatMap((s) => [s.ahead, s.back]));
    const colors = [...near].map((z) => (z === "mitte" ? cream : zones[z].color));
    for (const s of [-1, 1]) {
      const x = s * (w + 0.5);
      k.box(g, dark, x, 3.6, 0, 0.02, 0.3, 0.02);
      paperLantern(k, g, shine, look, x, 3.36, 0, 0.17, 0.32, s < 0 ? colors[0] : colors[colors.length - 1]);
    }
    for (const s of [-1, 1]) {
      const z = s * 0.2;
      garland(k, g, shine, look, new T.Vector3(-w - 0.2, high + 0.1, z), new T.Vector3(w + 0.2, high + 0.1, z), 0.1, Math.round(p.span * 3) + 1, 0.065, (i) =>
        i % 2 ? cream : colors[(i / 2) % colors.length | 0]);
    }
  }
  const board = signs.build(new T.MeshBasicMaterial({ map: signTexture(), toneMapped: false }));
  return { lit, glow, board };
}

// Lampionketten über 3 m Höhe, quer über Wege mit 3 bis 8 freien Kacheln.
export function buildGarlands(k: Kit, g: HuntGrid, look: Look, solid: Solid, portals: Portal[]) {
  const lit = new T.Group(),
    glow = new T.Group();
  for (let row = 2; row < depth - 2; row += 3) {
    let from = -1;
    for (let col = 0; col < width; col++) {
      if (!solid(col, row)) continue;
      const gap = col - from - 1;
      const z = row + 0.5;
      // Auf den Sockeln der Wahrzeichen stehen die Masten an der Ecke, sonst vor dem Bauwerk.
      const rocky = (c: number) => [...g.def.landmarks, ...(g.def.extras ?? [])].some((l) => (c === l.col || c === l.col + 1) && row === l.row + 1);
      const a = new T.Vector3(from + (rocky(from) ? 0.9 : 0.75), 3.6, rocky(from) ? row + 0.9 : z),
        b = new T.Vector3(col + (rocky(col) ? 0.1 : 0.25), 3.6, rocky(col) ? row + 0.9 : z);
      // Nicht durch einen Torbogen spannen.
      const crossed = portals.some((p) => Math.abs(p.z - z) < (p.dx ? p.span / 2 : 0) + 0.8 && Math.abs(p.x - (a.x + b.x) / 2) < (b.x - a.x) / 2 + (p.dx ? 0 : p.span / 2));
      if (from >= 0 && gap >= 3 && gap <= 8 && !crossed) {
        const zone = zoneOf((from + col + 1) / 2, row);
        const color = zone === "mitte" ? ["#ff8d7d", cream, "#7fc0ff", "#fff48a", cream, "#7fe08c"] : [zones[zone].color, cream];
        for (const end of [a, b]) {
          k.tube(lit, look.wood.mid, end.x, 3.05, end.z, 0.055, 1.2, 0.045, 8);
          k.ball(lit, look.wood.dark, end.x, 3.68, end.z, 0.075);
        }
        garland(
          k, lit, glow, look, a, b, 0.36, Math.round((b.x - a.x) / 0.62), 0.125,
          (i) => color[i % color.length],
        );
      }
      from = col;
    }
  }
  return { lit, glow };
}
