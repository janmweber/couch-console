import type { BlastView } from "../../../shared/blast.ts";
import type { TurnAdapter } from "../types.ts";

// Bowser's Big Blast: wählt nach kurzer Bedenkzeit irgendeinen freien Zünder. Mehr gibt die Ansicht niemandem her.
export const blast: TurnAdapter<BlastView> = {
  memory: () => undefined,
  cue({ game, rng, pace }) {
    if (!game.me?.canPress) return;
    // Bei den letzten beiden Zündern zögern auch Menschen länger.
    const [min, max] = game.plungers.filter((p) => !p.used).length <= 2 ? [2_000, 4_500] : [1_200, 3_200];
    return { key: String(game.step), delay: (min + rng.int(max - min + 1)) * (pace === "fast" ? 0.4 : 1) };
  },
  act({ game, rng }) {
    if (!game.me?.canPress) return;
    const open = game.plungers.flatMap((p, i) => (p.used ? [] : [i]));
    return ["blast", game.id, game.step, { type: "press", plunger: open[rng.int(open.length)] }];
  },
};
