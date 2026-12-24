// Augen auf!: Kulissen mit Kamera, Stellplätzen und Namen (Spec 2.2 und 2.4). Server, 3D-Bühne und Test lesen dieselben
// Werte. Achsen in Metern: x nach rechts, y nach oben, z zur Kamera. Ein Stellplatz ist die Mitte der Standfläche.
import type { EyesColor, EyesKind, EyesPet, EyesProp, EyesSet, EyesSign, EyesVehicle, EyesWear } from "./eyes.ts";

export type SlotKind = "cake" | "table" | "board" | "wall" | "floor" | "pet" | "air" | "actor";
export type Slot = { on: SlotKind; x: number; y: number; z: number; w: number; h: number }; // w, h: größter Platzbedarf
export type Shot = { from: [number, number, number]; to: [number, number, number]; fov: number };
export type SetPlan = {
  shot: Shot;
  slots: readonly Slot[];
  props: Partial<Record<EyesProp, { on: readonly SlotKind[]; tint?: true }>>;
  pets: readonly EyesPet[];
  vehicles: readonly EyesVehicle[];
  lane: { y: number; z: number; half: number }; // Durchfahrt von −half bis half
  walk: number; // z des Gangs vor dem Tisch
};

const row = (on: SlotKind, spots: readonly (readonly [x: number, y: number, z: number])[], w: number, h: number): Slot[] =>
  spots.map(([x, y, z]) => ({ on, x, y, z, w, h }));

const party: SetPlan = {
  shot: { from: [0, 6.4, 13.4], to: [0, 1.85, -1.4], fov: 36 },
  slots: [
    ...row("cake", [[0, 1.05, -1.6]], 0.95, 0.75),
    ...row("table", [[-2.15, 1.05, -1.6], [-1.12, 1.05, -1.6], [1.12, 1.05, -1.6], [2.15, 1.05, -1.6]], 0.75, 0.85),
    ...row("board", [[-7.3, 2.5, -4.55], [-5.9, 2.5, -4.55], [-4.6, 2.5, -4.55], [5, 1.5, -4.3], [6.3, 1.5, -4.3], [7.6, 1.5, -4.3]], 0.85, 0.9),
    ...row("wall", [[-6.9, 3.95, -4.9], [-5, 3.95, -4.9], [5.1, 3.6, -4.9], [7, 3.6, -4.9]], 1.1, 0.95),
    ...row("floor", [[-7.9, 0, -3.4], [7.9, 0, -2.3], [-5.9, 0, 2.1], [5.9, 0, 2.1]], 1, 1.7),
    ...row("pet", [
      [-4.35, 0, 3.5], [-2.9, 0, 3.5], [-1.45, 0, 3.5], [0, 0, 3.5], [1.45, 0, 3.5], [2.9, 0, 3.5], [4.35, 0, 3.5],
      [-0.75, 0, 2.3], [0.75, 0, 2.3], [-3.9, 0, 2.3], [3.9, 0, 2.3],
    ], 0.85, 0.75),
    ...row("air", [-7, -5.25, -3.5, -1.75, 0, 1.75, 3.5, 5.25, 7].map((x, i) => [x, i % 2 ? 5.15 : 5.3, -4.4] as const), 0.85, 1.05),
    ...row("actor", [
      // So gestellt, dass auch mit Hut niemand etwas verdeckt, wonach gefragt werden kann.
      [-3.75, 0, -3.2], [3.75, 0, -3.2], [-6.05, 0, -1.7], [6.05, 0, -1.7],
      [-4.25, 0, -0.1], [4.25, 0, -0.1], [-1.7, 0, 2], [1.7, 0, 2],
    ], 1.05, 2.15),
  ],
  props: {
    kuchen: { on: ["cake"] },
    geschenk: { on: ["table", "board"], tint: true },
    teekanne: { on: ["table", "board"], tint: true },
    vase: { on: ["table"], tint: true },
    radio: { on: ["table", "board"], tint: true },
    globus: { on: ["table", "board"] },
    kaktus: { on: ["table", "board"] },
    pokal: { on: ["table", "board"] },
    wanduhr: { on: ["wall"] },
    schild: { on: ["wall"] },
    dartscheibe: { on: ["wall"] },
    stehlampe: { on: ["floor"], tint: true },
    gitarre: { on: ["floor"] },
    trommel: { on: ["floor"], tint: true },
    koffer: { on: ["floor"], tint: true },
  },
  pets: ["hund", "schildkroete", "papagei"],
  vehicles: ["auto", "bus", "fahrrad"],
  lane: { y: 1.05, z: -8, half: 7.6 },
  walk: -0.35,
};

