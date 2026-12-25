// Bowser's Big Blast (Spec: docs/bowsers-big-blast-spec.md): Zünder, Zyklen, Runden, Zero-Leak und Ausfälle.
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { Blast } from "../src/server/blast/blast.ts";
import { seeded } from "../src/server/tavern/rng.ts";
import {
  awayMs,
  explodeMs,
  freshMs,
  graceMs,
  nextSeat,
  pickMs,
  plungersFor,
  roundEndMs,
  safeMs,
  suspenseMs,
  type BlastPhase,
  type BlastRounds,
} from "../src/shared/blast.ts";

type Setup = { rounds?: BlastRounds; seed?: number; arm?: (count: number) => number };

// Partie mit `count` Personen auf den Plätzen 1…n und angehaltener Uhr. `on`: verbundene Plätze, 0 ist der Fernseher.
function table(t: TestContext, count: number, { rounds = 1, seed = 1, arm = (n) => n - 1 }: Setup = {}) {
  const people = Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: "P" + (i + 1), character: i }));
  const on = new Set([0, ...people.map((p) => p.seat)]);
  const game = new Blast(() => people, () => {}, (seat) => on.has(seat), rounds, { rng: seeded(seed), arm });
  t.after(() => game.dispose());
  const view = (seat = 0) => game.view(seat);
  // Eigene Funktion, damit TypeScript die Phase nach einem assert nicht festhält.
  const phase = (): BlastPhase => game.phase;
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 100) t.mock.timers.tick(100);
  };
  const press = (plunger: unknown, seat = view().turn!, step: unknown = game.step) => game.act(seat, step, { type: "press", plunger });
  const free = () => view().plungers.flatMap((p, i) => (p.used ? [] : [i]));
  // Drückt den vordersten freien Zünder und wartet das Ergebnis ab. Scharf ist ohne eigenes `arm` der hinterste.
  const play = () => {
    press(free()[0]);
    assert.equal(phase(), "suspense");
    pass(view().limit!);
    return phase();
  };
  // Spielt bis zur Explosion und gibt zurück, wen es erwischt hat.
  const blast = () => {
    while (play() === "safe") pass(safeMs);
    assert.equal(phase(), "explode");
    return view().turn!;
  };
  game.act(0, game.step, { type: "begin" });
  assert.equal(phase(), "pick");
  return { game, people, on, view, phase, pass, press, free, play, blast };
}

// Die Uhr des Servers folgt den angehaltenen Timern.
function freeze(t: TestContext) {
  t.mock.timers.enable({ apis: ["setInterval", "Date"] });
  t.mock.method(performance, "now", () => Date.now());
}

test("Drücken: nur wer am Zug ist, nur freie Zünder, doppelter Druck zählt nicht", (t) => {
  freeze(t);
  const { game, view, phase, pass, press, on } = table(t, 3);
  const turn = view().turn!;
  const { step } = game;
  const others = [1, 2, 3].filter((seat) => seat !== turn);
  for (const seat of [0, 9, ...others]) press(0, seat);
  for (const plunger of [-1, 6, 0.5, "0", null, undefined, NaN]) press(plunger);
  for (const old of [step - 1, step + 1, String(step), null]) press(0, turn, old);
  for (const junk of [null, "press", {}, { type: "begin" }]) game.act(turn, step, junk);
  assert.deepEqual([game.step, phase()], [step, "pick"]);
  assert.deepEqual([view(turn).me, view(others[0]).me, view(9).me], [{ canPress: true }, { canPress: false }, undefined]);

  press(2);
  press(3, turn, step); // zweiter Finger, noch mit dem alten Schritt
  press(3); // und mit dem neuen
  assert.deepEqual([view().pressed, view().plungers.filter((p) => p.used).length], [2, 1]);
  pass(suspenseMs(6) + safeMs);
  assert.deepEqual([phase(), view().turn], ["pick", nextSeat([1, 2, 3], [], turn)]);
  const next = game.step;
  press(2); // schon gedrückt
  assert.equal(game.step, next);
  on.delete(0);
  press(3); // Pause
  assert.equal(game.step, next);
});

test("Spätestens der letzte Zünder explodiert, danach beginnt ein frischer Zyklus bei der nächsten Person", (t) => {
  freeze(t);
  for (let count = 2; count <= 8; count++) {
    const { people, view, phase, pass, free, blast } = table(t, count, { seed: count });
    const seats = people.map((p) => p.seat);
    const out: number[] = [];
    while (phase() === "pick") {
      const { plungers } = view();
      assert.equal(plungers.length, plungersFor(count - out.length));
      assert.equal(plungers.length % (count - out.length), 0, "alle tragen dasselbe Risiko");
      assert.equal(new Set(plungers.map((p) => p.look)).size, plungers.length);
      assert.equal(free().length, plungers.length);
      out.push(blast());
      assert.deepEqual([free(), view().out], [[], out]); // erst der letzte war scharf
      pass(explodeMs);
      if (phase() === "pick") assert.equal(view().turn, nextSeat(seats, out, out.at(-1)!));
    }
    assert.deepEqual([phase(), out.length], ["finished", count - 1]);
  }
});

