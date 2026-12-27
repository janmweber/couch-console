// classic-city: lebendige Miniaturstadt in der Brettmitte – Park mit Brunnen und Anzeigetafel, Häuserzeilen, zwei
// Hochhäuser, Laternen, Tram und Autos auf der Ringstraße. Bewegt sich rein aus `t`, ohne Zufall je Bild.
import * as T from "three";
import type { Kit } from "../../../hunt/models.ts";
import { canvasTexture, paint } from "../../scene/canvas.ts";
import type { ThemeContext, ThemePart } from "../types.ts";
import { write } from "./faces.ts";
import { moods } from "./moods.ts";
import { lane, lapOf, ringAt } from "./ring.ts";

const walls = ["#fff0d6", "#f7c6a3", "#bfe0e6", "#f3d98b", "#e9a9a0", "#cfd8f2"];
const roofs = ["#c9503c", "#8a4b3a", "#3f6f8f", "#a8553f", "#5c6b45"];
const awnings = ["#d9483b", "#2f8f6b", "#3f74c4", "#d98a2b"];
const glass = "#5f86a8";
const sides = [-1, 1];
const fountain = { x: 0, z: -0.45 };

// Auch room.ts malt hier Lichtkreise auf den Boden.
export const lampSpots: readonly (readonly [x: number, z: number])[] = [
  [-1.15, 0.52], [1.15, 0.52], [-2.95, 1.2], [2.95, 1.2], [-1.9, -2.72], [1.9, -2.72], [-0.85, -0.95], [0.85, -0.95],
];

// Die Übersicht schaut von vorn oben. Höher als so darf an dieser Stelle nichts sein, sonst verdeckt es Felder der hinteren
// Reihe. `back`: hintere Kante.
const roomAt = (back: number) => Math.max(0.3, (back + 4.5) * 0.92);

// Was fest steht, landet in zwei Sammelgruppen und damit in zwei Zeichenaufrufen.
type City = { k: Kit; solid: T.Group; bright: T.Group; lit: number };

// Fester Zufall je Fenster
const noise = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// Fenster: bei Dunkelheit leuchtet ein Teil davon
function pane({ k, solid, bright, lit }: City, x: number, y: number, z: number, w: number, h: number, d: number) {
  const on = noise(x * 13 + y * 57 + z * 31) < lit;
  k.box(on ? bright : solid, on ? (noise(x * 7 + z * 3 + y) < 0.7 ? "#ffd27a" : "#ffe9c0") : lit > 0.5 ? "#34425f" : glass, x, y, z, w, h, d);
}

// Walmdach: vierseitiger Kegelstumpf, erst gedreht, dann auf die Grundfläche w × d gestreckt
function roof(k: Kit, g: T.Group, color: string, x: number, y: number, z: number, w: number, d: number, h: number) {
  const holder = new T.Group();
  k.tube(holder, color, 0, 0, 0, 1, h, 0.25, 4).rotation.y = Math.PI / 4;
  holder.position.set(x, y + h / 2, z);
  holder.scale.set(w / Math.SQRT2, 1, d / Math.SQRT2);
  g.add(holder);
}

