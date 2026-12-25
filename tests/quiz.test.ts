import test from "node:test";
import assert from "node:assert/strict";
import { Quiz } from "../src/server/quiz.ts";
import { categories, type Category } from "../src/shared/protocol.ts";
import { questions } from "../src/server/questions.ts";

const players = [
  { seat: 1, name: "Ada" },
  { seat: 2, name: "Ben" },
];
function start(topics: Category[] = [], previous?: Quiz) {
  const quiz = new Quiz(() => players, () => {}, () => true, "quiz", previous);
  if (topics.length) quiz.command(0, quiz.id, { type: "setup", topics });
  quiz.begin();
  return quiz;
}

test("Quiz: Vorphase mit Themenwahl nur vom Fernseher, Start ab zwei verbundenen Handys", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const roster = [...players];
  const offline = new Set([2]);
  const quiz = new Quiz(() => roster, () => {}, (seat) => !offline.has(seat));
  const choose = (topics: unknown, seat = 0, id: string = quiz.id) => quiz.command(seat, id, { type: "setup", topics });
  assert.deepEqual([quiz.phase, quiz.view(1).question, quiz.view(1).options], ["setup", "", []]);
  choose(["Sport", "Geografie"]);
  assert.deepEqual(quiz.view(0).topics, ["Geografie", "Sport"]);
  choose(["Küche"], 1);
  choose(["Küche"], 0, "alt");
  for (const junk of [undefined, "Sport", ["Quatsch"], ["Sport", "Sport"], [null]]) choose(junk);
  for (const junk of [null, 7, "begin", {}]) quiz.command(0, quiz.id, junk);
  assert.deepEqual(quiz.view(0).topics, ["Geografie", "Sport"]);
  choose([...categories]);
  assert.deepEqual(quiz.view(0).topics, []);

  quiz.command(0, quiz.id, { type: "begin" });
  assert.equal(quiz.phase, "setup");
  roster.push({ seat: 3, name: "Cem" });
  quiz.command(1, quiz.id, { type: "begin" });
  assert.equal(quiz.phase, "setup");
  quiz.command(0, quiz.id, { type: "begin" });
  assert.equal(quiz.phase, "question");
  assert.equal(quiz.view(0).topics, undefined);
  assert.deepEqual(quiz.view(0).scores.map((p) => p.seat), [1, 3]);
  choose(["Küche"]);
  assert.deepEqual(quiz.topics, []);
  quiz.dispose();
});

test("Quiz: private und änderbare Auswahl, einmalige Wertung, fünf verschiedene Fragen und Revanche", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  // Feste Uhr: Mit der echten rundet die Nachfrist manchmal knapp über 3000 ms, dann käme der Takt unten zu früh.
  t.mock.method(performance, "now", () => 0);
  const quiz = start();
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
    quiz.answer(1, quiz.id, round, 2);
    assert.equal(quiz.view(1).choice, 2);
    quiz.answer(1, quiz.id, round, 1);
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
    assert.equal(quiz.phase, "question");
    t.mock.timers.tick(3000);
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
  const next = start();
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
  const quiz = start();
  for (now = 1000; now <= 15000; now += 1000) t.mock.timers.tick(1000);
  assert.equal(quiz.phase, "reveal");
  const state = quiz.view(0);
  quiz.answer(1, quiz.id, 1, state.correct!);
  assert.deepEqual(
    quiz.view(0).scores.map((s) => s.points),
    [0, 0],
  );
});

test("Quiz: Nachfrist zum Ändern, gewertet wird die letzte Auswahl", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const tick = (ms: number) => {
    now += ms;
    t.mock.timers.tick(ms);
  };
  const quiz = start();
  const right = quiz
    .view(0)
    .options.indexOf(
      Object.values(questions)
        .flat()
        .find(([text]) => text === quiz.view(0).question)![1],
    );
  const wrong = (right + 1) % 4;
  quiz.answer(1, quiz.id, 1, wrong);
  quiz.answer(2, quiz.id, 1, right);
  assert.equal(quiz.view(0).seconds, 3);
  tick(2000);
  // Ändern geht noch, verlängert die Nachfrist aber nicht.
  quiz.answer(1, quiz.id, 1, right);
  quiz.answer(2, quiz.id, 1, wrong);
  assert.equal(quiz.view(0).seconds, 1);
  assert.equal(quiz.view(0).correct, undefined);
  tick(999);
  assert.equal(quiz.phase, "question");
  tick(1);
  assert.equal(quiz.phase, "reveal");
  assert.deepEqual(
    quiz.view(0).scores.map((s) => s.points),
    [1, 0],
  );
  quiz.answer(2, quiz.id, 1, right);
  assert.equal(quiz.view(2).choice, wrong);
  // Antworten alle erst kurz vor Schluss, bleibt es bei den 15 Sekunden.
  tick(3500);
  tick(14000);
  quiz.answer(1, quiz.id, 2, 0);
  quiz.answer(2, quiz.id, 2, 0);
  assert.equal(quiz.view(0).seconds, 1);
  tick(1000);
  assert.equal(quiz.phase, "reveal");
  // Abbruch in der Nachfrist: keine Auflösung mehr.
  tick(3500);
  quiz.answer(1, quiz.id, 3, 0);
  quiz.answer(2, quiz.id, 3, 0);
  quiz.dispose();
  tick(20000);
  assert.equal(quiz.phase, "question");
});

test("Der Fragenpool enthält je 40 eindeutige Fragen mit vier Antworten", () => {
  const seen = new Set<string>();
  for (const topic of categories) {
    assert.equal(questions[topic].length, 40, topic);
    for (const [question, ...answers] of questions[topic]) {
      assert(question.trim() && !seen.has(question), question);
      seen.add(question);
      assert(answers.every((answer) => answer.trim()), question);
      assert.equal(new Set(answers).size, 4, question);
    }
  }
});

test("Alle Kategorien liefern zwei vollständige Partien ohne Wiederholung", (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  t.mock.method(performance, "now", () => 0); // feste Uhr, siehe oben
  const all = new Set<string>();
  for (const topic of categories) {
    const first = start([topic]);
    const next = start([], first);
    for (const quiz of [first, next]) {
      for (let round = 1; round <= 5; round++) {
        const state = quiz.view(1);
        assert.equal(state.category, topic);
        assert(!all.has(state.question));
        all.add(state.question);
        const card = questions[topic].find((row) => row[0] === state.question)!;
        assert.equal(new Set(state.options).size, 4);
        assert.deepEqual(new Set(state.options), new Set(card.slice(1)));
        quiz.answer(1, quiz.id, round, 0);
        quiz.answer(2, quiz.id, round, 1);
        t.mock.timers.tick(3000);
        assert.equal(state.options[quiz.view(1).correct!], card[1]);
        t.mock.timers.tick(3500);
      }
    }
  }
  assert.equal(all.size, 60);
});
test("Mehrfachauswahl verteilt fünf Fragen gleichmäßig", (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  t.mock.method(performance, "now", () => 0); // feste Uhr, siehe oben
  const quiz = start(["Geografie", "Sport"]);
  const seen = [];
  for (let i = 1; i <= 5; i++) {
    seen.push(quiz.view(0).category);
    quiz.answer(1, quiz.id, i, 0);
    quiz.answer(2, quiz.id, i, 0);
    t.mock.timers.tick(3000);
    t.mock.timers.tick(3500);
  }
  assert.deepEqual(new Set(seen), new Set(["Geografie", "Sport"]));
  assert([2, 3].includes(seen.filter((topic) => topic === "Sport").length));
});
