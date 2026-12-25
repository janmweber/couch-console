import { visibleMs, type SwView } from "../../../shared/stopwatch.ts";
import type { Rng } from "../../tavern/rng.ts";
import { spread } from "../nav.ts";
import type { TurnAdapter } from "../types.ts";

type Memory = { tempo?: number };

// Annähernd normalverteilt mit Streuung 1.
const wobble = (rng: Rng) => Array.from({ length: 6 }, () => spread(rng, 1)).reduce((a, b) => a + b, 0) / Math.SQRT2;

// Blinde Stoppuhr: zählt ab der Blende im Kopf weiter, jeder Bot die ganze Partie lang etwas zu schnell oder zu langsam.
export const stopwatch: TurnAdapter<SwView, Memory> = {
  memory: () => ({}),
  cue({ game, seat, memory, rng }) {
    if (game.role !== "pad" || !game.blind || game.paused || game.targetMs === undefined) return;
    if (game.seats.find((s) => s.seat === seat)?.stopped !== false) return;
    memory.tempo ??= 0.04 * wobble(rng);
    const count = (game.targetMs - visibleMs) * (1 + memory.tempo + 0.04 * wobble(rng));
    return { key: `${game.step}stop`, delay: Math.max(0, count + 50 * wobble(rng)) };
  },
  act: ({ game }) => ["stopwatch", game.id, game.step, { type: "stop" }],
};
