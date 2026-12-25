import { tempos, type FlagsBeat, type FlagsView, type Side } from "../../../shared/flags.ts";
import type { Rng } from "../../tavern/rng.ts";
import { spread } from "../nav.ts";
import type { BotContext, TurnAdapter } from "../types.ts";

type Plan = { key: string; side: Side; delay: number };
// seen: zuletzt gewürfelte Bewegung. Je Bewegung wird nur einmal gewürfelt, weil `cue` bei jeder Ansicht erneut fragt.
type Memory = { seen?: string; plan?: Plan };

// Annähernd normalverteilt mit Streuung 1.
const wobble = (rng: Rng) => Array.from({ length: 6 }, () => spread(rng, 1)).reduce((a, b) => a + b, 0) / Math.SQRT2;

// Offener Takt, der Bot steht noch und hat noch nicht gedrückt.
function chance({ game }: BotContext<FlagsView, Memory>) {
  const { beat } = game;
  if (game.role !== "pad" || game.paused || !beat?.open || !game.me?.alive || game.me.press) return;
  return beat;
}

// Was der Bot auf die gerade sichtbaren Flaggen hin vorhat. Ohne Flagge oder bei beiden hält er still, meistens.
function planFor(key: string, { left, right }: FlagsBeat, tempo: number, rng: Rng): Plan | undefined {
  if (left === right && !(left && rng.int(100) < 8)) return;
  const slip = rng.int(50) === 0; // falsche Seite
  const first = left && right ? rng.int(2) === 0 : left !== slip;
  return {
    key,
    side: first ? "left" : "right",
    delay: Math.max(240, 380 + 0.17 * tempos[tempo - 1].window + 60 * wobble(rng)),
  };
}

// Shy Guy Says: sieht nur die eigene Ansicht und reagiert so schnell und so ungenau wie ein Mensch.
export const flags: TurnAdapter<FlagsView, Memory> = {
  memory: () => ({}),
  cue(ctx) {
    const beat = chance(ctx);
    if (!beat) return;
    const { game, memory, rng } = ctx;
    const { round, tempo } = game;
    const key = [round, beat.n, beat.moves].join(":");
    if (memory.seen !== key) {
      memory.seen = key;
      // Zieht der Ansager die Flagge zurück, fällt der Bot mit 6 % (Stufe 3) bis 18 % (Stufe 7) herein: Er behält sein
      // Vorhaben, und mit dem alten Schlüssel läuft auch der alte Timer weiter.
      const begun = memory.plan?.key === [round, beat.n, beat.moves - 1].join(":");
      const fooled = begun && rng.int(100) < 3 * (tempo - 1);
      if (!fooled) memory.plan = planFor(key, beat, tempo, rng);
    }
    return memory.plan;
  },
  act(ctx) {
    const { game, memory } = ctx;
    if (!chance(ctx) || !memory.plan) return;
    return ["flags", game.id, game.step, { type: "press", side: memory.plan.side }];
  },
};
