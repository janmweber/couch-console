// Ebbe & Flut: Marktbude, Klau-Stand und Schilder, auf jedem Brett gleich.
import * as T from "three";
import type { BoardId } from "../../../shared/party.ts";
import { texture } from "../../hunt/models.ts";
import { fieldLooks } from "../parts.tsx";
import { fade, meshOf, noise, wood, type Builder } from "./craft.ts";

export type StandAt = readonly [x: number, z: number, turn: number];

const badge = (color: string, draw: (c: CanvasRenderingContext2D) => void) =>
  texture(256, (c) => {
    c.fillStyle = "#fff3d6";
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = color;
    c.beginPath();
    c.arc(128, 128, 106, 0, 2 * Math.PI);
    c.fill();
    c.fillStyle = c.strokeStyle = "#fffdf5";
    draw(c);
  });
export const shopBadge = (board: BoardId) =>
  badge(fieldLooks[board].shop.color, (c) => {
    c.translate(28, 24);
    c.scale(2, 2);
    c.lineWidth = 9;
    c.lineCap = c.lineJoin = "round";
    c.stroke(new Path2D(fieldLooks[board].shop.path));
  });
// Augenmaske, am Hafen der Enterhaken wie auf den Feldern
export const stealBadge = (board: BoardId) =>
  badge("#3b2656", (c) => {
    if (board === "harbor") {
      const { ink, path } = fieldLooks.harbor.steal;
      c.translate(28, 28);
      c.scale(2, 2);
      c.strokeStyle = ink!;
      c.lineWidth = 8;
      c.lineCap = c.lineJoin = "round";
      return c.stroke(new Path2D(path));
    }
    c.beginPath();
    c.moveTo(34, 104);
    c.quadraticCurveTo(128, 70, 222, 104);
    c.quadraticCurveTo(222, 176, 170, 172);
    c.quadraticCurveTo(140, 168, 128, 142);
    c.quadraticCurveTo(116, 168, 86, 172);
    c.quadraticCurveTo(34, 176, 34, 104);
    c.fill();
    c.fillStyle = "#3b2656";
    for (const x of [86, 170]) {
      c.beginPath();
      c.ellipse(x, 126, 24, 15, x < 128 ? 0.2 : -0.2, 0, 2 * Math.PI);
      c.fill();
    }
  });

export function crate(b: Builder, x: number, y: number, z: number, s: number, turn: number, goods?: string) {
  b.group([x, y, z], turn, s, () => {
    b.box(wood.mid, [0.4, 0.26, 0.34], { at: [0, 0.13, 0] });
    for (const h of [0.05, 0.14, 0.23]) b.box(wood.light, [0.43, 0.06, 0.37], { at: [0, h, 0] });
    if (goods) for (let i = 0; i < 6; i++) b.ball(goods, 0.075, { at: [-0.12 + (i % 3) * 0.12, 0.29 + 0.015 * (i % 2), -0.07 + Math.floor(i / 3) * 0.13] });
  });
}

// Marktbude: gestreifte Markise mit Bogenkante, Auslage, Obstkisten
export function buildShop(b: Builder, x: number, z: number, turn: number, stripe = "#e4473d") {
  b.group([x, b.ground(x, z) - 0.02, z], turn, 0.86, () => {
    b.box(wood.mid, [1.36, 0.5, 0.42], { at: [0, 0.27, 0.16] });
    for (let i = 0; i < 6; i++) b.box(i % 2 ? wood.light : "#c98d4f", [0.2, 0.44, 0.03], { at: [-0.56 + i * 0.224, 0.27, 0.38] });
    b.box("#e9bd80", [1.5, 0.07, 0.56], { at: [0, 0.55, 0.18] });
    for (const sx of [-0.68, 0.68]) for (const sz of [-0.34, 0.42]) b.tube("#fff3dc", 0.038, 0.034, sz < 0 ? 1.5 : 1.16, { at: [sx, sz < 0 ? 0.75 : 0.58, sz] }, 8);
    b.box(wood.dark, [1.36, 0.95, 0.05], { at: [0, 0.75, -0.36] });
    const stripes = 8,
      w = 1.62 / stripes;
    for (let i = 0; i < stripes; i++) {
      const sx = -0.81 + (i + 0.5) * w,
        tone = i % 2 ? "#fff8ea" : stripe;
      b.box(tone, [w * 1.01, 0.05, 1.08], { at: [sx, 1.35, 0.08], turn: [0.34, 0, 0] });
      // halbrunde Zipfel an der Vorderkante
      b.tube(tone, w / 2, w / 2, 0.035, { at: [sx, 1.155, 0.6], turn: [Math.PI / 2, 0, 0], scale: [1, 1, 1.15] }, 16);
    }
    crate(b, -0.42, 0.58, 0.2, 0.8, 0.1, "#ff8a2b");
    crate(b, 0.0, 0.58, 0.2, 0.8, -0.06, "#e63f4a");
    crate(b, 0.42, 0.58, 0.2, 0.8, 0.05, "#8fd04a");
    crate(b, 0.98, 0, 0.32, 0.95, 0.4, "#ffd23f");
    b.tube(fade(wood.dark, wood.light, -0.2, 0.2), 0.17, 0.17, 0.4, { at: [-0.98, 0.2, 0.25] }, 14);
    for (const h of [0.08, 0.32]) b.tube("#c9973a", 0.182, 0.182, 0.035, { at: [-0.98, h, 0.25] }, 14);
  });
}
export const shopSign = { y: 1.42, z: -0.1, size: 0.46 };

