import test from "node:test";
import assert from "node:assert/strict";
import { Duel } from "../src/server/duel.ts";

const players = [
  { name: "Ada", seat: 1 },
  { name: "Ben", seat: 2 },
];

function start() {
  const duel = new Duel(() => players, () => {}, () => true);
  duel.begin();
  return { duel, s: duel.state, points: () => duel.state.scores.map((p) => p.points) };
}

test("Vorphase: Nur der Fernseher startet, mit mindestens zwei verbundenen Handys", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const roster = [...players];
  const offline = new Set([2]);
  let sent = 0;
  const duel = new Duel(() => roster, () => sent++, (seat) => !offline.has(seat));
  const { id } = duel.state;
  const seats = () => duel.view().scores.map((p) => p.seat);
  const phase = () => duel.view().phase;
  duel.command(0, id, { type: "begin" });
  duel.press(1, id, 1);
  t.mock.timers.tick(20_000);
  assert.deepEqual([phase(), seats(), sent], ["setup", [1, 2], 0]);
  roster.push({ name: "Cem", seat: 3 });
  assert.deepEqual(seats(), [1, 2, 3]);
  for (const junk of [null, 7, "begin", {}]) duel.command(0, id, junk);
  duel.command(1, id, { type: "begin" });
  duel.command(0, "alt", { type: "begin" });
  assert.equal(phase(), "setup");
  duel.command(0, id, { type: "begin" });
  // Wer beim Start fehlt oder später dazukommt, spielt erst in der nächsten Partie mit.
  roster.push({ name: "Dea", seat: 4 });
  assert.deepEqual([phase(), seats(), sent], ["waiting", [1, 3], 1]);
  duel.command(0, id, { type: "begin" });
  assert.equal(sent, 1);
});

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

test("Reaktionszeit läuft ab dem Signal und friert beim ersten gültigen Druck ein, jeder Platz bekommt seine eigene", (t) => {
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
  assert.deepEqual(s.scores.map((p) => [p.ms, p.points]), [[245, 1], [268, 0]]);
  assert.equal(s.phase, "finished");

  // Ein Druck nach Ablauf der fünf Sekunden zählt nicht mehr.
  const late = start();
  clock.tick(5000);
  now += 5000;
  late.duel.press(1, late.s.id, 1);
  assert.equal(late.duel.view().winner, undefined);
  assert.equal(late.duel.view().elapsedMs, undefined);
});

test("Nach dem ersten Treffer bleiben zwei Sekunden für die Zeiten der anderen", (t) => {
  const clock = t.mock.timers;
  clock.enable({ apis: ["setTimeout"] });
  let now = 100;
  t.mock.method(performance, "now", () => now);
  const roster = [...players, { name: "Cem", seat: 3 }];
  const offline = new Set<number>();
  const go = () => {
    offline.clear();
    const duel = new Duel(() => roster, () => {}, (seat) => !offline.has(seat));
    duel.begin();
    clock.tick(5000);
    return duel;
  };
  const hit = (duel: Duel, seat: number, after: number) => {
    now += after;
    duel.press(seat, duel.state.id, 1);
  };
  const times = (duel: Duel) => duel.state.scores.map((p) => p.ms);

  // Wer nicht drückt, hält die Runde höchstens zwei Sekunden auf und bleibt ohne Zeit. Doppelt drücken ändert nichts.
  const slow = go();
  hit(slow, 2, 200);
  hit(slow, 2, 50);
  hit(slow, 1, 50);
  now += 700;
  assert.deepEqual([slow.view().phase, slow.view().elapsedMs, slow.view().winner], ["go", 200, 2]);
  clock.tick(1999);
  assert.equal(slow.state.phase, "go");
  clock.tick(1);
  assert.equal(slow.state.phase, "finished");
  assert.deepEqual(times(slow), [300, 200, undefined]);
  assert.deepEqual(slow.state.scores.map((p) => p.points), [0, 1, 0]);
  hit(slow, 3, 10);
  assert.deepEqual(times(slow), [300, 200, undefined]);

  // Auf Getrennte wartet niemand, und die fünf Sekunden gelten auch nach einem späten Treffer.
  const gone = go();
  offline.add(3);
  hit(gone, 1, 200);
  assert.equal(gone.state.phase, "go");
  hit(gone, 2, 100);
  assert.equal(gone.state.phase, "finished");
  const late = go();
  hit(late, 1, 4500);
  clock.tick(500);
  assert.deepEqual([late.state.phase, times(late)], ["finished", [4500, undefined, undefined]]);
});
