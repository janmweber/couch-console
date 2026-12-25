// Ein Takt des Ansagers. Gewürfelt wird erst im Moment des Signals, kommende Takte gibt es nicht (Spec 2.5).
import { sides, type FlagsKind, type Side } from "../../shared/flags.ts";
import type { Rng } from "../tavern/rng.ts";

export type Move = { at: number; left: boolean; right: boolean }; // at: ms nach der Bewegung davor
export type Beat = { kind: FlagsKind; side: Side; moves: readonly Move[] };

// Unabhängig von allem Bisherigen, sonst ließe sich mitzählen.
export function drawBeat(rng: Rng): Beat {
  const side = sides[rng.int(2)];
  return { kind: "echt", side, moves: [{ at: 0, left: side === "left", right: side === "right" }] };
}
