import test from "node:test";
import assert from "node:assert/strict";
import { Quiz } from "../src/server/quiz.ts";

const players = [
  { seat: 1, name: "Ada" },
  { seat: 2, name: "Ben" },
];
test("Quiz: private Auswahl, einmalige Wertung, fünf verschiedene Fragen und Revanche", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const quiz = new Quiz(players, () => {});
  const seen = new Set<string>();
  let points = [0, 0];
  for (let round = 1; round <= 5; round++) {
    const state = quiz.view(0);
    assert.equal(state.round, round);
    assert.equal(state.phase, "question");
    assert.equal(new Set(state.options).size, 4);
    seen.add(state.question);
    quiz.answer(1, "old", round, 0);
    quiz.answer(1, quiz.id, round - 1, 0);
    quiz.answer(3, quiz.id, round, 0);
    quiz.answer(1, quiz.id, round, 4);
    assert.equal(quiz.view(3).choice, undefined);
    assert.equal(quiz.view(1).choice, undefined);
    quiz.answer(1, quiz.id, round, 1);
    quiz.answer(1, quiz.id, round, 2);
    assert.equal(quiz.view(1).choice, 1);
    for (const seat of [0, 2, 3]) {
      const view = quiz.view(seat);
      assert.equal(view.choice, undefined);
      assert.equal(view.correct, undefined);
      assert.equal(view.scores[0].right, undefined);
      assert.deepEqual(
        view.scores.map((s) => s.points),
        points,
      );
    }
    quiz.answer(2, quiz.id, round, 2);
    const result = quiz.view(0);
    assert.equal(result.phase, "reveal");
    assert(result.correct !== undefined);
    points = points.map((n, i) => n + Number(result.correct === i + 1));
    quiz.answer(1, quiz.id, round, result.correct);
    assert.deepEqual(
      quiz.view(0).scores.map((s) => s.points),
      points,
    );
    t.mock.timers.tick(3500);
  }
  assert.equal(seen.size, 5);
  assert.equal(quiz.phase, "finished");
  const next = new Quiz(players, () => {});
  assert.notEqual(next.id, quiz.id);
  assert.deepEqual(
    next.view(0).scores.map((p) => p.points),
    [0, 0],
  );
});
test("Quiz: nach 15 Sekunden endet die Frage auch ohne Eingaben", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const quiz = new Quiz(players, () => {});
  for (now = 1000; now <= 15000; now += 1000) t.mock.timers.tick(1000);
  assert.equal(quiz.phase, "reveal");
  const state = quiz.view(0);
  quiz.answer(1, quiz.id, 1, state.correct!);
  assert.deepEqual(
    quiz.view(0).scores.map((s) => s.points),
    [0, 0],
  );
});
