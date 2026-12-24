// Augen auf!: Kulissen und ihr Licht (Spec 2.4 und 4.2). Alles Unbewegliche, ein Draw-Call je Gruppe.
import * as T from "three";
import type { EyesSet } from "../../../shared/eyes.ts";
import type { Kit } from "../../hunt/models.ts";
import {
  canopy, checks, clearing, cobbles, drape, floor, gloom, grass, hang, leaves, paper, pick, plaster, planks, pond, random, rosette,
  rug, sheet, sky, solid, stripes, tiles, tone, tree,
} from "./craft.ts";

type Lamp = { color: string; power: number; from: [number, number, number] };
export type Look = {
  exposure: number;
  back: string;
  air: { sky: string; ground: string; power: number };
  sun: Lamp;
  fill: Lamp;
  rim: Lamp;
};
// Gruppen mit `userData.casts` werfen Schatten, alle übrigen empfangen ihn nur.
export type Scenery = { look: Look; build(k: Kit): T.Group[] };

type Group = T.Group;
const casting = () => {
  const g = new T.Group();
  g.userData.casts = true;
  return g;
};
// Vorderkante der Rückwand
const wallZ = -4.9;

// Die Straße liegt höher als der Platz davor, sonst verdeckten Figuren und Tisch die Durchfahrten.
function road(k: Kit) {
  const street = new T.Group();
  k.box(street, "#747d8c", 0, 0.98, -8, 34, 0.12, 3);
  for (const [z, d] of [[-6.3, 0.7], [-9.95, 1.3]]) {
    for (let i = 0; i < 34; i++) k.box(street, ["#ccd0d6", "#c3c8d0", "#d4d7dc"][(i * 7) % 3], -16.5 + i, 1.03, z, 0.97, 0.12, d);
    k.box(street, "#a9b0bb", 0, 1.01, z, 34, 0.12, d - 0.02);
  }
  for (const z of [-6.68, -9.33]) k.box(street, "#e4e6ea", 0, 1.05, z, 34, 0.13, 0.12); // Bordstein
  k.box(street, "#a99a88", 0, 0.5, -6.02, 34, 1, 0.14); // Böschung, sonst sähe man unter der Straße hindurch
  for (let i = 0; i < 11; i++) k.box(street, "#e8ebf0", -10 + i * 2, 1.045, -8, 0.9, 0.01, 0.1);
  for (const x of [-4.1, 3.4]) {
    k.tube(street, "#5f6775", x, 1.045, -8.75, 0.3, 0.012, 0.3, 20);
    k.tube(street, "#8b93a0", x, 1.05, -8.75, 0.24, 0.012, 0.24, 20);
  }
  return street;
}

// Haus gegenüber, Pastell, damit die Fahrzeuge davor stehen. Gibt das Walmdach zurück, das eine eigene Textur trägt.
function house(k: Kit, g: Group, x: number, w: number, h: number, wall: string, roof: T.Material, pitch: number, shutter: string) {
  const z = -12;
  const front = z + 0.5;
  const top = 1 + h;
  const trim = "#f6efe2";
  k.box(g, wall, x, 1 + h / 2, z, w, h, 1);
  k.box(g, tone(wall, -0.14), x, 1.22, front + 0.03, w, 0.44, 0.06);
  k.box(g, trim, x, top - 0.05, front + 0.05, w + 0.06, 0.1, 0.12);
  const slope = new T.Shape();
  slope.moveTo(-w / 2 - 0.16, 0);
  slope.lineTo(w / 2 + 0.16, 0);
  slope.lineTo(w / 2 - 0.55, pitch);
  slope.lineTo(-w / 2 + 0.55, pitch);
  const face = new T.Mesh(new T.ShapeGeometry(slope), roof);
  face.position.set(x, top - 0.04, front + 0.22);
  face.rotation.x = -0.75;
  const rows = Math.max(1, Math.round((h - 1.1) / 1.2));
  for (let y = 0; y < rows; y++)
    for (const dx of [-0.29 * w, 0.29 * w]) {
      const cy = top - 0.72 - y * 1.2;
      k.box(g, trim, x + dx, cy, front + 0.03, 0.62, 0.82, 0.06);
      k.box(g, "#86aebf", x + dx, cy, front + 0.06, 0.5, 0.7, 0.03);
      k.box(g, "#a9cbd6", x + dx - 0.1, cy + 0.14, front + 0.07, 0.24, 0.36, 0.02);
      k.box(g, trim, x + dx, cy, front + 0.08, 0.05, 0.7, 0.02);
      k.box(g, trim, x + dx, cy + 0.05, front + 0.08, 0.5, 0.05, 0.02);
      k.box(g, trim, x + dx, cy - 0.45, front + 0.1, 0.76, 0.07, 0.16);
      for (const s of [-1, 1]) k.box(g, shutter, x + dx + s * 0.41, cy, front + 0.04, 0.17, 0.8, 0.05);
    }
  k.box(g, trim, x, 1.6, front + 0.03, 0.66, 1.2, 0.06);
  k.box(g, tone(shutter, -0.25), x, 1.56, front + 0.06, 0.52, 1.1, 0.04);
  k.box(g, trim, x, 1.07, front + 0.2, 0.8, 0.14, 0.4);
  k.box(g, tone(wall, -0.2), x + w * 0.24, top + pitch * 0.66, z + 0.1, 0.26, 0.6, 0.26);
  k.box(g, trim, x + w * 0.24, top + pitch * 0.66 + 0.32, z + 0.1, 0.34, 0.08, 0.34);
  return face;
}