// Haus oder Laden. Jedes dritte hat ein Flachdach mit Brüstung und Aufbau.
function building(city: City, i: number, x: number, z: number, w: number, d: number, wanted: number) {
  const { k, solid } = city;
  const height = Math.min(wanted, roomAt(z - d / 2) - 0.26);
  const wall = walls[i % walls.length];
  k.box(solid, wall, x, height / 2, z, w, height, d);
  if (i % 3 === 1) {
    k.box(solid, "#f3ead8", x, height + 0.02, z, w + 0.06, 0.06, d + 0.06);
    k.box(solid, "#8f8a94", x, height + 0.055, z, w - 0.06, 0.02, d - 0.06);
    if (i % 2) {
      // Dachgarten
      k.box(solid, "#5fa953", x - w * 0.16, height + 0.09, z, w * 0.4, 0.06, d * 0.55);
      k.ball(solid, "#4e9f4c", x - w * 0.2, height + 0.15, z - 0.04, 0.07);
    } else k.box(solid, "#c9ccd6", x + w * 0.18, height + 0.11, z - d * 0.12, w * 0.3, 0.11, d * 0.28);
  } else {
    roof(k, solid, roofs[(i * 3) % roofs.length], x, height, z, w + 0.12, d + 0.12, 0.22);
    k.box(solid, "#a35c48", x + w * 0.24, height + 0.15, z - d * 0.1, 0.08, 0.16, 0.08);
  }
  const rows = Math.max(1, Math.floor(height / 0.3));
  for (let row = 0; row < rows; row++) {
    const y = height - 0.16 - row * 0.28;
    if (y < 0.1) break;
    for (const s of sides) {
      if (row < rows - 1 || height < 0.4) pane(city, x + s * w * 0.24, y, z + d / 2, w * 0.2, 0.14, 0.02);
      pane(city, x + (s * w) / 2, y, z, 0.02, 0.14, d * 0.3);
    }
  }
  if (height < 0.4) return;
  // Erdgeschoss: Tür und bei jedem zweiten Haus ein Laden mit Markise
  if (i % 2) {
    pane(city, x, 0.13, z + d / 2, w * 0.7, 0.16, 0.02);
    const cloth = awnings[i % awnings.length];
    for (let n = 0; n < 5; n++)
      k.box(solid, n % 2 ? "#fff6e4" : cloth, x + (n - 2) * w * 0.17, 0.27, z + d / 2 + 0.07, w * 0.17, 0.03, 0.18).rotation.x = 0.45;
  } else k.box(solid, "#6b4430", x, 0.11, z + d / 2, 0.14, 0.22, 0.025);
}

function tower(city: City, x: number, z: number, w: number, wanted: number, wall: string, trim: string) {
  const { k, solid, bright, lit } = city;
  const height = Math.min(wanted, roomAt(z - w / 2) - 0.5);
  k.box(solid, trim, x, 0.07, z, w + 0.1, 0.14, w + 0.1);
  k.box(solid, wall, x, height / 2, z, w, height, w);
  for (let y = 0.3; y < height - 0.12; y += 0.24)
    for (let n = -1; n <= 1; n++) {
      pane(city, x + n * w * 0.28, y, z + w / 2, w * 0.17, 0.14, 0.02);
      for (const s of sides) pane(city, x + (s * w) / 2, y, z + n * w * 0.28, 0.02, 0.14, w * 0.17);
    }
  k.box(solid, trim, x, height, z, w + 0.08, 0.07, w + 0.08);
  k.box(solid, wall, x, height + 0.1, z, w * 0.55, 0.16, w * 0.55);
  k.tube(solid, "#e8e4da", x, height + 0.3, z, 0.02, 0.28, 0.01, 8);
  k.ball(lit ? bright : solid, "#ff5a4a", x, height + 0.45, z, 0.035);
}

function tree(k: Kit, g: T.Group, i: number, x: number, z: number) {
  const s = 0.8 + 0.12 * ((i * 7) % 4);
  k.tube(g, "#7a5134", x, 0.1 * s, z, 0.035 * s, 0.2 * s, 0.03 * s, 8);
  k.ball(g, i % 3 ? "#4e9f4c" : "#3d8a55", x, 0.3 * s, z, 0.17 * s, 0.17 * s);
  k.ball(g, i % 3 ? "#6cba55" : "#57a862", x - 0.03, 0.4 * s, z + 0.03, 0.12 * s, 0.12 * s);
}

