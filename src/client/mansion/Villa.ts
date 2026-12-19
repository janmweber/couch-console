// Spukvilla: statische Welt (Böden, geschnittene Wände, Säulen, Möbel, Fenster). Prozedural, gebatcht.
import * as T from "three";
import { depth, roomOf, tile, width, type MansionGrid, type MansionMap } from "../../shared/mansion.ts";
import type { Kit } from "../hunt/models.ts";
import { boards, carpet, marble, medallion, mirrorGlass, parquet, windowPane } from "./textures.ts";

// Themen je Karte (Spec 3.1 `themes[map]`): Farben, Licht und Fenster. Beide behalten das angehobene Grundlicht (0,3).
export type Theme = {
  clear: string;
  fog: string;
  fogDensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  moon: string;
  moonIntensity: number;
  wall: string;
  wallTop: string;
  north: string;
  south: string;
  pillar: string;
  glass: string; // Tönung der Fensterscheiben
  pane: [string, string]; // Verlauf der Scheibe
  flash: string; // Nebelfarbe im Blitz
  pool: string; // Mondlicht-Pfütze
  windows: { x: number; z: number }[];
};
export const themes: Record<MansionMap, Theme> = {
  villa: {
    clear: "#07060f",
    fog: "#0b0820",
    fogDensity: 0.028,
    hemiSky: "#3a2f6b",
    hemiGround: "#0e0c1c",
    hemiIntensity: 0.3,
    moon: "#8f9cff",
    moonIntensity: 0.32,
    wall: "#3a2a3c",
    wallTop: "#c9a27a",
    north: "#2c2236",
    south: "#4a3a48",
    pillar: "#d8d2e0",
    glass: "#7c86c8",
    pane: ["#c9d2ff", "#5c6bc8"],
    flash: "#5c6aa8",
    pool: "#3d4f9a",
    // Fenster in der Nordwand, spiegelsymmetrisch.
    windows: [2.5, 4.5, 10, 14, 19.5, 21.5].map((x) => ({ x, z: 1 })),
  },
  // Spiegel-Bibliothek: kaltes Smaragd-Türkis statt Violett, Messing statt Holzkante – aus 3 m sofort zu unterscheiden.
  bibliothek: {
    clear: "#050f10",
    fog: "#07191b",
    fogDensity: 0.028,
    hemiSky: "#2f6a70",
    hemiGround: "#0a1c1c",
    hemiIntensity: 0.3,
    moon: "#9fe6da",
    moonIntensity: 0.32,
    wall: "#3d6360",
    wallTop: "#d6b36a",
    north: "#2e4a48",
    south: "#4d6a64",
    pillar: "#e4e8dc",
    glass: "#74c8be",
    pane: ["#c6f2e8", "#3f8d8c"],
    flash: "#58a89c",
    pool: "#2f8a84",
    windows: [2, 5, 9, 14, 18, 21].map((x) => ({ x, z: 1 })),
  },
};
export const themeOf = (map: MansionMap) => themes[map];
export const windowsOf = (map: MansionMap) => themes[map].windows;

// Wandhöhen (Spec 3.1): Nordwand 2,4 m mit Fenstern, innen 1,0 m mit heller Holzkante, Südrand 0,3 m.
export function wallHeight(row: number) {
  return row === 0 ? 2.4 : row === depth - 1 ? 0.3 : 1.0;
}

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

const spines = ["#7a2a2a", "#2c5a4a", "#c9a24a", "#3a4a7a", "#6a3a5a", "#8a5a2a", "#d8d0b8", "#2a3c58"];
// Buchrücken auf der Südseite einer Regalkachel: zwei Bretter, je acht Bücher unterschiedlicher Höhe.
function shelf(k: Kit, root: T.Group, col: number, row: number) {
  const z = row + 1.0 + 0.02;
  k.box(root, "#241a14", col + 0.5, 0.52, z - 0.005, 1, 0.04, 0.05); // Brett
  for (let level = 0; level < 2; level++) {
    let x = col + 0.06;
    for (let i = 0; x < col + 0.94; i++) {
      const w = 0.07 + ((col * 7 + row * 3 + i * 5 + level) % 3) * 0.02;
      const h = 0.26 + ((col + row * 5 + i * 3 + level * 2) % 4) * 0.05;
      const y0 = level ? 0.56 : 0.08;
      k.box(root, spines[(col * 3 + row * 5 + i * 7 + level * 2) % spines.length], x + w / 2, y0 + h / 2, z, w * 0.92, h, 0.05);
      x += w;
    }
  }
}
function bust(k: Kit, root: T.Group, x: number, z: number) {
  k.box(root, "#8d958f", x, 0.07, z, 0.74, 0.14, 0.74);
  k.box(root, "#e4e8dc", x, 0.62, z, 0.5, 0.96, 0.5);
  k.box(root, "#d6b36a", x, 1.12, z, 0.6, 0.06, 0.6);
  k.box(root, "#efe9da", x, 1.3, z, 0.34, 0.26, 0.2); // Schultern
  k.ball(root, "#f4efe2", x, 1.6, z, 0.18, 0.22, 0.18);
}

