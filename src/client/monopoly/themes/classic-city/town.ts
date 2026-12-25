// classic-city: einfache Mittelstadt aus Meilenstein 1 – Häuser, zwei Türme, Brunnen, Bäume und das Schild mit dem Titel.
import * as T from "three";
import type { Kit } from "../../../hunt/models.ts";
import { write } from "./faces.ts";
import type { ThemeContext, ThemePart } from "../types.ts";

const walls = ["#fff0d6", "#f7c6a3", "#bfe0e6", "#f3d98b", "#e9a9a0", "#cfd8f2"];
const roofs = ["#c9503c", "#8a4b3a", "#3f6f8f", "#a8553f", "#5c6b45"];
const glass = "#5f86a8";
const sides = [-1, 1];

// Die Kamera schaut von vorn oben. Höher als so darf an dieser Stelle nichts sein, sonst verdeckt es Felder der hinteren Reihe.
const roomAt = (back: number) => Math.max(0.3, (back + 4.5) * 0.92);

// Walmdach: vierseitiger Kegelstumpf, erst gedreht, dann auf die Grundfläche w × d gestreckt
function roof(k: Kit, g: T.Group, color: string, x: number, y: number, z: number, w: number, d: number, h: number) {
  const holder = new T.Group();
  k.tube(holder, color, 0, 0, 0, 1, h, 0.25, 4).rotation.y = Math.PI / 4;
  holder.position.set(x, y + h / 2, z);
  holder.scale.set(w / Math.SQRT2, 1, d / Math.SQRT2);
  g.add(holder);
}

function building(k: Kit, g: T.Group, i: number, x: number, z: number, w: number, d: number, wanted: number) {
  const height = Math.min(wanted, roomAt(z - d / 2) - 0.26);
  const wall = walls[i % walls.length];
  k.box(g, wall, x, height / 2, z, w, height, d);
  roof(k, g, roofs[(i * 3) % roofs.length], x, height, z, w + 0.12, d + 0.12, 0.24);
  const rows = Math.max(1, Math.floor(height / 0.3));
  for (let row = 0; row < rows; row++) {
    const y = height - 0.16 - row * 0.28;
    if (y < 0.1) break;
    for (const s of sides) {
      if (row < rows - 1 || height < 0.4) k.box(g, glass, x + s * w * 0.24, y, z + d / 2, w * 0.2, 0.14, 0.02);
      k.box(g, glass, x + (s * w) / 2, y, z, 0.02, 0.14, d * 0.3);
    }
  }
  if (height < 0.4) return;
  // Erdgeschoss: Tür und bei jedem zweiten Haus ein Laden mit Markise
  if (i % 2) {
    k.box(g, glass, x, 0.13, z + d / 2, w * 0.7, 0.16, 0.02);
    for (let n = 0; n < 5; n++)
      k.box(g, n % 2 ? "#fff6e4" : "#d9483b", x + (n - 2) * w * 0.17, 0.27, z + d / 2 + 0.07, w * 0.17, 0.03, 0.18).rotation.x = 0.45;
  } else k.box(g, "#6b4430", x, 0.11, z + d / 2, 0.14, 0.22, 0.025);
}

function tower(k: Kit, g: T.Group, x: number, z: number, w: number, height: number, wall: string, trim: string) {
  k.box(g, trim, x, 0.07, z, w + 0.12, 0.14, w + 0.12);
  k.box(g, wall, x, height / 2, z, w, height, w);
  for (let y = 0.3; y < height - 0.12; y += 0.24)
    for (let n = -1; n <= 1; n++) {
      k.box(g, glass, x + n * w * 0.28, y, z + w / 2, w * 0.17, 0.14, 0.02);
      for (const s of sides) k.box(g, glass, x + (s * w) / 2, y, z + n * w * 0.28, 0.02, 0.14, w * 0.17);
    }
  k.box(g, trim, x, height, z, w + 0.08, 0.07, w + 0.08);
  k.box(g, wall, x, height + 0.1, z, w * 0.55, 0.16, w * 0.55);
  k.tube(g, "#e8e4da", x, height + 0.3, z, 0.02, 0.28, 0.01, 8);
  k.ball(g, "#ff5a4a", x, height + 0.45, z, 0.035);
}

function tree(k: Kit, g: T.Group, i: number, x: number, z: number) {
  const s = 0.8 + 0.12 * ((i * 7) % 4);
  k.tube(g, "#7a5134", x, 0.1 * s, z, 0.035 * s, 0.2 * s, 0.03 * s, 8);
  k.ball(g, i % 3 ? "#4e9f4c" : "#3d8a55", x, 0.3 * s, z, 0.17 * s, 0.17 * s);
  k.ball(g, i % 3 ? "#6cba55" : "#57a862", x - 0.03, 0.4 * s, z + 0.03, 0.12 * s, 0.12 * s);
}

function lamp(k: Kit, g: T.Group, x: number, z: number) {
  k.tube(g, "#3b4252", x, 0.2, z, 0.018, 0.4, 0.014, 8);
  k.ball(g, "#ffe9a8", x, 0.42, z, 0.045);
}

function car(k: Kit, g: T.Group, x: number, z: number, along: "x" | "z", color: string) {
  const [w, d] = along === "x" ? [0.36, 0.18] : [0.18, 0.36];
  k.box(g, color, x, 0.09, z, w, 0.09, d, true);
  k.box(g, "#cfe6f2", x, 0.15, z, w * 0.6, 0.07, d * 0.8, true);
}

