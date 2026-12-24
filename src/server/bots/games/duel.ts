import type { DuelState } from "../../../shared/protocol.ts";
import type { TurnAdapter } from "../types.ts";

type Memory = { round: number; early: boolean };

// Reaktionsduell: drückt nach dem Signal, in etwa jeder zwanzigsten Runde zu früh.
export const duel: TurnAdapter<DuelState, Memory> = {
  memory: () => ({ round: 0, early: false }),
  cue({ game, seat, memory, rng }) {
    const me = game.scores.find((p) => p.seat === seat);
    if (!me || me.early || me.ms !== undefined) return;
    if (memory.round !== game.round) {
      memory.round = game.round;
      memory.early = rng.int(20) === 0;
    }
    if (game.phase === "go" || (game.phase === "waiting" && memory.early))
      return { key: game.round + game.phase, delay: "think" };
  },
  act: ({ game }) => ["press", game.id, game.round],
};
