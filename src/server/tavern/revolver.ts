import type { Rng } from "./rng.ts";

export const chambers = 6;

// Die Kugelposition ist geheim und verlässt nie den Server. Öffentlich ist nur `pulls`.
export type Revolver = { chambers: boolean[]; pulls: number };

export function load(rng: Rng, bullets = 1): Revolver {
  const live = new Set<number>();
  while (live.size < Math.min(bullets, chambers)) live.add(rng.int(chambers));
  return {
    chambers: Array.from({ length: chambers }, (_, i) => live.has(i)),
    pulls: 0,
  };
}

// Ergebnis des nächsten Abzugs, ohne die Trommel zu bewegen.
export function peek(r: Revolver): "click" | "bang" {
  return r.chambers[r.pulls % chambers] ? "bang" : "click";
}

// Jeder Abzug rückt genau eine Kammer weiter.
export function pull(r: Revolver): "click" | "bang" {
  const result = peek(r);
  r.pulls++;
  return result;
}
