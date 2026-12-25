// Ebbe & Flut: reine Bewegungsrechnung. 3D-Insel und 2D-Karte lesen beide daraus, der Spielstand kommt immer vom Server.
import { fieldOf, hopMs, isBridge, isSand, type PartyNode, type PartySeat, type PartyView } from "../../shared/party.ts";

export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const smooth = (v: number) => {
  const k = clamp(v);
  return k * k * (3 - 2 * k);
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

// Höhe der Felder. Die Sandbank liegt zwischen dem Wasserstand bei Ebbe und bei Flut.
export const waterLevel = { ebb: -0.55, flood: -0.08 } as const;
export const groundOf = (id: PartyNode) => (isSand(id) ? -0.17 : isBridge(id) ? 0.36 : 0.06);

export type Spot = { x: number; y: number; z: number };

// Stehen mehrere auf einem Feld, rücken sie auseinander.
export function shift(index: number, count: number): { x: number; z: number } {
  if (count < 2) return { x: 0, z: 0 };
  const a = ((index + 0.5) / count) * 2 * Math.PI;
  return { x: 0.42 * Math.sin(a), z: 0.34 * Math.cos(a) };
}

export function standOf(game: PartyView, who: PartySeat, with_ = true): Spot {
  const { x, z } = fieldOf(who.at);
  const here = game.seats.filter((s) => s.at === who.at && (with_ || s.seat === who.seat || s.seat !== game.walk?.seat));
  const d = shift(here.indexOf(who), here.length);
  return { x: x + d.x, y: groundOf(who.at), z: z + d.z };
}

export type Walker = Spot & { lift: number; turn: number; hop: number; left: number }; // hop: 0..1 im Sprung

// Die laufende Figur: ein Hüpfer je Feld.
export function walkerAt(game: PartyView, who: PartySeat, t: number): Walker | undefined {
  if (game.walk?.seat !== who.seat) return;
  const { path } = game.walk;
  const i = Math.min(path.length - 1, Math.max(0, Math.floor(t / hopMs)));
  const k = clamp(t / hopMs - i);
  const a = i ? { ...fieldOf(path[i - 1]), y: groundOf(path[i - 1]) } : standOf(game, who);
  const b = { ...fieldOf(path[i]), y: groundOf(path[i]) };
  const s = smooth(k);
  return {
    x: a.x + (b.x - a.x) * s,
    y: a.y + (b.y - a.y) * s,
    z: a.z + (b.z - a.z) * s,
    lift: 4 * k * (1 - k) * (0.5 + 0.12 * Math.hypot(b.x - a.x, b.z - a.z)),
    turn: Math.atan2(b.x - a.x, b.z - a.z),
    hop: k,
    left: (game.left ?? 0) + path.length - i - (k >= 1 ? 1 : 0),
  };
}

// Neben welchem Punkt die Perlmuschel steht: vom Feld aus Richtung Inselmitte.
export function pearlAt(id: PartyNode): { x: number; z: number } {
  const { x, z } = fieldOf(id);
  const cx = x < 0 ? -7.6 : 7.6;
  const d = Math.hypot(cx - x, z);
  return { x: x + ((cx - x) / d) * 1.55, z: z - (z / d) * 1.55 };
}
