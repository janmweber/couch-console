import { bar, barAt, dirs, type Dir, type PotatoTask, type PotatoView } from "../../../shared/potato.ts";
import type { Rng } from "../../tavern/rng.ts";
import type { TurnAdapter } from "../types.ts";

type Memory = { from?: number }; // von wem die Kartoffel zuletzt kam

// Denkzeit in ms und Fehlerquote in Prozent je Eingabe. Der Balken hat stattdessen eine Streuung.
const pace = {
  color: { min: 1_100, max: 2_200, slips: 6 },
  math: { min: 1_300, max: 2_600, slips: 10 },
  swipe: { min: 700, max: 1_300, slips: 5 },
  order: { min: 500, max: 900, slips: 6 },
  item: { min: 1_400, max: 3_000, slips: 8 },
} as const;
const spread = 220;
const study = 800; // so viel länger dauert der erste Tipp bei der Symbolfolge
const strokes: Record<Dir, [number, number]> = { up: [0, -140], down: [0, 140], left: [-140, 0], right: [140, 0] };
const recover = 600; // nach einem Fehler ist die Eingabe kurz gesperrt

// Bis der Marker das nächste Mal mitten in der Zone steht, frühestens nach einer kurzen Reaktionszeit.
function untilZone(task: Extract<PotatoTask, { kind: "bar" }>, elapsed: number, rng: Rng) {
  const middle = (task.from + task.to) / 2;
  let t = elapsed + 700;
  while (Math.abs(barAt(t) - middle) > 10 / bar.sweep) t += 10;
  return t - elapsed + rng.int(2 * spread + 1) - spread;
}

// Felder zur Auswahl und die Nummer des richtigen.
function choices(task: Exclude<PotatoTask, { kind: "bar" }>, done: number): { size: number; right: number } {
  if (task.kind === "swipe") return { size: dirs.length, right: dirs.indexOf(task.want[done]) };
  if (task.kind === "order") return { size: task.keys.length, right: task.keys.indexOf(task.want[done]) };
  if (task.kind === "color") return { size: task.tiles.length, right: task.tiles.indexOf(task.want) };
  if (task.kind === "item") return { size: task.tiles.length, right: task.tiles.indexOf(task.want) };
  const [a, sign, b] = task.text.split(" ");
  const result = sign === "+" ? Number(a) + Number(b) : Number(a) - Number(b);
  return { size: task.options.length, right: task.options.indexOf(result) };
}

// Heiße Kartoffel: löst die eigene Aufgabe mit kleinen Fehlern und wirft weiter, manchmal zurück an den Absender.
export const potato: TurnAdapter<PotatoView, Memory> = {
  memory: () => ({}),
  cue({ game, seat, memory, rng, pace: tempo }) {
    if (game.flight?.to === seat) memory.from = game.flight.from;
    const { me, doing, step } = game;
    if (game.paused || !me) return;
    const wait = (min: number, max: number) => (min + rng.int(max - min + 1)) * (tempo === "fast" ? 0.5 : 1);
    if (me.targets) return { key: String(step), delay: wait(500, 1_300) };
    if (!me.task || !doing) return;
    const { task } = me;
    const extra = task.kind === "order" && doing.done === 0 ? study : 0;
    const delay =
      task.kind === "bar"
        ? untilZone(task, game.elapsed, rng)
        : wait(pace[task.kind].min + extra, pace[task.kind].max + extra);
    return { key: [step, doing.done, doing.misses].join("/"), delay: doing.misses ? Math.max(recover, delay) : delay };
  },
  act({ game, memory, rng }) {
    const { me, doing, id, step } = game;
    if (me?.targets) {
      const { targets } = me;
      if (memory.from !== undefined && targets.includes(memory.from) && rng.int(3) === 0)
        return ["potato", id, step, { type: "throw", to: memory.from }];
      const there = targets.filter((seat) => game.seats.some((s) => s.seat === seat && s.online));
      const pool = there.length ? there : targets;
      return ["potato", id, step, { type: "throw", to: pool[rng.int(pool.length)] }];
    }
    if (!me?.task || !doing) return;
    const { task } = me;
    if (task.kind === "bar") return ["potato", id, step, { type: "stop", t: game.elapsed }];
    const { size, right } = choices(task, doing.done);
    const pick = rng.int(100) < pace[task.kind].slips ? (right + 1 + rng.int(size - 1)) % size : right;
    if (task.kind !== "swipe") return ["potato", id, step, { type: "tap", at: doing.done, pick }];
    const [dx, dy] = strokes[dirs[pick]];
    return ["potato", id, step, { type: "swipe", at: doing.done, dx, dy }];
  },
};
