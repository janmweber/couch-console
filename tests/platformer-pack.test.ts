import test from "node:test";
import assert from "node:assert/strict";
import { validFrame, removeKey } from "../src/client/platformer/pack.ts";
import { Platformer } from "../src/server/platformer.ts";

test("Pack akzeptiert auch hohe Frames und verwirft ungültige Blattgrenzen", () => {
  const f = { sheet: "actors", sx: 16, sy: 0, sw: 16, sh: 32 };
  assert(validFrame(f, 32, 32));
  for (const change of [{ sx: -1 }, { sh: 33 }, { sy: 1 }, { sw: 0 }, { sx: 1.5 }])
    assert(!validFrame({ ...f, ...change }, 32, 32));
});

test("Color-Key entfernt nur exakte Treffer und erhält fremde Alphawerte", () => {
  const pixels = new Uint8ClampedArray([148, 148, 255, 255, 148, 147, 255, 80]);
  removeKey(pixels, "#9494ff");
  assert.deepEqual([...pixels], [148, 148, 255, 0, 148, 147, 255, 80]);
  assert.throws(() => removeKey(pixels, "xyz"));
});

test("Die Zeit läuft pro Versuch und kostet bei null genau ein Leben", t => {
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
  assert.equal(game.view(0).seconds, 300);
  advance(5980);
  assert.equal(game.view(0).seconds, 1);
  advance(21);
  assert.equal(game.view(0).phase, "retry");
  assert.equal(game.view(0).lives, 4);
  advance(41);
  assert.equal(game.view(0).seconds, 300);
  assert.equal(game.view(0).attempt, 2);
});
