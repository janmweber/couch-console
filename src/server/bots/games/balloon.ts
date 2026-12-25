import { balloons, type BalloonView } from "../../../shared/balloon.ts";
import type { Rng } from "../../tavern/rng.ts";
import { spread } from "../nav.ts";
import type { BotContext, TurnAdapter } from "../types.ts";

// Temperament: So weit wagt sich der Bot im Mittel in die Spanne hinein (vorsichtig, normal, gierig). Weil die Grenze
// darin gleichverteilt ist, ist das ungefähr seine Platz-Wahrscheinlichkeit.
const tempers = [0.1, 0.25, 0.4] as const;
const jitter = 0.08; // Streuung je Runde

type Memory = { hold: number; temper?: number }; // temper: einmal je Partie gezogen

// Annähernd normalverteilt mit Streuung 1.
const wobble = (rng: Rng) => Array.from({ length: 6 }, () => spread(rng, 1)).reduce((a, b) => a + b, 0) / Math.SQRT2;

// Nur in pump und nur mit offenem Versuch. Mehr als Ballon und eigenen Zustand gibt die Ansicht nicht her.
function chance({ game }: BotContext<BalloonView, Memory>) {
  if (game.role !== "pad" || game.phase !== "pump" || game.paused || !game.balloon) return;
  const state = game.me?.state;
  if (state === "ready" || state === "holding") return { state, balloon: balloons[game.balloon] };
}

// Balloon Burst: pumpt bis zu einem Punkt in der öffentlichen Spanne, den allein Temperament und Zufall bestimmen.
export const balloon: TurnAdapter<BalloonView, Memory> = {
  memory: () => ({ hold: 0 }),
  cue(ctx) {
    const now = chance(ctx);
    if (!now) return;
    const { game, memory, pace, rng } = ctx;
    if (now.state === "holding") return { key: `${game.step}up`, delay: memory.hold };
    return { key: `${game.step}down`, delay: pace === "fast" ? 100 + rng.int(300) : 200 + rng.int(700) };
  },
  act(ctx) {
    const now = chance(ctx);
    if (!now) return;
    const { game, memory, rng } = ctx;
    if (now.state === "holding") return ["balloon", game.id, game.step, { type: "up", holdMs: memory.hold }];
    const { minMs, maxMs } = now.balloon;
    memory.temper ??= tempers[rng.int(tempers.length)];
    const nerve = Math.min(0.9, Math.max(-0.1, memory.temper + jitter * wobble(rng)));
    memory.hold = Math.round(minMs + nerve * (maxMs - minMs));
    return ["balloon", game.id, game.step, { type: "down" }];
  },
};
