// Augen auf!: Kulissen und ihr Licht (Spec 2.4 und 4.2). Alles Unbewegliche, ein Draw-Call je Gruppe.
import * as T from "three";
import type { EyesSet } from "../../../shared/eyes.ts";
import type { Kit } from "../../hunt/models.ts";

type Lamp = { color: string; power: number; from: [number, number, number] };
export type Look = {
  exposure: number;
  back: string;
  air: { sky: string; ground: string; power: number };
  sun: Lamp;
  fill: Lamp;
  rim: Lamp;
};
export type Scenery = { look: Look; build(k: Kit): T.Group[] };

const party: Scenery = {
  look: {
    exposure: 1.12,
    back: "#8fd0f5",
    air: { sky: "#fff4e4", ground: "#e9b58c", power: 1.75 },
    sun: { color: "#ffe6bd", power: 2.3, from: [-6, 10, 9] },
    fill: { color: "#bcd4ff", power: 0.7, from: [8, 5, 7] },
    rim: { color: "#9fc8ff", power: 0.9, from: [3, 6, -9] },
  },
  build(k) {
    const room = new T.Group();
    const wall = "#efb08f",
      low = "#d98a6c",
      trim = "#fff3e0",
      oak = "#b87a4b",
      deep = "#7c4a2d";
    // Dielen über dunklen Fugen
    k.box(room, "#8a5230", 0, -0.09, 0.5, 24, 0.1, 12);
    for (let i = 0; i < 24; i++)
      k.box(room, ["#b9794a", "#b07043", "#c08352"][i % 3], -11.5 + i, -0.06, 0.5, 0.97, 0.12, 12);
    // Teppich
    k.box(room, "#dca35c", 0, 0.012, 1.9, 11, 0.03, 4.9, true);
    k.box(room, "#f1ddb4", 0, 0.022, 1.9, 10.4, 0.03, 4.3, true);
    // Rückwand um das Fenster herum
    const z = -5;
    k.box(room, wall, -7.8, 3.3, z, 8.2, 6.8, 0.2);
    k.box(room, wall, 7.8, 3.3, z, 8.2, 6.8, 0.2);
    k.box(room, wall, 0, 5.65, z, 7.6, 2.1, 0.2);
    k.box(room, wall, 0, 0.95, z, 7.6, 1.9, 0.2);
    k.box(room, low, 0, 0.55, z + 0.12, 24, 1.1, 0.06);
    k.box(room, trim, 0, 1.13, z + 0.14, 24, 0.09, 0.1);
    k.box(room, trim, 0, 0.1, z + 0.16, 24, 0.2, 0.12);
    k.box(room, trim, 0, 6.35, z + 0.14, 24, 0.22, 0.2);
    for (const s of [-1, 1]) {
      k.box(room, wall, s * 10.6, 3.3, -1, 0.2, 6.8, 9);
      k.box(room, trim, s * 3.72, 3.25, z + 0.13, 0.2, 2.9, 0.24);
      // Vorhänge am Fenster
      for (let i = 0; i < 3; i++) k.tube(room, i % 2 ? "#e2726a" : "#f08a7c", s * (3.95 + i * 0.19), 3.1, z + 0.3, 0.13, 3.5);
    }
    k.box(room, trim, 0, 4.65, z + 0.13, 7.64, 0.2, 0.24);
    k.box(room, trim, 0, 1.88, z + 0.2, 7.9, 0.16, 0.44);
    k.tube(room, deep, 0, 4.9, z + 0.32, 0.05, 9.2).rotation.z = Math.PI / 2;
    // Tafel mit Decke
    k.box(room, "#2fa79d", 0, 0.98, -1.6, 5.4, 0.12, 1.5, true);
    k.box(room, "#2a978f", 0, 0.76, -0.87, 5.3, 0.36, 0.05);
    for (let i = 0; i < 11; i++) k.ball(room, "#2a978f", -2.4 + i * 0.48, 0.58, -0.87, 0.24, 0.12, 0.03);
    for (const x of [-2.4, 2.4]) for (const dz of [-2.15, -1.05]) k.box(room, deep, x, 0.45, dz, 0.16, 0.9, 0.16);
    // Wandbord links, Anrichte rechts
    k.box(room, oak, -5.95, 2.44, -4.6, 3.9, 0.12, 0.7);
    for (const x of [-7.5, -4.4]) k.box(room, deep, x, 2.24, -4.75, 0.12, 0.34, 0.4);
    k.box(room, oak, 6.3, 0.76, -4.3, 3.9, 1.36, 0.95, true);
    k.box(room, deep, 6.3, 1.45, -4.3, 4.05, 0.1, 1.05);
    for (const x of [5.05, 6.3, 7.55]) {
      k.box(room, "#cf9260", x, 0.8, -3.81, 1.12, 1, 0.05);
      k.ball(room, "#ffb52e", x + 0.35, 0.82, -3.76, 0.05);
    }
    k.batch(room);

    // Draußen: Straße, Häuser, Bäume. Pastell, damit die Fahrzeuge davor stehen.
    const street = new T.Group();
    k.box(street, "#7d8797", 0, 0.98, -8, 30, 0.12, 3);
    k.box(street, "#c9ced6", 0, 1.03, -6.3, 30, 0.12, 0.7);
    k.box(street, "#c9ced6", 0, 1.03, -9.8, 30, 0.12, 1);
    for (let i = 0; i < 9; i++) k.box(street, "#e8ebf0", -8 + i * 2, 1.05, -8.1, 0.9, 0.02, 0.1);
    const fronts = ["#f6d9b8", "#e9c6c0", "#cfdcc4", "#f3e3bd", "#cfd4e6"];
    for (let i = 0; i < 6; i++) {
      const x = -9 + i * 3.6,
        h = 3.4 + ((i * 7) % 3) * 0.6;
      k.box(street, fronts[i % 5], x, 1 + h / 2, -12, 3.4, h, 1);
      k.box(street, "#a9705c", x, 1 + h + 0.14, -11.9, 3.7, 0.28, 1.3);
      for (const dx of [-0.8, 0.8]) for (let y = 0; y < 2; y++) k.box(street, "#93b7cb", x + dx, 2.3 + y * 1.3, -11.48, 0.7, 0.8, 0.04);
    }
    for (const x of [-6.8, 0.1, 6.6]) {
      k.tube(street, deep, x, 1.7, -10.4, 0.11, 1.4);
      k.ball(street, "#86b47c", x, 2.8, -10.4, 0.85, 0.95, 0.7);
    }
    k.batch(street);
    return [room, street];
  },
};

export const sceneries: Record<EyesSet, Scenery> = { party };

export function applyLook(renderer: T.WebGLRenderer, scene: T.Scene, look: Look) {
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = look.exposure;
  scene.background = new T.Color(look.back);
  const lamp = ({ color, power, from }: Lamp) => {
    const light = new T.DirectionalLight(color, power);
    light.position.set(...from);
    return light;
  };
  scene.add(new T.HemisphereLight(look.air.sky, look.air.ground, look.air.power), lamp(look.sun), lamp(look.fill), lamp(look.rim));
}
