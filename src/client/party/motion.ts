// Ebbe & Flut: reine Bewegungsrechnung. 3D-Bretter und 2D-Karte lesen beide daraus, der Spielstand kommt immer vom Server.
import {
  fieldOf,
  flyMs,
  hopMs,
  shiftMs,
  swapMs,
  whirlMs,
  type BoardId,
  type PartyMove,
  type PartyNode,
  type PartySeat,
  type PartyView,
} from "../../shared/party.ts";

export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const smooth = (v: number) => {
  const k = clamp(v);
  return k * k * (3 - 2 * k);
};
// Feste Streuung ohne Zufall, 0..1
export const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

// ms in der laufenden Phase. Jede Ansicht bringt ihren Stand mit, dazwischen läuft die Uhr hier weiter.
export function createTimeline() {
  let last: PartyView | undefined;
  let base = 0;
  return (game: PartyView, now: number) => {
    if (game !== last) {
      last = game;
      base = now - game.elapsed;
    }
    return game.paused ? game.elapsed : now - base;
  };
}

/* Höhen */

export const waterLevel = { ebb: -0.55, flood: -0.08, volcano: -0.3, harbor: -1.1 } as const;
// Standhöhe der Figuren: Oberkante der Platte, auf Terrassen, Bohlen und Tempel gleichermaßen
export const groundOf = (board: BoardId, id: PartyNode) => fieldOf(board, id).y;

export type Spot = { x: number; y: number; z: number };
export const centerOf = (board: BoardId, id: PartyNode): Spot => {
  const { x, z } = fieldOf(board, id);
  return { x, y: groundOf(board, id), z };
};
const mixSpot = (a: Spot, b: Spot, k: number): Spot => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });
const heading = (a: Spot, b: Spot) => Math.atan2(b.x - a.x, b.z - a.z);

/* Figuren */

// Stehen mehrere auf einem Feld, rücken sie auseinander.
export function shift(index: number, count: number): { x: number; z: number } {
  if (count < 2) return { x: 0, z: 0 };
  const a = ((index + 0.5) / count) * 2 * Math.PI;
  return { x: 0.42 * Math.sin(a), z: 0.34 * Math.cos(a) };
}

export function standOf(game: PartyView, who: PartySeat, with_ = true): Spot {
  const { x, y, z } = centerOf(game.board.id, who.at);
  const here = game.seats.filter((s) => s.at === who.at && (with_ || s.seat === who.seat || s.seat !== game.walk?.seat));
  const d = shift(here.indexOf(who), here.length);
  return { x: x + d.x, y, z: z + d.z };
}

export type Walker = Spot & { lift: number; turn: number; hop: number; left: number }; // hop: 0..1 im Sprung

// Die laufende Figur: ein Hüpfer je Feld. Bergauf springt sie höher, damit sie über die nächste Stufe kommt.
export function walkerAt(game: PartyView, who: PartySeat, t: number): Walker | undefined {
  if (game.walk?.seat !== who.seat) return;
  const { path } = game.walk;
  const board = game.board.id;
  const i = Math.min(path.length - 1, Math.max(0, Math.floor(t / hopMs)));
  const k = clamp(t / hopMs - i);
  const a = i ? centerOf(board, path[i - 1]) : standOf(game, who);
  const b = centerOf(board, path[i]);
  return {
    ...mixSpot(a, b, smooth(k)),
    lift: 4 * k * (1 - k) * (0.5 + 0.12 * Math.hypot(b.x - a.x, b.z - a.z) + 0.4 * Math.abs(b.y - a.y)),
    turn: heading(a, b),
    hop: k,
    left: (game.left ?? 0) + path.length - i - (k >= 1 ? 1 : 0),
  };
}

// Der Weg zurück, entgegen der Laufrichtung: vom Feld `from` hinunter bis `to`.
export function trackBack(board: BoardId, { from, to }: PartyMove): PartyNode[] {
  const before = new Map<PartyNode, PartyNode | undefined>([[to, undefined]]);
  for (const id of before.keys()) {
    if (id === from) break;
    for (const next of fieldOf(board, id).next) if (!before.has(next)) before.set(next, id);
  }
  const track: PartyNode[] = [];
  for (let at: PartyNode | undefined = from; at !== undefined; at = before.get(at)) track.push(at);
  return track;
}

export type Drift = Spot & { turn: number; lift: number; flying: boolean; exact?: true }; // exact: ohne Nachziehen, etwa beim Sprung durch den Strudel
const slideFrom = 700, // erst bebt der Berg, dann rutschen die Figuren
  slideFor = 1_500;