function sign(ctx: ThemeContext) {
  const { kit: k, palette } = ctx;
  const root = new T.Group();
  const [w, h, y] = [2.7, 0.5, 0.42];
  const body = new T.Group();
  k.box(body, palette.frame, 0, y, 0, w, h, 0.07, true);
  for (const s of sides) k.tube(body, "#7a5134", s * (w / 2 - 0.25), 0.14, -0.03, 0.035, 0.28, 0.035, 8);
  k.batch(body);
  let map = ctx.images.logo;
  if (!map) {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [1024, 176];
    const c = canvas.getContext("2d")!;
    c.fillStyle = palette.frame;
    c.fillRect(0, 0, 1024, 176);
    c.strokeStyle = palette.accent;
    c.lineWidth = 8;
    c.strokeRect(14, 14, 996, 148);
    c.fillStyle = "#fff6e0";
    write(c, ctx.edition.title.toLocaleUpperCase("de"), 512, 94, 900, 108, 900);
    map = ctx.own(new T.CanvasTexture(canvas));
    map.colorSpace = T.SRGBColorSpace;
  }
  const front = new T.Mesh(
    new T.PlaneGeometry(w - 0.1, h - 0.06),
    new T.MeshBasicMaterial({ map, toneMapped: false, transparent: true }),
  );
  front.position.set(0, y, 0.045);
  root.add(body, front);
  root.position.set(0, 0, 0.5);
  root.rotation.x = -0.28; // leicht zur Kamera geneigt
  return root;
}

export function town(ctx: ThemeContext): ThemePart {
  const { kit: k } = ctx;
  const root = new T.Group();
  const solid = new T.Group();

  // Außen an der Ringstraße: links und rechts eine Zeile, hinten eine niedrige Reihe
  [-2.95, -2.05, -1.15, -0.25, 0.65].forEach((z, i) => {
    building(k, solid, i, -3.5, z, 0.78, 0.7, 0.62 + 0.14 * ((i * 2) % 3));
    building(k, solid, i + 3, 3.5, z, 0.78, 0.7, 0.62 + 0.14 * ((i * 2 + 1) % 3));
  });
  [-1.8, -0.9, 0, 0.9, 1.8].forEach((x, i) => building(k, solid, i + 7, x, -3.05, 0.74, 0.56, 0.7 + 0.08 * (i % 2)));
  // Innen: zwei Türme und zwei niedrige Häuser
  tower(k, solid, -0.62, -1.55, 0.68, 1.95, "#e8edf5", "#4b6fa5");
  tower(k, solid, 0.42, -1.6, 0.6, 1.65, "#f5e2c4", "#b8604a");
  building(k, solid, 1, -1.6, -1.45, 0.66, 0.6, 0.8);
  building(k, solid, 4, 1.45, -1.45, 0.7, 0.6, 0.7);

  // Bäume im Park, hinter den Häusern und vorn neben dem Würfelplatz
  const trees = [
    [-1.75, -0.6], [-1.4, 0.05], [-1.85, 0.35], [1.75, -0.6], [1.4, 0.05], [1.85, 0.35], [-1.05, -0.35], [1.05, -0.35],
    [-4.1, -3.9], [-3.2, -3.95], [-2.1, -3.9], [-0.9, -3.95], [0.3, -3.9], [1.5, -3.95], [2.6, -3.9], [3.8, -3.95],
    [-4.25, 1.25], [4.25, 1.25], [-1.75, 1.55], [1.75, 1.55], [-1.6, 4.15], [1.6, 4.15], [-4.2, 4.2], [4.2, 4.2],
  ];
  trees.forEach(([x, z], i) => tree(k, solid, i, x, z));
  for (const [x, z] of [[-1.15, 0.6], [1.15, 0.6], [-2.95, 1.2], [2.95, 1.2], [-1.9, -2.72], [1.9, -2.72]]) lamp(k, solid, x, z);
  car(k, solid, -2.33, -0.9, "z", "#e4573d");
  car(k, solid, 2.57, 0.1, "z", "#3f8fd2");
  car(k, solid, 1.2, 1.07, "x", "#f2c033");
  // Bänke am Brunnen
  for (const s of sides) k.box(solid, "#9a6a42", s * 0.68, 0.06, -0.3, 0.09, 0.05, 0.34);

  // Brunnen
  const [fx, fz] = [0, -0.55];
  k.tube(solid, "#d8d0c0", fx, 0.05, fz, 0.42, 0.1, 0.42, 28);
  k.tube(solid, "#d8d0c0", fx, 0.17, fz, 0.07, 0.24, 0.05, 12);
  k.tube(solid, "#d8d0c0", fx, 0.28, fz, 0.1, 0.05, 0.2, 20);
  k.batch(solid);
  solid.traverse((o) => (o.castShadow = o.receiveShadow = true));

  const water = new T.Mesh(
    new T.CircleGeometry(0.36, 28).rotateX(-Math.PI / 2),
    new T.MeshLambertMaterial({ color: "#5fc3ea", emissive: "#1c5f86" }),
  );
  water.position.set(fx, 0.106, fz);
  const jets = new T.Group();
  k.ball(jets, "#d5f3ff", 0, 0.08, 0, 0.05, 0.1);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * Math.PI;
    k.ball(jets, "#d5f3ff", Math.cos(a) * 0.17, -0.02, Math.sin(a) * 0.17, 0.03, 0.05);
    k.ball(jets, "#d5f3ff", Math.cos(a) * 0.24, -0.12, Math.sin(a) * 0.24, 0.028, 0.045);
  }
  k.batch(jets, true);
  jets.position.set(fx, 0.34, fz);
  root.add(solid, sign(ctx), water, jets);
  return {
    root,
    update(_, { t, moving }) {
      if (!moving) return;
      jets.rotation.y = t * 0.9;
      jets.scale.y = 1 + 0.18 * Math.sin(t * 6);
      water.scale.setScalar(1 + 0.015 * Math.sin(t * 4));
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
