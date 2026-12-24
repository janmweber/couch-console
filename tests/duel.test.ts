import test from "node:test";
import assert from "node:assert/strict";
import { Duel } from "../src/server/duel.ts";

function start() {
  const duel = new Duel(
    [
      { name: "Ada", seat: 1 },
      { name: "Ben", seat: 2 },
    ],
    () => {},
  );
  return { duel, s: duel.state, points: () => duel.state.scores.map((p) => p.points) };
}

test("Eine Runde: Frühstart, konkurrierende Eingaben, danach direkt der Endstand", (t) => {
  const clock = t.mock.timers;
  clock.enable({ apis: ["setTimeout"] });
  const { duel, s, points } = start();
  duel.press(1, "old", 1);
  duel.press(2, s.id, 0);
  duel.press(3, s.id, 1);
  assert(s.scores.every((p) => !p.early));
  duel.press(1, s.id, 1);
  assert.equal(s.scores[0].early, true);
  clock.tick(5000);
  duel.press(1, s.id, 1);
  assert.equal(s.phase, "go");
  duel.press(2, s.id, 1);
  assert.equal(s.phase, "finished");
  assert.equal(s.winner, 2);
  assert.deepEqual(points(), [0, 1]);
  duel.press(2, s.id, 1);
  clock.tick(20_000);
  assert.deepEqual([s.phase, s.round, points()], ["finished", 1, [0, 1]]);
});

test("Ohne Treffer endet die Partie punktlos: alle zu früh oder Zeit abgelaufen", (t) => {
  const clock = t.mock.timers;
  clock.enable({ apis: ["setTimeout"] });
  const early = start();
  early.duel.press(1, early.s.id, 1);
  early.duel.press(2, early.s.id, 1);
  assert.equal(early.s.phase, "finished");

  const late = start();
  clock.tick(5000);
  assert.equal(late.s.phase, "go");
  clock.tick(5000);
  assert.equal(late.s.phase, "finished");
  for (const { s, points } of [early, late]) {
    assert.equal(s.winner, undefined);
    assert.deepEqual(points(), [0, 0]);
  }
});

test("Reaktionszeit läuft ab dem Signal und friert beim ersten gültigen Druck ein", (t) => {
  const clock = t.mock.timers;
  clock.enable({ apis: ["setTimeout"] });
  let now = 100;
  t.mock.method(performance, "now", () => now);
  const { duel, s } = start();
  assert.equal(duel.view().elapsedMs, undefined);
  clock.tick(5000);
  now += 159;
  assert.equal(duel.view().elapsedMs, 159);
  now += 86.4;
  duel.press(1, s.id, 1);
  now += 23;
  duel.press(2, s.id, 1);
  assert.equal(duel.view().elapsedMs, 245);
  assert.equal(duel.view().winner, 1);

  // Ein Druck nach Ablauf der fünf Sekunden zählt nicht mehr.
  const late = start();
  clock.tick(5000);
  now += 5000;
  late.duel.press(1, late.s.id, 1);
  assert.equal(late.duel.view().winner, undefined);
  assert.equal(late.duel.view().elapsedMs, undefined);
});
