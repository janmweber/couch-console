import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { Kniffel } from "../src/server/kniffel.ts";
import {
  awayMs,
  bestClassic,
  bestOption,
  categories,
  classicOptions,
  classicTotals,
  emptyClassic,
  emptySheet,
  options,
  reactionMs,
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
function table(t: TestContext, values: number[], clock: 0 | 30 = 30, mode: "steal" | "classic" = "steal") {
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
  act(0, { type: "setup", setup: { mode, clock, length: "short", seats: [1, 2] } });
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
  assert.deepEqual({ ...view().last, n: 0 }, { n: 0, kind: "steal", seat: 2, category: "sixes", points: 24, from: 1, old: 18, kniffel: false });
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

test("Klassik: Oberteil-Bonus, Streichen und Autopilot-Wahl", () => {
  const sheet = emptyClassic();
  [3, 6, 9, 12, 15].forEach((p, i) => (sheet[categories[i]] = p));
  assert.equal(classicTotals(sheet, 0, "standard").upperPoints, 0, "62 reichen nicht");
  sheet.sixes = 18;
  assert.deepEqual(
    [classicTotals(sheet, 0, "standard").points, classicTotals(sheet, 0, "standard").bonus],
    [98, 35],
    "ab 63 gibt es +35",
  );
  assert.equal(classicTotals({ ...emptyClassic(), ones: 4, sixes: 30 }, 0, "short").upperPoints, 0);
  assert.equal(classicTotals({ ...emptyClassic(), fours: 20, sixes: 24 }, 2, "short").bonus, 35 + 100, "Kurz ab 42, Kniffel-Boni +50");

  const all = classicOptions([1, 1, 3, 4, 6], { ...emptyClassic(), ones: 2 });
  assert.equal(all.ones.kind, "taken");
  assert.deepEqual(all.large, { points: 0, kind: "strike" }, "0 Punkte im leeren Feld streichen");
  assert.equal(bestClassic(all), "chance", "meiste Punkte");
  const dead = classicOptions([1, 2, 4, 4, 6], { ...emptyClassic(), chance: 1, ones: 1, twos: 2, fours: 8, sixes: 6 });
  assert.equal(bestClassic(dead), "threes", "überall 0: erstes freies Feld streichen");
});

test("Klassik: eigener Block, Kniffel-Bonus, Streichen und geteilter Sieg", (t) => {
  const { game, act, roll, view, tick } = table(t, [6, 6, 6, 6, 6, /**/ 1, 2, 3, 4, 6, /**/ 6, 6, 6, 6, 6, /**/ 1, 1, 3, 4, 6], 0, "classic");
  const sheets = () => view().sheets!;
  roll(1);
  act(1, { type: "enter", category: "kniffel" });
  assert.deepEqual(view().last && { kind: view().last!.kind, kniffel: view().last!.kniffel }, { kind: "free", kniffel: true });
  assert.equal(sheets()[1].kniffel, 50);
  tick(stealMs);

  roll(2);
  act(2, { type: "enter", category: "large" });
  assert.equal(sheets()[2].large, 0, "1-2-3-4-6 ist keine Große Straße: Streichen trägt 0 ein");
  assert.equal(view().last?.kind, "strike");
  assert.equal(view().seats[1].points, 0);
  tick(stealMs);

  roll(1);
  act(1, { type: "enter", category: "sixes" });
  assert.deepEqual(view().last?.bonus, { kniffel: 50 }, "weiterer Kniffel bei Kniffel 50 bringt +50");
  assert.deepEqual([view().seats[0].points, view().seats[0].bonus], [130, 50]);
  assert.equal(view().sheet.sixes, null, "kein gemeinsamer Block in Klassik");
  tick(stealMs);

  roll(2);
  act(2, { type: "enter", category: "large" });
  assert.equal(view().phase, "turn", "belegte Felder lassen sich nicht noch einmal eintragen");
  act(2, { type: "enter", category: "sixes" });
  assert.equal(sheets()[2].sixes, 6, "eigener Block: das Sechser-Feld des anderen bleibt unberührt");
  assert.equal(sheets()[1].sixes, 30);
  assert.equal(game.view(1).sheets?.[2].sixes, 6, "Blöcke sind für alle sichtbar");
});

test("Klassik: nach festen Zügen endet die Partie, Gleichstand wird geteilt", (t) => {
  const { game, view, tick } = table(t, [], 30, "classic");
  let steps = 0;
  while (view().phase !== "finished" && steps++ < 20) tick(40_000);
  const end = view();
  assert.equal(end.phase, "finished");
  for (const seat of [1, 2]) {
    const sheet = end.sheets![seat];
    assert.equal(categories.filter((c) => sheet[c] !== null).length, 7, "7 Züge im kurzen Modus");
    const mine = end.seats.find((s) => s.seat === seat)!;
    const upper = classicTotals(sheet, 0, "short").upperPoints;
    assert.equal(mine.points, classicTotals(sheet, ((mine.bonus ?? 0) - upper) / 50, "short").points);
  }
  assert.deepEqual(end.winners, [1, 2], "gleiche Autopilot-Würfe, geteilter Sieg");
  game.dispose();
});

test("Offline-Frist: nach 10 s übernimmt der Autopilot, auch ohne Zugtimer; frühere Fristen und Rückkehr zählen", (t) => {
  const { act, offline, view, tick } = table(t, [2, 3, 4, 5, 6], 0);
  assert.equal(view().actor, 1);
  offline.add(1);
  tick(awayMs - 200);
  assert.equal(view().autopilot, false, "noch in der Frist");
  offline.delete(1);
  tick(30_000);
  assert.equal(view().autopilot, false, "Rückkehr setzt die Frist zurück");
  offline.add(1);
  tick(awayMs - 200);
  offline.delete(1);
  tick(100);
  offline.add(1);
  tick(awayMs - 200);
  assert.equal(view().autopilot, false, "unterbrochene Frist startet neu");
  tick(200);
  assert.equal(view().autopilot, true);
  assert.equal(view().phase, "rolling", "der Autopilot würfelt einmal");
  tick(rollMs);
  assert.equal(view().phase, "entry");
  assert.deepEqual(view().sheet.large, { seat: 1, points: 40 });
  // Wiederverbinden mit altem Schritt oder mitten im Autopilot ändert nichts mehr.
  const before = structuredClone(view().sheet);
  offline.delete(1);
  act(1, { type: "enter", category: "chance" });
  act(1, { type: "roll" });
  assert.deepEqual(view().sheet, before, "keine doppelte Aktion nach der Rückkehr");
  tick(stealMs);
  assert.equal(view().actor, 2);
  assert.equal(view().autopilot, false);
});

test("Offline-Frist: ein früherer Zeitablauf bleibt bestehen", (t) => {
  const { offline, view, tick } = table(t, [], 30);
  tick(25_000);
  offline.add(1);
  tick(5_000);
  assert.equal(view().autopilot, true, "nach 30 s statt 35 s");
});

test("Reaktionen: nur Wartende, 2 s Pause je Platz, der Verlauf geht nur an den Fernseher", (t) => {
  const { game, act, view, tick } = table(t, [], 0);
  const react = (seat: number, kind: unknown = "mies") => game.act(seat, -1, { type: "react", kind });
  react(1);
  react(0);
  react(2, "boese");
  assert.equal(view().reactions?.length, 0, "aktiver Spieler, Fernseher und Unsinn zählen nicht");
  react(2);
  react(2, "respekt");
  assert.equal(view().reactions?.length, 1, "Pause von 2 s");
  assert.equal(game.view(2).reactions, undefined);
  tick(reactionMs);
  react(2, "respekt");
  react(3, "glueck");
  assert.deepEqual(view().reactions?.map((r) => [r.seat, r.kind]), [[2, "mies"], [2, "respekt"], [3, "glueck"]]);
  game.act(4, -1, { type: "react", kind: "mies" }, { name: "Spät", character: 5 });
  assert.deepEqual(
    [view().reactions?.at(-1)?.name, view().reactions?.at(-1)?.character],
    ["Spät", 5],
    "wer später beitritt, erscheint mit Name und Figur",
  );
  act(1, { type: "roll" });
});