// Anzeigetafel hinter dem Brunnen: Logo der Edition, sonst ihr Titel
function billboard(ctx: ThemeContext, city: City) {
  const { kit: k, palette, images, edition } = ctx;
  const { solid, bright, lit } = city;
  const [w, h, y, z] = [2.5, 0.78, 0.84, -1.08];
  k.box(solid, palette.frame, 0, y, z, w + 0.12, h + 0.12, 0.08, true);
  k.box(solid, palette.accent, 0, y + h / 2 + 0.1, z, w * 0.5, 0.07, 0.06, true);
  for (const s of sides) {
    k.tube(solid, "#4a4048", s * (w / 2 - 0.3), 0.24, z - 0.02, 0.04, 0.48, 0.04, 10);
    k.box(solid, "#d8d0c0", s * (w / 2 - 0.3), 0.03, z - 0.02, 0.2, 0.06, 0.16);
  }
  // Lichterkette am Rahmen
  for (let i = 0; i <= 12; i++)
    for (const s of sides) k.ball(lit ? bright : solid, "#ffe7a6", -w / 2 + (i * w) / 12, y + s * (h / 2 + 0.03), z + 0.05, 0.022);

  const root = new T.Group();
  const board = ctx.own(
    canvasTexture(
      paint(1024, Math.round((1024 * h) / w), (c, { height }) => {
        c.fillStyle = images.logo ? "#fff6e0" : palette.frame;
        c.fillRect(0, 0, 1024, height);
        c.strokeStyle = palette.accent;
        c.lineWidth = 10;
        c.strokeRect(16, 16, 992, height - 32);
        const logo = images.logo?.image as HTMLCanvasElement | undefined;
        if (logo) {
          // Ganz und unverzerrt in die Tafel
          const scale = Math.min(960 / logo.width, (height - 56) / logo.height);
          const [lw, lh] = [logo.width * scale, logo.height * scale];
          c.drawImage(logo, 512 - lw / 2, (height - lh) / 2, lw, lh);
        } else {
          c.fillStyle = "#fff6e0";
          write(c, edition.title.toLocaleUpperCase("de"), 512, height / 2 + 6, 900, 170, 900);
        }
      }),
    ),
  );
  const front = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: board, toneMapped: false }));
  front.position.set(0, y, z + 0.045);
  root.add(front);
  return root;
}

// ---------- Verkehr ----------

type Vehicle = { root: T.Group; start: number; offset: number; speed: number }; // speed > 0 fährt im Uhrzeigersinn

// Lokal zeigt +z nach vorn.
function car(k: Kit, color: string, glow: number) {
  const root = new T.Group();
  const body = new T.Group();
  k.box(body, color, 0, 0.09, 0, 0.17, 0.09, 0.34, true);
  k.box(body, "#cfe6f2", 0, 0.155, -0.02, 0.14, 0.075, 0.19, true);
  for (const s of sides) for (const e of sides) k.ball(body, "#22222b", s * 0.08, 0.045, e * 0.105, 0.03, 0.042, 0.042);
  k.batch(body);
  body.traverse((o) => (o.castShadow = true));
  root.add(body, lights(k, 0.055, 0.09, 0.17, glow));
  return root;
}

function lights(k: Kit, x: number, y: number, front: number, glow: number) {
  const g = new T.Group();
  for (const s of sides) {
    k.ball(g, glow ? "#fff3c4" : "#f4ecd2", s * x, y, front, 0.018);
    k.ball(g, "#e8392c", s * x, y, -front, 0.016);
  }
  return k.batch(g, true);
}

// Ein Wagen der Tram. Zwei davon folgen einander, so knickt sie in den Kurven.
function tramCar(k: Kit, color: string, first: boolean, glow: number) {
  const root = new T.Group();
  const body = new T.Group();
  k.box(body, color, 0, 0.12, 0, 0.19, 0.13, 0.52, true);
  k.box(body, "#fff4de", 0, 0.235, 0, 0.185, 0.1, 0.5, true);
  k.box(body, "#4a4f5c", 0, 0.29, 0, 0.15, 0.025, 0.44);
  if (first) k.box(body, "#2b2f3a", 0, 0.33, -0.05, 0.02, 0.07, 0.2).rotation.x = 0.4;
  k.batch(body);
  body.traverse((o) => (o.castShadow = true));
  root.add(body);
  const windows = new T.Group();
  for (const s of sides) for (let n = -1; n <= 1; n++) k.box(windows, glow ? "#ffe2a0" : "#7fa6c0", s * 0.093, 0.235, n * 0.155, 0.012, 0.065, 0.11);
  k.batch(windows, glow > 0);
  root.add(windows);
  if (first) root.add(lights(k, 0.06, 0.12, 0.265, glow));
  return root;
}