// Sprossenfenster an der Rückwand
function pane(k: Kit, g: Group, x: number, y: number, w: number, h: number, bars: number) {
  const z = wallZ;
  k.box(g, "#fff3e0", x, y, z + 0.03, w, h, 0.1);
  k.box(g, "#6fa3ba", x, y, z + 0.075, w - 0.2, h - 0.2, 0.03);
  k.box(g, "#93c3d3", x - w * 0.12, y + h * 0.08, z + 0.085, w * 0.4, h * 0.55, 0.02);
  for (let i = 1; i <= bars; i++) k.box(g, "#fff3e0", x - w / 2 + (i * w) / (bars + 1), y, z + 0.1, 0.07, h - 0.1, 0.05);
  k.box(g, "#fff3e0", x, y + h * 0.12, z + 0.1, w - 0.1, 0.06, 0.05);
  k.box(g, "#fff3e0", x, y - h / 2 - 0.03, z + 0.14, w + 0.16, 0.1, 0.28);
}

// Wandbord mit Kante und geschwungenen Trägern
function shelf(k: Kit, g: Group, x: number, wood: string, dark: string) {
  k.box(g, wood, x, 2.44, -4.6, 3.9, 0.12, 0.7);
  k.box(g, tone(wood, 0.16), x, 2.47, -4.24, 3.94, 0.05, 0.04);
  k.box(g, tone(wood, -0.18), x, 2.36, -4.62, 3.7, 0.05, 0.5);
  k.box(g, dark, x, 2.2, wallZ + 0.05, 3.7, 0.12, 0.08);
  for (const dx of [-1.45, 1.45]) {
    k.box(g, dark, x + dx, 2.17, wallZ + 0.06, 0.13, 0.46, 0.1);
    k.box(g, dark, x + dx, 2.22, -4.66, 0.1, 0.09, 0.48).rotation.x = -0.62;
    k.ball(g, dark, x + dx, 1.95, wallZ + 0.1, 0.07);
  }
}

