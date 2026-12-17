// Museums-Einbruch: Typen, Konstanten und Geometrie, die Server, TV und Handys teilen.
import { maps, type HeistMap, type MapDef } from "./heistMaps.ts";
export { maps, mapNames, mapKeys, type HeistMap } from "./heistMaps.ts";

export const tps = 10; // Server-Ticks pro Sekunde
export const width = 24,
  depth = 16;
export const sneakSpeed = 2.0,
  sprintSpeed = 3.2,
  sprintPingEvery = 3;
export const crackTicks = 30,
  lockTicks = 20,
  duckTicks = 20;
export const briefTicks = 12 * tps,
  resultTicks = 7 * tps,
  pingTicks = 6 * tps,
  maxPings = 16;
export const spot = {
  range: 9,
  half: (14 * Math.PI) / 180,
  rate: (45 * Math.PI) / 180 / tps,
};
export const door = {
  closing: 6,
  locked: 9 * tps,
  cooldown: 12 * tps,
  max: 2,
};
// M2: Laser, Kameras, Wachen, Gadgets (Spec 1.4–1.6).
export const laserRules = {
  takt: 25, // Takt: jede Gruppe 2,5 s scharf
  warm: 8, // Vorwarnung: neue Gruppe flackert 0,8 s, ungefährlich
  cool: 40, // 4 s Abklingzeit nach jedem Musterwechsel
  alarm: 50, // 5 s Alarm nach Laserkontakt
};
export const alarmTurn = 1.5; // Scheinwerfer drehen im Alarm 1,5× schneller
export const camera = {
  range: 6,
  half: (22 * Math.PI) / 180,
  sweep: (45 * Math.PI) / 180, // Schwenk ±45° um die Grundausrichtung
  sweepTicks: 80, // von einem Anschlag zum anderen: 8 s
  rate: (40 * Math.PI) / 180 / tps, // harte Drehratenbegrenzung (40°/s)
  focusReach: (60 * Math.PI) / 180, // Fokus bis ±60° um die Grundausrichtung
  focusTicks: 6 * tps,
  focusCool: 10 * tps,
};
export const guardRules = {
  speed: 2.2,
  range: 3,
  half: (25 * Math.PI) / 180,
  stun: 3 * tps,
  contact: 1.0,
  dwell: 6,
};
export const gadgets = {
  decoys: 2,
  jams: 1,
  jamTicks: 6 * tps,
  decoyPings: 3,
};
export const guardCount = (participants: number) => (participants >= 5 ? 2 : 1);

export const durations = [150, 180, 240] as const;
export const targets = [2, 3, 4] as const;
export const maxPlayers = 6;
export const thiefOfflineTicks = 90 * tps;
export const handoverTicks = 8 * tps;

export function chargesFor(participants: number) {
  return participants <= 2 ? 2 : participants <= 4 ? 3 : 4;
}

export type Station = "S1" | "S2" | "K" | "T" | "L" | "W";
export const stationNames: Record<Station, string> = {
  S1: "Scheinwerfer West",
  S2: "Scheinwerfer Ost",
  K: "Kameras",
  T: "Türen",
  L: "Laser",
  W: "Wachen",
};
// Bündel laut Spec-Tabelle 1.8.
const table: string[][] = [
  ["S1 S2 K T L W"],
  ["S1 S2 K", "T L W"],
  ["S1 S2", "K L", "T W"],
  ["S1", "S2 K", "T L", "W"],
  ["S1", "S2", "K", "T L", "W"],
];
export const stations: Station[] = ["S1", "S2", "K", "T", "L", "W"];
export function bundles(n: number): Station[][] {
  if (n <= 0) return [];
  if (n >= stations.length)
    return Array.from({ length: n }, (_, i) => [stations[i % stations.length]]);
  const filtered = table[n - 1]
    .map((b) => b.split(" ").filter((s): s is Station => stations.includes(s as Station)))
    .filter((b) => b.length);
  if (filtered.length === n) return filtered;
  return Array.from({ length: n }, (_, i) =>
    stations.filter((_, j) => j % n === i),
  );
}

// Karte -------------------------------------------------------------------
export type Cell = { col: number; row: number };
export type Grid = {
  key: HeistMap;
  def: MapDef;
  tiles: string[]; // Zeichen je Index row * width + col
  vitrines: Cell[];
  doors: Cell[];
  exits: Cell[];
  entries: Cell[];
};
const grids = new Map<HeistMap, Grid>();
export function grid(key: HeistMap): Grid {
  let g = grids.get(key);
  if (g) return g;
  const def = maps[key];
  const tiles = def.rows.join("").split("");
  const find = (ch: string) =>
    tiles.flatMap((t, i) =>
      t === ch ? [{ col: i % width, row: Math.floor(i / width) }] : [],
    );
  g = {
    key,
    def,
    tiles,
    vitrines: find("v"),
    doors: find("D"),
    exits: find("X"),
    entries: find("E"),
  };
  grids.set(key, g);
  return g;
}
export function tile(g: Grid, col: number, row: number) {
  if (col < 0 || row < 0 || col >= width || row >= depth) return "#";
  return g.tiles[row * width + col];
}
export function roomOf(g: Grid, col: number, row: number) {
  const room = g.def.rooms.find(
    (r) => col >= r.c0 && col <= r.c1 && row >= r.r0 && row <= r.r1,
  );
  return room?.name ?? "Durchgang";
}

