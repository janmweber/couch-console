// Perfect Slice (Spec docs/perfect-slice-spec.md, 7): Katalog, Geometrie, Wertung, Ablauf, Geheimhaltung, Ausfälle.
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { area, split } from "../src/server/slice/geometry.ts";
import { Slice, type SliceCarry } from "../src/server/slice/slice.ts";
import { seeded } from "../src/server/tavern/rng.ts";
import {
  countdownMs,
  cutMs,
  field,
  graceMs,
  isPerfect,
  lateMs,
  pointsFor,
  posed,
  resumeMs,
  revealPlan,
  roundEndMs,
  type Pt,
  type SliceLine,
} from "../src/shared/slice.ts";
import { sliceShapeIds, sliceShapes } from "../src/shared/sliceShapes.ts";

const middle: SliceLine = [500, 0, 500, 1000]; // geht immer durch die Figur
const beside: SliceLine = [5, 0, 5, 1000]; // geht immer vorbei
const spectator = 9;

// Partie mit drei Handys, deren Verbindungen der Test schaltet. Platz 0 ist der Fernseher.
function table(t: TestContext, carry?: SliceCarry, seed = 1) {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const online = new Set([0, 1, 2, 3]);
  const people = [1, 2, 3].map((seat) => ({ seat, name: "P" + seat, character: seat }));
  const game = new Slice(() => people, () => undefined, (seat) => online.has(seat), carry, seeded(seed));
  t.after(() => game.dispose());
  const wait = (ms: number) => t.mock.timers.tick(ms);
  const cut = (seat: number, line: unknown = middle, step = game.step) => game.act(seat, step, { type: "cut", line });
  return { game, online, wait, cut };
}
function started(t: TestContext, carry?: SliceCarry, seed?: number) {
  const all = table(t, carry, seed);
  all.game.act(0, all.game.step, { type: "begin" });
  all.wait(countdownMs);
  assert.equal(all.game.phase, "cut");
  return all;
}
const plan = revealPlan([1, 2, 3].map((seat) => ({ seat, points: 0 })));

test("Katalog: jede Figur ist ein einfaches Vieleck, groß genug und in jeder Lage im Feld", () => {
  assert.equal(sliceShapeIds.length, 24);
  assert.equal(new Set(Object.values(sliceShapes).map((s) => s.name)).size, 24);
  const turn = (a: Pt, b: Pt, c: Pt) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (const shape of sliceShapeIds) {
    const poly = posed({ shape, angle: 0 });
    const n = poly.length;
    assert(n >= 7 && n <= 70, `${shape}: ${n} Punkte`);
    assert(area(poly) >= 120_000, `${shape}: zu klein`);
    for (let i = 0; i < n; i++) {
      const [a, b] = [poly[i], poly[(i + 1) % n]];
      assert(Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.5, `${shape}: doppelter Punkt ${i}`);
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue; // Nachbarkante
        const [c, d] = [poly[j], poly[(j + 1) % n]];
        assert(!(turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0), `${shape}: Kanten ${i} und ${j} kreuzen sich`);
      }
    }
    for (const angle of [0, 37, 90, 211, 303])
      for (const [x, y] of posed({ shape, angle })) assert(x >= 0 && x <= field && y >= 0 && y <= field, `${shape} bei ${angle}°`);
  }
});

test("Geometrie: Anteile sind exakt, auch wenn eine konkave Figur zerfällt", () => {
  const square: Pt[] = [[0, 0], [1000, 0], [1000, 1000], [0, 1000]];
  assert.equal(split(square, [500, 0, 500, 1000]), 500);
  assert.equal(split(square, [250, 0, 250, 1000]), 250);
  assert.equal(split(square, [250, 1000, 250, 0]), 750);
  assert.equal(split(square, [0, 0, 1000, 1000]), 500);
  assert.deepEqual([split(square, [-50, 0, -50, 900]), split(square, [-50, 900, -50, 0])], [0, 1000]);
  // U-Form: Oberhalb liegen zwei getrennte Beine, zusammen ein Drittel der Fläche.
  const u: Pt[] = [[0, 0], [200, 0], [200, 600], [400, 600], [400, 0], [600, 0], [600, 800], [0, 800]];
  assert.equal(split(u, [600, 300, 0, 300]), 333);
  assert.equal(split(u, [0, 300, 600, 300]), 667);
});

test("Wertung und Eingaben: Punkte, Abzeichen, genau ein gültiger Schnitt", (t) => {
  assert.deepEqual([500, 490, 450, 400].map(pointsFor), [1000, 886, 531, 262]);
  assert.equal(pointsFor(400), pointsFor(600));
  assert.deepEqual([495, 496, 504, 505].map(isPerfect), [false, true, true, false]);

  const { game, cut } = started(t);
  const locked = () => game.view(0).seats.filter((s) => s.locked).map((s) => s.seat);
  for (const line of [undefined, "x", [1, 2, 3], [500, 0, 500, 100], [NaN, 0, 500, 900], [0, 0, Infinity, 0], [0, 0, 9000, 0], ["0", 0, 500, 900]])
    cut(1, line === undefined ? null : line);
  cut(1, middle, game.step - 1);
  cut(spectator);
  cut(0);
  assert.deepEqual(locked(), []);

  const { figure } = game.view(1);
  cut(1);
  cut(1, beside); // zweiter Versuch
  cut(2, beside);
  assert.deepEqual(locked(), [1, 2]);
  cut(3, [500, 1000, 500, 0]);
  assert.equal(game.phase, "reveal");
  const [one, two, three] = game.view(0).results!;
  const share = split(posed(figure!), middle);
  assert.deepEqual([one.outcome, one.share, one.points, one.winner], ["cut", share, pointsFor(share), true]);
  assert.deepEqual([two.outcome, two.share, two.points, two.winner], ["miss", undefined, 0, false]);
  assert.deepEqual([three.share, three.points, three.winner], [1000 - share, one.points, true]);
});

