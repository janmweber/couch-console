// Spukvilla: Typen, Konstanten und Geometrie, die Server, TV und Handys teilen (Spec Kapitel 1, 2.2, 2.5, 2.7).
// Sichtlinien kommen unverändert aus dem Museums-Einbruch: Was der TV als Kegel zeichnet, zählt auch am Server.
import { angleDiff, fan, inCone, type Beam, type Solid } from "./heist.ts";
import { maps, type MansionMap, type MansionMapDef } from "./mansionMaps.ts";
export { angleDiff, clearLine, fan, inCone, type Beam, type Solid } from "./heist.ts";
export { maps, mapKeys, mapNames, type MansionMap, type RoomDef } from "./mansionMaps.ts";

export const width = 24,
  depth = 16;
export const maxPlayers = 6;

// --- Konstanten (Spec 2.2) ---------------------------------------------------------------
export const tps = 20; // 50-ms-Takt
export const hunterRules = {
  radius: 0.32,
  walk: 2.6,
  walkLit: 2.3,
  turn: (2 * Math.PI) / tps, // höchstens 360°/s
  aimOnly: 0.45, // ab dieser Stick-Auslenkung läuft die Figur
  dead: 0.12, // darunter passiert nichts
  startShield: 3 * tps,
};
export const lamp = {
  range: 6,
  half: (20 * Math.PI) / 180,
  drain: 5 / tps,
  recharge: 1.5 / tps,
  rechargeCap: 30,
  low: 15,
  relight: 5,
  pack: 60,
  pickup: 0.6,
  near: 1.2,
  rays: 32,
};
export const ghostRules = {
  radius: 0.3,
  lit1: 0.8,
  lit2: 0.6,
  sprint: 4.8,
  sprintTicks: 20,
  sprintCool: 7 * tps,
  trailEvery: 5,
  trailTicks: 30,
};
export const scareRules = { reach: 1.3, hold: 1.8, windup: 10, shock: 16, after: 8, cool: 3 * tps };
export const reviveRules = { one: 2, many: 3, decay: 4, full: 100, battery: 40, shield: 50 };
export const helpRules = { show: 2 * tps, cool: 3 * tps };
export const storm = { min: 12 * tps, max: 18 * tps, flash: 10 };
export const mirrorRules = { ticks: 12, cool: 10 * tps, cone: (35 * Math.PI) / 180 }; // M3
export const flickerRules = { ticks: 30, cool: 35 * tps, charges: 2 }; // M3
export const solo = { hearts: 3, stun: 2 * tps, battery: 40, shield: 50, scareCool: 6 * tps };
export const near = { full: 1, zero: 5, steps: 8 };
export const durations = [120, 150, 210] as const;
export const defaultSeconds = (rotation: boolean) => (rotation ? 150 : 210); // gilt solange !setup.manual
export const briefTicks = 8 * tps,
  resultTicks = 7 * tps,
  eventTicks = 3 * tps,
  maxEvents = 24;
export const staleTicks = 8; // Stick ohne Update > 0,4 s → Stillstand
export const ghostOfflineTicks = 90 * tps;
export const revealEvery = 10; // Spur für die Auflösung: alle 10 Ticks ein Punkt

// Tabelle 1.8: h = Zahl der Jäger dieser Runde.
const scaling = [
  { hp: 60, speed: 2.7, packs: 2, respawn: 8 },
  { hp: 80, speed: 2.9, packs: 2, respawn: 9 },
  { hp: 100, speed: 2.9, packs: 3, respawn: 10 },
  { hp: 110, speed: 3.0, packs: 3, respawn: 10 },
  { hp: 120, speed: 3.0, packs: 4, respawn: 11 },
];
export function scale(h: number) {
  return scaling[Math.min(scaling.length, Math.max(1, Math.floor(h))) - 1];
}

// Schaden pro Sekunde bei k gleichzeitigen Kegeln (Teamwork-Bonus, Spec 1.6).
export function dps(k: number) {
  return k <= 0 ? 0 : 10 * k * (1 + 0.25 * (k - 1));
}