// Klau-Stand: krummes Zelt aus dunklem Segeltuch mit Flicken, Beutesack und Kiste
export function buildDen(b: Builder, x: number, z: number, turn: number) {
  b.group([x, b.ground(x, z) - 0.02, z], turn, 0.86, () => {
    const sail = new T.ConeGeometry(0.98, 0.72, 6, 5, true);
    const p = sail.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i),
        sag = Math.sin(((y + 0.36) / 0.72) * Math.PI) * 0.13;
      const r = 1 - sag * 1.6;
      p.setXYZ(i, p.getX(i) * r + 0.09 * (y + 0.36), y - 0.05 * noise(i * 0.7, 3), p.getZ(i) * r * 0.82);
    }
    b.add(sail, fade("#35244f", "#6e4c96", -0.4, 0.3), { at: [0, 1.2, 0], turn: [0, 0.52, 0], facet: true });
    b.ball("#d9b04a", 0.06, { at: [0.07, 1.6, 0] });
    for (const [sx, sz, lean] of [[-0.66, 0.38, 0.06], [0.68, 0.38, -0.08], [-0.6, -0.36, -0.04], [0.62, -0.36, 0.05]]) b.tube("#4b2e1c", 0.05, 0.042, 0.96, { at: [sx, 0.46, sz], turn: [0, 0, lean] }, 7);
    b.box("#241a33", [1.16, 0.8, 0.05], { at: [0, 0.48, -0.32] });
    b.box("#5a3822", [1.22, 0.42, 0.36], { at: [0, 0.22, 0.12], turn: [0, 0, 0.02] });
    b.box("#7a4f30", [1.36, 0.07, 0.48], { at: [0, 0.46, 0.14], turn: [0, 0, 0.02] });
    b.box("#8a6cb0", [0.24, 0.2, 0.02], { at: [-0.42, 1.12, 0.56], turn: [-0.75, -0.35, -0.2] }); // Flicken
    // Beutesack
    b.ball(fade("#a98350", "#e2c08a", -0.2, 0.2), 0.22, { at: [-0.95, 0.19, 0.3], scale: [1, 0.95, 1] });
    b.tube("#c9a36a", 0.06, 0.11, 0.12, { at: [-0.95, 0.44, 0.3] }, 10);
    b.tube("#e0463a", 0.07, 0.07, 0.035, { at: [-0.95, 0.4, 0.3] }, 10);
    for (let i = 0; i < 4; i++) b.tube("#ffc93a", 0.07, 0.07, 0.026, { at: [0.22 + 0.02 * (i % 2), 0.51 + i * 0.027, 0.16] }, 14);
    crate(b, -0.28, 0.48, 0.12, 0.62, 0.3);
    crate(b, 0.98, 0, 0.2, 0.85, -0.35);
  });
}
export const denSign = { y: 1.1, z: 0.62, size: 0.46 };

// Runde Schilder an allen Ständen eines Bretts
export function createBadges(board: BoardId, shops: readonly StandAt[], dens: readonly StandAt[], ground: Builder["ground"], sharp: number) {
  const root = new T.Group();
  for (const { at, sign, map } of [
    { at: shops, sign: shopSign, map: shopBadge(board) },
    { at: dens, sign: denSign, map: stealBadge(board) },
  ]) {
    map.anisotropy = sharp;
    const face = new T.MeshStandardMaterial({ map, roughness: 0.6 }),
      rim = new T.MeshStandardMaterial({ color: "#8a5529", roughness: 0.7 });
    const disc = new T.CylinderGeometry(sign.size * 0.56, sign.size * 0.56, 0.05, 32).rotateX(Math.PI / 2),
      front = new T.CircleGeometry(sign.size * 0.5, 32);
    for (const [x, z, turn] of at) {
      const g = new T.Group();
      const back = meshOf(disc, rim),
        paint = new T.Mesh(front, face);
      paint.position.z = 0.028;
      g.add(back, paint);
      g.position.set(x + Math.sin(turn) * sign.z, ground(x, z) + sign.y, z + Math.cos(turn) * sign.z);
      g.rotation.set(-0.35, turn, 0, "YXZ");
      root.add(g);
    }
  }
  return root;
}

/* Schild mit einer Zahl, die sich ändern kann, etwa der Zoll auf der Insel */

const numberFace = (title: string, value: number) =>
  texture(256, (c) => {
    c.fillStyle = "#fff0cd";
    c.fillRect(0, 0, 256, 256);
    c.strokeStyle = "#d8483c";
    c.lineWidth = 16;
    c.strokeRect(0, 0, 256, 256);
    c.fillStyle = "#6b3510";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "900 66px system-ui, sans-serif";
    c.setTransform(0.62, 0, 0, 1, 128, 0); // Das Schild ist breiter als hoch.
    c.fillText(title, 0, 66);
    c.fillStyle = "#c8372d";
    c.font = "900 150px system-ui, sans-serif";
    c.fillText(String(value), 0, 172);
  });

export function createNumberBoard(title: string, width: number, height: number, sharp: number) {
  const material = new T.MeshStandardMaterial({ roughness: 0.7 });
  const mesh = new T.Mesh(new T.PlaneGeometry(width, height), material);
  mesh.receiveShadow = true;
  let shown: number | undefined;
  return {
    mesh,
    show(value: number) {
      if (value === shown) return;
      shown = value;
      material.map?.dispose();
      material.map = numberFace(title, value);
      material.map.anisotropy = sharp;
      material.needsUpdate = true;
    },
  };
}