export const sets: Record<EyesSet, SetPlan> = { party };

// Ort im Bild: −1..1, x nach rechts, y nach oben, gerechnet für 16:9.
export function screen({ from, to, fov }: Shot, x: number, y: number, z: number) {
  const sub = (a: number[], b: number[]) => a.map((v, i) => v - b[i]);
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a: number[]) => a.map((v) => v / Math.hypot(...a));
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const ahead = unit(sub(to, from));
  const right = unit(cross(ahead, [0, 1, 0]));
  const up = cross(right, ahead);
  const p = sub([x, y, z], from);
  const depth = dot(p, ahead) * Math.tan((fov * Math.PI) / 360);
  return { x: dot(p, right) / depth / (16 / 9), y: dot(p, up) / depth };
}

// Artikel im Nominativ, Akkusativ mit „den/die/das“ und Mehrzahl.
type Name = { the: string; whom: string; many: string };
const name = (the: string, whom: string, many: string): Name => ({ the, whom, many });
export const kindNames: Record<EyesKind, Name> = {
  kuchen: name("der Kuchen", "den Kuchen", "Kuchen"),
  geschenk: name("das Geschenk", "das Geschenk", "Geschenke"),
  teekanne: name("die Teekanne", "die Teekanne", "Teekannen"),
  vase: name("die Vase", "die Vase", "Vasen"),
  radio: name("das Radio", "das Radio", "Radios"),
  globus: name("der Globus", "den Globus", "Globen"),
  kaktus: name("der Kaktus", "den Kaktus", "Kakteen"),
  pokal: name("der Pokal", "den Pokal", "Pokale"),
  wanduhr: name("die Wanduhr", "die Wanduhr", "Wanduhren"),
  schild: name("das Schild", "das Schild", "Schilder"),
  dartscheibe: name("die Dartscheibe", "die Dartscheibe", "Dartscheiben"),
  stehlampe: name("die Stehlampe", "die Stehlampe", "Stehlampen"),
  gitarre: name("die Gitarre", "die Gitarre", "Gitarren"),
  trommel: name("die Trommel", "die Trommel", "Trommeln"),
  koffer: name("der Koffer", "den Koffer", "Koffer"),
  hund: name("der Hund", "den Hund", "Hunde"),
  schildkroete: name("die Schildkröte", "die Schildkröte", "Schildkröten"),
  papagei: name("der Papagei", "den Papagei", "Papageien"),
  ballon: name("der Luftballon", "den Luftballon", "Luftballons"),
};
export const vehicleNames: Record<EyesVehicle, { text: string; the: string }> = {
  auto: { text: "Ein Auto", the: "das vorbeifahrende Auto" },
  bus: { text: "Ein Bus", the: "der vorbeifahrende Bus" },
  fahrrad: { text: "Ein Fahrrad", the: "das vorbeifahrende Fahrrad" },
  traktor: { text: "Ein Traktor", the: "der vorbeifahrende Traktor" },
};
export const wearNames: Record<EyesWear, string> = { zylinder: "den Zylinder", krone: "die Krone", kochmuetze: "die Kochmütze" };
export const signNames: Record<EyesSign, string> = { stern: "Stern", herz: "Herz", mond: "Mond", blitz: "Blitz" };
export const colorNames: Record<EyesColor, { text: string; many: string; hex: string }> = {
  rot: { text: "Rot", many: "rote", hex: "#e8283c" },
  gruen: { text: "Grün", many: "grüne", hex: "#17a34a" },
  blau: { text: "Blau", many: "blaue", hex: "#1f6cf0" },
  lila: { text: "Lila", many: "lila", hex: "#9240dc" },
  gelb: { text: "Gelb", many: "gelbe", hex: "#ffd21f" },
  weiss: { text: "Weiß", many: "weiße", hex: "#fbfaf5" },
};
