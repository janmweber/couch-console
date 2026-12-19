// Lampionjagd: statische Welt (Spec 3.3). Wände entstehen kachelgenau aus dem Grundriss, damit Optik, Kollision und
// Sichtlinie übereinstimmen. Alles ist gebündelt: rund 25 Draw-Calls für die ganze Arena.
import * as T from "three";
import { depth, solidFor, tile, width, zoneOf, zones, type HuntGrid, type Zone } from "../../shared/hunt.ts";
import type { Kit } from "./models.ts";
import { landmark } from "./Landmarks.ts";
import { floorTexture, leafTexture, noise, plazaTexture, signOrder, signTexture } from "./textures.ts";

export const wallHeight = 2.6;
const sky = { top: "#4d3f78", mid: "#e79a86", low: "#f6c79a" };
export const fogColor = "#d8997f";
const zoneKeys = Object.keys(zones) as Zone[];

// Sammelt Vierecke mit Farbe und UV zu einer Geometrie.
function quads() {
  const pos: number[] = [],
    norm: number[] = [],
    col: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  return {
    // a → b → c → d gegen den Uhrzeigersinn, von vorn gesehen.
    add(p: number[][], n: number[], c: T.Color, t: number[][] = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const i = pos.length / 3;
      p.forEach((v, j) => {
        pos.push(v[0], v[1], v[2]);
        norm.push(n[0], n[1], n[2]);
        col.push(c.r, c.g, c.b);
        uv.push(t[j][0], t[j][1]);
      });
      index.push(i, i + 1, i + 2, i, i + 2, i + 3);
    },
    build(material: T.Material) {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
      g.setAttribute("normal", new T.Float32BufferAttribute(norm, 3));
      g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
      g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      g.setIndex(index);
      return new T.Mesh(g, material);
    },
  };
}

const sides = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

