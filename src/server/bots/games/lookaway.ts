import { dirs, leadOf, type LookDir, type LookView } from "../../../shared/lookaway.ts";
import type { Rng } from "../../tavern/rng.ts";
import type { TurnAdapter } from "../types.ts";

type Memory = { own?: LookDir; caller?: LookDir };

function weighted(rng: Rng, options: readonly LookDir[], weight: (dir: LookDir) => number) {
  const weights = options.map((d) => Math.max(1, Math.round(100 * weight(d))));
  let rest = rng.int(weights.reduce((a, b) => a + b, 0));
  return options[weights.findIndex((w) => (rest -= w) < 0)];
}

// Look Away: sieht nur, was alle sehen. Meidet wie ein Mensch die eigene letzte Richtung und die letzte des Ansagers.
export const lookaway: TurnAdapter<LookView, Memory> = {
  memory: () => ({}),
  cue({ game, seat, memory, rng, pace }) {
    if (game.look) {
      memory.caller = game.look.caller;
      memory.own = game.look.seats.find((l) => l.seat === seat)?.dir;
    }
    if (game.phase !== "choose" || game.paused) return;
    const me = game.seats.find((s) => s.seat === seat);
    if (!me?.alive || me.locked) return;
    // Rest des Auftakts, dann kurz zögern. Beides endet sicher vor „3!“.
    const wait = Math.max(0, leadOf(game.takt) - game.elapsed);
    return { key: String(game.step), delay: wait + (pace === "fast" ? 100 + rng.int(400) : 300 + rng.int(1_900)) };
  },
  act({ game, memory, rng }) {
    const open = dirs.filter((d) => !game.blocked.includes(d));
    const dir = weighted(rng, open, (d) => (d === memory.own ? 0.5 : 1) * (d === memory.caller ? 0.5 : 1));
    return ["lookaway", game.id, game.step, { type: "look", dir }];
  },
};