const party: Scenery = {
  look: {
    exposure: 1.1,
    back: "#8fd0f5",
    air: { sky: "#fff4e4", ground: "#e2ac84", power: 1.35 },
    sun: { color: "#ffe2b4", power: 3, from: [-7, 10, 8.5] },
    fill: { color: "#bcd4ff", power: 0.55, from: [8, 5, 7] },
    rim: { color: "#9fc8ff", power: 0.7, from: [3, 6, -9] },
  },
  build(k) {
    const r = random(1);
    const room = new T.Group();
    const near = casting();
    const flat = new T.Group();
    const dark = gloom();
    const low = "#d58668",
      trim = "#fff3e0",
      oak = "#b87a4b",
      deep = "#7c4a2d";
    const z = wallZ;

    floor(flat, planks(["#b9794a", "#ad6e41", "#c08352", "#b4754a"]), 0, 0, 0.5, 24, 12, 4);
    floor(flat, rug(11.2, 4.7), 0, 0.02, 2.05, 11.2, 4.7);

    // Tapete rund um das Fenster
    const wall = paper("#efb291");
    for (const s of [-1, 1]) {
      sheet(flat, wall, s * 7.8, 3.75, z, 8.2, 5.7, 1.2);
      const side = sheet(flat, wall, s * 10.5, 3.3, -0.5, 9, 6.8, 1.2);
      side.rotation.y = (-s * Math.PI) / 2;
    }
    sheet(flat, wall, 0, 5.6, z, 7.6, 2, 1.2);
    sheet(flat, wall, 0, 1.45, z, 7.6, 0.9, 1.2);
    k.box(room, low, 0, 0.56, z - 0.06, 24, 1.12, 0.16);
    // Kassetten in der Täfelung
    for (let i = 0; i < 17; i++) {
      const x = -10 + i * 1.25;
      k.box(room, tone(low, -0.16), x, 0.62, z + 0.025, 1.06, 0.7, 0.02);
      k.box(room, tone(low, 0.12), x, 0.61, z + 0.04, 0.99, 0.63, 0.03);
      k.box(room, low, x, 0.62, z + 0.05, 0.9, 0.55, 0.03);
    }
    k.box(room, trim, 0, 1.13, z + 0.06, 24, 0.07, 0.12);
    k.box(room, tone(trim, -0.1), 0, 1.07, z + 0.04, 24, 0.05, 0.07);
    k.box(room, trim, 0, 0.11, z + 0.05, 24, 0.22, 0.1);
    k.box(room, trim, 0, 0.23, z + 0.03, 24, 0.04, 0.07);
    // Stuck unter der Decke
    k.box(room, trim, 0, 6.9, z + 0.08, 24, 1, 0.18);
    k.box(room, tone(trim, -0.06), 0, 6.62, z + 0.18, 24, 0.06, 0.04);
    k.box(room, tone(trim, -0.08), 0, 6.36, z + 0.05, 24, 0.09, 0.1);
    for (let i = 0; i < 60; i++) k.box(room, trim, -11.8 + i * 0.4, 6.36, z + 0.09, 0.2, 0.09, 0.08);
    for (const s of [-1, 1]) {
      k.box(room, low, s * 10.55, 0.56, -0.5, 0.16, 1.12, 9);
      k.box(room, trim, s * 10.48, 1.13, -0.5, 0.12, 0.08, 9);
      k.box(room, trim, s * 10.48, 0.11, -0.5, 0.12, 0.22, 9);
    }

    // Fensterlaibung, Rahmen und Bank
    for (const s of [-1, 1]) {
      k.box(room, tone(trim, -0.12), s * 3.76, 3.2, z - 0.2, 0.1, 2.8, 0.44);
      k.box(room, trim, s * 3.76, 3.25, z + 0.05, 0.26, 2.96, 0.14);
      k.box(room, tone(trim, -0.06), s * 3.68, 3.25, z + 0.1, 0.05, 2.8, 0.1);
    }
    k.box(room, trim, 0, 4.7, z + 0.05, 7.78, 0.24, 0.14);
    k.box(room, tone(trim, -0.1), 0, 4.58, z - 0.18, 7.5, 0.05, 0.4);
    k.box(near, trim, 0, 1.88, z + 0.14, 8, 0.1, 0.5);
    k.box(room, tone(trim, -0.1), 0, 1.78, z + 0.06, 7.8, 0.12, 0.2);
    // Vorhänge an der Stange, seitlich gerafft
    for (const s of [-1, 1]) {
      solid(near, drape(0.78, 3.3, 4, 0.05, s * 0.5), "#e98072", s * 4.04, 4.86, z + 0.17);
      k.box(near, "#ffd98a", s * 4.16, 2.81, z + 0.21, 0.36, 0.09, 0.14).rotation.z = s * 0.16;
      for (let i = 0; i < 5; i++) k.tube(near, "#a86b3f", s * (3.72 + i * 0.16), 4.9, z + 0.17, 0.085, 0.03, 0.085, 14).rotation.z = Math.PI / 2;
      k.ball(near, deep, s * 4.48, 4.9, z + 0.17, 0.09);
      k.box(near, deep, s * 4.4, 4.9, z + 0.09, 0.06, 0.06, 0.18);
    }
    k.tube(near, deep, 0, 4.9, z + 0.17, 0.045, 8.9).rotation.z = Math.PI / 2;

    // Wimpelkette in Cremetönen, blasser als alle Ballons
    const flags = ["#fbe3c2", "#f6cdb2", "#fff2dc", "#eec7a4"];
    const pennant = new T.ConeGeometry(0.17, 0.32, 3).rotateX(Math.PI).scale(1, 1, 0.12);
    for (let span = 0; span < 4; span++)
      for (let i = 0; i < 9; i++) {
        const u = i / 9;
        const x = -9.6 + (span + u) * 4.8;
        const y = 6.28 - 1.3 * u * (1 - u);
        solid(room, pennant, flags[(i + span) % 4], x, y - 0.17, z + 0.09);
        k.box(room, "#c9906d", x + 0.26, 6.28 - 1.3 * (u + 0.055) * (0.945 - u), z + 0.09, 0.55, 0.02, 0.02).rotation.z = -0.27 * (1 - 2 * u);
      }

    // Tafel mit fallendem Tischtuch
    const linen = "#2fa79d";
    k.box(near, linen, 0, 1.0, -1.6, 5.42, 0.08, 1.52);
    solid(near, drape(5.44, 0.56, 13, 0.07), linen, 0, 1.03, -0.82);
    for (const s of [-1, 1]) solid(near, drape(1.52, 0.56, 4, 0.06), linen, s * 2.73, 1.03, -1.6).rotation.y = (s * Math.PI) / 2;
    k.box(near, "#e9fbf3", 0, 1.043, -0.92, 5.3, 0.006, 0.05);
    for (const x of [-2.35, 2.35])
      for (const dz of [-2.15, -1.05]) {
        k.tube(near, deep, x, 0.4, dz, 0.07, 0.8, 0.1);
        k.ball(near, deep, x, 0.5, dz, 0.13, 0.08, 0.13);
      }

    shelf(k, near, -5.95, oak, deep);
    // Anrichte
    k.box(near, oak, 6.3, 0.8, -4.3, 3.9, 1.24, 0.95);
    k.box(near, deep, 6.3, 1.45, -4.3, 4.1, 0.1, 1.08);
    k.box(near, tone(deep, 0.14), 6.3, 1.39, -4.3, 4, 0.05, 1.02);
    k.box(near, deep, 6.3, 0.19, -4.3, 3.96, 0.08, 1);
    for (const dx of [-1.8, 1.8]) k.tube(near, deep, 6.3 + dx, 0.09, -3.95, 0.06, 0.18, 0.1);
    for (const x of [5.05, 6.3, 7.55]) {
      k.box(near, tone(oak, 0.1), x, 1.2, -3.81, 1.14, 0.26, 0.05);
      k.box(near, tone(oak, 0.1), x, 0.65, -3.81, 1.14, 0.72, 0.05);
      k.box(near, tone(oak, -0.16), x, 0.65, -3.78, 0.88, 0.48, 0.02);
      k.box(near, tone(oak, 0.18), x, 0.645, -3.77, 0.8, 0.41, 0.03);
      k.ball(near, "#f0b445", x, 1.2, -3.76, 0.05);
      k.ball(near, "#f0b445", x + 0.49, 0.68, -3.76, 0.045);
    }
    k.batch(room);
    k.batch(near);

    dark.foot(flat, 0, z, 21, 1.3);
    dark.under(flat, 0, 6.3, z + 0.012, 21, 0.7);
    dark.under(flat, -5.95, 2.32, z + 0.012, 3.8, 0.8);
    dark.below(flat, 0, -1.6, 5.3, 1.5);
    dark.below(flat, 6.3, -4.2, 4, 1.1);
    for (const s of [-1, 1]) {
      const edge = dark.foot(flat, 0, 0, 9, 1.2);
      edge.rotation.z = (-s * Math.PI) / 2;
      edge.position.set(s * 9.9, 0.013, -0.5);
    }

    // Draußen: Straße, Häuser, Bäume
    const street = road(k);
    const roofs = ["#b06a55", "#a2705f", "#bb7a5c"].map(tiles);
    const fronts = ["#f2dabb", "#e6c8c0", "#cfdac6", "#efe1c0", "#cdd2e2"];
    for (let i = 0; i < 6; i++) flat.add(house(k, street, -9 + i * 3.6, 3.4, 3.4 + ((i * 7) % 3) * 0.6, fronts[i % 5], roofs[i % 3], 1, ["#9fb3a4", "#b39a8d", "#93a7b8"][i % 3]));
    canopy(flat, leaves("#8db583"), [-6.8, 0.1, 6.6].flatMap((x) => tree(k, street, r, x, 1.05, -10.4, 1, 0.95)));
    k.batch(street);
    sky(flat, "#8fd0f5", "#d9f0fb", ["#c3dcc8"], 2);
    return [room, near, street, flat];
  },
};

