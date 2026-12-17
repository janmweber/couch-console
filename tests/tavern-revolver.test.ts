import test from "node:test";
import assert from "node:assert/strict";
import { load, peek, pull } from "../src/server/tavern/revolver.ts";
import { seeded, shuffle } from "../src/server/tavern/rng.ts";
import { nextSeat, seatFrom } from "../src/server/tavern/table.ts";
import { deckFor, truthful } from "../src/shared/tavern/deck.ts";

test("Revolver: genau eine Kugel, jeder Abzug rückt eine Kammer weiter", () => {
  for (let position = 0; position < 6; position++) {
    const r = load({ int: () => position });
    assert.equal(r.chambers.filter(Boolean).length, 1);
    const results: string[] = [];
    for (let i = 0; i < 6; i++) {
      assert.equal(peek(r), r.chambers[i] ? "bang" : "click");
      results.push(pull(r));
    }
    assert.equal(results.indexOf("bang"), position, "Schuss genau beim " + (position + 1) + ". Abzug");
    assert.equal(results.filter((x) => x === "bang").length, 1);
    assert.equal(r.pulls, 6);
  }
});

test("Revolver: Kugelposition ist gleichverteilt", () => {
  const rng = seeded(7);
  const counts = Array(6).fill(0);
  for (let i = 0; i < 6000; i++) counts[load(rng).chambers.indexOf(true)]++;
  for (const c of counts) assert(c > 850 && c < 1150, "Verteilung " + counts);
});

test("Deck, Wahrheitsprüfung, Mischen und Zugreihenfolge", () => {
  const deck = deckFor();
  assert.equal(deck.length, 20);
  for (const rank of ["ace", "king", "queen"] as const)
    assert.equal(deck.filter((c) => c === rank).length, 6);
  assert.equal(deck.filter((c) => c === "joker").length, 2);
  assert(truthful(["queen", "joker"], "queen"));
  assert(truthful(["joker"], "ace"));
  assert(!truthful(["queen", "king"], "queen"));
  const mixed = shuffle(seeded(1), deck);
  assert.deepEqual([...mixed].sort(), [...deck].sort());
  const order = [2, 4, 5, 7];
  const ok = (s: number) => s !== 5;
  assert.equal(nextSeat(order, 4, ok), 7);
  assert.equal(nextSeat(order, 7, ok), 2);
  assert.equal(nextSeat(order, 2, () => false), undefined);
  assert.equal(nextSeat(order, 2, (s) => s === 2), 2, "sich selbst nur zuletzt");
  assert.equal(seatFrom(order, 5, ok), 7);
  assert.equal(seatFrom(order, 4, ok), 4);
});
