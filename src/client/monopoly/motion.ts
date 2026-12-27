// Monopoly: Bewegungen als reine Funktionen der Phasenzeit, ohne `three`.
import { boardSize, type MonopolyView, type Move, type Seat } from "../../shared/monopoly.ts";
import { standAt, tilePose, type Spot } from "./layout.ts";

export const clamp = (x: number, min = 0, max = 1) => Math.max(min, Math.min(max, x));
export const smooth = (x: number) => ((x = clamp(x)), x * x * (3 - 2 * x));

// Fortschritt der laufenden Phase (0..1). `at`: Ankunft der Ansicht, seitdem läuft die Uhr hier weiter.
export function progress({ clock, paused }: MonopolyView, at: number, now: number): number {
  if (!clock) return 1;
  return clamp((clock.total - clock.left + (paused ? 0 : now - at)) / clock.total);
}

const hopHeight = 0.45;
const jailHeight = 3.6;

export type Stride = Spot & {
  y: number;
  hop: number; // 0..1, wie weit über dem Boden
  squash: number; // 0..1, Stauchen bei Absprung und Landung
  yaw: number;
};

const heading = (a: Spot, b: Spot) => Math.atan2(b.x - a.x, b.z - a.z);

// Weg einer Figur: je Feld ein Hüpfer, ins Gefängnis ein hoher Bogen quer über die Stadt.
export function strideAt({ from, to, kind }: Move, start: Spot, end: Spot, p: number): Stride {
  if (kind === "jail") {
    const k = smooth(p);
    return {
      x: start.x + (end.x - start.x) * k,
      z: start.z + (end.z - start.z) * k,
      y: jailHeight * Math.sin(Math.PI * clamp(p)),
      hop: Math.sin(Math.PI * clamp(p)),
      squash: 0,
      yaw: heading(start, end) + 4 * Math.PI * k,
    };
  }
  const back = kind === "back";
  const count = (back ? from - to + boardSize : to - from + boardSize) % boardSize || boardSize;
  const s = clamp(p) * count;
  const leg = Math.min(count - 1, Math.floor(s));
  const at = (n: number): Spot =>
    n === 0 ? start : n === count ? end : tilePose((from + (back ? -n : n) + boardSize) % boardSize);
  const [a, b] = [at(leg), at(leg + 1)];
  const f = s - leg;
  const air = clamp((f - 0.14) / 0.72);
  const hop = Math.sin(Math.PI * air);
  return {
    x: a.x + (b.x - a.x) * air,
    z: a.z + (b.z - a.z) * air,
    y: hopHeight * hop,
    hop,
    squash: f < 0.14 ? 1 - f / 0.14 : f > 0.86 ? (f - 0.86) / 0.14 : 0,
    // Rückwärts bleibt der Blick nach vorn.
    yaw: heading(a, b) + (back ? Math.PI : 0),
  };
}

// Wo eine Figur steht oder hinzieht, für 3D-Brett und 2D-Ersatz gleich. `going`: ihr laufender Zug.
export function standing(game: MonopolyView, s: Seat): { spot: Spot; count: number; going?: Move } {
  const travel = game.phase === "moving" ? game.move : undefined;
  // Beim Ziehen steht schon das Ziel in der Ansicht, die Strafe aber erst nach der Ankunft.
  const jailed = (one: Seat) => one.jail !== undefined || (travel?.seat === one.seat && travel.kind === "jail");
  const mine = jailed(s);
  const mates = game.seats.filter((one) => one.out === undefined && one.tile === s.tile && jailed(one) === mine);
  const count = Math.max(1, mates.length);
  const place = Math.max(0, mates.findIndex((one) => one.seat === s.seat));
  return { spot: standAt(s.tile, place, count, mine), count, going: travel?.seat === s.seat ? travel : undefined };
}

// Kritisch gedämpfte Feder, exakt gerechnet und damit unabhängig von der Bildrate. `half`: Halbwertszeit in s.
export function spring(state: { x: number; v: number }, goal: number, dt: number, half: number) {
  const w = 1.678 / half;
  const d = state.x - goal;
  const c = state.v + w * d;
  const e = Math.exp(-w * dt);
  state.x = goal + (d + c * dt) * e;
  state.v = (state.v - w * c * dt) * e;
}
