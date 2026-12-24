// Augen auf!: Kulissen mit Kamera, Stellplätzen und Namen (Spec 2.2 und 2.4). Server, 3D-Bühne und Test lesen dieselben
// Werte. Achsen in Metern: x nach rechts, y nach oben, z zur Kamera. Ein Stellplatz ist die Mitte der Standfläche.
import type {
  EyesActKind,
  EyesColor,
  EyesKind,
  EyesPet,
  EyesProp,
  EyesSet,
  EyesSign,
  EyesVehicle,
  EyesWear,
} from "./eyes.ts";

// `treat`: Ehrenplatz mitten auf dem Tisch für das, was stibitzt werden kann.
export type SlotKind = "treat" | "table" | "board" | "wall" | "floor" | "water" | "pet" | "air" | "actor";
export type Slot = { on: SlotKind; x: number; y: number; z: number; w: number; h: number }; // w, h: größter Platzbedarf
export type Shot = { from: [number, number, number]; to: [number, number, number]; fov: number };
export type SetPlan = {
  shot: Shot;
  slots: readonly Slot[];
  props: Partial<Record<EyesProp, { on: readonly SlotKind[]; tint?: true }>>;
  pets: readonly EyesPet[];
  vehicles: readonly EyesVehicle[];
  tricks: Partial<Record<EyesActKind, { ask: string; item?: EyesProp }>>; // Ereignisse mit bleibender Wirkung
  lane: { y: number; z: number; half: number }; // Durchfahrt von −half bis half, dort verdeckt sie die Kulisse
  walk: number; // z des Gangs vor dem Tisch
};
// Ereignisse ohne bleibende Wirkung, in jeder Kulisse und auch im Vergleich möglich.
export const antics = {
  juggle: { ask: "Wer hat jongliert?" },
  dance: { ask: "Wer hat getanzt?" },
  hop: { ask: "Wer ist auf der Stelle gehüpft?" },
} as const satisfies Partial<Record<EyesActKind, { ask: string }>>;

type Spot = readonly [x: number, y: number, z: number];
const row = (on: SlotKind, spots: readonly Spot[], w: number, h: number): Slot[] => spots.map(([x, y, z]) => ({ on, x, y, z, w, h }));
const flip = (spots: readonly Spot[]): Spot[] => spots.map(([x, y, z]) => [-x, y, z]);

// Die Plätze sind so verteilt, dass sich im Bild auch mit Hut und Ohren nichts nennenswert verdeckt: Figuren stehen in
// eigenen Spalten neben dem Tisch und nie vor ihm, die Mitte vorn gehört den Tieren. Wer hier etwas verschiebt, muss
// die Überdeckung über `screen` neu nachrechnen.
const shot: Shot = { from: [0, 6.4, 13.4], to: [0, 1.85, -1.4], fov: 36 };
const table = [
  ...row("treat", [[0, 1.05, -1.6]], 0.95, 0.75),
  ...row("table", [[-2.15, 1.05, -1.6], [-1.12, 1.05, -1.6], [1.12, 1.05, -1.6], [2.15, 1.05, -1.6]], 0.75, 0.85),
];
const air = row("air", [-7, -5.25, -3.5, -1.75, 0, 1.75, 3.5, 5.25, 7].map((x, i): Spot => [x, i % 2 ? 4.95 : 5.1, -4.4]), 0.85, 1.05);
const crowd: Spot[] = [
  [-3.75, 0, -1.5], [3.75, 0, -1.5], [-5.1, 0, -1.75], [5.1, 0, -1.75], [-6.45, 0, -1.5], [6.45, 0, -1.5],
  [-5.55, 0, 2.9], [5.6, 0, 3],
];
const herd: Spot[] = [
  [-3.35, 0, 2.2], [-1.95, 0, 1.75], [-0.6, 0, 2.3], [0.75, 0, 1.8], [2.15, 0, 2.25], [3.35, 0, 1.9],
  [-2.75, 0, 3.6], [-1.3, 0, 3.45], [0.1, 0, 3.75], [1.4, 0, 3.5], [2.8, 0, 3.7],
];
const corners: Spot[] = [[-7.95, 0, -2.7], [7.95, 0, -2.7], [-4.4, 0, 3.2], [4.4, 0, 3.2]];
const boards: Spot[] = [[-7.3, 2.5, -4.55], [-5.9, 2.5, -4.55], [-4.6, 2.5, -4.55], [5, 1.5, -4.3], [6.3, 1.5, -4.3], [7.6, 1.5, -4.3]];
const walls: Spot[] = [[-6.9, 3.95, -4.9], [-5, 3.95, -4.9], [5.1, 3.6, -4.9], [7, 3.6, -4.9]];