// Sichtlinien ---------------------------------------------------------------
export type Solid = (col: number, row: number) => boolean;
// Undurchsichtig sind Wände und geschlossene Türen. Vitrinen sind aus Glas.
export function opaque(g: Grid, closed: (doorIndex: number) => boolean): Solid {
  return (col, row) => {
    const t = tile(g, col, row);
    if (t === "#") return true;
    if (t !== "D") return false;
    const i = g.doors.findIndex((d) => d.col === col && d.row === row);
    return closed(i);
  };
}

// Amanatides-Woo-Rastertraversal. Ein Strahl exakt durch eine Ecke ist blockiert,
// wenn eine der beiden Eckkacheln undurchsichtig ist.
export function clearLine(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  solid: Solid,
) {
  let c = Math.floor(ax),
    r = Math.floor(az);
  const ec = Math.floor(bx),
    er = Math.floor(bz);
  const dx = bx - ax,
    dz = bz - az;
  const sc = Math.sign(dx),
    sr = Math.sign(dz);
  const tdc = dx ? Math.abs(1 / dx) : Infinity,
    tdr = dz ? Math.abs(1 / dz) : Infinity;
  let tmc = dx ? (sc > 0 ? c + 1 - ax : ax - c) * tdc : Infinity;
  let tmr = dz ? (sr > 0 ? r + 1 - az : az - r) * tdr : Infinity;
  for (let guard = 0; guard < 128; guard++) {
    if (c === ec && r === er) return true;
    if (Math.min(tmc, tmr) > 1) return true;
    if (Math.abs(tmc - tmr) < 1e-9) {
      if (solid(c + sc, r) || solid(c, r + sr)) return false;
      c += sc;
      r += sr;
      tmc += tdc;
      tmr += tdr;
    } else if (tmc < tmr) {
      c += sc;
      tmc += tdc;
    } else {
      r += sr;
      tmr += tdr;
    }
    if (solid(c, r)) return false;
  }
  return true;
}

// Laser ---------------------------------------------------------------------
export type LaserDef = Grid["def"]["lasers"][number];
// Mittelpunkt der Laserkante, auf die Kachel gerundet (Ping-Ort: verrät nicht, wo entlang des Strahls).
export function laserMid(l: LaserDef): Cell {
  const mid = Math.floor((l.from + l.to) / 2);
  return l.axis === "h" ? { col: mid, row: l.at - 1 } : { col: l.at - 1, row: mid };
}
// Hat die Strecke (x0,z0)→(x1,z1) die Laserkante überquert? Halboffene Seiten: ein Wechsel zählt genau einmal.
export function laserCrossed(
  l: LaserDef,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
) {
  const [a0, a1, b0, b1] = l.axis === "h" ? [z0, z1, x0, x1] : [x0, x1, z0, z1];
  if (a0 >= l.at === a1 >= l.at) return false;
  const k = (l.at - a0) / (a1 - a0);
  const along = b0 + (b1 - b0) * k;
  return along >= l.from && along <= l.to;
}
// Welche Gruppe ist gerade scharf? "warm" und gestörte Laser sind ungefährlich.
export function laserLive(l: LaserDef, index: number, lasers: { live: "A" | "B" | "warm"; jammed: number[] }) {
  return lasers.live === l.group && !lasers.jammed.includes(index);
}

export function angleDiff(a: number, b: number) {
  let d = (a - b) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return d;
}
export type Beam = { x: number; z: number; angle: number };
export function inCone(
  light: Beam,
  x: number,
  z: number,
  solid: Solid,
  range = spot.range,
  half = spot.half,
) {
  const dx = x - light.x,
    dz = z - light.z,
    d = Math.hypot(dx, dz);
  if (d > range) return false;
  if (d > 0.3 && Math.abs(angleDiff(Math.atan2(dz, dx), light.angle)) > half)
    return false;
  return clearLine(light.x, light.z, x, z, solid);
}
// Sichtbarer Fächer eines Lichts (für TV und Handys): Endpunkte von n+1 Strahlen.
export function fan(
  light: Beam,
  solid: Solid,
  n = 24,
  range = spot.range,
  half = spot.half,
) {
  const points: { x: number; z: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const a = light.angle - half + (2 * half * i) / n;
    const cx = Math.cos(a),
      cz = Math.sin(a);
    let lo = 0,
      hi = range;
    if (clearLine(light.x, light.z, light.x + cx * hi, light.z + cz * hi, solid))
      lo = hi;
    else
      for (let k = 0; k < 12; k++) {
        const mid = (lo + hi) / 2;
        if (
          clearLine(light.x, light.z, light.x + cx * mid, light.z + cz * mid, solid)
        )
          lo = mid;
        else hi = mid;
      }
    points.push({ x: light.x + cx * lo, z: light.z + cz * lo });
  }
  return points;
}

