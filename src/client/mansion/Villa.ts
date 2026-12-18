// Spukvilla: statische Welt (Böden, geschnittene Wände, Säulen, Möbel, Fenster). Prozedural, gebatcht.
import * as T from "three";
import { depth, roomOf, tile, width, type MansionGrid } from "../../shared/mansion.ts";
import type { Kit } from "../hunt/models.ts";
import { carpet, marble, parquet, windowPane } from "./textures.ts";

export const theme = {
  clear: "#07060f",
  fog: "#0b0820",
  fogDensity: 0.028,
  hemiSky: "#3a2f6b",
  hemiGround: "#07060f",
  hemiIntensity: 0.22,
  moon: "#8f9cff",
  moonIntensity: 0.25,
  wall: "#3a2a3c",
  wallTop: "#c9a27a",
  north: "#2c2236",
  south: "#4a3a48",
  pillar: "#d8d2e0",
};

// Wandhöhen (Spec 3.1): Nordwand 2,4 m mit Fenstern, innen 1,0 m mit heller Holzkante, Südrand 0,3 m.
export function wallHeight(row: number) {
  return row === 0 ? 2.4 : row === depth - 1 ? 0.3 : 1.0;
}
// Fenster in der Nordwand, spiegelsymmetrisch.
export const windows = [2.5, 4.5, 10, 14, 19.5, 21.5].map((x) => ({ x, z: 1 }));