export function buildVilla(k: Kit, g: MansionGrid) {
  const library = g.def.theme === "bibliothek";
  const th = themeOf(g.def.theme);
  const root = new T.Group();
  const mirrors: { col: number; row: number; mat: T.MeshBasicMaterial; glow: T.Mesh; vertical: boolean }[] = [];
  const textures: T.Texture[] = [];
  const own: { dispose(): void }[] = [];
  const keep = <M extends { dispose(): void }>(m: M) => (own.push(m), m);

  // Böden: Parkett als Basis, Marmor-Räume und Teppiche als eigene Ebenen.
  const wood = library ? boards() : parquet();
  wood.repeat.set(width / 2, depth / 2);
  const stone = library ? marble("#e4e8dc", "#1f3a3c") : marble();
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
        const color = row === 0 ? th.north : row === depth - 1 ? th.south : th.wall;
        k.box(solid, color, x, h / 2, z, 1, h, 1);
        if (row !== 0) k.box(solid, th.wallTop, x, h + 0.025, z, 1.02, 0.05, 1.02);
        else k.box(solid, library ? "#1d5a58" : "#5b4766", x, 0.4, z + 0.52, 1, 0.8, 0.04); // Wandvertäfelung
        // Bibliothek: Innenwände sind Bücherregale; die Rücken zeigen zur Kamera.
        if (library && row > 0 && row < depth - 1 && tile(g, col, row + 1) !== "#") shelf(k, solid, col, row);
      } else if (t === "o") {
        if (library) bust(k, solid, x, z);
        else {
          k.box(solid, "#9d97a8", x, 0.08, z, 0.8, 0.16, 0.8);
          k.tube(solid, th.pillar, x, 0.9, z, 0.3, 1.5, 0.26, 16);
          k.box(solid, "#bdb6c8", x, 1.72, z, 0.74, 0.16, 0.74);
        }
      } else if (t === ":") {
        // Spiegel: dünne Goldrahmen-Wand quer zur Gleitrichtung (1,6 m, damit nichts dahinter verdeckt wird).
        const open = (c: number) => ".HGBt".includes(tile(g, c, row));
        const vertical = open(col - 1) && open(col + 1);
        const [w, d] = vertical ? [0.2, 0.98] : [0.98, 0.2];
        k.box(solid, "#c9a24a", x, 0.06, z, w + 0.06, 0.12, d + 0.06);
        k.box(solid, "#3a2a1c", x, 0.82, z, w, 1.4, d);
        for (const sgn of [-1, 1]) {
          if (vertical) k.box(solid, "#d6b36a", x, 1.57, z + sgn * 0.49, 0.26, 0.1, 0.06);
          else k.box(solid, "#d6b36a", x + sgn * 0.49, 1.57, z, 0.06, 0.1, 0.26);
        }
        k.box(solid, "#d6b36a", x, 1.62, z, vertical ? 0.26 : 1.04, 0.06, vertical ? 1.04 : 0.26);
        mirrors.push({ col, row, vertical, mat: undefined as never, glow: undefined as never });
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

  // Rotunde: Kompassrose als Bodenmedaillon.
  if (library) {
    const room = g.def.rooms.find((r) => r.name === "Rotunde");
    if (room) {
      const tex = medallion();
      textures.push(tex);
      const m = plane(5.6, 5.6, keep(new T.MeshLambertMaterial({ map: tex, transparent: true })), (room.c0 + room.c1 + 1) / 2, 0.007, (room.r0 + room.r1 + 1) / 2);
      keep(m.geometry);
      root.add(m);
    }
  }
  // Spiegelglas: eigenes Material je Spiegel (Shimmer), dazu ein Glühen als Welle.
  if (mirrors.length) {
    const glassTex = mirrorGlass();
    textures.push(glassTex);
    const paneGeo = keep(new T.PlaneGeometry(0.86, 1.1));
    const glowGeo = keep(new T.PlaneGeometry(1.8, 1.8));
    const glowMat = keep(new T.MeshBasicMaterial({ color: "#fff3c4", transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
    for (const mi of mirrors) {
      mi.mat = keep(new T.MeshBasicMaterial({ map: glassTex, color: "#9ab8c4", side: T.DoubleSide }));
      const m = new T.Mesh(paneGeo, mi.mat);
      m.position.set(mi.col + 0.5, 0.82, mi.row + 0.5);
      if (mi.vertical) m.rotation.y = Math.PI / 2;
      root.add(m);
      mi.glow = new T.Mesh(glowGeo, glowMat.clone());
      keep(mi.glow.material as T.Material);
      mi.glow.position.set(mi.col + 0.5, 0.82, mi.row + 0.5);
      mi.glow.visible = false;
      mi.glow.renderOrder = 2;
      root.add(mi.glow);
    }
  }

  // Nordfenster: Mondlicht, beim Blitz weiß.
  const pane = windowPane(...th.pane);
  textures.push(pane);
  const glass = keep(new T.MeshBasicMaterial({ map: pane, color: th.glass }));
  const winGeo = keep(new T.PlaneGeometry(1.0, 1.25));
  for (const w of th.windows) {
    const m = new T.Mesh(winGeo, glass);
    m.position.set(w.x, 1.45, w.z + 0.012);
    root.add(m);
  }
  return {
    root,
    glass,
    mirrors,
    // Spiegel-Shimmer (0..1): Glas hellt auf, ein goldener Schein weitet sich (Welle).
    shimmer(col: number, row: number, k: number) {
      const mi = mirrors.find((m) => m.col === col && m.row === row);
      if (!mi) return;
      mi.mat.color.set("#9ab8c4").lerp(new T.Color("#ffffff"), k);
      mi.glow.visible = k > 0.01;
      (mi.glow.material as T.MeshBasicMaterial).opacity = 0.7 * k;
      mi.glow.scale.setScalar(0.7 + (1 - k) * 0.9);
    },
    dispose() {
      for (const t of textures) t.dispose();
      for (const o of own) o.dispose();
    },
  };
}
