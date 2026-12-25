import { randomInt } from "node:crypto";

// Zufallsquelle der Kneipe. Standard: node:crypto. Tests und Simulation geben einen Seed vor.
export type Rng = { int(max: number): number };

export const cryptoRng: Rng = { int: (max) => randomInt(max) };

// mulberry32 – nur für Tests und Simulation, nie für echte Partien.
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return {
    int(max) {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * max);
    },
  };
}

export function shuffle<T>(rng: Rng, list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const pick = <T>(rng: Rng, list: readonly T[]): T => list[rng.int(list.length)];