// Strudel: Erst versinkt die Figur, dann taucht sie am Ziel auf. Zwischen beidem wechselt der Strudel den Ort.
export function whirlAt(game: PartyView, t: number): { at: Spot; open: number; arrived: boolean } | undefined {
  const { effect, phase, board } = game;
  if (phase !== "item" || effect?.kind !== "whirl") return;
  const half = whirlMs / 2;
  const arrived = t >= half;
  const k = arrived ? t - half : t;
  return { at: centerOf(board.id, arrived ? effect.to : effect.from), open: clamp(k / 250) * clamp((half - 80 - k) / 250), arrived };
}

// Figuren, die nicht selbst laufen: weggespült, abgerutscht, im Rückflug vom Gipfel, beim Tausch oder im Strudel.
export function driftAt(game: PartyView, who: PartySeat, t: number): Drift | undefined {
  const { effect, phase, board } = game;
  const end = standOf(game, who, false);
  if (phase === "fly" && effect?.kind === "fly" && effect.seat === who.seat) {
    const start = centerOf(board.id, effect.from);
    const k = clamp((t - 250) / (flyMs - 550));
    const s = smooth(k) * 0.55 + k * 0.45; // Absprung mit Schwung, weiche Landung
    const at = mixSpot(start, end, s);
    return { ...at, y: at.y + 4 * s * (1 - s) * 2.7, lift: 0, turn: heading(start, end), flying: k > 0 && k < 1 };
  }
  const whirl = whirlAt(game, t);
  if (whirl && effect?.kind === "whirl" && effect.seat === who.seat) {
    const half = whirlMs / 2;
    const down = whirl.arrived ? 1 - smooth((t - half - 200) / 550) : smooth((t - 250) / 600);
    const { x, y, z } = whirl.arrived ? end : whirl.at;
    return { x, y: y - 1.9 * down, z, lift: 0, turn: 11 * down, flying: down > 0.02, exact: true };
  }
  if ((phase === "item" || phase === "field") && effect?.kind === "swap") {
    const move = effect.moved.find((m) => m.seat === who.seat);
    if (!move) return;
    // Beide springen im hohen Bogen, wer es ausgelöst hat, etwas höher. So stoßen sie nicht zusammen.
    const start = centerOf(board.id, move.from);
    const k = clamp((t - 300) / (swapMs - 700));
    const s = smooth(k);
    const at = mixSpot(start, end, s);
    const high = Math.min(4.2, 1.2 + 0.24 * Math.hypot(end.x - start.x, end.z - start.z)) * (move.seat === effect.seat ? 1.25 : 0.85);
    return { ...at, y: at.y + 4 * s * (1 - s) * high, lift: 0, turn: heading(start, end), flying: k > 0 && k < 1 };
  }
  if (phase !== "shift" || (effect?.kind !== "tide" && effect?.kind !== "rumble")) return;
  const move = effect.moved.find((m) => m.seat === who.seat);
  if (!move) return;
  if (effect.kind === "tide") {
    const s = smooth(t / (shiftMs - 800));
    return { ...mixSpot(centerOf(board.id, move.from), end, s), lift: -0.55 * Math.sin(Math.PI * s), turn: 0, flying: false };
  }
  // Rutscht rücklings den Weg hinunter, den sie gekommen ist.
  const track = trackBack(board.id, move).map((id) => centerOf(board.id, id));
  track[track.length - 1] = end;
  const k = smooth((t - slideFrom) / slideFor);
  const u = k * (track.length - 1);
  const i = Math.min(track.length - 2, Math.floor(u));
  const rattle = t < slideFrom ? 0.05 * Math.abs(Math.sin(t / 28)) : k < 1 ? 0.08 * Math.abs(Math.sin(u * 9)) : 0;
  return { ...mixSpot(track[i], track[i + 1], u - i), lift: rattle, turn: heading(track[i + 1], track[i]), flying: false };
}

export const buildAt = 620; // Einzahlen und Sabotage: So lange dauert der Anlauf, dann ändert sich der Turm.

/* Perle */

// Wo die Leuchtperle steht: auf der Insel neben dem Feld Richtung Inselmitte, auf dem Vulkan rechts im Tempel.
export function pearlAt(board: BoardId, id: PartyNode): { x: number; z: number } {
  const { x, z } = fieldOf(board, id);
  if (board === "volcano") return { x: x + 1.6, z: z - 0.25 };
  const cx = x < 0 ? -7.6 : 7.6;
  const d = Math.hypot(cx - x, z);
  return { x: x + ((cx - x) / d) * 1.55, z: z - (z / d) * 1.55 };
}

/* Karte */

// Die 2D-Karte zeigt Höhe als Versatz nach oben, so liest sich der Aufstieg wie am Fernseher.
export const flatten = ({ x, y, z }: Spot): { x: number; y: number } => ({ x, y: z - 0.6 * Math.max(0, y - 0.06) });
export const flatOf = (board: BoardId, id: PartyNode) => flatten(centerOf(board, id));
