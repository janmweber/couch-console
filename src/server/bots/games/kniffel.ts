import {
  bestClassic,
  bestOption,
  diceCount,
  fixed,
  maxRolls,
  usable,
  type KniffelAction,
  type KniffelView,
} from "../../../shared/kniffel.ts";
import type { TurnAdapter } from "../types.ts";

// Hält die häufigste Augenzahl und trägt nach dem dritten Wurf das Beste ein, Fixwerte sofort.
function choose(game: KniffelView): KniffelAction | undefined {
  const { dice, options, rolls } = game;
  if (!rolls || !options) return { type: "roll" };
  const best = game.setup.mode === "classic" ? bestClassic(options) : bestOption(options);
  const values = dice.map((d) => d.value ?? 0);
  const count = (face: number) => values.filter((v) => v === face).length;
  const face = values.reduce((a, b) => (count(b) > count(a) || (count(b) === count(a) && b > a) ? b : a));
  const five = count(face) === diceCount;
  if (best && (rolls >= maxRolls || five || (fixed[best] && usable(options[best])))) return { type: "enter", category: best };
  // Fünf Gleiche ohne passendes Feld: alle noch einmal, sonst wäre kein Wurf mehr möglich.
  const die = dice.findIndex((d, i) => d.held !== (!five && values[i] === face));
  return die < 0 ? { type: "roll" } : { type: "hold", die };
}

export const kniffel: TurnAdapter<KniffelView> = {
  memory: () => undefined,
  cue({ game, seat }) {
    if (game.phase !== "turn" || game.paused || game.autopilot || game.actor !== seat) return;
    return { key: String(game.step), delay: choose(game)?.type === "hold" ? "tap" : "think" };
  },
  act({ game }) {
    const action = choose(game);
    return action && ["kniffel", game.id, game.step, action];
  },
};
