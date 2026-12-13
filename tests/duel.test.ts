import test from "node:test";
import assert from "node:assert/strict";
import { Duel } from "../src/server/duel.ts";

test("Fünf Runden mit Frühstart, konkurrierenden Eingaben und Zeitlimit", (t) => {
  const clock = t.mock.timers;
  clock.enable({ apis: ["setTimeout"] });
  const duel = new Duel(
    [
      { name: "Ada", seat: 1 },
      { name: "Ben", seat: 2 },
    ],
    () => {},
  );
  const s = duel.state;
  const scores = () => s.scores.map((p) => p.points);
  duel.press(1, "old", 1);
  duel.press(2, s.id, 0);
  duel.press(3, s.id, 1);
  assert(s.scores.every((p) => !p.early));
  duel.press(1, s.id, 1);
  clock.tick(5000);
  duel.press(1, s.id, 1);
  assert.equal(s.phase, "go");
  duel.press(2, s.id, 1);
  assert.deepEqual(scores(), [0, 1]);
  clock.tick(2400);
  assert.equal(s.round, 2);
  duel.press(1, s.id, 1);
  assert(s.scores.every((p) => !p.early));
  duel.press(1, s.id, 2);
  duel.press(2, s.id, 2);
  assert.equal(s.phase, "result");
  clock.tick(2400);
  assert.equal(s.round, 3);
  clock.tick(5000);
  assert.equal(s.phase, "go");
  clock.tick(5000);
  assert.equal(s.phase, "result");
  assert.equal(s.winner, undefined);
  assert.deepEqual(scores(), [0, 1]);
  for (const round of [4, 5]) {
    clock.tick(2400);
    clock.tick(5000);
    duel.press(1, s.id, round);
    duel.press(2, s.id, round);
    assert.equal(s.winner, 1);
  }
  clock.tick(2400);
  assert.equal(s.phase, "finished");
  duel.press(2, s.id, 5);
  assert.deepEqual(scores(), [2, 1]);
});

test("Reaktionszeit läuft ab dem Signal und friert beim ersten gültigen Druck ein", (t) => {
  const clock = t.mock.timers;
  clock.enable({ apis: ["setTimeout"] });
  let now = 100;
  t.mock.method(performance, "now", () => now);
  const duel = new Duel(
    [
      { name: "Ada", seat: 1 },
      { name: "Ben", seat: 2 },
    ],
    () => {},
  );
  const id = duel.state.id;
  assert.equal(duel.view().elapsedMs, undefined);
  clock.tick(5000);
  now += 159;
  assert.equal(duel.view().elapsedMs, 159);
  now += 86.4;
  duel.press(1, id, 1);
  now += 23;
  duel.press(2, id, 1);
  assert.equal(duel.view().elapsedMs, 245);
  assert.equal(duel.view().winner, 1);
  clock.tick(2400);
  assert.equal(duel.view().elapsedMs, undefined);
  duel.press(1, id, 2);
  duel.press(2, id, 2);
  assert.equal(duel.view().elapsedMs, undefined);
  clock.tick(2400);
  clock.tick(5000);
  now += 5000;
  duel.press(1, id, 3);
  assert.equal(duel.view().winner, undefined);
  assert.equal(duel.view().elapsedMs, undefined);
});
