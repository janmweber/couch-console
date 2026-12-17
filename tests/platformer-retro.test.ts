import test from "node:test";
import assert from "node:assert/strict";
import { Platformer } from "../src/server/platformer.ts";
import { step, input, createRunner } from "../src/server/platformerPhysics.ts";
import { boxes, ledges, key, stepMs } from "../src/shared/platformer.ts";

test("Von unten durch die Plattform springen und darauf landen", () => {
  const b = createRunner();
  b.x = ledges[0] * 16 + 8;
  input(b, key.jump, 0);
  for (let i=1; i<=48; i++) step(b, i * stepMs);
  assert.equal(b.y, 160);
  assert(b.grounded);
});

test("Ein Kopfstoß löst genau einen Blockimpuls aus", () => {
  const b = createRunner();
  b.x = boxes[1] * 16 + 8;
  input(b, key.jump, 0);
  const hits = [];
  for (let i=1; i<=48; i++) {
    const hit = step(b, i * stepMs);
    if (hit !== undefined) hits.push(hit);
  }
  assert.deepEqual(hits, [boxes[1]]);
  assert(b.grounded);
});

for (const manual of [true,false]) {
  test(manual ? "Reserve per Pfeil hoch" : "Automatische Reserve nach Zeitablauf", t => {
    let now = 0;
    t.mock.method(performance, "now", () => now);
    t.mock.timers.enable({ apis: ["setInterval"] });
    const game = new Platformer(1, () => {}, () => true);
    game.begin();
    const advance = (n: number) => {
      for (let i = 0; i < n; i++) {
        now += 50;
        t.mock.timers.tick(50);
      }
    };
    if (manual) game.input(1, game.id, game.view(0).attemptId, key.up);
    else advance(6042);
    assert(game.view(0).drop);
    assert(!game.view(0).reserve);
    advance(45);
    assert(!game.view(0).drop);
    assert.equal(game.view(0).seconds, 328);
    game.input(1, game.id, game.view(0).attemptId, 0);
    game.input(1, game.id, game.view(0).attemptId, key.up);
    assert(!game.view(0).drop);
  });
}