test("Ablauf: eine Runde endet direkt im Endstand, mehrere zeigen Zwischenstände, keine Figur kommt doppelt", (t) => {
  const single = started(t);
  const first = single.game.view(0).figure!.shape;
  for (const seat of [1, 2, 3]) single.cut(seat);
  assert(single.game.view(0).seats.every((s) => s.points === 0));
  single.wait(plan.settleAt);
  const { results, seats } = single.game.view(0);
  assert.deepEqual(seats.map((s) => s.points), results!.map((r) => r.points));
  single.wait(plan.total - plan.settleAt);
  assert.equal(single.game.phase, "finished");

  // Revanche: neue Partie, Punkte bei 0, Figuren aus dem Rest des Beutels
  const carry = single.game.carry();
  assert.equal(carry.last, first);
  assert(!carry.bag.includes(first));
  t.mock.timers.reset();
  const { game, cut, wait } = started(t, { ...carry, rounds: 3 }, 2);
  const seen = [first];
  for (let round = 1; round <= 3; round++) {
    assert.equal(game.round, round);
    seen.push(game.view(0).figure!.shape);
    for (const seat of [1, 2, 3]) cut(seat);
    wait(plan.total);
    if (round === 3) break;
    assert.equal(game.phase, "roundEnd");
    wait(roundEndMs);
    assert.equal(game.phase, "countdown");
    wait(countdownMs);
  }
  assert.equal(game.phase, "finished");
  assert.equal(new Set(seen).size, 4);
});

test("Zero-Leak: Vor der Auflösung verrät keine Ansicht Figur, Schnitt oder Ergebnis", (t) => {
  const early = table(t);
  early.game.act(0, 0, { type: "begin" });
  assert.equal(early.game.phase, "countdown");
  for (const seat of [0, 1, spectator]) assert(!("figure" in early.game.view(seat)));
  t.mock.timers.reset();

  // Gleiche Partie, andere Schnitte: Alle Ansichten bleiben bis auf die ID gleich.
  const views = [middle, beside].map((line) => {
    const { game, cut } = started(t, undefined, 5);
    cut(1, line);
    cut(2, line);
    const seen = [0, 1, 2, 3, spectator].map((seat) => ({ ...game.view(seat), id: "" }));
    t.mock.timers.reset();
    return seen;
  });
  assert.deepEqual(views[0], views[1]);
  assert.doesNotMatch(JSON.stringify(views[0]), /"(results|line|share|outcome|cuts)"/);
  assert.deepEqual(views[0].map((v) => v.me?.locked), [undefined, true, true, false, undefined]);

  // In der Auflösung kennt erst nur der Fernseher die Ergebnisse.
  const { game, cut, wait } = started(t);
  for (const seat of [1, 2, 3]) cut(seat);
  wait(plan.settleAt - 100);
  assert.equal(game.view(0).results?.length, 3);
  for (const seat of [1, spectator]) assert(!("results" in game.view(seat)) && game.view(seat).elapsed === undefined);
  wait(100);
  for (const seat of [1, spectator]) assert.equal(game.view(seat).results?.length, 3);
});

test("Ausfälle: Zeitablauf, getrenntes Handy, Pause des Fernsehers und Rückkehr", (t) => {
  const idle = started(t);
  idle.wait(cutMs + lateMs - 100);
  assert.equal(idle.game.phase, "cut");
  idle.wait(100);
  assert.equal(idle.game.phase, "reveal");
  assert(idle.game.view(0).results!.every((r) => r.outcome === "none" && r.points === 0 && !r.winner));
  t.mock.timers.reset();

  // Ein getrenntes Handy hält die anderen nur kurz auf, ein schon gesetzter Schnitt zählt weiter.
  const lost = started(t);
  lost.cut(1);
  lost.online.delete(1);
  lost.online.delete(3);
  lost.cut(2);
  lost.wait(graceMs - 100);
  assert.equal(lost.game.phase, "cut");
  lost.online.add(1);
  assert.equal(lost.game.view(1).me?.locked, true);
  lost.cut(1, beside);
  lost.wait(100);
  assert.equal(lost.game.phase, "reveal");
  assert.deepEqual(lost.game.view(0).results!.map((r) => r.outcome), ["cut", "cut", "none"]);
  t.mock.timers.reset();

  // Ohne Fernseher steht die Zeit, das Handy zeigt keine Figur und nimmt keinen Schnitt an.
  const { game, online, wait, cut } = started(t);
  wait(cutMs - 1_000);
  online.delete(0);
  wait(60_000);
  assert.equal(game.phase, "cut");
  assert.equal(game.view(1).paused, "tv");
  assert(!("figure" in game.view(1)));
  cut(1);
  assert.equal(game.view(1).me?.locked, false);
  online.add(0);
  wait(100);
  assert.equal(game.view(1).clock!.left, resumeMs - 100);
  assert(game.view(1).figure);
  cut(1);
  assert.equal(game.view(1).me?.locked, true);
  // Sind alle Handys weg, wartet die Partie ebenfalls.
  for (const seat of [1, 2, 3]) online.delete(seat);
  wait(60_000);
  assert.equal(game.phase, "cut");
  assert.equal(game.view(0).paused, "players");
});
