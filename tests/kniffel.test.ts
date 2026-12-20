import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { Kniffel } from "../src/server/kniffel.ts";
import {
  bestOption,
  categories,
  emptySheet,
  options,
  rollMs,
  score,
  stealMs,
  totals,
  turnsFor,
  type Category,
} from "../src/shared/kniffel.ts";

test("Alle 13 Kategorien werten Treffer und Nieten", () => {
  const cases: [Category, number[], number, number[]][] = [
    ["ones", [1, 1, 3, 4, 1], 3, [2, 3, 4, 5, 6]],
    ["twos", [2, 2, 3, 4, 1], 4, [1, 3, 4, 5, 6]],
    ["threes", [3, 3, 3, 4, 1], 9, [1, 2, 4, 5, 6]],
    ["fours", [4, 4, 3, 2, 1], 8, [1, 2, 3, 5, 6]],
    ["fives", [5, 5, 5, 5, 1], 20, [1, 2, 3, 4, 6]],
    ["sixes", [6, 6, 6, 4, 1], 18, [1, 2, 3, 4, 5]],
    ["three", [4, 2, 4, 1, 4], 15, [4, 4, 2, 2, 1]],
    ["four", [6, 6, 6, 1, 6], 25, [6, 6, 6, 1, 1]],
    ["house", [2, 5, 2, 5, 5], 25, [2, 2, 5, 5, 1]],
    ["small", [3, 4, 5, 6, 3], 30, [1, 2, 3, 5, 6]],
    ["large", [6, 2, 4, 3, 5], 40, [1, 2, 3, 4, 6]],
    ["kniffel", [3, 3, 3, 3, 3], 50, [3, 3, 3, 3, 4]],
    ["chance", [1, 2, 4, 6, 6], 19, []],
  ];
  assert.deepEqual(cases.map((c) => c[0]), [...categories]);
  for (const [category, hit, points, miss] of cases) {
    assert.equal(score(category, hit), points, category);
    assert.equal(score(category, miss), 0, category + " Niete");
  }
  assert.equal(score("house", [4, 4, 4, 4, 4]), 25, "fünf gleiche sind auch ein Full House");
  assert.equal(score("large", [4, 4, 4, 4, 4]), 0);
});

test("Klauen braucht strikt mehr, Siegel knackt nur ein Kniffel", () => {
  const sheet = emptySheet();
  sheet.sixes = { seat: 1, points: 12 };
  sheet.large = { seat: 1, points: 40 };
  sheet.house = { seat: 2, points: 25 };
  const kinds = (dice: number[]) => options(dice, sheet, 2);

  assert.equal(kinds([6, 6, 1, 2, 3]).sixes.kind, "low", "Gleichstand reicht nicht");
  assert.deepEqual(kinds([6, 6, 6, 2, 3]).sixes, { points: 18, kind: "steal", from: 1, old: 12 });
  assert.equal(options([6, 6, 6, 2, 3], sheet, 1).sixes.kind, "improve");
  assert.equal(kinds([1, 2, 3, 4, 5]).sixes.kind, "dud");
  assert.equal(kinds([2, 3, 4, 5, 6]).large.kind, "sealed", "gleiche Straße knackt nicht");

  const five = kinds([1, 1, 1, 1, 1]);
  assert.deepEqual(five.kniffel, { points: 50, kind: "free" }, "freies Kniffel-Feld bleibt wählbar");
  assert.deepEqual(five.large, { points: 40, kind: "crack", from: 1, old: 40 });
  assert.equal(five.house.kind, "sealed", "eigenes Siegel bleibt zu");
  assert.equal(five.small.kind, "dud", "freie Straße füllt ein Kniffel nicht");
  assert.equal(bestOption(five), "large", "Knacken bringt 80 Vorsprung");
});

// Partie mit vorgegebenen Würfen; nach der Liste fallen nur noch Einsen.
function table(t: TestContext, values: number[], clock: 0 | 30 = 30) {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const queue = [...values];
  const offline = new Set<number>();
  const game = new Kniffel(
    [1, 2, 3].map((seat) => ({ seat, name: "P" + seat, character: seat })),
    () => undefined,
    (seat) => !offline.has(seat),
    undefined,
    { int: (max) => (max === 6 ? (queue.shift() ?? 1) - 1 : 0) },
  );
  const act = (seat: number, action: unknown) => game.act(seat, game.view(0).step, action);
  act(0, { type: "setup", setup: { mode: "steal", clock, length: "short", seats: [1, 2] } });
  act(0, { type: "begin" });
  const roll = (seat: number) => {
    act(seat, { type: "roll" });
    t.mock.timers.tick(rollMs);
  };
  t.after(() => game.dispose());
  return { game, act, roll, offline, view: () => game.view(0), tick: (ms: number) => t.mock.timers.tick(ms) };
}

