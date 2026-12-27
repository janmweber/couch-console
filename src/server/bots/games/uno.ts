// UNO-Bot (Spec 4.5). Sieht nur `view(seat)` und wählt nur, was `me.can` erlaubt; die Kartenwahl steht in `uno/auto.ts`.
// Rangfolge: Zwischenwerfen → UNO rufen → Erwischen → eigener Zug. Jede Zufallsentscheidung fällt einmal je Ereignis.
// Jede Phase des Spiels hat eine Frist, ein Bot kann es also nie anhalten.
import type { UnoAction, UnoView } from "../../../shared/uno.ts";
import { suggest, unwise } from "../../uno/auto.ts";
import type { BotContext, BotCue, TurnAdapter } from "../types.ts";

type Plan = { n: number; act: boolean; delay: number };
type Kind = "jump" | "call" | "catch";
// n = Nummer der obersten Karte bzw. der Karte, die die Rufpflicht ausgelöst hat. roll entscheidet Gleichstände je Schritt.
type Memory = Partial<Record<Kind, Plan>> & { roll?: { step: number; value: number } };
type Context = BotContext<UnoView, Memory>;
type Move = { action: UnoAction; key: string; delay: BotCue["delay"] };

const jumpIns = { chance: 75, from: 500, to: 1_300 };
const calls = { chance: 88, from: 300, to: 900 };
const catches = { chance: 60, from: 500, to: 2_000 };

function plan({ memory, rng, pace }: Context, kind: Kind, n: number, { chance, from, to }: typeof calls): Plan {
  const known = memory[kind];
  if (known?.n === n) return known;
  const delay = from + rng.int(to - from + 1);
  return (memory[kind] = { n, act: rng.int(100) < chance, delay: pace === "fast" ? delay / 2 : delay });
}

function choose(ctx: Context): Move | undefined {
  const { game, seat, memory, rng } = ctx;
  const { me, owed, paused, step, top } = game;
  if (paused || !me || me.spectator || !top) return;

  const jump = me.hand.find((c) => me.can.jump.includes(c.id));
  if (jump && !unwise(game, jump)) {
    const { act, delay } = plan(ctx, "jump", top.n, jumpIns);
    if (act) return { action: { type: "play", card: jump.id, on: top.n }, key: "jump" + top.n, delay };
  }
  if (owed && me.can.uno && owed.seat === seat) {
    const { act, delay } = plan(ctx, "call", owed.n, calls);
    if (act) return { action: { type: "uno" }, key: "uno" + owed.n, delay };
  } else if (owed && me.can.catch) {
    const { act, delay } = plan(ctx, "catch", owed.n, catches);
    if (act) return { action: { type: "catch", seat: owed.seat, n: owed.n }, key: "catch" + owed.n, delay };
  }
  // 840 ist durch 1 bis 8 teilbar, jeder Gleichstand wird also fair gelöst.
  if (memory.roll?.step !== step) memory.roll = { step, value: rng.int(840) };
  const action = suggest(game, memory.roll.value);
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
