import { grid } from "../../../shared/draw.ts";
import {
  brushes,
  inks,
  type Brush,
  type ScribbleAction,
  type ScribbleMask,
  type ScribbleStroke,
  type ScribbleView,
} from "../../../shared/scribble.ts";
import { packs, packsFor } from "../../scribble/words.ts";
import type { Rng } from "../../tavern/rng.ts";
import type { GameAction, TurnAdapter } from "../types.ts";

type Memory = { step: number; plan: ScribbleStroke[]; tried: Set<string> };

const guessMs = [10_000, 18_000] as const;
const insight = 5; // jeder so vielte Tipp passt zur Wortmaske, die übrigen sind geraten

// Kringel, Zickzack oder Kasten. Alle Punkte bleiben ganzzahlig auf dem Papier.
function stroke(rng: Rng): ScribbleStroke {
  const size = 90 + rng.int(200);
  const x = size + rng.int(grid - 2 * size);
  const y = size + rng.int(grid - 2 * size);
  const at = (dx: number, dy: number) => [Math.round(x + dx * size), Math.round(y + dy * size)];
  const shapes = [
    () => Array.from({ length: 29 }, (_, i) => at(Math.cos((i * Math.PI) / 14), Math.sin((i * Math.PI) / 14))),
    () => Array.from({ length: 8 }, (_, i) => at((2 * i) / 7 - 1, i % 2 ? 0.5 : -0.5)),
    () => [at(-1, -0.7), at(1, -0.7), at(1, 0.7), at(-1, 0.7), at(-1, -0.7)],
  ];
  return {
    c: rng.int(inks.length),
    w: rng.int(brushes.length) as Brush,
    p: shapes[rng.int(shapes.length)]().flat(),
  };
}

function fits(word: string, mask: ScribbleMask) {
  const chars = [...word];
  return (
    chars.length === mask.length &&
    mask.every((shown, i) => (shown === null ? /\p{L}/u.test(chars[i]) : shown === chars[i]))
  );
}

// skribbl.io: Zeichnet ein paar Formen und tippt Wörter aus den mitgelieferten Packs. Die Lösung kennt der Bot nie.
export const scribble: TurnAdapter<ScribbleView, Memory> = {
  memory: () => ({ step: -1, plan: [], tried: new Set() }),
  cue({ game, seat, memory, rng }) {
    const { me, phase, step } = game;
    if (!me || game.paused || game.waiting) return;
    const drawing = game.drawer === seat;
    if (phase === "choose") return drawing ? { key: String(step), delay: "think" } : undefined;
    if (phase !== "paint") return;
    if (memory.step !== step) {
      memory.step = step;
      memory.tried.clear();
      memory.plan = drawing ? Array.from({ length: 2 + rng.int(3) }, () => stroke(rng)) : [];
    }
    if (drawing) {
      const done = me.strokes?.length ?? 0;
      return done < memory.plan.length ? { key: step + "/" + done, delay: "think" } : undefined;
    }
    if (me.last?.result === "hit") return;
    const [min, max] = guessMs;
    return { key: step + "/" + (me.last?.n ?? 0), delay: min + rng.int(max - min + 1) };
  },
  act({ game, seat, memory, rng }) {
    const { me, phase } = game;
    if (!me) return;
    const send = (action: ScribbleAction): GameAction => ["scribble", game.id, game.step, action];
    if (game.drawer === seat) {
      if (phase === "choose" && me.options?.length)
        return send({ type: "choose", index: rng.int(me.options.length) });
      const at = me.strokes?.length ?? 0;
      const next = memory.plan[at];
      return phase === "paint" && next ? send({ type: "ink", at, from: 0, ...next }) : undefined;
    }
    if (phase !== "paint") return;
    const words = packsFor(packs, game.lang)
      .flatMap((p) => p.words)
      .filter((word) => !memory.tried.has(word));
    const fitting = rng.int(insight) ? [] : words.filter((word) => fits(word, game.mask ?? []));
    const list = fitting.length ? fitting : words;
    if (!list.length) return;
    const text = list[rng.int(list.length)];
    memory.tried.add(text);
    return send({ type: "guess", text });
  },
};