function plane(w: number, d: number, material: T.Material, x: number, y: number, z: number) {
  const mesh = new T.Mesh(new T.PlaneGeometry(w, d), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  return mesh;
}

// Zusammenhängende Möbelkacheln einer Zeile als ein Möbelstück. Alles bleibt innerhalb der t-Kacheln,
// damit Optik und Kollision übereinstimmen.
function furniturePieces(g: MansionGrid) {
  const pieces: { c0: number; c1: number; row: number; room: string }[] = [];
  for (let row = 0; row < depth; row++)
    for (let col = 0; col < width; col++) {
      if (tile(g, col, row) !== "t" || tile(g, col - 1, row) === "t") continue;
      let c1 = col;
      while (tile(g, c1 + 1, row) === "t") c1++;
      pieces.push({ c0: col, c1, row, room: roomOf(g, col, row)?.name ?? "" });
    }
  return pieces;
}

function table(k: Kit, root: T.Group, x: number, z: number, len: number) {
  k.box(root, "#4a2a1c", x, 0.74, z, len - 0.1, 0.08, 0.86);
  k.box(root, "#d9d0c2", x, 0.785, z, len - 0.3, 0.01, 0.5); // Tischläufer
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(root, "#331b12", x + sx * (len / 2 - 0.2), 0.36, z + sz * 0.32, 0.08, 0.72, 0.08);
  for (let i = 0; i < 3; i++) {
    const cx = x - len / 3 + (i * len) / 3;
    k.tube(root, "#c99a3d", cx, 0.92, z, 0.035, 0.26, 0.02, 8);
    k.tube(root, "#efe6d4", cx, 1.1, z, 0.025, 0.12, 0.025, 8); // Kerze (aus)
  }
}
function sofa(k: Kit, root: T.Group, x: number, z: number, len: number, color: string, back: number) {
  k.box(root, color, x, 0.25, z, len - 0.15, 0.3, 0.8, true);
  k.box(root, color, x, 0.55, z + back * 0.32, len - 0.15, 0.55, 0.18, true);
  for (const s of [-1, 1]) k.box(root, color, x + s * (len / 2 - 0.15), 0.42, z, 0.2, 0.38, 0.8, true);
  k.box(root, "#e3c58f", x - len / 4, 0.45, z, 0.32, 0.18, 0.3, true);
  k.box(root, "#e3c58f", x + len / 4, 0.45, z, 0.32, 0.18, 0.3, true);
}
function piano(k: Kit, root: T.Group, x: number, z: number) {
  k.box(root, "#0d0b12", x, 0.72, z, 1.75, 0.3, 0.95, true);
  k.box(root, "#15121c", x + 0.2, 1.02, z - 0.1, 1.2, 0.04, 0.8).rotation.z = 0.35; // Deckel offen
  k.box(root, "#f2efe6", x - 0.2, 0.76, z + 0.5, 1.2, 0.04, 0.16); // Tasten
  for (const [dx, dz] of [
    [-0.7, -0.35],
    [0.7, -0.35],
    [0, 0.35],
  ])
    k.tube(root, "#0d0b12", x + dx, 0.3, z + dz, 0.06, 0.6, 0.06, 8);
}
function plants(k: Kit, root: T.Group, x: number, z: number, len: number) {
  k.box(root, "#5b4a3a", x, 0.3, z, len - 0.15, 0.6, 0.7);
  for (let i = 0; i < len; i++) {
    const cx = x - len / 2 + 0.5 + i;
    k.tube(root, "#9a5a3a", cx, 0.72, z, 0.2, 0.25, 0.26, 10);
    k.ball(root, i % 2 ? "#2f6a44" : "#3c7d4a", cx, 1.0, z, 0.34, 0.3, 0.34);
    k.ball(root, "#295c3b", cx + 0.15, 1.18, z - 0.05, 0.2);
  }
}
function armchairs(k: Kit, root: T.Group, x: number, z: number) {
  for (const s of [-1, 1]) {
    const cx = x + s * 0.55;
    k.box(root, "#5a1f2c", cx, 0.28, z, 0.7, 0.32, 0.7, true);
    k.box(root, "#5a1f2c", cx, 0.68, z - 0.3, 0.7, 0.6, 0.14, true);
    for (const t of [-1, 1]) k.box(root, "#4a1824", cx + t * 0.32, 0.48, z, 0.12, 0.26, 0.66, true);
  }
  k.tube(root, "#4a2a1c", x, 0.5, z + 0.3, 0.22, 0.04, 0.22, 16);
  k.tube(root, "#331b12", x, 0.25, z + 0.3, 0.04, 0.5, 0.04, 8);
}

export function buildVilla(k: Kit, g: MansionGrid) {
  const root = new T.Group();
  const textures: T.Texture[] = [];
  const own: { dispose(): void }[] = [];
  const keep = <M extends { dispose(): void }>(m: M) => (own.push(m), m);

  // Böden: Parkett als Basis, Marmor-Räume und Teppiche als eigene Ebenen.
  const wood = parquet();
  wood.repeat.set(width / 2, depth / 2);
  const stone = marble();
  textures.push(wood, stone);
  const woodMat = keep(new T.MeshLambertMaterial({ map: wood }));
  const base = plane(width, depth, woodMat, width / 2, 0, depth / 2);
  keep(base.geometry);
  root.add(base);
  for (const room of g.def.rooms) {
    const w = room.c1 - room.c0 + 1,
      d = room.r1 - room.r0 + 1;
    const cx = room.c0 + w / 2,
      cz = room.r0 + d / 2;
    if (room.floor === "marmor") {
      const t = stone.clone();
      t.repeat.set(w / 2, d / 2);
      t.needsUpdate = true;
      textures.push(t);
      const m = plane(w, d, keep(new T.MeshLambertMaterial({ map: t })), cx, 0.002, cz);
      keep(m.geometry);
      root.add(m);
    }
    if (room.carpet) {
      const t = carpet(room.carpet);
      textures.push(t);
      const m = plane(Math.max(1, w - 2.4), Math.max(1, d - 2.2), keep(new T.MeshLambertMaterial({ map: t })), cx, 0.005, cz);
      keep(m.geometry);
      root.add(m);
    }
  }

  // Wände, Säulen, Möbel: alles Kit-Teile, am Ende ein Draw-Call.
  const solid = new T.Group();
  for (let row = 0; row < depth; row++)
    for (let col = 0; col < width; col++) {
      const t = tile(g, col, row);
      const x = col + 0.5,
        z = row + 0.5;
      if (t === "#") {
        const h = wallHeight(row);
        const color = row === 0 ? theme.north : row === depth - 1 ? theme.south : theme.wall;
        k.box(solid, color, x, h / 2, z, 1, h, 1);
        if (row !== 0) k.box(solid, theme.wallTop, x, h + 0.025, z, 1.02, 0.05, 1.02);
        else k.box(solid, "#5b4766", x, 0.4, z + 0.52, 1, 0.8, 0.04); // Wandvertäfelung
      } else if (t === "o") {
        k.box(solid, "#9d97a8", x, 0.08, z, 0.8, 0.16, 0.8);
        k.tube(solid, theme.pillar, x, 0.9, z, 0.3, 1.5, 0.26, 16);
        k.box(solid, "#bdb6c8", x, 1.72, z, 0.74, 0.16, 0.74);
      }
    }
  for (const p of furniturePieces(g)) {
    const len = p.c1 - p.c0 + 1;
    const x = p.c0 + len / 2,
      z = p.row + 0.5;
    const back = p.row < depth / 2 ? -1 : 1; // Lehne zur Außenwand
    if (p.room === "Speisesaal") table(k, solid, x, z, len);
    else if (p.room === "Musikzimmer") piano(k, solid, x, z);
    else if (p.room === "Wintergarten") plants(k, solid, x, z, len);
    else if (p.room === "Kaminzimmer") armchairs(k, solid, x, z);
    else sofa(k, solid, x, z, len, p.room === "Salon" ? "#2e3f6e" : "#6a2a36", back);
  }
  root.add(k.batch(solid));

  // Nordfenster: Mondlicht, beim Blitz weiß.
  const pane = windowPane();
  textures.push(pane);
  const glass = keep(new T.MeshBasicMaterial({ map: pane, color: "#7c86c8" }));
  const winGeo = keep(new T.PlaneGeometry(1.0, 1.25));
  for (const w of windows) {
    const m = new T.Mesh(winGeo, glass);
    m.position.set(w.x, 1.45, w.z + 0.012);
    root.add(m);
  }
  return {
    root,
    glass,
    dispose() {
      for (const t of textures) t.dispose();
      for (const o of own) o.dispose();
    },
  };
}