const party: SetPlan = {
  shot,
  slots: [
    ...table,
    ...row("board", boards, 0.85, 0.9),
    ...row("wall", walls, 1.1, 0.95),
    ...row("floor", corners, 1, 1.7),
    ...row("pet", herd, 0.85, 0.75),
    ...air,
    ...row("actor", crowd, 1.05, 2.15),
  ],
  props: {
    kuchen: { on: ["treat"] },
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
  tricks: {
    steal: { ask: "Wer hat den Kuchen stibitzt?", item: "kuchen" },
    topple: { ask: "Wer hat die Vase umgestoßen?", item: "vase" },
    drop: { ask: "Wer hat den Teller fallen lassen?" },
  },
  lane: { y: 1.05, z: -8, half: 6.4 },
  walk: -0.35,
};

// Spiegelbild des Wohnzimmers: niedrige Theke links, Fenstersims des Cafés rechts.
const markt: SetPlan = {
  shot,
  slots: [
    ...table,
    ...row("board", flip(boards), 0.85, 0.9),
    ...row("wall", flip(walls), 1.1, 0.95),
    ...row("floor", corners, 1, 1.7),
    ...row("pet", flip(herd), 0.85, 0.75),
    ...air,
    ...row("actor", crowd, 1.05, 2.15),
  ],
  props: {
    brezel: { on: ["treat"] },
    kuerbis: { on: ["table", "board"] },
    kaeserad: { on: ["table", "board"] },
    waage: { on: ["table", "board"], tint: true },
    giesskanne: { on: ["table", "board"], tint: true },
    blumentopf: { on: ["table"], tint: true },
    milchkanne: { on: ["table", "board"] },
    apfelkorb: { on: ["table", "board"] },
    teekanne: { on: ["table", "board"], tint: true },
    schild: { on: ["wall"] },
    wanduhr: { on: ["wall"] },
    kranz: { on: ["wall"] },
    sonnenschirm: { on: ["floor"], tint: true },
    schubkarre: { on: ["floor"], tint: true },
    drehorgel: { on: ["floor"], tint: true },
    fass: { on: ["floor"] },
  },
  pets: ["taube", "hund", "huhn"],
  vehicles: ["auto", "traktor", "roller"],
  tricks: {
    steal: { ask: "Wer hat die Brezel stibitzt?", item: "brezel" },
    topple: { ask: "Wer hat den Blumentopf umgestoßen?", item: "blumentopf" },
    drop: { ask: "Wer hat das Eis fallen lassen?" },
  },
  lane: { y: 1.05, z: -8, half: 6.5 },
  walk: -0.35,
};

// Parkmauer auf beiden Seiten, vorn rechts der Teich.
const park: SetPlan = {
  shot,
  slots: [
    ...table,
    ...row("board", [-7.6, -6.3, -5, 5, 6.3, 7.6].map((x): Spot => [x, 1.5, -4.3]), 0.85, 0.9),
    ...row("wall", [-7.4, -5.3, 5.3, 7.4].map((x): Spot => [x, 3.3, -4.9]), 1.1, 0.95),
    ...row("floor", [corners[0], corners[1], [-4.55, 0, 3.4]], 1, 1.7),
    ...row("water", [[5.75, 0, 1.5], [4.7, 0, 3.4]], 1.5, 1.1),
    ...row("pet", [
      [-4.2, 0, 1.6], [-2.95, 0, 2.05], [-1.6, 0, 1.8], [-0.25, 0, 2.2], [1.1, 0, 1.85], [2.4, 0, 2.25],
      [-3.4, 0, 3.6], [-2.2, 0, 3.35], [-0.85, 0, 3.75], [0.55, 0, 3.4], [1.9, 0, 3.65],
    ], 0.85, 0.75),
    ...air,
    ...row("actor", [...crowd.slice(0, 6), [-5.75, 0, 2.8]], 1.05, 2.15),
  ],
  props: {
    melone: { on: ["treat"] },
    picknickkorb: { on: ["table"] },
    thermoskanne: { on: ["table", "board"], tint: true },
    kamera: { on: ["table", "board"] },
    limonade: { on: ["table", "board"] },
    radio: { on: ["table", "board"], tint: true },
    geschenk: { on: ["table", "board"], tint: true },
    teekanne: { on: ["table", "board"], tint: true },
    schild: { on: ["wall"] },
    vogelhaus: { on: ["wall"] },
    rettungsring: { on: ["wall"] },
    fussball: { on: ["floor"] },
    regenschirm: { on: ["floor"], tint: true },
    laterne: { on: ["floor"] },
    angel: { on: ["floor"] },
    gitarre: { on: ["floor"] },
    schlauchboot: { on: ["water"], tint: true },
    segelboot: { on: ["water"], tint: true },
  },
  pets: ["ente", "igel", "eichhoernchen"],
  vehicles: ["fahrrad", "auto", "eiswagen"],
  tricks: {
    steal: { ask: "Wer hat die Melone stibitzt?", item: "melone" },
    topple: { ask: "Wer hat den Picknickkorb umgestoßen?", item: "picknickkorb" },
    release: { ask: "Wer hat einen Ballon fliegen lassen?" },
  },
  lane: { y: 1.05, z: -8, half: 6.5 },
  walk: -0.35,
};

export const sets: Record<EyesSet, SetPlan> = { party, markt, park };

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
  brezel: name("die Brezel", "die Brezel", "Brezeln"),
  kuerbis: name("der Kürbis", "den Kürbis", "Kürbisse"),
  kaeserad: name("das Käserad", "das Käserad", "Käseräder"),
  waage: name("die Waage", "die Waage", "Waagen"),
  giesskanne: name("die Gießkanne", "die Gießkanne", "Gießkannen"),
  blumentopf: name("der Blumentopf", "den Blumentopf", "Blumentöpfe"),
  milchkanne: name("die Milchkanne", "die Milchkanne", "Milchkannen"),
  apfelkorb: name("der Apfelkorb", "den Apfelkorb", "Apfelkörbe"),
  kranz: name("der Blumenkranz", "den Blumenkranz", "Blumenkränze"),
  sonnenschirm: name("der Sonnenschirm", "den Sonnenschirm", "Sonnenschirme"),
  schubkarre: name("die Schubkarre", "die Schubkarre", "Schubkarren"),
  drehorgel: name("die Drehorgel", "die Drehorgel", "Drehorgeln"),
  fass: name("das Fass", "das Fass", "Fässer"),
  melone: name("die Melone", "die Melone", "Melonen"),
  picknickkorb: name("der Picknickkorb", "den Picknickkorb", "Picknickkörbe"),
  thermoskanne: name("die Thermoskanne", "die Thermoskanne", "Thermoskannen"),
  kamera: name("die Kamera", "die Kamera", "Kameras"),
  limonade: name("der Limonadenkrug", "den Limonadenkrug", "Limonadenkrüge"),
  vogelhaus: name("das Vogelhaus", "das Vogelhaus", "Vogelhäuser"),
  rettungsring: name("der Rettungsring", "den Rettungsring", "Rettungsringe"),
  fussball: name("der Fußball", "den Fußball", "Fußbälle"),
  regenschirm: name("der Regenschirm", "den Regenschirm", "Regenschirme"),
  laterne: name("die Laterne", "die Laterne", "Laternen"),
  angel: name("die Angel", "die Angel", "Angeln"),
  schlauchboot: name("das Schlauchboot", "das Schlauchboot", "Schlauchboote"),
  segelboot: name("das Segelboot", "das Segelboot", "Segelboote"),
  hund: name("der Hund", "den Hund", "Hunde"),
  schildkroete: name("die Schildkröte", "die Schildkröte", "Schildkröten"),
  papagei: name("der Papagei", "den Papagei", "Papageien"),
  taube: name("die Taube", "die Taube", "Tauben"),
  huhn: name("das Huhn", "das Huhn", "Hühner"),
  ente: name("die Ente", "die Ente", "Enten"),
  igel: name("der Igel", "den Igel", "Igel"),
  eichhoernchen: name("das Eichhörnchen", "das Eichhörnchen", "Eichhörnchen"),
  ballon: name("der Luftballon", "den Luftballon", "Luftballons"),
};
export const vehicleNames: Record<EyesVehicle, { text: string; the: string }> = {
  auto: { text: "Ein Auto", the: "das vorbeifahrende Auto" },
  bus: { text: "Ein Bus", the: "der vorbeifahrende Bus" },
  fahrrad: { text: "Ein Fahrrad", the: "das vorbeifahrende Fahrrad" },
  traktor: { text: "Ein Traktor", the: "der vorbeifahrende Traktor" },
  roller: { text: "Ein Roller", the: "der vorbeifahrende Roller" },
  eiswagen: { text: "Ein Eiswagen", the: "der vorbeifahrende Eiswagen" },
};
// Reihenfolge wie `characters` in protocol.ts.
export const whoNames = ["Der Fuchs", "Der Panda", "Der Hase", "Die Katze", "Der Koala", "Der Frosch", "Der Bär", "Der Pinguin"] as const;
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
