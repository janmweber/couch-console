import { tempos, type FlagsView, type Side } from "../../../shared/flags.ts";
import type { Rng } from "../../tavern/rng.ts";
import { spread } from "../nav.ts";
import type { BotContext, TurnAdapter } from "../types.ts";

// delay: Reaktionszeit, einmal je Bewegung gewürfelt, weil `cue` bei jeder Ansicht erneut fragt.
type Memory = { key?: string; side?: Side; delay: number };

// Annähernd normalverteilt mit Streuung 1.
const wobble = (rng: Rng) => Array.from({ length: 6 }, () => spread(rng, 1)).reduce((a, b) => a + b, 0) / Math.SQRT2;

// Offener Takt, der Bot steht noch und hat noch nicht gedrückt.
function chance({ game }: BotContext<FlagsView, Memory>) {
  const { beat } = game;
  if (game.role !== "pad" || game.paused || !beat?.open || !game.me?.alive || game.me.press) return;
  return beat;
}

// Shy Guy Says: sieht nur die eigene Ansicht und reagiert so schnell und so ungenau wie ein Mensch.
export const flags: TurnAdapter<FlagsView, Memory> = {
  memory: () => ({ delay: 0 }),
  cue(ctx) {
    const beat = chance(ctx);
    if (!beat) return;
    const { game, memory, rng } = ctx;
    const key = [game.round, beat.n, beat.moves].join(":");
    if (memory.key !== key) {
      memory.key = key;
      const slip = rng.int(50) === 0; // falsche Seite
      memory.side = beat.left !== slip ? "left" : "right";
      memory.delay = Math.max(240, 380 + 0.17 * tempos[game.tempo - 1].window + 60 * wobble(rng));
    }
    return { key, delay: memory.delay };
  },
  act(ctx) {
    const { game, memory } = ctx;
    if (!chance(ctx) || !memory.side) return;
    return ["flags", game.id, game.step, { type: "press", side: memory.side }];
  },
};