const markt: Scenery = {
  look: {
    exposure: 1.08,
    back: "#a9ddf8",
    air: { sky: "#f0f7ff", ground: "#d5b08c", power: 1.4 },
    sun: { color: "#ffe6bb", power: 3, from: [7, 10, 8.5] },
    fill: { color: "#c3d8ff", power: 0.55, from: [-8, 5, 7] },
    rim: { color: "#ffd9b0", power: 0.6, from: [-3, 6, -9] },
  },
  build(k) {
    const r = random(2);
    const place = new T.Group();
    const near = casting();
    const flat = new T.Group();
    const dark = gloom();
    const trim = "#fff3e0",
      oak = "#b87a4b",
      deep = "#7a4b30",
      red = "#de5a41";
    const z = wallZ;

    floor(flat, cobbles("#a98465", ["#c9a27d", "#bd9470", "#d3af8a", "#c49c7b", "#cba98c"]), 0, 0, 0.5, 27, 12, 3);
    floor(flat, rosette(4.35, 1.95, "#8996a0", ["#c0ccd3", "#b7c4cc", "#cad4d9"]), 0, 0.012, 2.65, 8.7, 3.9);

    // Links die Marktbude, rechts das Café: Putz, Sockel aus Bruchstein, Ecksteine, Traufe mit Ziegeln
    for (const [s, wall, low, brick, roof] of [
      [-1, "#cdbde2", "#a797c2", "#b79fc4", "#b9705d"],
      [1, "#a9cfc0", "#7fab9b", "#90b8a6", "#b98a62"],
    ] as const) {
      sheet(flat, plaster(wall, brick, 7 + s), s * 8.05, 2.53, z, 8.1, 5.06, 4);
      const stones = [low, tone(low, 0.1), tone(low, -0.08)];
      for (let row = 0; row < 3; row++)
        for (let i = 0; i < 11; i++)
          k.box(place, stones[(i * 5 + row * 2) % 3], s * (4.4 + i * 0.76 + (row % 2) * 0.3), 0.18 + row * 0.35, z + 0.02, 0.73, 0.32, 0.1);
      k.box(place, tone(low, -0.25), s * 8.05, 0.5, z - 0.02, 8.1, 1.04, 0.06);
      k.box(place, trim, s * 8.05, 1.1, z + 0.05, 8.1, 0.09, 0.14);
      for (let i = 0; i < 13; i++) k.box(place, i % 2 ? trim : tone(trim, -0.07), s * (4.06 + (i % 2) * 0.05), 0.22 + i * 0.4, z + 0.03, 0.34 + (i % 2) * 0.12, 0.38, 0.16);
      k.box(place, trim, s * 8.05, 4.99, z + 0.02, 8.2, 0.1, 0.12);
      for (let i = 0; i < 28; i++) {
        const tile = k.tube(place, tone(roof, ((i * 5) % 4) * 0.05 - 0.08), s * (4.0 + i * 0.3), 5.13, z - 0.2, 0.155, 0.6, 0.14, 10);
        tile.rotation.x = 1.15;
      }
      pane(k, place, s * 9.35, 3.05, 1.25, 1.75, 1);
      for (const dx of [-0.84, 0.84]) {
        k.box(place, tone(low, -0.1), s * 9.35 + dx, 3.05, z + 0.05, 0.4, 1.75, 0.07);
        for (let i = 0; i < 7; i++) k.box(place, tone(low, 0.08), s * 9.35 + dx, 2.38 + i * 0.225, z + 0.09, 0.31, 0.12, 0.04);
      }
    }
    // Efeu an der Ecke des Cafés
    const ivy = Array.from({ length: 15 }, (_, i) => {
      const s = 0.42 - i * 0.014;
      return [10.1 + 0.28 * Math.sin(i * 2.1), 0.15 + i * 0.17, z + 0.04, s, s * 0.8, 0.13] as [number, number, number, number, number, number];
    });
    canopy(flat, leaves("#7fb07d"), ivy);

    // Theke der Marktbude
    k.box(near, oak, -6.3, 0.78, -4.3, 3.9, 1.3, 0.95);
    k.box(near, deep, -6.3, 1.45, -4.3, 4.1, 0.1, 1.08);
    k.box(near, tone(deep, 0.15), -6.3, 1.39, -3.8, 4.02, 0.05, 0.06);
    k.box(near, deep, -6.3, 0.09, -4.3, 4, 0.18, 0.98);
    // Markise mit Gestänge, über den Waren und unter den Wandplätzen
    for (let i = 0; i < 9; i++) {
      const x = -8.18 + i * 0.47;
      const color = i % 2 ? trim : red;
      k.box(near, color, x, 2.94, -4.45, 0.47, 0.05, 0.96).rotation.x = 0.4;
      k.box(near, color, x, 2.7, -4.0, 0.47, 0.12, 0.035);
      k.tube(near, color, x, 2.64, -4.0, 0.235, 0.035, 0.235, 18).rotation.x = Math.PI / 2;
    }
    k.tube(near, tone(deep, 0.1), -6.3, 2.77, -4.03, 0.035, 4.3).rotation.z = Math.PI / 2;
    k.box(near, trim, -6.3, 3.16, z + 0.08, 4.35, 0.1, 0.12);

    // Fenstersims des Cafés
    shelf(k, near, 5.95, oak, deep);
    pane(k, place, 5.95, 1.65, 3.3, 0.96, 2);

    // Mäuerchen zur Straße aus versetzten Blöcken
    k.box(place, "#a58f72", 0, 0.5, z - 0.1, 7.9, 1, 0.3);
    const blocks = ["#cdb594", "#c0a684", "#d8c3a4", "#c9ae8c"];
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 11; i++) {
        const w = 0.72;
        const x = -3.62 + i * 0.75 - (row % 2) * 0.36;
        if (Math.abs(x) < 3.75) k.box(place, tone(pick(r, blocks), (r() - 0.5) * 0.1), x, 0.18 + row * 0.32, z + 0.05, w, 0.29, 0.08 + 0.04 * r(), true);
      }
    for (let i = 0; i < 8; i++) k.box(near, tone(trim, -0.05 * (i % 2)), -3.5 + i, 1.03, z - 0.08, 0.98, 0.12, 0.5, true);

    // Marktstand in der Mitte
    k.box(near, deep, 0, 1.0, -1.6, 5.42, 0.08, 1.52);
    for (let i = 0; i < 4; i++) k.box(near, tone(deep, 0.07 * (1 + (i % 2))), 0, 1.036, -2.15 + i * 0.37, 5.36, 0.01, 0.34);
    k.box(near, tone(deep, 0.16), 0, 1.0, -0.83, 5.46, 0.1, 0.04);
    const green = "#2f9d8c";
    for (const s of [-1, 1]) {
      k.box(near, oak, s * 2.55, 0.5, -1.6, 0.06, 0.12, 1.2);
      for (const dz of [-2.2, -1]) k.box(near, oak, s * 2.5, 0.49, dz, 0.15, 0.98, 0.15);
    }
    k.box(near, tone(oak, -0.1), 0, 0.3, -1.7, 5, 0.06, 1.1);
    k.batch(place);
    k.batch(near);
    hang(near, stripes(red, trim), -6.3, 1.36, -3.75, 3.9, 1.12, 8, 0.045, 0.975);
    hang(near, stripes(green, trim), 0, 0.97, -0.83, 5.3, 0.6, 11, 0.045, 5.3 / 5.5);

    dark.foot(flat, 0, z, 25, 1.3, 0.008);
    dark.under(flat, -6.3, 2.62, z + 0.03, 4.2, 0.9);
    dark.under(flat, 5.95, 2.32, z + 0.13, 3.8, 0.5);
    dark.below(flat, 0, -1.6, 5.2, 1.4, 0.009);
    dark.below(flat, -6.3, -4.2, 4, 1.1, 0.01);

    // Gegenüber: niedrige Häuser, darüber bleibt der Himmel für die Ballons frei
    const street = road(k);
    const roofs = ["#bd6a52", "#c9805f", "#a95f50"].map(tiles);
    const fronts = ["#f3dcb4", "#e6bfac", "#cfdfd0", "#efd0c6", "#d3d8e8"];
    for (let i = 0; i < 8; i++) flat.add(house(k, street, -10.9 + i * 3.1, 2.9, 1.95 + ((i * 7) % 3) * 0.3, fronts[i % 5], roofs[i % 3], 0.8, ["#93ab9c", "#b08f86", "#8ba1b4"][(i * 2) % 3]));
    k.batch(street);
    sky(flat, "#a9ddf8", "#e8f6fd", ["#cfe3da", "#bcd8bf"], 4);
    return [place, near, street, flat];
  },
};

