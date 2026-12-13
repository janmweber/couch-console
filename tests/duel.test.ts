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