// Protokoll ----------------------------------------------------------------
export type PingKind = "schritt" | "glas" | "laser" | "sensor" | "sicht" | "kontakt";
export type Ping = {
  id: number;
  tick: number;
  kind: PingKind;
  col: number;
  row: number;
  room: string;
};
export type DoorState = "open" | "closing" | "locked" | "cooldown";
export type LaserPattern = "A" | "B" | "Takt";
export type CameraState = {
  id: string;
  angle: number;
  target: number;
  down: number; // Ticks, die die Kamera noch gestört ist
  focus: number; // Ticks, die der Fokus noch hält
  cool: number; // Ticks Abklingzeit des Fokus
};
export type LaserState = {
  pattern: LaserPattern;
  live: "A" | "B" | "warm";
  next?: "A" | "B"; // nur bei "warm": die flackernde Gruppe
  cool: number;
  jammed: number[]; // Indizes in def.lasers
};
export type GuardState = {
  id: number;
  x: number;
  z: number;
  col: number;
  row: number;
  yaw: number;
  stunned: boolean;
  goal?: Cell;
};
export type Outcome = "escaped" | "caught" | "timeout" | "aborted";
export type HeistMember = {
  seat: number;
  name: string;
  character: number;
  thief: boolean;
  stations: Station[];
  points: number;
};
// Serienstand aller Spieler (auch Zuschauer): öffentlich, enthält nichts über die laufende Runde.
export type BoardEntry = {
  seat: number;
  name: string;
  character: number;
  points: number;
  gain: number; // Punkte aus der gerade beendeten Runde (nur in result/finished)
  played: boolean; // war in dieser Serie schon Dieb (oder ist es gerade)
  role: "thief" | "security" | "watch";
};
// Vorschau der nächsten Runde (Rotation): wer wird Dieb, wer spielt, wer schaut zu.
export type NextRound = { round: number; thief: number; cast: number[]; watchers: number[] };
export type HeistPublic = {
  id: string;
  role: "host" | "security" | "spectator";
  map: HeistMap;
  phase: "setup" | "brief" | "heist" | "result" | "finished";
  round: number;
  rounds: number;
  tick: number;
  seconds: number;
  paused?: "host" | "dieb" | "team";
  waited?: number; // Sekunden, seit der Dieb getrennt ist
  target: number;
  loot: boolean[];
  exitOpen: boolean;
  charges: number;
  maxCharges: number;
  lock: number; // 0..1, nur > 0 während der Dieb erfasst ist
  duck: boolean;
  doors: { state: DoorState; ticks: number }[];
  lights: { id: Station; angle: number; target: number }[];
  cams: CameraState[];
  lasers: LaserState;
  guards: GuardState[];
  alarm?: { text: string; ticks: number };
  pings: Ping[];
  exposed?: { x: number; z: number; yaw: number };
  ticker?: { text: string; id: number };
  members: HeistMember[];
  watchers: number[];
  setup: { thief: number; random: boolean; seconds: number; target: number; rotation: boolean };
  board: BoardEntry[];
  ready: boolean; // Auflösung vorbei: Der Host darf weiter
  timeLeft?: number; // Restsekunden bei Rundenende (nur result/finished)
  next?: NextRound;
  outcome?: Outcome;
  reveal?: Cell[];
};
export type HeistThief = Omit<HeistPublic, "role"> & {
  role: "thief";
  self?: {
    x: number;
    z: number;
    yaw: number;
    sprint: boolean;
    crack: number;
    blocked: boolean;
  };
  route: Cell[];
  waypoints: Cell[];
  entry?: number;
  decoys: number; // verbleibende Köder
  jams: number; // verbleibende Störsender
  ownDecoys: number[]; // Ping-IDs eigener Köder
};
export type HeistView = HeistPublic | HeistThief;

export type HeistCommand =
  | { type: "thief"; seat: number }
  | { type: "random" }
  | { type: "seconds"; seconds: number }
  | { type: "target"; target: number }
  | { type: "map"; map: HeistMap }
  | { type: "rotation"; on: boolean }
  | { type: "watch"; seat: number; on: boolean }
  | { type: "begin" }
  | { type: "next" }
  | { type: "end" }
  | { type: "back" }
  | { type: "abort" }
  | { type: "entry"; entry: number }
  | { type: "route"; to: [number, number][]; append?: boolean }
  | { type: "stop" }
  | { type: "sprint"; on: boolean }
  | { type: "aim"; light: Station; angle: number }
  | { type: "lock"; door: number }
  | { type: "decoy"; room: string }
  | { type: "jam"; target: string }
  | { type: "focus"; camera: string; angle: number }
  | { type: "laser"; pattern: LaserPattern }
  | { type: "send"; guard: number; to: [number, number] };
