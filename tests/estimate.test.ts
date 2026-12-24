import test from "node:test";
import assert from "node:assert/strict";
import { nearest, estimates } from "../src/server/estimate.ts";
import { Quiz } from "../src/server/quiz.ts";

test("Schätzspiel: nächster Abstand, Gleichstand und leere Runde", () => {
  assert.deepEqual(
    [
      ...nearest(
        new Map([
          [1, 90],
          [2, 110],
          [3, 80],
        ]),
        100,
      ),
    ],
    [1, 2],
  );
  assert.deepEqual(
    [
      ...nearest(
        new Map([
          [1, 0],
          [2, 100],
        ]),
        100,
      ),
    ],
    [2],
  );
  assert.equal(nearest(new Map(), 100).size, 0);
});

test("Schätzspiel: verdeckte Tipps, gültige Zahlen, Punktvergabe und Endstand", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const players = [
      { seat: 1, name: "Ada" },
      { seat: 2, name: "Ben" },
    ];
  const quiz = new Quiz(() => players, () => {}, () => true, "estimate");
  quiz.command(0, quiz.id, { type: "setup", topics: ["Sport"] });
  assert.deepEqual(quiz.view(0).topics, []);
  quiz.begin();
  const seen = new Set<string>();
  for (let round = 1; round <= 5; round++) {
    const state = quiz.view(0);
    assert.equal(state.mode, "estimate");
    assert.equal(state.correct, undefined);
    assert.deepEqual(state.options, []);
    const target = estimates.find(
      ([question]) => question === state.question,
    )![1];
    seen.add(state.question);
    for (const value of [-1, 0.5, NaN, Infinity, 1e9])
      quiz.answer(1, quiz.id, round, value);
    quiz.answer(1, quiz.id, round, target - 1);
    quiz.answer(1, quiz.id, round, target);
    assert.equal(quiz.view(1).choice, target - 1);
    for (const seat of [0, 2]) {
      const hidden = quiz.view(seat);
      assert.equal(hidden.choice, undefined);
      assert.equal(hidden.scores[0].guess, undefined);
      assert.equal(hidden.correct, undefined);
    }
    quiz.answer(2, quiz.id, round, round === 1 ? target + 1 : 0);
    const result = quiz.view(0);
    assert.equal(result.correct, target);
    assert.equal(result.scores[0].guess, target - 1);
    assert.deepEqual(
      result.scores.map((p) => p.points),
      [round, 1],
    );
    t.mock.timers.tick(5000);
  }
  assert.equal(seen.size, 5);
  assert.equal(quiz.phase, "finished");
});
