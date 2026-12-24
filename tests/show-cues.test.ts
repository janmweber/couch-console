import test from "node:test";
import assert from "node:assert/strict";
import { duelCues } from "../src/client/duel/cues.ts";
import { quizCues } from "../src/client/quiz/cues.ts";
import type { DuelState, QuizState } from "../src/shared/protocol.ts";

const quiz = (over: Partial<QuizState> = {}, answers = 0, right = 0): QuizState => ({
  id: "a",
  mode: "quiz",
  round: 1,
  phase: "question",
  question: "?",
  options: [],
  seconds: 15,
  scores: [1, 2].map((seat) => ({ seat, name: "", points: 0, answered: seat <= answers, right: seat <= right })),
  ...over,
});
const duel = (over: Partial<DuelState> = {}, early = 0): DuelState => ({
  id: "a",
  round: 1,
  phase: "waiting",
  scores: [1, 2].map((seat) => ({ seat, name: "", points: 0, early: seat <= early })),
  ...over,
});

test("Quiz: jede Frage klingt einmal, auch direkt nach einer Revanche", () => {
  assert.deepEqual(quizCues(quiz({ phase: "setup" }), quiz()), ["question"]);
  assert.deepEqual(quizCues(quiz({ phase: "reveal" }), quiz({ round: 2 })), ["question"]);
  assert.deepEqual(quizCues(quiz({ phase: "finished", round: 5 }), quiz({ id: "b" })), ["question"]);
  assert.deepEqual(quizCues(quiz(), quiz({ seconds: 14 })), []);
  assert.deepEqual(quizCues(quiz({ phase: "finished" }), quiz({ id: "b", phase: "setup" })), []);
  assert.deepEqual(quizCues(quiz({ phase: "setup" }), quiz({ phase: "setup" })), []);
});

test("Quiz: Antworten, Ticken und Nachfrist", () => {
  assert.deepEqual(quizCues(quiz(), quiz({}, 1)), ["answer"]);
  assert.deepEqual(quizCues(quiz({}, 1), quiz({}, 1)), []); // geänderte Antwort
  assert.deepEqual(quizCues(quiz({ seconds: 7 }), quiz({ seconds: 6 })), []);
  assert.deepEqual(quizCues(quiz({ seconds: 6 }), quiz({ seconds: 5 })), ["tick"]);
  assert.deepEqual(quizCues(quiz({ seconds: 5 }), quiz({ seconds: 5 })), []);
  assert.deepEqual(quizCues(quiz({ seconds: 1 }), quiz({ seconds: 0 })), []);
  assert.deepEqual(quizCues(quiz({ seconds: 12 }, 1), quiz({ seconds: 3 }, 2)), ["answer", "tick"]);
});

test("Quiz: Auflösung und Endstand", () => {
  assert.deepEqual(quizCues(quiz({}, 2), quiz({ phase: "reveal" }, 2, 1)), ["right"]);
  assert.deepEqual(quizCues(quiz({}, 2), quiz({ phase: "reveal" }, 2)), ["wrong"]);
  assert.deepEqual(quizCues(quiz({ phase: "reveal" }), quiz({ phase: "reveal" })), []);
  assert.deepEqual(quizCues(quiz({ phase: "reveal" }), quiz({ phase: "finished" })), ["final"]);
});

test("Duell: Start, Signal, Treffer und Zeitablauf", () => {
  assert.deepEqual(duelCues(duel({ phase: "setup" }), duel()), ["ready"]);
  assert.deepEqual(duelCues(duel({ phase: "finished", winner: 1 }), duel({ id: "b" })), ["ready"]);
  assert.deepEqual(duelCues(duel(), duel()), []);
  assert.deepEqual(duelCues(duel(), duel({ phase: "go" })), ["go"]);
  assert.deepEqual(duelCues(duel({ phase: "go" }), duel({ phase: "finished", winner: 2 })), ["win"]);
  assert.deepEqual(duelCues(duel({ phase: "go" }), duel({ phase: "finished" })), ["none"]);
  // Der erste Treffer klingt sofort, weder spätere Treffer noch das Ende der Runde wiederholen ihn.
  const hit = duel({ phase: "go", winner: 1, elapsedMs: 200 });
  assert.deepEqual(duelCues(duel({ phase: "go" }), hit), ["win"]);
  assert.deepEqual(duelCues(hit, { ...hit }), []);
  assert.deepEqual(duelCues(hit, { ...hit, phase: "finished" }), []);
  assert.deepEqual(duelCues(duel({ phase: "go" }), duel({ phase: "go", elapsedMs: 9 })), []);
  assert.deepEqual(duelCues(duel({ phase: "result", winner: 1 }), duel({ phase: "finished", winner: 1 })), []);
});

test("Duell: Frühstarts klingen einzeln, nach dem Signal nicht noch einmal", () => {
  assert.deepEqual(duelCues(duel(), duel({}, 1)), ["early"]);
  assert.deepEqual(duelCues(duel({}, 1), duel({ phase: "finished" }, 2)), ["early", "none"]);
  assert.deepEqual(duelCues(duel({}, 1), duel({ phase: "go" }, 1)), ["go"]);
  assert.deepEqual(duelCues(duel({ phase: "finished" }, 2), duel({ id: "b", phase: "setup" })), []);
});