// Näherung in 9 Stufen (Spec 1.9).
export function quantize(p: number) {
  return Math.round(Math.min(1, Math.max(0, p)) * near.steps) / near.steps;
}
export function proximityOf(d: number) {
  return quantize((near.zero - d) / (near.zero - near.full));
}

export const round3 = (n: number) => Math.round(n * 1000) / 1000;

// --- Karte -------------------------------------------------------------------------------
export type Cell = { col: number; row: number };
export type MansionGrid = {
  key: MansionMap;
  def: MansionMapDef;
  tiles: string[]; // Zeichen je Index row * width + col
  hunters: Cell[]; // H in Lesereihenfolge = Sitzreihenfolge
  corners: Cell[]; // G
  packs: Cell[]; // B
  mirrors: Cell[]; // :
};
const grids = new Map<MansionMap, MansionGrid>();
export function grid(key: MansionMap): MansionGrid {
  let g = grids.get(key);
  if (g) return g;
  const def = maps[key];
  const tiles = def.rows.join("").split("");
  const find = (ch: string) =>
    tiles.flatMap((t, i) => (t === ch ? [{ col: i % width, row: Math.floor(i / width) }] : []));
  g = { key, def, tiles, hunters: find("H"), corners: find("G"), packs: find("B"), mirrors: find(":") };
  grids.set(key, g);
  return g;
}
export function tile(g: MansionGrid, col: number, row: number) {
  if (col < 0 || row < 0 || col >= width || row >= depth) return "#";
  return g.tiles[row * width + col];
}
export function roomOf(g: MansionGrid, col: number, row: number) {
  return g.def.rooms.find((r) => col >= r.c0 && col <= r.c1 && row >= r.r0 && row <= r.r1);
}

// Feste Kacheln je Rolle (Spec 1.3): Jäger stoßen an Möbel, der Geist schwebt darüber.
export function solidFor(g: MansionGrid, role: "hunter" | "ghost"): Solid {
  const block = role === "hunter" ? "#o:t" : "#o:";
  return (col, row) => block.includes(tile(g, col, row));
}
// Licht: Wände, Säulen und Spiegel blockieren, Möbel und Boden nicht (Spec 2.5).
export function opaque(g: MansionGrid): Solid {
  return (col, row) => "#o:".includes(tile(g, col, row));
}

// --- Licht (Spec 2.5) ---------------------------------------------------------------------
export function beamOf(h: { x: number; z: number; yaw: number }): Beam {
  return { x: h.x, z: h.z, angle: h.yaw };
}
export function lit(h: { x: number; z: number; yaw: number }, px: number, pz: number, solid: Solid) {
  return inCone(beamOf(h), px, pz, solid, lamp.range, lamp.half);
}
export function cone(h: { x: number; z: number; yaw: number }, solid: Solid, rays: number = lamp.rays) {
  return fan(beamOf(h), solid, rays, lamp.range, lamp.half);
}
export function turnToward(yaw: number, target: number, max: number) {
  const d = angleDiff(target, yaw);
  const step = Math.max(-max, Math.min(max, d));
  return angleDiff(yaw + step, 0);
}

// --- Protokoll (Spec 2.7) ---------------------------------------------------------------
export type Outcome = "gebannt" | "erschreckt" | "ueberstanden" | "aborted";
export type Hunter = {
  seat: number;
  x: number;
  z: number;
  yaw: number;
  lamp: "on" | "off" | "flicker" | "empty"; // "flicker": schwach, dieser Tick aus
  battery: number; // 0..100, ganzzahlig
  state: "active" | "shock" | "fainted";
  online: boolean;
  revive: number; // 0..1
  shield: boolean;
  help: boolean;
  hearts?: number; // nur Solo-Jäger
};
export type GhostSeen = { x: number; z: number; yaw: number; why: "licht" | "blitz" | "schreck"; beams: number };

export type MansionEventKind =
  | "blitz"
  | "treffer"
  | "schreck"
  | "fehlschlag"
  | "ohnmacht"
  | "belebt"
  | "hilfe"
  | "batterie"
  | "aufgesammelt"
  | "leer"
  | "spur"
  | "spiegel"
  | "flackern";
