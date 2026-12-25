// Ein Takt des Ansagers. Gewürfelt wird erst im Moment des Signals, kommende Takte gibt es nicht (Spec 2.5).
import { sides, type FlagsKind, type Side, type Tempo } from "../../shared/flags.ts";
import type { Rng } from "../tavern/rng.ts";

export type Move = { at: number; left: boolean; right: boolean }; // at: ms nach der Bewegung davor
export type Beat = { kind: FlagsKind; side: Side; moves: readonly Move[] };

const pose = (at: number, ...up: Side[]): Move => ({ at, left: up.includes("left"), right: up.includes("right") });

// Unabhängig von allem Bisherigen, sonst ließe sich mitzählen. Im Stechen kommen nur echte Kommandos.
export function drawBeat(rng: Rng, { feints, mix, hold }: Tempo, sudden: boolean): Beat {
  const side = sides[rng.int(2)];
  const kind = !sudden && rng.int(100) < feints ? mix[rng.int(mix.length)] : "echt";
  switch (kind) {
    case "echt":
      return { kind, side, moves: [pose(0, side)] };
    case "zuck":
      return { kind, side, moves: [pose(0, side), pose(hold)] };
    case "wechsel":
      // `side` ist die zweite Seite, also die richtige
      return { kind, side, moves: [pose(0, side === "left" ? "right" : "left"), pose(hold, side)] };
    case "doppel":
      return { kind, side, moves: [pose(0, "left", "right")] };
  }
}
