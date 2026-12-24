import type { ScaleView } from "../../../shared/scale.ts";
import type { TurnAdapter } from "../types.ts";

// Augenmaß: loggt eine Reglerstellung zwischen 0,1 und 0,9 ein, am häufigsten nahe der Mitte.
export const scale: TurnAdapter<ScaleView> = {
  memory: () => undefined,
  // Das Fenster fehlt außerhalb der Tipprunde, bei Zuschauern und nach dem Einloggen.
  cue({ game }) {
    if (game.phase === "guess" && !game.paused && game.me?.window) return { key: String(game.step), delay: "think" };
  },
  act: ({ game, rng }) => [
    "scale",
    game.id,
    game.step,
    { type: "lock", s: 0.1 + (0.4 * (rng.int(1_001) + rng.int(1_001))) / 1_000 },
  ],
};