export function buildArena(k: Kit, g: HuntGrid) {
  const root = new T.Group();
  const solid = solidFor(g, true);
  const random = noise(21);

  // --- Böden: je Zone eine Fläche mit eigenem Muster ---
  for (const zone of zoneKeys) {
    const q = quads();
    const white = new T.Color("#ffffff");
    for (let row = 0; row < depth; row++)
      for (let col = 0; col < width; col++) {
        if (solid(col, row) || zoneOf(col, row) !== zone) continue;
        const t = (x: number, z: number) => (zone === "mitte" ? [(x - 11) / 10, 1 - (z - 7) / 8] : [x / 4, -z / 4]);
        q.add(
          [[col, 0, row + 1], [col + 1, 0, row + 1], [col + 1, 0, row], [col, 0, row]],
          [0, 1, 0],
          white,
          [t(col, row + 1), t(col + 1, row + 1), t(col + 1, row), t(col, row)],
        );
      }
    const map = zone === "mitte" ? plazaTexture() : floorTexture(zone);
    root.add(q.build(new T.MeshLambertMaterial({ map })));
  }

  // --- Wände: Heckenfläche, Deckel und Farbband in der Farbe der Zone, die vor der Fläche liegt ---
  const faces = quads(),
    bands = quads();
  const deco = Object.fromEntries(zoneKeys.map((z) => [z, new T.Group()])) as Record<Zone, T.Group>;
  const hedge = new T.Color("#3f7042"),
    stone = new T.Color("#b7a58e"),
    shade = new T.Color();
  for (let row = 0; row < depth; row++)
    for (let col = 0; col < width; col++) {
      if (!solid(col, row)) continue;
      const rock = tile(g, col, row) === "o";
      shade.copy(rock ? stone : hedge).multiplyScalar(0.9 + random() * 0.2);
      faces.add(
        [[col, wallHeight, row + 1], [col + 1, wallHeight, row + 1], [col + 1, wallHeight, row], [col, wallHeight, row]],
        [0, 1, 0],
        shade,
      );
      let front: Zone | undefined;
      for (const [dc, dr] of sides) {
        if (solid(col + dc, row + dr)) continue;
        const zone = zoneOf(col + dc, row + dr);
        front = zone;
        // Fläche zwischen den Ecken a (links, von vorn gesehen) und b.
        const cx = col + 0.5 + dc * 0.5,
          cz = row + 0.5 + dr * 0.5;
        const ax = cx - dr * 0.5,
          az = cz + dc * 0.5,
          bx = cx + dr * 0.5,
          bz = cz - dc * 0.5;
        const wall = (out: ReturnType<typeof quads>, y0: number, y1: number, lift: number, c: T.Color, v = 1) =>
          out.add(
            [
              [ax + dc * lift, y0, az + dr * lift],
              [bx + dc * lift, y0, bz + dr * lift],
              [bx + dc * lift, y1, bz + dr * lift],
              [ax + dc * lift, y1, az + dr * lift],
            ],
            [dc, 0, dr],
            c,
            [[0, 0], [1, 0], [1, v], [0, v]],
          );
        wall(faces, 0, wallHeight, 0, shade, wallHeight);
        wall(bands, 1.3, 1.7, 0.012, new T.Color(zones[zone].color));
        if (rock) continue;
        // Blüten in Zonenfarbe und ein dunkler Sockel: höchstens 8 cm vor der Wand.
        for (let i = 0; i < 2; i++) {
          const s = random() - 0.5,
            y = random() < 0.5 ? 0.25 + random() * 0.8 : 1.9 + random() * 0.6;
          k.ball(deco[zone], i ? "#ffffff" : zones[zone].color, cx - dr * s, y, cz + dc * s, 0.05 + random() * 0.03);
        }
      }
      // Runde Heckenkronen auf jeder zweiten Kachel.
      if (!rock && front && (col + row) % 2 === 0)
        k.ball(deco[front], random() < 0.5 ? "#4c8350" : "#37653c", col + 0.5, wallHeight, row + 0.5, 0.62, 0.24, 0.62);
    }
  root.add(faces.build(new T.MeshLambertMaterial({ map: leafTexture(), vertexColors: true })));
  root.add(bands.build(new T.MeshLambertMaterial({ vertexColors: true, emissive: "#ffffff", emissiveIntensity: 0.05 })));

  // --- Wahrzeichen ---
  const shine = new T.Group();
  for (const l of g.def.landmarks) {
    const zone = zoneOf(l.col, l.row);
    const m = landmark(k, l.key, l.col + 1, l.row + 1);
    deco[zone].add(m.lit);
    shine.add(m.glow);
  }

  // --- Lampionketten über 3 m Höhe, quer über Wege mit 3 bis 8 freien Kacheln ---
  for (let row = 2; row < depth - 2; row += 3) {
    let from = -1;
    for (let col = 0; col < width; col++) {
      if (!solid(col, row)) continue;
      const gap = col - from - 1;
      if (from >= 0 && gap >= 3 && gap <= 8) {
        const zone = zoneOf((from + col + 1) / 2, row);
        const x0 = from + 0.8,
          x1 = col + 0.2,
          n = Math.round((x1 - x0) / 0.75);
        for (const x of [x0, x1]) k.tube(deco[zone], "#4a3228", x, 3.1, row + 0.5, 0.04, 1.1, 0.04, 6);
        for (let i = 1; i < n; i++) {
          const t = i / n,
            y = 3.55 - 0.42 * Math.sin(Math.PI * t);
          k.ball(shine, i % 3 ? zones[zone].color : "#fff3dc", x0 + (x1 - x0) * t, y - 0.1, row + 0.5, 0.11, 0.13, 0.11);
        }
        // Seil als Streckenzug.
        for (let i = 0; i < n; i++) {
          const y = (j: number) => 3.55 - 0.42 * Math.sin((Math.PI * j) / n);
          const dx = (x1 - x0) / n,
            dy = y(i + 1) - y(i);
          k.box(deco[zone], "#4a3228", x0 + dx * (i + 0.5), (y(i) + y(i + 1)) / 2, row + 0.5, Math.hypot(dx, dy), 0.02, 0.02).rotation.z =
            Math.atan2(dy, dx);
        }
      }
      from = col;
    }
  }

  // --- Wegweiser: über jeder Zonengrenze ein Schild, das in beide Richtungen die Zone dahinter nennt ---
  const signs = quads();
  const ropes = new T.Group();
  const white = new T.Color("#ffffff");
  const sign = (x: number, z: number, dx: number, dz: number, ahead: Zone) => {
    // Das Schild blickt gegen die Laufrichtung (dx, dz) und nennt die Zone, in die man läuft.
    const i = signOrder.indexOf(ahead),
      v1 = 1 - (i * 100) / 512,
      v0 = 1 - ((i + 1) * 100) / 512;
    const rx = -dz,
      rz = dx; // rechts aus Sicht des Läufers
    const px = x - dx * 0.03,
      pz = z - dz * 0.03;
    const w = 0.85;
    signs.add(
      [
        [px - rx * w, 2.86, pz - rz * w],
        [px + rx * w, 2.86, pz + rz * w],
        [px + rx * w, 3.2, pz + rz * w],
        [px - rx * w, 3.2, pz - rz * w],
      ],
      [-dx, 0, -dz],
      white,
      [[0, v0], [1, v0], [1, v1], [0, v1]],
    );
  };
  for (const [dc, dr] of [
    [1, 0],
    [0, 1],
  ] as const) {
    // Läuft an jeder Gitterlinie entlang und fasst zusammenhängende Grenzstücke zusammen.
    const lines = dc ? width - 1 : depth - 1,
      along = dc ? depth : width;
    for (let line = 0; line < lines; line++) {
      let start = -1,
        pair = "";
      for (let i = 0; i <= along; i++) {
        const a = dc ? [line, i] : [i, line];
        const b = [a[0] + dc, a[1] + dr];
        const za = zoneOf(a[0], a[1]),
          zb = zoneOf(b[0], b[1]);
        const open = i < along && za !== zb && !solid(a[0], a[1]) && !solid(b[0], b[1]);
        const key = open ? za + zb : "";
        if (key === pair) continue;
        if (pair && i - start >= 2) {
          const mid = (start + i) / 2,
            x = dc ? line + 1 : mid,
            z = dc ? mid : line + 1;
          const last = dc ? [line, i - 1] : [i - 1, line];
          const from = zoneOf(last[0], last[1]),
            to = zoneOf(last[0] + dc, last[1] + dr);
          sign(x, z, dc, dr, to);
          sign(x, z, -dc, -dr, from);
          k.box(ropes, "#4a3228", x, 3.24, z, dc ? 0.05 : 1.8, 0.06, dc ? 1.8 : 0.05);
          for (const s of [-1, 1]) k.ball(shine, "#fff3dc", x + (dc ? 0 : s * 0.98), 3.2, z + (dc ? s * 0.98 : 0), 0.1, 0.13, 0.1);
        }
        start = i;
        pair = key;
      }
    }
  }
  root.add(signs.build(new T.MeshBasicMaterial({ map: signTexture() })));
  deco.mitte.add(ropes);

  // --- Bäume hinter dem Rand ---
  const trees = new T.Group();
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2 + random() * 0.08;
    const x = 16 + Math.cos(a) * (21 + random() * 4),
      z = 11 + Math.sin(a) * (16 + random() * 4),
      h = 3.4 + random() * 2.4;
    k.tube(trees, "#4b3434", x, h * 0.4, z, 0.25, h * 0.8, 0.2, 6);
    k.ball(trees, ["#35563f", "#41664a", "#2f4b44"][i % 3], x, h, z, 1.7 + random(), 1.5 + random() * 0.6, 1.7 + random());
  }
  root.add(k.batch(trees, false, false, true));
  for (const zone of zoneKeys) if (deco[zone].children.length) root.add(k.batch(deco[zone]));
  root.add(k.batch(shine, true));

  // --- Himmel als Verlaufskuppel ---
  const dome = new T.SphereGeometry(70, 24, 12);
  const colors: number[] = [];
  const p = dome.attributes.position;
  const c = new T.Color();
  const [top, mid, low] = [sky.top, sky.mid, sky.low].map((v) => new T.Color(v));
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i) / 70;
    if (h < 0.12) c.copy(low).lerp(mid, Math.max(0, h) / 0.12);
    else c.copy(mid).lerp(top, Math.min(1, (h - 0.12) / 0.5));
    colors.push(c.r, c.g, c.b);
  }
  dome.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const heaven = new T.Mesh(dome, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false }));
  heaven.position.set(width / 2, 0, depth / 2);
  root.add(heaven);
  const ground = new T.Mesh(new T.CircleGeometry(60, 32), new T.MeshLambertMaterial({ color: "#4f6b4c" }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(width / 2, -0.05, depth / 2);
  root.add(ground);

  // --- Gatter: blickdichte Holzwände auf der Mitte des G-Rings, versinken beim Start ---
  const gates = new T.Group();
  const panel = (x: number, z: number, turned: boolean) => {
    const g1 = new T.Group();
    k.box(g1, "#8d5a3c", 0, wallHeight / 2, 0, 1, wallHeight, 0.18);
    for (const s of [-1, 1]) {
      k.box(g1, "#5f3a2a", s * 0.46, wallHeight / 2, 0, 0.1, wallHeight, 0.26);
      k.box(g1, "#b97f53", s * 0.2, wallHeight / 2, 0, 0.06, wallHeight - 0.3, 0.22);
    }
    for (const y of [0.35, 1.3, 2.3]) k.box(g1, "#5f3a2a", 0, y, 0, 1, 0.12, 0.25);
    k.ball(g1, "#e9dfc7", 0, 1.8, 0, 0.2, 0.2, 0.15);
    g1.position.set(x, 0, z);
    if (turned) g1.rotation.y = Math.PI / 2;
    gates.add(g1);
  };
  const ring: { col: number; row: number }[] = [];
  g.tiles.forEach((t, i) => t === "G" && ring.push({ col: i % width, row: Math.floor(i / width) }));
  const c0 = Math.min(...ring.map((r) => r.col)),
    c1 = Math.max(...ring.map((r) => r.col)),
    r0 = Math.min(...ring.map((r) => r.row)),
    r1 = Math.max(...ring.map((r) => r.row));
  for (let col = c0; col < c1; col++) for (const row of [r0, r1]) panel(col + 1, row + 0.5, false);
  for (let row = r0; row < r1; row++) for (const col of [c0, c1]) panel(col + 0.5, row + 1, true);
  k.batch(gates);
  root.add(gates);

  for (const o of root.children) {
    o.updateMatrixWorld(true);
    o.matrixAutoUpdate = o === gates;
  }
  return {
    root,
    // 0 = geschlossen, 1 = im Boden versunken.
    gates(open: number) {
      gates.position.y = -open * (wallHeight + 0.2);
      gates.visible = open < 1;
    },
  };
}
