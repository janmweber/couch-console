import { idealMs, inputOf, type PinView } from "../../../shared/pinpoint.ts";
import type { Rng } from "../../tavern/rng.ts";
import { spread } from "../nav.ts";
import type { BotContext, TurnAdapter } from "../types.ts";

type Memory = { hold?: number };

// Annähernd normalverteilt mit Streuung 1.
const wobble = (rng: Rng) => Array.from({ length: 6 }, () => spread(rng, 1)).reduce((a, b) => a + b, 0) / Math.SQRT2;

// Nur in play und nur mit offenem Versuch. Probelauf und Ziel liest der Bot wie alle am Tisch vom Fernseher ab.
function chance({ game, screen }: BotContext<PinView, Memory>) {
  if (game.role !== "pad" || game.phase !== "play" || game.paused || screen?.role !== "tv") return;
  const { clock, demo, facts, target, discipline } = screen;
  const state = game.me?.state;
  if (!discipline || !demo || !facts || target === undefined || clock?.startAt === undefined) return;
  if (state !== "ready" && state !== "holding") return;
  return { discipline, state, ideal: idealMs({ demo, facts, target }), wait: clock.startAt - clock.now };
}

// Punktlandung: schätzt die richtige Zeit und trifft sie so ungenau wie ein Mensch, mit gelegentlichem Absturz.
export const pinpoint: TurnAdapter<PinView, Memory> = {
  memory: () => ({}),
  cue(ctx) {
    const now = chance(ctx);
    if (!now) return;
    const { game, memory, pace, rng } = ctx;
    if (inputOf[now.discipline] === "tap")
      return { key: `${game.step}tap`, delay: Math.max(0, now.wait + now.ideal - 60 + 60 * wobble(rng)) };
    if (now.state === "holding") return { key: `${game.step}up`, delay: memory.hold ?? 0 };
    const patience = pace === "fast" ? 200 + rng.int(600) : 500 + rng.int(2_000);
    return { key: `${game.step}down`, delay: Math.max(0, now.wait) + patience };
  },
  act(ctx) {
    const now = chance(ctx);
    if (!now) return;
    const { game, memory, rng } = ctx;
    if (inputOf[now.discipline] === "tap") return ["pinpoint", game.id, game.step, { type: "tap" }];
    if (now.state === "holding") return ["pinpoint", game.id, game.step, { type: "up", holdMs: memory.hold ?? 0 }];
    // Beim Einschenken sind Bots vorsichtiger, dort droht das Überlaufen.
    const careful = now.discipline === "glass" ? 0.94 : 1;
    memory.hold = Math.max(200, now.ideal * (careful + 0.07 * wobble(rng)));
    return ["pinpoint", game.id, game.step, { type: "down" }];
  },
};
