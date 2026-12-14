import test from "node:test";
import assert from "node:assert/strict";
import { Inputs, direction } from "../src/client/platformer/inputs.ts";
import { createRunner, input, step } from "../src/server/platformerPhysics.ts";
import { Platformer } from "../src/server/platformer.ts";
import { key, world, stepMs } from "../src/shared/platformer.ts";

test("Gleiten, Diagonalen, zwei Finger auf B, Gegenrichtungen und Abbruch", () => {
  const sent: number[] = [];
  const pad = new Inputs(m => sent.push(m));
  pad.update(1, direction(0.1, 0));
  pad.update(1, direction(-1, -1));
  pad.update(1, direction(1, 0));
  pad.update(2, key.run);
  pad.update(3, key.run);
  pad.update(2, 0);
  pad.update(4, key.jump);
  pad.update("ArrowLeft", key.left);
  pad.update("ArrowLeft", 0);
  pad.update(4, 0);
  pad.clear();
  pad.clear();
  assert.deepEqual(sent, [5, 2, 18, 50, 48, 50, 18, 0]);
  const b = createRunner();
  input(b, 63, 0);
  assert.equal(b.mask, 48);
});

test("Coyote Time nach echtem Kantenverlust endet nach 90 ms", () => {
  for (const delay of [89, 90, 91]) {
    const b = createRunner();
    b.x = 29 * 16 + 5;
    b.vx = 96;
    input(b, key.right, 0);
    step(b, 10);
    assert(!b.grounded);
    input(b, key.jump, 10 + delay);
    assert.equal(b.jumps, Number(delay <= 90));
  }
});

test("Puffer bis 100 ms einschließlich, kurzer Tap und kein Doppelsprung", () => {
  for (const delay of [99, 100, 101]) {
    const b = createRunner();
    b.grounded = false;
    b.y -= 1;
    b.vy = 120;
    input(b, key.jump, 0);
    input(b, 0, 1);
    step(b, delay);
    assert.equal(b.vy, delay <= 100 ? -120 : 0);
  }
  const b = createRunner();
  input(b, key.jump, 0);
  input(b, 0, 2);
  input(b, key.jump, 3);
  assert.equal(b.vy, -120);
  for (let i = 1; i < 50; i++) step(b, i * stepMs);
  assert.equal(b.jumps, 1);
  assert(b.grounded);
});

test("Halten erhöht den Sprung, Decke und Stufe begrenzen ihn", () => {
  const b = createRunner();
  input(b, key.jump, 0);
  for (let i = 1; i <= 24; i++) step(b, i * stepMs);
  assert(b.y < 160);
  const ceiling = world.grid.slice();
  ceiling[10] = "#".repeat(world.width);
  const c = createRunner();
  input(c, key.jump, 0);
  for (let i = 1; i <= 5; i++) step(c, i * stepMs, ceiling);
  assert.equal(c.y, 191);
  assert.equal(c.vy, 0);
  const d = createRunner();
  input(d, 18, 0);
  for (let i = 1; i < 100; i++) step(d, i * stepMs);
  assert.equal(d.x, 14 * 16 - 6);
  assert.equal(d.vx, 0);
});

test("Sprint und Ausrollen, Gegenlenken bremst schneller", () => {
  const b = createRunner();
  input(b, key.right, 0);
  for (let i = 0; i < 20; i++) step(b, i * stepMs);
  assert.equal(b.vx, 96);
  input(b, 18, 350);
  for (let i = 21; i < 35; i++) step(b, i * stepMs);
  assert.equal(b.vx, 160);
  const x = b.x;
  const turn = { ...b };
  input(turn, key.left, 590);
  input(b, 0, 590);
  for (let i = 36; i < 60; i++) {
    step(b, i * stepMs);
    step(turn, i * stepMs);
  }
  assert.equal(b.vx, 0);
  assert(b.x - x > 28 && b.x - x < 30);
  assert(turn.x < b.x && turn.vx < 0);
});

for (const win of [true, false]) {
  test(win ? "1-1 im Sprint bis zum Mast" : "Vier Neustarts, dann Game over", t => {
    let now = 0;
    t.mock.method(performance, "now", () => now);
    t.mock.timers.enable({ apis: ["setInterval"] });
    const create = () => new Platformer(3, () => {}, () => true);
    const game = create();
    game.begin();
    const first = game.view(0);
    for (const bad of [64, -1, 32.5, NaN, Infinity])
      game.input(3, game.id, first.attemptId, bad);
    game.input(1, game.id, first.attemptId, 32);
    game.input(3, "alt", first.attemptId, 32);
    game.input(3, game.id, "alt", 32);
    assert.equal(game.view(0).jumps, 0);
    const attempts = new Set<string>();
    const marks = win ? [185, 415, 710, 1120, 1400] : [185];
    let last = -1;
    for (; now < 40000 && game.view(0).phase !== "finished";) {
      const v = game.view(0);
      if (v.phase === "running") {
        attempts.add(v.attemptId);
        const x = v.runner!.x;
        const mask = marks.some(p => x >= p && x < p + 100) ? 50 : 18;
        if (last !== mask) game.input(3, v.id, v.attemptId, mask);
        last = mask;
      } else last = -1;
      now += 8;
      t.mock.timers.tick(8);
    }
    const result = game.view(0);
    assert.equal(result.phase, "finished");
    assert.equal(result.lives, win ? 5 : 0);
    assert.equal(attempts.size, win ? 1 : 5);
    if (win) assert.equal(result.jumps, 5);
    const next = create().view(0);
    assert.equal(next.lives, 5);
    assert.notEqual(next.id, game.id);
  });
}

test("Disconnect über dem Abgrund pausiert und stellt sicheren Boden wieder her", t => {
  let now = 0;
  let connected = true;
  t.mock.method(performance, "now", () => now);
  t.mock.timers.enable({ apis: ["setInterval"] });
  const game = new Platformer(1, () => {}, seat => seat === 0 || connected);
  const attempt = game.view(0).attemptId;
  game.begin();
  const advance = () => {
    now += 8;
    t.mock.timers.tick(8);
  };
  while (game.view(0).runner!.x < 480 && now < 5000) {
    const x = game.view(0).runner!.x;
    game.input(1, game.id, attempt, (x >= 185 && x < 280) || x >= 410 ? 50 : 18);
    advance();
  }
  assert(!game.view(0).runner!.grounded);
  connected = false;
  game.connectionChanged(1);
  const paused = game.view(0);
  assert(paused.paused);
  assert(paused.runner!.grounded && paused.runner!.x < 464);
  for (let i = 0; i < 200; i++) advance();
  assert.equal(game.view(0).tick, paused.tick);
  connected = true;
  game.connectionChanged(1);
  for (let i = 0; i < 100; i++) advance();
  assert.equal(game.view(0).runner!.x, paused.runner!.x);
  assert.equal(game.view(0).lives, 5);
});