const park: Scenery = {
  look: {
    exposure: 1.08,
    back: "#b4e3fb",
    air: { sky: "#f2faff", ground: "#a9c98c", power: 1.4 },
    sun: { color: "#ffedc0", power: 3, from: [-7, 10, 8] },
    fill: { color: "#cfe3ff", power: 0.55, from: [8, 5, 7] },
    rim: { color: "#fff0b8", power: 0.6, from: [4, 6, -9] },
  },
  build(k) {
    const r = random(3);
    const lawn = new T.Group();
    const near = casting();
    const flat = new T.Group();
    const dark = gloom("#1c3a18");
    const deep = "#7c4a2d",
      oak = "#b87a4b",
      leaf = leaves("#63aa66"),
      stones = ["#c9c3b8", "#bab3a7", "#d6d0c5", "#c2bbb2"];
    const z = wallZ;

    floor(flat, grass("#79b45e"), 0, 0, 0.5, 27, 12, 3);
    floor(flat, clearing("#a6d487"), -0.95, 0.012, 2.65, 9.2, 4.3);
    floor(flat, pond(), 5.35, 0.02, 2.45, 4.7, 4.6);

    // Halme, Blümchen und Kiesel, wo nichts anderes steht
    const tuft = (x: number, dz: number, s: number) => {
      for (let i = 0; i < 5; i++) {
        const blade = k.tube(near, tone(pick(r, ["#6cae54", "#82c268", "#5c9f4a"]), 0.05), x + (i - 2) * 0.045 * s, 0.13 * s, dz + (r() - 0.5) * 0.08, 0.028 * s, 0.3 * s, 0.002, 4);
        blade.rotation.z = -(i - 2) * 0.2;
      }
    };
    for (let i = 0; i < 70; i++) {
      const x = -9.5 + r() * 19;
      const dz = -3.5 + r() * 4;
      if (Math.abs(x) > 3 || dz > -0.6) tuft(x, dz, 0.6 + r() * 0.6);
    }
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      if (Math.sin(a) < 0.75) tuft(5.35 + 2.36 * Math.cos(a), 2.45 + 2.3 * Math.sin(a), 0.7 + r() * 0.5);
    }
    for (let i = 0; i < 34; i++) {
      const x = -9.5 + r() * 19;
      const dz = -3.4 + r() * 3.6;
      k.ball(lawn, "#fff8e8", x, 0.07, dz, 0.045, 0.02, 0.045);
      k.ball(lawn, "#f5cf62", x, 0.085, dz, 0.018);
    }
    for (let i = 0; i < 22; i++) {
      const a = r() * 6.28;
      k.ball(near, tone(pick(r, stones), -0.08), 5.35 + 2.22 * Math.cos(a), 0.03, 2.45 + 2.16 * Math.sin(a), 0.07 + r() * 0.08, 0.06, 0.06 + r() * 0.05);
    }
    // Schilf und Seerosenblätter
    for (const [x, dz, h] of [[7.05, 1.2, 0.85], [7.22, 1.6, 0.62], [6.85, 0.85, 0.68], [7.0, 0.95, 0.5], [7.3, 1.35, 0.72]]) {
      k.tube(near, "#5b9a4a", x, h / 2, dz, 0.026, h, 0.02);
      k.tube(near, deep, x, h, dz, 0.05, 0.24, 0.045);
      k.tube(near, "#c9b277", x, h + 0.17, dz, 0.012, 0.12, 0.006);
      for (const s of [-1, 1]) k.tube(near, "#69aa55", x + s * 0.09, h * 0.36, dz + 0.03, 0.03, h * 0.75, 0.003, 4).rotation.z = -s * 0.24;
    }
    for (const [x, dz, s] of [[3.75, 2.05, 0.2], [4.15, 1.75, 0.15], [6.75, 3.1, 0.2], [6.4, 3.45, 0.14]]) {
      solid(lawn, new T.CylinderGeometry(s, s, 0.02, 20, 1, false, 0.4, Math.PI * 2 - 0.6), "#5fae5a", x, 0.035, dz);
      solid(lawn, new T.CylinderGeometry(s * 0.8, s * 0.8, 0.02, 20, 1, false, 0.45, Math.PI * 2 - 0.7), "#74bf69", x, 0.042, dz);
    }

    // Hecke, so hoch, dass auch die Waffel auf dem Eiswagen dahinter verschwindet. Davor die Parkmauer als Ablage und
    // eine Pergola für alles, was hängt.
    const vines: [number, number, number, number, number, number][] = [];
    const hedge = (x: number, w: number, top: number, dz: number, d: number, size: number) => {
      sheet(flat, leaf, x, top / 2 - 0.15, dz + d / 2, w, top - 0.3, 1.5);
      const bumps: ReturnType<typeof tree> = [];
      const across = Math.round(w / (size * 1.3));
      const up = Math.max(1, Math.round(top / (size * 1.4)));
      for (let i = 0; i <= across; i++)
        for (let j = 0; j <= up; j++) {
          const s = size * (0.85 + 0.3 * r());
          // Die Büschel enden an den Kanten der Hecke, sonst engen sie die Durchfahrt ein.
          const at = x - w / 2 + ((i + (j % 2) * 0.5 + (r() - 0.5) * 0.7) * w) / across;
          const bx = Math.min(x + w / 2 - s * 0.8, Math.max(x - w / 2 + s * 0.8, at));
          bumps.push(j === up ? [bx, top - s * 0.45, dz, s * 1.15, s * 0.75, d * 0.62] : [bx, ((j + (r() - 0.5) * 0.8) / up) * top + 0.1, dz + d / 2 - 0.09, s * 1.1, s, 0.13 + 0.06 * r()]);
        }
      canopy(flat, leaf, bumps);
    };
    for (const s of [-1, 1]) {
      hedge(s * 8.25, 8.3, 4.15, z - 0.65, 0.8, 0.46);
      k.box(near, "#948d82", s * 6.3, 0.7, -4.32, 4.1, 1.4, 0.8);
      for (let row = 0; row < 4; row++) {
        let x = -2.05;
        while (x < 2.0) {
          const w = Math.min(0.42 + r() * 0.4, 2.05 - x);
          if (w > 0.12) k.box(near, tone(pick(r, stones), (r() - 0.5) * 0.12), s * 6.3 + x + w / 2, 0.19 + row * 0.335, -3.92, w - 0.035, 0.3, 0.1 + 0.05 * r(), true);
          x += w;
        }
      }
      for (let i = 0; i < 5; i++) k.box(near, tone("#e2dccf", (i % 2) * -0.05), s * 6.3 - 1.72 + i * 0.86, 1.45, -4.3, 0.845, 0.1, 0.98);
      for (let i = 0; i < 5; i++) k.ball(near, "#86b56d", s * 6.3 - 1.9 + r() * 3.8, 0.04, -3.84, 0.16 + r() * 0.12, 0.09, 0.08);
      for (const x of [5.3, 7.4]) {
        k.box(near, oak, s * x, 2.95, z + 0.02, 0.18, 2.95, 0.16);
        k.box(near, tone(oak, 0.12), s * x, 2.95, z + 0.105, 0.06, 2.9, 0.02);
        k.box(near, oak, s * x, 3.72, z + 0.05, 1.12, 0.1, 0.08);
        for (const e of [-1, 1]) k.box(near, oak, s * x + e * 0.27, 4.2, z + 0.03, 0.08, 0.6, 0.08).rotation.z = e * 0.75;
      }
      k.box(near, deep, s * 6.35, 4.42, z + 0.02, 3.7, 0.14, 0.2);
      for (let i = 0; i < 9; i++) k.box(near, tone(deep, 0.1), s * (4.75 + i * 0.4), 4.52, z + 0.05, 0.08, 0.1, 0.6);
      for (let i = 0; i < 9; i++) vines.push([s * (4.72 + i * 0.41), 4.6 + 0.05 * r(), z + 0.06, 0.3 + 0.08 * r(), 0.15 + 0.05 * r(), 0.26]);
      for (let i = 0; i < 4; i++) vines.push([s * (4.78 + i * 1.05), 4.4 - 0.1 * r(), z + 0.16, 0.13, 0.2 + 0.1 * r(), 0.08]);
    }
    // Niedrige Hecke zum Weg, damit die Durchfahrten frei bleiben
    hedge(0, 8.2, 0.86, z - 0.1, 0.5, 0.3);

    // Picknicktisch mit kariertem Tuch
    for (let i = 0; i < 5; i++) k.box(near, tone("#a9713f", (i % 2) * 0.08), 0, 0.98, -2.2 + i * 0.3, 5.42, 0.1, 0.285);
    const cloth = checks("#df4a48", "#fff6e6");
    k.box(near, deep, 0, 0.72, -1.6, 4.4, 0.1, 0.12);
    for (const x of [-2.1, 2.1]) {
      for (const s of [-1, 1]) k.box(near, deep, x, 0.47, -1.6 + s * 0.42, 0.17, 1.05, 0.15).rotation.x = s * -0.38;
      k.box(near, deep, x, 0.55, -1.6, 0.12, 0.1, 1.1);
    }
    k.batch(lawn);
    k.batch(near);
    floor(near, cloth, 0, 1.042, -1.6, 4.9, 1.54, 0.6);
    hang(near, cloth, 0, 1.04, -0.81, 4.9, 0.5, 11, 0.06, 0.6);
    canopy(near, leaves("#92cc72"), vines);

    dark.foot(flat, 0, z + 0.05, 25, 1.4, 0.008);
    for (const s of [-1, 1]) dark.below(flat, s * 6.3, -4.1, 4.1, 1, 0.01);
    dark.below(flat, 0, -1.6, 4.9, 1.3, 0.009);

    // Parkweg auf dem Damm, dahinter Bäume bis knapp unter die Ballons
    const far = new T.Group();
    k.box(far, "#dcc598", 0, 0.98, -8, 34, 0.12, 3.2);
    for (let i = 0; i < 150; i++) k.ball(far, pick(r, ["#cbb285", "#ead6ac", "#c0a87c"]), -10 + r() * 20, 1.04, -9.5 + r() * 3, 0.05 + r() * 0.05, 0.012, 0.04);
    for (const [dz, d] of [[-6.1, 0.9], [-11.2, 3.4]]) k.box(far, "#97c97c", 0, 1.0, dz, 34, 0.13, d);
    k.box(far, "#7fb868", 0, 0.5, -5.72, 34, 1, 0.14);
    for (let i = 0; i < 60; i++) {
      const x = -10 + r() * 20;
      const back = i % 2;
      for (let n = 0; n < 3; n++) k.tube(far, tone("#86bd6c", (r() - 0.5) * 0.15), x + n * 0.07, 1.14, back ? -9.7 - r() * 0.8 : -6.4 + r() * 0.3, 0.035, 0.22, 0.003, 4).rotation.z = (1 - n) * 0.22;
    }
    const crowns: ReturnType<typeof tree> = [];
    for (const [x, size] of [[-9.5, 1.1], [-6.2, 0.95], [-2.7, 1.05], [1.6, 0.95], [4.7, 1.05], [8.6, 1]]) crowns.push(...tree(k, far, r, x, 1.05, -11, 1, size));
    canopy(flat, leaves("#8dc07e"), crowns);
    const bushes = [-4.4, -0.5, 3.2, 6.6].flatMap((x) => [-0.55, 0, 0.5].map((dx, i): [number, number, number, number, number, number] => [x + dx, 1.25, -11.6, 0.5, i === 1 ? 0.55 : 0.4, 0.4]));
    canopy(flat, leaves("#9ccc8c"), bushes);
    k.batch(far);
    sky(flat, "#b4e3fb", "#ecf9ff", ["#cbe5c4", "#b5d9a5", "#a5d092"], 6);
    return [lawn, near, far, flat];
  },
};

export const sceneries: Record<EyesSet, Scenery> = { party, markt, park };

// Licht und Hintergrund einer Kulisse. Gibt die Lichter zurück, damit sie beim nächsten Wechsel verschwinden.
export function applyLook(renderer: T.WebGLRenderer, scene: T.Scene, look: Look) {
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = look.exposure;
  scene.background = new T.Color(look.back);
  const lamp = ({ color, power, from }: Lamp) => {
    const light = new T.DirectionalLight(color, power);
    light.position.set(...from);
    return light;
  };
  const sun = lamp(look.sun);
  sun.target.position.set(0, 0, -2.5);
  sun.target.updateMatrixWorld(); // hängt nicht in der Szene
  sun.position.add(sun.target.position).addScaledVector(new T.Vector3(...look.sun.from).normalize(), 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 2.2;
  sun.shadow.normalBias = 0.03;
  sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 9, bottom: -8, near: 2, far: 36 });
  const lights = [new T.HemisphereLight(look.air.sky, look.air.ground, look.air.power), sun, lamp(look.fill), lamp(look.rim)];
  scene.add(...lights);
  return lights;
}
