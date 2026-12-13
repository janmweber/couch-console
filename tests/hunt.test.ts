import { test } from "node:test";
import assert from "node:assert/strict";
import { Hunt } from "../src/server/hunt.ts";
import {
  arenas,
  blocks,
  clear,
  move,
  sees,
  radius,
} from "../src/shared/fair.ts";
function match() {
  const g = new Hunt(
    [
      { seat: 1, name: "Lea" },
      { seat: 2, name: "Lou" },
      { seat: 3, name: "Pit" },
    ],
    () => {},
  );
  g.phase = "lead";
  return g;
}
test("Vorsprung sperrt die Jagd bei freier Sicht. Ende bei 98 s", () => {
  const g = match();
  g.advance(7.9);
  g.input(2, 0, -1, true);
  g.input(1, NaN, 1, false);
  g.input(4, 1, 1, true);
  g.advance(7.99);
  assert.equal(g.bodies[1].z, 11.7);
  assert.equal(g.bodies[1].dive, 0);
  assert.equal(g.view(0).bodies.length, 3);
  assert.equal(g.view(1).bodies.length, 3);
  g.advance(8);
  assert.equal(g.phase, "chase");
  assert.equal(g.view(0).bodies.length, 3);
  assert.deepEqual(
    g.view(2).bodies.map((b) => b.seat),
    [2],
  );
  g.advance(97.999);
  assert.equal(g.view(0).seconds, 1);
  g.advance(98);
  assert.equal(g.phase, "finished");
  assert.equal(g.view(1).caught, undefined);
});
test("Verfehlter Sprung, Aufstehen, erneuter Sprung und sofortiger Fang", () => {
  const g = match();
  g.advance(8);
  g.input(2, 0, 0, true);
  g.advance(8.42);
  const stopped = g.bodies[1].z;
  g.input(2, 0, -1, true);
  g.advance(9.25);
  assert.equal(g.bodies[1].z, stopped);
  assert.equal(g.bodies[1].dive, 0);
  g.input(2, 0, 0, true);
  g.advance(9.65);
  assert.equal(g.phase, "finished");
  assert.equal(g.view(0).caught, 2);
});
test("Haken entkommt einem festgelegten Sprung", () => {
  const g = match();
  g.advance(8);
  g.bodies[0].z = 7.6;
  g.input(2, 0, 0, true);
  g.input(1, 1, 0, false);
  g.advance(8.28);
  g.input(1, 1, 0, false);
  g.advance(8.5);
  assert.equal(g.phase, "chase");
});
test("Ein Stand verdeckt auch dann, wenn die Kamera seitlich freie Sicht hat", () => {
  const g = match();
  g.advance(8);
  const [fox, hunter, other] = g.bodies;
  Object.assign(hunter, { x: 6, z: 13, yaw: 0 });
  Object.assign(fox, { x: 6, z: 3 });
  Object.assign(other, { x: 6, z: 14, yaw: 0 });
  assert(!sees(hunter, fox));
  assert(!g.view(0).bodies.includes(fox));
  Object.assign(hunter, { x: 5, z: 11.2 });
  Object.assign(fox, { x: 5.1, z: 4 });
  assert(clear({ x: 1, z: 11.2 }, fox));
  assert(!sees(hunter, fox));
  Object.assign(other, { x: 5.1, z: 4.8 });
  assert(sees(other, fox));
  assert(!sees(hunter, fox));
  g.input(2, 0, 0, true);
  g.advance(8.6);
  assert.equal(g.phase, "chase");
});
test("Alle Hindernisse blockieren Bewegung und Sicht. Außenweg und Querwege bleiben frei", () => {
  for (const b of blocks) {
    const p = { x: b.x, z: b.z + b.d / 2 + 0.5 };
    for (let i = 0; i < 20; i++) move(p, 0, -0.08);
    assert(Math.abs(p.z - b.z - b.d / 2 - radius) < 1e-6);
    assert(!clear(p, b));
  }
  for (const z of [-14, -3.9, 5, 14])
    assert(clear({ x: -16, z }, { x: 16, z }, radius));
  for (const x of [-16, 16]) assert(clear({ x, z: -14 }, { x, z: 14 }, radius));
});

test("Fuchs bleibt neben dem Dachs und zwischen Dachs und Kamera sichtbar", () => {
  const g = match();
  g.advance(8);
  const [fox, hunter, other] = g.bodies;
  Object.assign(other, { x: 7, z: 3 });
  for (const z of [11.6, 11.7, 11.8, 12.7]) {
    Object.assign(fox, { x: 1.4, z });
    assert(!sees(other, fox));
    assert(sees(hunter, fox));
    assert(g.view(0).bodies.includes(fox));
    assert(!g.view(hunter.seat).bodies.includes(fox));
  }
});

test("Kein unsichtbarer Rand neben einem Marktstand", () => {
  const front = { x: 4.62, z: 12 };
  const back = { x: 4.62, z: 4 };
  assert(sees(front, back));
  // Centre behind the edge, but the left side of the model is exposed.
  const g = match();
  const [fox, hunter, other] = g.bodies;
  Object.assign(hunter, { x: 4.52, z: 12 });
  Object.assign(other, { x: 6, z: 13 });
  Object.assign(fox, { x: 4.78, z: 4 });
  assert(!clear(hunter, fox));
  assert(clear(hunter, { ...fox, x: fox.x - 0.4 }));
  assert(sees(hunter, fox));
  assert(g.view(0).bodies.includes(fox));
  assert(!g.view(hunter.seat).bodies.includes(fox));
  fox.x = 6;
  assert(!g.view(0).bodies.includes(fox));
});

test("Polarlichthafen hat freie Startplätze, Rundweg und Durchgänge am Leuchtturm", () => {
  const g = new Hunt(
    Array.from({ length: 5 }, (_, i) => ({ name: String(i), seat: i + 1 })),
    () => {},
    1,
    "harbor",
  );
  for (const p of g.bodies) assert(clear(p, p, radius, g.arena));
  for (const z of [-14, 14])
    assert(clear({ x: -16, z }, { x: 16, z }, radius, g.arena));
  for (const x of [-16, 16])
    assert(clear({ x, z: -14 }, { x, z: 14 }, radius, g.arena));
  for (const x of [-3.4, 3.4])
    assert(clear({ x, z: -8.7 }, { x, z: -1.4 }, radius, g.arena));
  assert(clear({ x: 0, z: 13 }, { x: 0, z: -1.4 }, radius, g.arena));
  assert(!clear({ x: 0, z: 13 }, { x: 0, z: -1.4 }, radius, "market"));
  for (const b of arenas.harbor) {
    const p = { x: b.x, z: b.z + b.d / 2 + 0.5 };
    for (let i = 0; i < 20; i++) move(p, 0, -0.08, g.arena);
    assert(Math.abs(p.z - b.z - b.d / 2 - radius) < 1e-6);
  }
  assert(!sees({ x: 0, z: 0 }, { x: 0, z: -8.5 }, g.arena));

  g.phase = "lead";
  for (let i = 1; i <= 13; i++) {
    g.input(1, 0, -1, false);
    g.advance(i * 0.2);
  }
  assert(Math.abs(g.bodies[0].z - (-3 + radius)) < 1e-6);
});
