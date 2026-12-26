// UNO-Bot (Spec 4.5): spielt `suggest`, ruft UNO und erwischt Vergessliche. Sieht nur `view(seat)` und wählt nur, was
// `me.can` erlaubt. Ob er ruft oder erwischt, würfelt er je Ereignis genau einmal.
import type { UnoAction, UnoView } from "../../../shared/uno.ts";
import { suggest } from "../../uno/auto.ts";
import type { BotContext, BotCue, TurnAdapter } from "../types.ts";

type Plan = { n: number; act: boolean; delay: number };
type Memory = { call?: Plan; catch?: Plan }; // n = Nummer der Karte, die die Pflicht ausgelöst hat
type Context = BotContext<UnoView, Memory>;
type Move = { action: UnoAction; key: string; delay: BotCue["delay"] };

const calls = { chance: 88, from: 300, to: 900 };
const catches = { chance: 60, from: 500, to: 2_000 };

function plan({ memory, rng, pace }: Context, kind: keyof Memory, n: number, { chance, from, to }: typeof calls): Plan {
  if (memory[kind]?.n === n) return memory[kind];
  const delay = from + rng.int(to - from + 1);
  return (memory[kind] = { n, act: rng.int(100) < chance, delay: pace === "fast" ? delay / 2 : delay });
}

function choose(ctx: Context): Move | undefined {
  const { game, seat } = ctx;
  const { me, owed, paused, step } = game;
  if (paused || !me || me.spectator) return;
  if (owed && me.can.uno && owed.seat === seat) {
    const { act, delay } = plan(ctx, "call", owed.n, calls);
    if (act) return { action: { type: "uno" }, key: "uno" + owed.n, delay };
  } else if (owed && me.can.catch) {
    const { act, delay } = plan(ctx, "catch", owed.n, catches);
    if (act) return { action: { type: "catch", seat: owed.seat, n: owed.n }, key: "catch" + owed.n, delay };
  }
  const action = suggest(game);
  return action && { action, key: step + JSON.stringify(action), delay: "think" };
}

export const uno: TurnAdapter<UnoView, Memory> = {
  memory: () => ({}),
  cue(ctx) {
    const move = choose(ctx);
    return move && { key: move.key, delay: move.delay };
  },
  act(ctx) {
    const move = choose(ctx);
    return move && ["uno", ctx.game.id, ctx.game.step, move.action];
  },
};
