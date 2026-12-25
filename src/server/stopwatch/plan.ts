// Blinde Stoppuhr: Was eine Runde ausmacht, rein aus dem Rng (Spec 1.3).
import { targets } from "../../shared/stopwatch.ts";
import type { Rng } from "../tavern/rng.ts";

// Ohne Wiederholung, solange es noch unbenutzte Zielzeiten gibt. Neustarts nach Ausfällen verbrauchen auch welche.
export function planTarget(rng: Rng, used: readonly number[]): number {
  const left = targets.filter((t) => !used.includes(t));
  const pool = left.length ? left : targets;
  return pool[rng.int(pool.length)];
}