export function town(ctx: ThemeContext): ThemePart {
  const { kit: k, palette } = ctx;
  const { windows, glow } = moods[ctx.lighting];
  const root = new T.Group();
  const solid = new T.Group();
  const bright = new T.Group();
  const city: City = { k, solid, bright, lit: windows };

  // Außen an der Ringstraße: links und rechts eine Zeile, hinten eine niedrige Reihe
  [-2.95, -2.05, -1.15, -0.25, 0.65].forEach((z, i) => {
    building(city, i, -3.55, z, 0.76, 0.7, 0.62 + 0.14 * ((i * 2) % 3));
    building(city, i + 3, 3.55, z, 0.76, 0.7, 0.62 + 0.14 * ((i * 2 + 1) % 3));
  });
  [-1.8, -0.9, 0, 0.9, 1.8].forEach((x, i) => building(city, i + 7, x, -3.06, 0.74, 0.54, 0.7 + 0.08 * (i % 2)));
  // Innen hinter der Tafel: zwei Hochhäuser und zwei niedrige Häuser
  tower(city, -0.52, -1.6, 0.62, 1.95, "#e8edf5", "#4b6fa5");
  tower(city, 0.5, -1.62, 0.56, 1.65, "#f5e2c4", "#b8604a");
  building(city, 1, -1.62, -1.45, 0.62, 0.58, 0.8);
  building(city, 4, 1.62, -1.45, 0.62, 0.58, 0.7);

  // Bäume im Park, hinter den Häusern und vorn neben dem Würfelplatz
  const trees = [
    [-1.8, -0.75], [-1.35, 0], [-1.85, 0.3], [1.8, -0.75], [1.35, 0], [1.85, 0.3],
    [-4.15, -3.95], [-3.2, -4], [-2.1, -3.95], [-0.9, -4], [0.3, -3.95], [1.5, -4], [2.6, -3.95], [3.8, -4],
    [-4.25, 1.3], [4.25, 1.3], [-1.75, 1.6], [1.75, 1.6], [-1.6, 4.15], [1.6, 4.15], [-4.2, 4.2], [4.2, 4.2],
  ];
  trees.forEach(([x, z], i) => tree(k, solid, i, x, z));
  for (const [x, z] of lampSpots) {
    k.tube(solid, "#3b4252", x, 0.2, z, 0.018, 0.4, 0.014, 8);
    k.ball(glow ? bright : solid, "#ffe9a8", x, 0.42, z, glow ? 0.055 : 0.045);
  }
  // Bänke am Brunnen
  for (const s of sides) {
    k.box(solid, "#9a6a42", s * 0.66, 0.07, fountain.z + 0.3, 0.09, 0.03, 0.32);
    k.box(solid, "#7a5134", s * 0.7, 0.13, fountain.z + 0.3, 0.02, 0.1, 0.32);
  }

  // Brunnen
  const { x: fx, z: fz } = fountain;
  k.tube(solid, "#d8d0c0", fx, 0.05, fz, 0.42, 0.1, 0.42, 28);
  k.tube(solid, "#efe8da", fx, 0.105, fz, 0.42, 0.02, 0.4, 28);
  k.tube(solid, "#d8d0c0", fx, 0.17, fz, 0.07, 0.24, 0.05, 12);
  k.tube(solid, "#d8d0c0", fx, 0.28, fz, 0.1, 0.05, 0.2, 20);
  const board = billboard(ctx, city);
  k.batch(solid);
  solid.traverse((o) => (o.castShadow = o.receiveShadow = true));
  root.add(solid, board);
  if (bright.children.length) root.add(k.batch(bright, true));

  const water = new T.Mesh(
    new T.CircleGeometry(0.36, 28).rotateX(-Math.PI / 2),
    new T.MeshLambertMaterial({ color: "#5fc3ea", emissive: glow ? "#2f8fc4" : "#1c5f86" }),
  );
  water.position.set(fx, 0.118, fz);
  const jets = new T.Group();
  k.ball(jets, "#d5f3ff", 0, 0.08, 0, 0.05, 0.1);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * Math.PI;
    k.ball(jets, "#d5f3ff", Math.cos(a) * 0.17, -0.02, Math.sin(a) * 0.17, 0.03, 0.05);
    k.ball(jets, "#d5f3ff", Math.cos(a) * 0.24, -0.12, Math.sin(a) * 0.24, 0.028, 0.045);
  }
  k.batch(jets, true);
  jets.position.set(fx, 0.34, fz);
  root.add(water, jets);

  // Fahnen links und rechts der Tafel. Drehpunkt ist der Mast.
  const flags = sides.map((s) => {
    const flag = new T.Group();
    k.box(flag, s < 0 ? palette.accent : palette.frame, 0.13, 0, 0, 0.26, 0.15, 0.012);
    k.batch(flag);
    flag.position.set(s * 1.36, 1.2, -1.08);
    root.add(flag);
    return flag;
  });
  const poles = new T.Group();
  for (const s of sides) k.tube(poles, "#e8e4da", s * 1.36, 0.66, -1.08, 0.016, 1.32, 0.012, 8);
  root.add(k.batch(poles));

  // Drei Vögel über dem Park, weit genug vorn, um kein Feld zu verdecken
  const birds = [0, 1, 2].map((i) => {
    const bird = new T.Group();
    const wings = sides.map((s) => {
      const wing = new T.Group();
      k.box(wing, "#ffffff", s * 0.045, 0, 0, 0.09, 0.008, 0.04);
      k.batch(wing);
      bird.add(wing);
      return wing;
    });
    root.add(bird);
    return { bird, wings, i };
  });

  // Auf jeder Spur fährt alles gleich schnell, so holt niemand den Vordermann ein.
  const vehicles: Vehicle[] = ["#e4573d", "#3f8fd2", "#f2c033"].map((color, i) => ({
    root: car(k, color, glow),
    start: (i * lapOf(-lane)) / 3 + i * 0.7,
    offset: -lane,
    speed: 0.34,
  }));
  const tram = lapOf(lane) * 0.6;
  [0, 1].forEach((n) =>
    vehicles.push({ root: tramCar(k, "#d8483a", n === 0, glow), start: tram + n * 0.55, offset: lane, speed: -0.26 }),
  );
  vehicles.push({ root: car(k, "#7cc27a", glow), start: 1.2, offset: lane, speed: -0.26 });
  root.add(...vehicles.map((v) => v.root));

  function pose(t: number) {
    for (const { root: v, start, offset, speed } of vehicles) {
      const { x, z, yaw } = ringAt(start + speed * t, offset);
      v.position.set(x, 0.014, z);
      v.rotation.y = speed < 0 ? yaw + Math.PI : yaw;
    }
    jets.rotation.y = t * 0.9;
    jets.scale.y = 1 + 0.18 * Math.sin(t * 6);
    water.scale.setScalar(1 + 0.015 * Math.sin(t * 4));
    flags.forEach((flag, i) => (flag.rotation.y = 0.3 * Math.sin(t * 2.1 + i) + 0.1 * Math.sin(t * 5.3 + i)));
    for (const { bird, wings, i } of birds) {
      const a = t * 0.35 + i * 0.5;
      bird.position.set(1.2 * Math.cos(a), 1.95 + 0.06 * Math.sin(t + i), -0.6 + 0.9 * Math.sin(a));
      bird.rotation.y = -a; // Nase in Flugrichtung
      wings.forEach((wing, side) => (wing.rotation.z = (side ? 1 : -1) * 0.5 * Math.sin(t * 9 + i)));
    }
  }
  pose(0);
  return {
    root,
    // Bei reduzierter Bewegung bleibt die Stadt so stehen, wie sie gebaut wurde.
    update(_, { t, moving }) {
      if (moving) pose(t);
    },
  };
}

// Spielgebäude auf den Straßen
export function gameBuilding(kind: "house" | "hotel", { kit: k }: ThemeContext): T.Object3D {
  const g = new T.Group();
  const hotel = kind === "hotel";
  const [w, d, h] = hotel ? [0.5, 0.2, 0.26] : [0.18, 0.2, 0.17];
  k.box(g, hotel ? "#d8402f" : "#36a455", 0, h / 2, 0, w, h, d);
  roof(k, g, hotel ? "#8f2418" : "#1f7a3c", 0, h, 0, w + 0.03, d + 0.03, hotel ? 0.14 : 0.12);
  for (const x of hotel ? [-0.16, 0, 0.16] : [0]) k.box(g, "#fff3cf", x, h * 0.5, d / 2, 0.06, 0.08, 0.012);
  return k.batch(g);
}
