// Mikro-Aufgaben: erzeugen, prüfen, fürs Handy projizieren (Spec 2). Alles rein, der Zufall kommt aus dem Rng.
import {
  bar,
  barAt,
  dirs,
  items,
  paints,
  rivals,
  swipe,
  swipeDir,
  symbols,
  taskKinds,
  type ColorId,
  type Dir,
  type ItemId,
  type PotatoTask,
  type SymbolId,
  type TaskKind,
} from "../../shared/potato.ts";
import { shuffle, type Rng } from "../tavern/rng.ts";

export type Task = Exclude<PotatoTask, { kind: "math" }> | (Extract<PotatoTask, { kind: "math" }> & { correct: number });
export type Verdict = "hit" | "miss" | "void"; // void: ungültig, ohne Folgen

export function totalOf(task: Task) {
  if (task.kind === "math") return 3;
  return task.kind === "swipe" || task.kind === "order" ? task.want.length : 1;
}

// Nie zweimal hintereinander derselbe Typ bei derselben Person.
export function nextKind(rng: Rng, last?: TaskKind): TaskKind {
  const open = taskKinds.filter((kind) => kind !== last);
  return open[rng.int(open.length)];
}

export function makeTask(rng: Rng, kind: TaskKind): Task {
  if (kind === "color") return makeColor(rng);
  if (kind === "math") return makeMath(rng);
  if (kind === "swipe") {
    // Nie zweimal dieselbe Richtung hintereinander, sonst wirkte der zweite Schritt wie ein verschluckter erster.
    const want = shuffle<Dir>(rng, dirs).slice(0, 1 + rng.int(2));
    return { kind, want };
  }
  if (kind === "order") {
    const keys = shuffle(rng, Object.keys(symbols) as SymbolId[]).slice(0, 6);
    return { kind, want: shuffle(rng, keys).slice(0, 3 + rng.int(2)), keys };
  }
  if (kind === "item") {
    const tiles = shuffle(rng, Object.keys(items) as ItemId[]).slice(0, rng.int(2) ? 9 : 6);
    return { kind, want: tiles[rng.int(tiles.length)], tiles };
  }
  const from = (25 + rng.int(48)) / 100;
  return { kind, from, to: from + bar.width };
}

function makeColor(rng: Rng): Task {
  const count = 4 + rng.int(3);
  const tiles: ColorId[] = [];
  for (const id of shuffle(rng, Object.keys(paints) as ColorId[])) {
    const clash = rivals.some((pair) => pair.includes(id) && pair.some((other) => tiles.includes(other)));
    if (tiles.length < count && !clash) tiles.push(id);
  }
  return { kind: "color", want: tiles[rng.int(tiles.length)], tiles };
}

function makeMath(rng: Rng): Task {
  const plus = rng.int(2) === 0;
  const a = plus ? 2 + rng.int(11) : 5 + rng.int(16);
  // Plus bis 20, Minus ab 1; die zweite Zahl liegt immer zwischen 2 und 12.
  const b = 2 + rng.int(Math.min(11, plus ? 19 - a : a - 2));
  const right = plus ? a + b : a - b;
  const wrong = shuffle(rng, [-10, -3, -2, -1, 1, 2, 3, 10].map((off) => right + off).filter((n) => n >= 0));
  const options = shuffle(rng, [right, ...wrong.slice(0, 3)]);
  return { kind: "math", text: `${a} ${plus ? "+" : "−"} ${b}`, options, correct: options.indexOf(right) };
}

// Einzige Wertung. `done`: erledigte Schritte, `input` ist ungeprüft, `now` die Zeit seit Beginn von solve.
export function check(task: Task, done: number, input: Record<string, unknown>, now: number): Verdict {
  if (task.kind === "bar") {
    const { type, t } = input;
    if (type !== "stop" || typeof t !== "number" || !Number.isFinite(t)) return "void";
    // Es zählt, was am Handy zu sehen war, solange das mit WLAN-Latenz erklärbar ist.
    const at = barAt(Math.min(now + bar.early, Math.max(now - bar.late, t)));
    return at >= task.from - bar.slack && at <= task.to + bar.slack ? "hit" : "miss";
  }
  if (task.kind === "swipe") {
    const { type, dx, dy } = input;
    if (type !== "swipe" || typeof dx !== "number" || typeof dy !== "number") return "void";
    if (!(Math.abs(dx) <= swipe.limit && Math.abs(dy) <= swipe.limit)) return "void"; // auch NaN
    const dir = swipeDir(dx, dy);
    return !dir ? "void" : dir === task.want[done] ? "hit" : "miss";
  }
  const { type, pick } = input;
  const size = (task.kind === "math" ? task.options : task.kind === "order" ? task.keys : task.tiles).length;
  if (type !== "tap" || typeof pick !== "number" || !Number.isInteger(pick) || pick < 0 || pick >= size) return "void";
  if (task.kind === "math") return pick === task.correct ? "hit" : "miss";
  if (task.kind === "order") return task.keys[pick] === task.want[done] ? "hit" : "miss";
  return task.tiles[pick] === task.want ? "hit" : "miss";
}

export function projectTask(task: Task): PotatoTask {
  if (task.kind === "math") return { kind: "math", text: task.text, options: task.options };
  return task;
}
