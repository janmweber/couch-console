import type { BombMove, BombView } from "../../../shared/bomb.ts";
import { accepts, answer, moves } from "../../bombGen.ts";
import type { TurnAdapter, GameAction } from "../types.ts";

const slipPercent = 4; // So oft greift ein Bot daneben.

// Liest wie ein Mensch die Regel am Fernseher und lässt sich die Plaketten zurufen.
export const bomb: TurnAdapter<BombView> = {
  memory: () => undefined,
  cue({ game, seat }) {
    const me = game.team.find((m) => m.seat === seat);
    if (!me || game.paused) return;
    if (game.phase === "finale" && !me.holding) return { key: "hold", delay: "think" };
    if (game.phase === "armed" && !me.solved && !me.bypassed) return { key: "solve" + game.stage, delay: "solve" };
  },
  act({ game, seat, rng, screen, spoken }) {
    const send = (move: BombMove): GameAction => ["defuse", game.id, game.stage, move];
    if (game.phase === "finale") return send({ kind: "hold", down: true });
    const rule = screen?.rules?.find((r) => r.seat === seat)?.rule;
    const { module } = game;
    if (!rule || !module || !spoken) return;
    const badges = new Map(spoken);
    const task = { seat, rule, module };
    let move = answer(task, badges);
    if (rng.int(100) < slipPercent) {
      const wrong = moves(module).filter((m) => !accepts(task, badges, m));
      move = wrong[rng.int(wrong.length)] ?? move;
    }
    return move && send(move);
  },
};
