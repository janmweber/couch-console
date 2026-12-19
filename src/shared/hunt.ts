// Lampionjagd: Typen, Konstanten und Geometrie, die Server, TV und Handys teilen (Spec Kapitel 1, 2.2, 2.5, 2.8).
// Sichtlinien kommen unverändert aus dem Museums-Einbruch. Rutschen und Bodenwirkungen folgen mit Meilenstein 3; ihre
// Felder stehen schon im Protokoll.
import { clearLine, type Solid } from "./heist.ts";
import { maps, type HuntArena, type HuntMapDef } from "./huntMaps.ts";
export { angleDiff, clearLine, fan, type Beam, type Solid } from "./heist.ts";
export { maps, mapKeys, type HuntArena, type HuntMapDef, type LandmarkKey } from "./huntMaps.ts";

const rad = (deg: number) => (deg * Math.PI) / 180;

// --- Konstanten (Spec 2.2) ---------------------------------------------------------------
export const width = 32,
  depth = 22,
  tps = 20,
  maxPlayers = 5;
export const body = 0.35; // Kollisionsradius aller Figuren
export const runnerRules = { dead: 0.12, full: 0.85 };
export const chaserRules = {
  dead: 0.12,
  full: 0.85,
  slow: 0.35,
  turn: rad(205) / tps,
  uturn: rad(300) / tps,
};
export const leap = {
  ticks: 7,
  speed: 7.5,
  recover: 18,
  recoverSpeed: 0.25,
  recoverTurn: 0.5,
  wall: 18,
  rebound: 0.4,
  buffer: 3,
};
export const touch = 0.6;
export const apart = 0.7; // Mindestabstand zweier Fänger
export const bump = { ticks: 10, push: 0.6 };
// Lampion-Stern (Spec 1.7): Dauern in Takten. Er erscheint genau zur Halbzeit.
export const star = {
  x: 16,
  z: 11,
  reach: 1.1,
  soon: 5 * tps,
  stay: 25 * tps,
  ticks: 6 * tps,
  speed: 1.25,
  stun: 20,
  push: 1,
};
export const distEvery = 5;
export const finalSeconds = 30; // Beginn des Endspurts
export const hintAt = [30, 20, 10]; // Zonen-Hinweise, Sekunden Rest
export const bellEvery = 15; // Zonen-Glocke bei nur einem Fänger, Sekunden
export const hintTicks = 1.5 * tps; // so lange leuchtet ein Zonen-Hinweis am TV
export const here = { show: 2 * tps, cool: 4 * tps };
export const runnerLook = { color: "#ff9d1e", mark: "◆" };
export const chaserLooks = [
  { color: "#f6f3ff", mark: "☾", name: "Weiß" },
  { color: "#a24bf5", mark: "♣", name: "Violett" },
  { color: "#ff6ec7", mark: "♥", name: "Pink" },
  { color: "#2fe0e0", mark: "✚", name: "Türkis" },
]; // Index = slot
export const view = { boom: 3.6, reserve: rad(20), ring: 0.8, samples: 12 };
export const durations = [120, 150] as const;
export const defaultSeconds = (rotation: boolean) => (rotation ? 120 : 150); // solange !setup.manual
export const briefTicks = 8 * tps,
  resultTicks = 9 * tps,
  replayTicks = 24,
  revealEvery = 10;
export const staleTicks = 8, // Stick ohne Update > 0,4 s → Stillstand
  returnShield = 1 * tps; // Rückkehrer fangen erst nach 1 s wieder
export const eventTicks = 3 * tps,
  maxEvents = 24;

// Tabelle 1.5: f = Zahl der Fänger dieser Runde. Startwerte, M3 balanciert sie.
const scaling = [
  { runner: 4.1, chaser: 4.8, leap: 1.15 },
  { runner: 4.5, chaser: 4.2, leap: 1.15 },
  { runner: 4.8, chaser: 3.7, leap: 0.95 },
  { runner: 5.0, chaser: 3.5, leap: 0.85 },
];
export function scale(f: number) {
  return scaling[Math.min(scaling.length, Math.max(1, Math.floor(f))) - 1];
}

// Split-Screen je Fängerzahl (Spec 3.2). Der Server braucht hfov für inView().
const wide = { aspect: 16 / 9, vfov: rad(55) },
  tall = { aspect: 8 / 9, vfov: rad(72) };
export function layout(f: number) {
  const tile = f === 2 ? tall : wide;
  return {
    cols: f <= 1 ? 1 : 2,
    rows: f <= 2 ? 1 : 2,
    ...tile,
    hfov: 2 * Math.atan(Math.tan(tile.vfov / 2) * tile.aspect),
  };
}