export type MansionEvent = {
  id: number; // monoton, ein Zähler für alle Arten
  tick: number;
  kind: MansionEventKind;
  seat?: number; // betroffener Jäger
  x?: number; // nur: treffer/schreck (= ghost in diesem Tick), spur (0,5-m-Raster)
  z?: number;
  col?: number; // nur: batterie/aufgesammelt (Spawnpunkt), spiegel (Spiegelkachel)
  row?: number;
};

export type MansionMember = { seat: number; name: string; character: number; ghost: boolean; points: number };
export type MansionNext = { round: number; ghost: number; cast: number[]; watchers: number[] };

export type MansionPublic = {
  id: string;
  role: "host" | "spectator";
  map: MansionMap;
  phase: "setup" | "brief" | "hunt" | "result" | "finished";
  round: number;
  rounds: number;
  tick: number;
  seconds: number;
  paused?: "host" | "geist" | "team";
  waited?: number;
  hp: number;
  maxHp: number;
  hunters: Hunter[];
  packs: { id: number; col: number; row: number }[];
  flash: number; // verbleibende Blitz-Ticks, sonst 0
  flicker: number; // verbleibende Flacker-Ticks, sonst 0
  ghost?: GhostSeen; // NUR in Sichtbarkeits-Ticks
  scare?: { target: number; ticks: number }; // nur während des Ausholens
  events: MansionEvent[]; // letzte 3 s, max. 24
  banner?: { text: string; ticks: number };
  members: MansionMember[];
  watchers: number[];
  setup: { ghost?: number; random: boolean; rotation: boolean; seconds: number; manual: boolean };
  board: { seat: number; points: number; round: number }[];
  ready: boolean;
  timeLeft: number;
  next?: MansionNext;
  outcome?: Outcome;
  reveal?: { x: number; z: number }[]; // nur in "result"/"finished"
};

export type MansionHunterView = {
  id: string;
  role: "hunter";
  map: MansionMap;
  phase: MansionPublic["phase"];
  round: number;
  rounds: number;
  seconds: number;
  paused?: MansionPublic["paused"];
  hp: number;
  maxHp: number;
  flash: number;
  flicker: number;
  // hitting: eigene Lampe trifft (Geist dann ohnehin sichtbar); targeted: Geist holt gegen mich aus
  self: Hunter & { proximity: number; hitting: boolean; targeted: boolean; color: number };
  members: MansionPublic["members"];
  outcome?: Outcome;
  next?: MansionPublic["next"];
};

export type MansionGhostView = Omit<MansionPublic, "role"> & {
  role: "ghost";
  self?: { x: number; z: number; yaw: number; visible: boolean; slow: number; gliding: boolean };
  corners?: { id: number; col: number; row: number }[]; // nur in "brief"
  corner?: number;
  sprint: { left: number; cool: number };
  scareCool: number;
  canScare: number[];
  mirrorCool: number;
  flickers: number;
  flickerCool: number;
  nextFlash: number; // Ticks bis zum nächsten Blitz
};
export type MansionView = MansionPublic | MansionHunterView | MansionGhostView;

export type MansionCommand =
  // Host (seat 0; setup bzw. result/pausiert)
  | { type: "ghost"; seat: number }
  | { type: "random" }
  | { type: "map"; map: MansionMap }
  | { type: "seconds"; seconds: 120 | 150 | 210 } // setzt manual: true
  | { type: "rotation"; on: boolean } // ohne manual: seconds = defaultSeconds(on)
  | { type: "watch"; seat: number; on: boolean }
  | { type: "begin" }
  | { type: "next" }
  | { type: "end" }
  | { type: "abort" }
  | { type: "wait" }
  // Geist
  | { type: "corner"; corner: number }
  | { type: "scare"; target?: number }
  | { type: "sprint" }
  | { type: "flicker" }
  // Jäger
  | { type: "lamp"; on: boolean }
  | { type: "help" };