test("Zug: sperren, höchstens drei Würfe, klauen; Fremde und alte Schritte bleiben wirkungslos", (t) => {
  const { game, act, roll, view, tick } = table(t, [6, 6, 1, 2, 3, /**/ 6, 4, 5, /**/ 2, 2, /**/ 6, 6, 6, 6, 1], 0);
  assert.equal(view().actor, 1);
  act(1, { type: "enter", category: "chance" });
  act(2, { type: "roll" });
  act(3, { type: "roll" });
  assert.equal(view().phase, "turn", "vor dem Wurf, falscher Platz, Zuschauer");

  act(1, { type: "roll" });
  assert.equal(game.view(1).dice[0].value, null, "Handys sehen rollende Würfel nicht vorab");
  assert.equal(view().dice[0].value, 6);
  tick(rollMs);
  const old = view().step;
  for (const die of [0, 1, 9, "1"]) act(1, { type: "hold", die });
  roll(1);
  game.act(1, old, { type: "roll" });
  assert.deepEqual(view().dice.map((d) => d.value), [6, 6, 6, 4, 5], "gesperrte behalten ihren Wert");
  act(1, { type: "hold", die: 2 });
  roll(1);
  act(1, { type: "hold", die: 0 });
  act(1, { type: "roll" });
  assert.equal(view().rolls, 3);
  assert.equal(view().dice[0].held, true, "nach Wurf 3 ist das Sperren vorbei");
  act(1, { type: "enter", category: "kniffel" });
  assert.equal(view().phase, "turn", "Niete lässt sich nicht eintragen");
  act(1, { type: "enter", category: "sixes" });
  assert.equal(view().seats[0].points, 18);
  tick(stealMs);

  assert.equal(view().actor, 2);
  roll(2);
  act(2, { type: "enter", category: "sixes" });
  assert.deepEqual(view().seats.map((s) => s.points), [0, 24], "Vorbesitzer verliert die Punkte");
  assert.deepEqual({ ...view().last, n: 0 }, { n: 0, kind: "steal", seat: 2, category: "sixes", points: 24, from: 1, old: 18 });
});

test("Ohne nutzbares Feld endet der dritte Wurf als Niete, der Block bleibt", (t) => {
  const { game, act, roll, view } = table(t, [], 0);
  for (const c of categories) game.sheet[c] = { seat: 2, points: 30 };
  // Einsen sind ein Kniffel und würden knacken; also eigene Siegel und ein gewöhnlicher Wurf.
  for (const c of ["house", "small", "large", "kniffel"] as const) game.sheet[c] = { seat: 1, points: 25 };
  const before = structuredClone(game.sheet);
  roll(1);
  assert.equal(view().phase, "turn", "vor Wurf 3 darf weitergewürfelt werden");
  roll(1);
  act(1, { type: "roll" });
  roll(1);
  assert.equal(view().phase, "entry");
  assert.equal(view().last?.kind, "dud");
  assert.deepEqual(game.sheet, before);
});

test("Zeitablauf: Autopilot spielt die Partie bis zum festen Ende, ohne Fernseher steht sie still", (t) => {
  const { game, act, offline, view, tick } = table(t, [2, 3, 4, 5, 6]);
  offline.add(0);
  tick(60_000);
  assert.equal(view().paused, true);
  assert.equal(view().clock?.left, 30_000);
  offline.delete(0);
  tick(30_000);
  assert.equal(view().autopilot, true);
  act(1, { type: "roll" });
  tick(rollMs);
  assert.deepEqual(view().sheet.large, { seat: 1, points: 40 }, "bester Wurfwert wird eingetragen");

  const turns = turnsFor("short", 2) * 2;
  let steps = 0;
  while (view().phase !== "finished" && steps++ < turns + 2) tick(40_000);
  const end = view();
  assert.equal(end.phase, "finished");
  const best = Math.max(...end.seats.map((s) => s.points));
  assert.deepEqual(end.winners, end.seats.filter((s) => s.points === best).map((s) => s.seat));
  for (const s of end.seats) assert.equal(s.points, totals(game.sheet, s.seat).points);
});