test("Eine Runde geht direkt in den Endstand, bei drei folgen Rundenstand, neue Startperson und Platzpunkte", (t) => {
  freeze(t);
  for (const rounds of [1, 3] as const) {
    const { view, phase, pass, blast } = table(t, 3, { rounds, arm: () => 0 }); // jeder erste Druck knallt
    const starters: number[] = [];
    const points = [0, 0, 0];
    for (let round = 1; round <= rounds; round++) {
      assert.deepEqual([phase(), view().round, view().out], ["pick", round, []]);
      starters.push(view().turn!);
      const first = blast();
      pass(explodeMs);
      const second = blast();
      points[second - 1] += 1;
      points[5 - first - second] += 2;
      pass(explodeMs);
      assert.equal(phase(), round < rounds ? "roundEnd" : "finished");
      assert.deepEqual(view().seats.map((s) => s.points), points);
      if (round < rounds) pass(roundEndMs);
    }
    assert.equal(new Set(starters).size, rounds);
    pass(60_000);
    assert.equal(phase(), "finished");
  }
});

test("Zero-Leak: Keine Ansicht nennt den scharfen Zünder, bis zum Ende der Spannungspause ist alles gleich", (t) => {
  freeze(t);
  const known = "id step phase paused rounds round elapsed limit plungers turn pressed auto seats out guests me".split(" ");
  const runs = [0, 3].map((armed) => table(t, 4, { seed: 7, arm: () => armed }));
  const all = (run: (typeof runs)[number]) =>
    [0, 1, 2, 3, 4, 9].map((seat) => {
      const view = run.view(seat);
      assert(!/arm/i.test(JSON.stringify(view)));
      assert.deepEqual(Object.keys(view).filter((key) => !known.includes(key)), []);
      for (const p of view.plungers) assert.deepEqual(Object.keys(p).sort(), ["look", "used"]);
      return { ...view, id: "" };
    });
  const same = () => assert.deepEqual(all(runs[0]), all(runs[1]));
  same();
  for (const run of runs) run.press(0);
  for (let at = 0; at < suspenseMs(4); at += 100) {
    same();
    t.mock.timers.tick(100);
  }
  assert.deepEqual(runs.map((run) => run.phase()), ["explode", "safe"]);
  // Auch in allen späteren Phasen bleiben die Felder sauber.
  for (const run of runs)
    for (let i = 0; run.phase() !== "finished" && i < 40; i++) {
      if (run.phase() === "pick") run.press(run.free()[0]);
      all(run);
      run.pass(run.view().limit!);
    }
  assert.deepEqual(runs.map((run) => run.phase()), ["finished", "finished"]);
});

test("Zeit und Ausfälle: Zugzeit, Schonfrist, Rückkehr und Pausen", (t) => {
  freeze(t);
  const { view, phase, pass, press, on } = table(t, 3, { arm: () => -1 }); // hier knallt es nie
  // Zugzeit abgelaufen: Der Server drückt einen freien Zünder.
  pass(pickMs + freshMs - 100);
  assert.equal(phase(), "pick");
  pass(100);
  assert.deepEqual([phase(), view().auto, view().plungers.filter((p) => p.used).length], ["suspense", "time", 1]);
  pass(suspenseMs(6) + safeMs);

  // Zurück vor Ablauf der Schonfrist: selbst wählen, und die Frist beginnt von vorn.
  const gone = view().turn!;
  on.delete(gone);
  pass(graceMs - 100);
  on.add(gone);
  pass(100);
  on.delete(gone);
  pass(graceMs - 100);
  assert.deepEqual([phase(), view().elapsed], ["pick", 2 * graceMs - 100]);

  // Beide Pausen halten jede Frist an, auch die Schonfrist.
  const rest = [1, 2, 3].filter((seat) => seat !== gone);
  for (const [off, reason] of [[[0], "tv"], [rest, "players"]] as const) {
    for (const seat of off) on.delete(seat);
    const { elapsed, step } = view();
    pass(60_000);
    press(0);
    assert.deepEqual([view().paused, view().elapsed, view().step, view(gone).me], [reason, elapsed, step, { canPress: false }]);
    for (const seat of off) on.add(seat);
  }
  pass(100);
  assert.deepEqual([phase(), view().auto], ["suspense", "away"]);
});

test("Schon länger getrennt: Der Server drückt nach kurzer Pause, andere bleiben unberührt", (t) => {
  freeze(t);
  const { game, view, phase, pass, on, play } = table(t, 3);
  const ghost = nextSeat([1, 2, 3], [], view().turn!);
  on.delete(ghost);
  pass(graceMs + 500); // wer am Zug ist, wird davon nicht gestört
  assert.equal(phase(), "pick");
  assert.equal(play(), "safe");
  pass(safeMs);
  assert.deepEqual([view().turn, view().seats.find((s) => s.seat === ghost)!.online], [ghost, false]);
  pass(awayMs - 100);
  assert.equal(phase(), "pick");
  pass(100);
  assert.deepEqual([phase(), view().auto], ["suspense", "away"]);
  // Nach dispose() läuft nichts mehr.
  game.dispose();
  const { step } = game;
  pass(30_000);
  assert.equal(game.step, step);
});