export const round3 = (n: number) => Math.round(n * 1000) / 1000;

// --- Karte -------------------------------------------------------------------------------
export type Cell = { col: number; row: number };
export type HuntGrid = {
  key: HuntArena;
  def: HuntMapDef;
  tiles: string[]; // Zeichen je Index row * width + col
  starts: Cell[]; // L in Lesereihenfolge, je eines pro Außenzone
};
const grids = new Map<HuntArena, HuntGrid>();
export function grid(key: HuntArena): HuntGrid {
  let g = grids.get(key);
  if (g) return g;
  const def = maps[key];
  if (!def) throw Error("Arena nicht vorhanden: " + key);
  const tiles = def.rows.join("").split("");
  g = {
    key,
    def,
    tiles,
    starts: tiles.flatMap((t, i) => (t === "L" ? [{ col: i % width, row: Math.floor(i / width) }] : [])),
  };
  grids.set(key, g);
  return g;
}
export function tile(g: HuntGrid, col: number, row: number) {
  if (col < 0 || row < 0 || col >= width || row >= depth) return "#";
  return g.tiles[row * width + col];
}
// Fest für Figuren: Wände und Wahrzeichen immer, Gatter nur bis zum Beginn der Jagd.
export function solidFor(g: HuntGrid, open: boolean): Solid {
  const block = open ? "#o" : "#oG";
  return (col, row) => block.includes(tile(g, col, row));
}
// Undurchsichtig: in dieser Arena dieselben Kacheln.
export function opaque(g: HuntGrid, open: boolean): Solid {
  const block = open ? "#o" : "#oG";
  return (col, row) => block.includes(tile(g, col, row));
}

export type Zone = "rot" | "gelb" | "gruen" | "blau" | "mitte";
export const zones: Record<Zone, { name: string; color: string; mark: string }> = {
  rot: { name: "ROT", color: "#e5484d", mark: "●" },
  gelb: { name: "GELB", color: "#f5e02e", mark: "▲" },
  gruen: { name: "GRÜN", color: "#35b56a", mark: "■" },
  blau: { name: "BLAU", color: "#3b82f6", mark: "≈" },
  mitte: { name: "MITTE", color: "#e9dfc7", mark: "★" },
};
export function zoneOf(x: number, z: number): Zone {
  const col = Math.floor(x),
    row = Math.floor(z);
  if (col >= 11 && col <= 20 && row >= 7 && row <= 14) return "mitte";
  return row < depth / 2 ? (col < width / 2 ? "rot" : "gelb") : col < width / 2 ? "gruen" : "blau";
}

// Startplätze der Fänger nach slot, jeder blickt auf eine andere Zone (Spec 1.11).
export const chaserStarts = [
  { x: 14.5, z: 10.5, yaw: rad(-135) },
  { x: 17.5, z: 11.5, yaw: rad(45) },
  { x: 17.5, z: 10.5, yaw: rad(-45) },
  { x: 14.5, z: 11.5, yaw: rad(135) },
];

// --- Entfernung (Spec 1.8) ---------------------------------------------------------------
export const meters = (d: number) => Math.max(1, Math.ceil(d));
export function heat(m: number): 0 | 1 | 2 | 3 {
  return m >= 16 ? 0 : m >= 9 ? 1 : m >= 5 ? 2 : 3;
}

// Nähe-Puls am Fänger-Handy: beginnt bei 12 m und ist ab 2 m am schnellsten.
export const nearOf = (m: number) => Math.max(0, Math.min(1, (13 - m) / 11));

// Restsekunden, bei denen der TV die Zone des Läufers nennt (Spec 1.8). Hängt allein von der Uhr ab: im Endspurt
// (abschaltbar) und bei nur einem Fänger zusätzlich alle 15 s als Zonen-Glocke bis zum Endspurt.
export function hintSeconds(total: number, f: number, hints: boolean) {
  const at = hints ? [...hintAt] : [];
  if (f === 1) for (let s = total - bellEvery; s > finalSeconds; s -= bellEvery) at.push(s);
  return at.sort((a, b) => b - a);
}

// --- Sichtbarkeit des Läufers (Spec 2.5) -------------------------------------------------
type Spot = { x: number; z: number };
type Eye = Spot & { yaw: number };
// Keil der TV-Kamera in der Draufsicht, von der hintersten möglichen Kameraposition aus.
export function inView(h: Eye, p: Spot, f: number) {
  const dx = p.x - h.x,
    dz = p.z - h.z;
  const ahead = dx * Math.cos(h.yaw) + dz * Math.sin(h.yaw) + view.boom;
  const across = Math.abs(-dx * Math.sin(h.yaw) + dz * Math.cos(h.yaw));
  return ahead > 0 && across <= ahead * Math.tan(layout(f).hfov / 2 + view.reserve) + view.ring;
}
// Maßgeblich ist die Fängerfigur, nie ihre Kamera: Sichtlinie zum Mittelpunkt oder zu einem von 12 Punkten auf dem
// Kreis, in den die ganze Läuferfigur samt Umhang und Lampion passt.
export function sees(h: Eye, p: Spot, f: number, solid: Solid) {
  if (!inView(h, p, f)) return false;
  if (clearLine(h.x, h.z, p.x, p.z, solid)) return true;
  for (let i = 0; i < view.samples; i++) {
    const a = (i * 2 * Math.PI) / view.samples;
    if (clearLine(h.x, h.z, p.x + Math.cos(a) * view.ring, p.z + Math.sin(a) * view.ring, solid)) return true;
  }
  return false;
}

// --- Protokoll (Spec 2.8) ----------------------------------------------------------------
export type Outcome = "gefangen" | "entkommen" | "aborted";
export type Pose = "run" | "leap" | "recover" | "stun" | "slide";
export type Chaser = {
  seat: number;
  slot: number; // 0..3 = Farbe, Symbol und Kachel
  x: number;
  z: number;
  yaw: number;
  speed: number;
  pose: Pose;
  zone: Zone;
  online: boolean;
};
// Ereignisse tragen nie Koordinaten. `seat` nennt nur Fänger.
export type HuntEvent = {
  id: number;
  tick: number;
  kind:
    | "los"
    | "stern"
    | "sternfang"
    | "sternende"
    | "abprall"
    | "boing"
    | "wand"
    | "fehlsprung"
    | "hier"
    | "zone"
    | "endspurt";
  seat?: number;
  zone?: Zone;
};
export type StarState = {
  state: "none" | "soon" | "on" | "held" | "gone";
  left: number; // Takte bis zum Erscheinen, Verschwinden bzw. Ende der Wirkung
};
export type HuntPhase = "setup" | "brief" | "chase" | "result" | "finished";
export type HuntMember = { seat: number; name: string; character: number; runner: boolean; points: number };
export type HuntNext = { round: number; runner: number; cast: number[]; watchers: number[] };
export type HuntBase = {
  id: string;
  arena: HuntArena;
  phase: HuntPhase;
  round: number;
  rounds: number;
  tick: number;
  seconds: number; // Restzeit der Phase, ab "result" die Restzeit beim Rundenende
  paused?: "host" | "laeufer" | "team";
  waited?: number;
  members: HuntMember[];
  star: StarState;
  outcome?: Outcome;
  caught?: number; // Sitz des erfolgreichen Fängers
  next?: HuntNext;
};
export type HuntPublic = HuntBase & {
  chasers: Chaser[];
  events: HuntEvent[];
  banner?: { text: string; ticks: number };
  watchers: number[];
  setup: {
    runner?: number;
    random: boolean;
    seconds: number;
    manual: boolean;
    rotation: boolean;
    hints: boolean;
  };
  board: { seat: number; points: number; round: number }[];
  ready: boolean;
  reveal?: Spot[]; // erst ab "result"
};
// Letzte 24 Takte vor dem Fang: flache Listen x, z, yaw je Takt.
export type HuntReplay = { runner: number[]; chasers: { seat: number; at: number[] }[] };
export type HuntHostView = HuntPublic & {
  role: "host";
  runner?: { x: number; z: number; yaw: number; speed: number; pose: "run" | "slide"; by: number[] };
  meters?: { seat: number; m: number }[]; // nur "chase"
  replay?: HuntReplay; // erst ab "result", nur bei "gefangen"
};
export type HuntWatchView = HuntPublic & { role: "watch" };
export type HuntRunnerView = HuntPublic & { role: "runner"; self?: Eye };
export type HuntChaserView = HuntBase & {
  role: "chaser";
  self: {
    seat: number;
    slot: number;
    zone: Zone;
    pose: Pose;
    left: number; // Restticks von Sprung, Erholung oder Benommenheit
    hereCool: number;
    online: boolean;
    meters?: number;
  };
};
export type HuntView = HuntHostView | HuntWatchView | HuntRunnerView | HuntChaserView;

export type HuntCommand =
  | { type: "runner"; seat: number }
  | { type: "random" }
  | { type: "arena"; arena: HuntArena }
  | { type: "seconds"; seconds: (typeof durations)[number] }
  | { type: "hints"; on: boolean }
  | { type: "watch"; seat: number; on: boolean }
  | { type: "begin" }
  | { type: "abort" }
  | { type: "leap" }
  | { type: "here" };
