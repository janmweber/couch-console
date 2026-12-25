// Shy Guy Says (Spec docs/shy-guy-says-spec.md, Kapitel 7): Wertung, Takte, Stechen, Punkte, Geheimhaltung, Ausfälle.
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { flags as bot } from "../src/server/bots/games/flags.ts";
import { drawBeat } from "../src/server/flags/beat.ts";
import { Flags, type FlagsOptions } from "../src/server/flags/flags.ts";
import { attachLobby } from "../src/server/lobby.ts";
import { seeded } from "../src/server/tavern/rng.ts";
import { flagsCues } from "../src/client/flags/cues.ts";
import { fallPose, dropMs, fooled, pulse, slotOf } from "../src/client/flags/motion.ts";
import {
  closeMs,
  countMs,
  dryLimit,
  endMs,
  fallMs,
  judge,
  lagMs,
  ruleMs,
  suddenMs,
  tempos,
  type FlagsKind,
  type FlagsPadView,
  type FlagsRounds,
  type FlagsTvView,
  type Side,
} from "../src/shared/flags.ts";
import type { Action, ClientEvents, ServerEvents, View } from "../src/shared/protocol.ts";

const people = (n: number) => Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: "P" + (i + 1), character: i % 8 }));
const other = (side: Side): Side => (side === "left" ? "right" : "left");

// Tisch mit eigener Uhr. Ohne Vorgabe kommt immer ein echtes Kommando links.
function table(count: number, rounds: FlagsRounds = 1, options: FlagsOptions = {}) {
  const clock = { now: 1000 };
  const away = new Set<number>();
  const pushed: number[] = [];
  const next: number[] = []; // Zufall für den kommenden Takt: Seite, Prozentwurf, Art
  let notified = 0;
  const game = new Flags(
    () => people(count),
    () => void notified++,
    (seat) => !away.has(seat),
    (seat) => void pushed.push(seat),
    { rounds },
    {
      // Die zweite Zahl jedes Takts ist der Prozentwurf, 99 heißt „keine Finte“.
      rng: { int: (max) => next.shift() ?? (max === 100 ? 99 : 0) },
      now: () => clock.now,
      timer: false,
      ...options,
    },
  );
  const tv = () => game.view(0) as FlagsTvView;
  const pad = (seat: number) => game.view(seat) as FlagsPadView;
  const go = (ms: number) => {
    for (const end = clock.now + ms; clock.now < end; ) {
      clock.now += 10;
      game.tick();
    }
  };
  const until = (done: () => boolean, limit = 120_000) => {
    for (let ms = 0; !done(); ms += 10) {
      assert(ms < limit, "Zustand nicht erreicht, Phase " + game.phase);
      go(10);
    }
  };
  const press = (seat: number, side: Side) => game.act(seat, game.step, { type: "press", side });
  // Legt den nächsten Takt fest. `side` ist die richtige Seite, bei `wechsel` also die zweite.
  const plan = (kind: FlagsKind, side: Side) => {
    const { mix } = tempos[tv().tempo - 1];
    next.push(side === "left" ? 0 : 1);
    if (tv().sudden) return;
    if (kind === "echt") return void next.push(99);
    assert(mix.includes(kind), kind + " gibt es in dieser Stufe nicht");
    next.push(0, mix.indexOf(kind));
  };
  const signal = () => until(() => !!tv().beat?.open);
  const verdict = () => until(() => !tv().beat?.open);
  // Ein ganzer echter Takt links: Wer drückt was, und wie viele ms nach dem Signal?
  const beat = (presses: Record<number, Side | [Side, number]>) => {
    signal();
    const start = clock.now;
    const list = Object.entries(presses).map(([seat, p]) => ({ seat: Number(seat), side: Array.isArray(p) ? p[0] : p, at: Array.isArray(p) ? p[1] : 200 }));
    for (const { seat, side, at } of list.sort((a, b) => a.at - b.at)) {
      clock.now = start + at;
      press(seat, side);
    }
    verdict();
  };
  const all = (side: Side = "left") => Object.fromEntries(people(count).map((p) => [p.seat, side]));
  const begin = () => {
    game.act(0, game.step, { type: "begin" });
    until(() => game.phase === "play");
  };
  // Alle liegen richtig, bis die Stufe erreicht ist.
  const reach = (tempo: number) => {
    while (tv().tempo < tempo) beat(all());
  };
  const out = () => tv().seats.map((s) => s.out);
  return { game, clock, away, pushed, tv, pad, go, until, press, plan, signal, verdict, beat, all, begin, reach, out, notified: () => notified };
}

// --- 1. Wertung ----------------------------------------------------------------------------------
test("judge: alle vier Arten, beide Seiten und kein Druck", () => {
  for (const side of ["left", "right"] as const) {
    assert.deepEqual([judge("echt", side, side), judge("echt", side, other(side)), judge("echt", side)], ["ok", "wrong", "late"]);
    assert.deepEqual([judge("wechsel", side, side), judge("wechsel", side, other(side)), judge("wechsel", side)], ["ok", "feint", "late"]);
    for (const kind of ["zuck", "doppel"] as const)
      assert.deepEqual([judge(kind, side, side), judge(kind, side, other(side)), judge(kind, side)], ["feint", "feint", "ok"]);
  }
});

test("Es zählt nur der erste Druck je Takt", () => {
  const t = table(3);
  t.begin();
  t.signal();
  t.press(1, "right");
  t.press(1, "left"); // zu spät überlegt
  t.press(2, "left");
  t.press(2, "right"); // schadet nicht mehr
  t.press(3, "left");
  t.verdict();
  assert.deepEqual(t.out(), ["wrong", undefined, undefined]);
});

test("Takte: Quote, Mischung und Haltezeit je Stufe, im Stechen nur echte", () => {
  const rng = seeded(7);
  const n = 6000;
  tempos.forEach((tempo, i) => {
    const count: Record<FlagsKind, number> = { echt: 0, zuck: 0, wechsel: 0, doppel: 0 };
    let left = 0;
    for (let k = 0; k < n; k++) {
      const { kind, side, moves } = drawBeat(rng, tempo, false);
      count[kind]++;
      if (side === "left") left++;
      assert.equal(moves[0].at, 0);
      assert.equal(moves.length, kind === "zuck" || kind === "wechsel" ? 2 : 1);
      const last = moves.at(-1)!;
      if (moves.length > 1) {
        assert.equal(last.at, tempo.hold);
        assert(tempo.hold < 240, "kürzer als die schnellste Reaktion der Bots");
        assert.notEqual(moves[0].left, moves[0].right);
      }
      if (kind === "zuck") assert(!last.left && !last.right);
      else if (kind === "doppel") assert(last.left && last.right);
      else assert.deepEqual([last.left, last.right], [side === "left", side === "right"]);
      if (kind === "wechsel") assert.equal(moves[0][other(side)], true);
    }
    const near = (part: number, of: number) => assert(Math.abs(part / n - of) < 0.03, `Stufe ${i + 1}: ${part / n} statt ${of}`);
    near(left, 0.5);
    near(n - count.echt, tempo.feints / 100);
    for (const kind of ["zuck", "wechsel", "doppel"] as const)
      near(count[kind], tempo.mix.includes(kind) ? tempo.feints / 100 / tempo.mix.length : 0);
  });
  for (let k = 0; k < 500; k++) assert.equal(drawBeat(rng, tempos[6], true).kind, "echt");
});

// --- 2. Fenster ----------------------------------------------------------------------------------
test("Fenster: genau auf der Kulanz zählt, 1 ms später nicht, in der Ruhe folgenlos", () => {
  const t = table(4);
  t.begin();
  t.press(4, "right"); // Ruhe vor dem ersten Signal
  t.signal();
  const start = t.clock.now;
  t.press(3, "left");
  t.press(4, "left");
  t.clock.now = start + tempos[0].window + lagMs;
  t.press(1, "left");
  t.clock.now++;
  t.press(2, "left");
  t.game.tick();
  assert.deepEqual(t.out(), [undefined, "late", undefined, undefined]);
  t.press(1, "right"); // Ruhe nach dem Urteil
  t.signal();
  assert.equal(t.tv().seats[0].press, undefined);
});

test("Finten: Fenster ab der letzten Bewegung, früher Druck auf die erste Flagge ist falsch", () => {
  const t = table(4);
  t.begin();
  t.reach(5);
  const { hold, window } = tempos[4];

  t.plan("wechsel", "right");
  t.signal();
  const start = t.clock.now;
  assert.deepEqual([t.tv().beat!.left, t.tv().beat!.right], [true, false]);
  t.go(100);
  t.press(1, "left");
  t.press(4, "right"); // geraten, aber richtig: Es zählt nie, wann gedrückt wurde
  t.go(hold - 100);
  assert.deepEqual([t.tv().beat!.left, t.tv().beat!.right, t.tv().beat!.moves], [false, true, 2]);
  assert.equal(t.tv().clock!.left, window, "Der Wechsel kostet keine Reaktionszeit");
  t.clock.now = start + hold + window + lagMs;
  t.press(2, "right");
  t.press(3, "right");
  t.game.tick();
  assert.deepEqual(t.out(), ["feint", undefined, undefined, undefined]);
  assert.equal(t.tv().beat!.answer, "right");

  t.plan("zuck", "left");
  t.signal();
  t.go(50);
  t.press(2, "left");
  t.verdict();
  assert.deepEqual(t.out(), ["feint", "feint", undefined, undefined]);
  assert.equal(t.tv().beat!.answer, "none");

  t.plan("doppel", "left");
  t.signal();
  assert.deepEqual([t.tv().beat!.left, t.tv().beat!.right, t.tv().beat!.moves], [true, true, 1]);
  t.press(3, "right");
  t.verdict();
  assert.deepEqual(t.out(), ["feint", "feint", "feint", undefined]);
  assert.deepEqual(t.tv().winners, [4]);
});

// --- 3. Stechen ----------------------------------------------------------------------------------
test("Alle fallen zugleich: Stechen unter genau diesen, der Langsamste fliegt", () => {
  const t = table(4);
  t.begin();
  t.beat({ 1: "left", 2: "left", 3: "left" });
  assert.deepEqual(t.out(), [undefined, undefined, undefined, "late"]);
  t.beat({ 1: "right" });
  assert.deepEqual(t.out(), [undefined, undefined, undefined, "late"], "Davon ist niemand raus");
  assert.equal(t.tv().sudden, true);
  assert.equal(t.tv().clock!.total, tempos[0].rest + suddenMs);

  t.beat({ 1: ["left", 200], 2: ["left", 350], 3: ["left", 300], 4: ["left", 100] });
  assert.deepEqual(t.out(), [undefined, "slow", undefined, "late"]);
  // Wer falsch liegt, fliegt; dann ist nicht auch noch der Langsamste dran.
  t.beat({ 1: ["left", 900], 3: ["right", 100] });
  assert.deepEqual(t.out(), [undefined, "slow", "wrong", "late"]);
  assert.deepEqual(t.tv().winners, [1]);
  assert.deepEqual(t.tv().seats.map((s) => [s.place, s.gain]), [[1, 3], [3, 1], [2, 2], [4, 0]]);
});

test("Drei ergebnislose Takte hintereinander teilen die Runde", () => {
  const t = table(3);
  t.begin();
  t.beat({});
  assert.equal(t.tv().sudden, true);
  t.beat({ 1: "left", 2: "left", 3: "left" }); // exakt gleich schnell
  t.beat({ 1: "right" }); // alle daneben
  // Ein Ergebnis setzt den Zähler zurück.
  t.beat({ 1: "left", 2: "left" });
  assert.equal(t.tv().winners, undefined);
  for (let n = 1; n < dryLimit; n++) t.beat({});
  assert.equal(t.tv().winners, undefined);
  t.beat({});
  assert.deepEqual(t.tv().winners, [1, 2]);
  t.until(() => t.game.phase === "finished");
  assert.deepEqual(t.tv().champions, [1, 2]);
});

test("Ohne Fehler beginnt das Stechen nach dem letzten Takt der Stufe 7", () => {
  const t = table(2);
  t.begin();
  let beats = 0;
  while (!t.tv().sudden) {
    t.beat(t.all());
    beats++;
  }
  assert.equal(beats, tempos.reduce((sum, { beats }) => sum + beats, 0));
  assert.equal(t.tv().tempo, tempos.length);
  t.beat({ 1: ["left", 200], 2: ["left", 201] });
  assert.deepEqual(t.tv().winners, [1]);
});

test("Eine Partie endet auch, wenn nie jemand drückt", () => {
  const t = table(8, 5);
  t.begin();
  t.until(() => t.game.phase === "finished", 200_000);
  assert.equal(t.tv().round, 5);
  assert.equal(t.tv().champions!.length, 8);
});

// --- 4. Runden und Punkte ------------------------------------------------------------------------
test("Eine Runde geht nach dem Sturz direkt in den Endstand", () => {
  const t = table(3);
  t.game.act(0, 0, { type: "begin" });
  assert.equal(t.tv().clock!.total, countMs + ruleMs);
  t.until(() => t.game.phase === "play");
  t.beat({ 1: "left" });
  assert.equal(t.game.phase, "play");
  assert.deepEqual(t.tv().seats.map((s) => [s.points, s.gain, s.place]), [[2, 2, 1], [0, 0, 2], [0, 0, 2]]);
  t.go(closeMs - 10);
  assert.equal(t.game.phase, "play");
  t.go(10);
  assert.equal(t.game.phase, "finished");
  assert.deepEqual(t.tv().champions, [1]);
});

test("Drei Runden: zweimal Zwischenstand, Punkte zählen zusammen, alle stehen wieder", () => {
  const t = table(3, 3);
  t.begin();
  for (const [round, winner] of [[1, 1], [2, 2]]) {
    t.beat({ [winner]: "left" });
    t.until(() => t.game.phase !== "play");
    assert.deepEqual([t.game.phase, t.tv().round, t.tv().winners], ["roundEnd", round, [winner]]);
    t.until(() => t.game.phase === "countdown");
    assert.equal(t.tv().clock!.total, countMs, "Die Regelkarte kommt nur vor der ersten Runde");
    assert(t.tv().seats.every((s) => s.alive && !s.out && s.gain === undefined));
    t.until(() => t.game.phase === "play");
  }
  t.beat({ 2: "left" });
  t.until(() => t.game.phase !== "play");
  assert.equal(t.game.phase, "finished", "Nach der letzten Runde gibt es keinen Zwischenstand");
  assert.deepEqual(t.tv().seats.map((s) => s.points), [2, 4, 0]);
  assert.deepEqual(t.tv().champions, [2]);
  assert.deepEqual(t.game.carry(), { rounds: 3 });
});

// --- 5. Geheimhaltung ----------------------------------------------------------------------------
test("Zero-Leak: Bis zum Einziehen gleichen sich Finte und echtes Kommando in jeder Ansicht", () => {
  const { hold } = tempos[6];
  const record = (kind: FlagsKind, side: Side) => {
    const t = table(4);
    t.begin();
    t.reach(7);
    t.plan(kind, side);
    t.signal();
    const frames: string[] = [];
    for (let ms = 0; ms < hold; ms += 10) {
      if (ms === 100) t.press(1, "left");
      const views = [0, 1, 2, 9].map((seat) => t.game.view(seat)); // 9 schaut nur zu
      const text = JSON.stringify(views).replaceAll(t.game.id, "id");
      assert(!/kind|echt|zuck|wechsel|doppel|hold|answer/.test(text), text);
      frames.push(text);
      if (ms + 10 < hold) t.go(10);
    }
    t.go(10);
    return { frames, moves: t.tv().beat!.moves };
  };
  const real = record("echt", "left");
  const twitch = record("zuck", "left");
  const change = record("wechsel", "right");
  assert.deepEqual(twitch.frames, real.frames);
  assert.deepEqual(change.frames, real.frames);
  assert.deepEqual([real.moves, twitch.moves, change.moves], [1, 2, 2]);
});

test("Zero-Leak: Fremde Handys erfahren einen Druck erst mit dem Urteil", () => {
  const t = table(3);
  t.begin();
  t.signal();
  const before = JSON.stringify([t.pad(2), t.pad(3), t.pad(9)]);
  t.pushed.length = 0;
  const notified = t.notified();
  t.press(1, "right");
  assert.deepEqual(t.pushed.sort(), [0, 1]);
  assert.equal(t.notified(), notified, "Ein Druck geht nie an alle");
  assert.equal(JSON.stringify([t.pad(2), t.pad(3), t.pad(9)]), before);
  assert.equal(t.pad(1).me!.press, "right");
  assert.equal(t.tv().seats[0].press, "right");
  assert.equal(t.pad(9).me, undefined);
  t.press(2, "left");
  t.verdict();
  assert.equal(t.pad(3).seats[0].press, "right");
  assert.equal(t.pad(3).beat!.answer, "left");
});

// --- 6. Ungültige Eingaben -----------------------------------------------------------------------
test("Falscher Schritt, Unsinn, Zuschauer und Host-Befehle vom Handy bleiben wirkungslos", () => {
  const t = table(3);
  t.game.act(1, 0, { type: "setup", rounds: 5 });
  t.game.act(1, 0, { type: "begin" });
  for (const junk of [null, 7, "begin", {}, { type: "setup", rounds: 2 }, { type: "setup", rounds: "3" }]) t.game.act(0, 0, junk);
  t.game.act(0, 1, { type: "begin" });
  assert.deepEqual([t.tv().phase, t.tv().rounds, t.notified()], ["setup", 1, 0]);
  t.game.act(0, 0, { type: "setup", rounds: 3 });
  assert.equal(t.tv().rounds, 3);

  t.begin();
  t.game.act(0, t.game.step, { type: "setup", rounds: 1 });
  assert.equal(t.tv().rounds, 3);
  t.signal();
  t.pushed.length = 0;
  t.game.act(1, t.game.step - 1, { type: "press", side: "left" });
  t.game.act(1, String(t.game.step), { type: "press", side: "left" });
  for (const side of ["up", undefined, 0, ["left"]]) t.game.act(1, t.game.step, { type: "press", side });
  t.press(9, "left");
  t.press(0, "left");
  assert.deepEqual(t.pushed, []);
  t.press(1, "left");
  t.press(2, "left");
  t.verdict();
  assert.deepEqual(t.out(), [undefined, undefined, "late"]);
  t.signal();
  t.pushed.length = 0;
  t.press(3, "left"); // schon raus
  assert.deepEqual(t.pushed, []);
});

test("Zum Beginnen braucht es zwei verbundene Mitspieler", () => {
  const t = table(3);
  t.away.add(1).add(2);
  t.game.act(0, 0, { type: "begin" });
  assert.equal(t.game.phase, "setup");
  t.away.delete(1);
  t.game.act(0, 0, { type: "begin" });
  assert.deepEqual(t.tv().seats.map((s) => s.seat), [1, 3]);
});

// --- 7. Ausfälle ---------------------------------------------------------------------------------
test("TV weg: Der Takt verfällt, danach geht es mit Countdown im selben Stand weiter", () => {
  const t = table(3);
  t.begin();
  t.reach(2);
  t.beat({ 1: "left", 2: "left" });
  t.beat({ 1: "left", 2: "left" });
  t.signal();
  t.press(1, "right");
  t.away.add(0);
  t.press(2, "right");
  t.go(5000);
  assert.deepEqual([t.tv().phase, t.tv().paused, t.tv().beat], ["countdown", "tv", undefined]);
  assert.equal(t.tv().clock!.left, countMs);
  t.away.delete(0);
  t.go(countMs - 20);
  assert.equal(t.tv().phase, "countdown");
  t.go(20);
  assert.deepEqual([t.tv().phase, t.tv().tempo], ["play", 2]);
  assert.deepEqual(t.out(), [undefined, undefined, "late"]);
  t.beat({ 1: "left", 2: "left" });
  assert.equal(t.tv().tempo, 3, "Der dritte Takt der Stufe zählt weiter");
});

test("TV weg im Stechen, im Zwischenstand und nach dem letzten Sturz", () => {
  const t = table(2, 3);
  t.begin();
  t.beat({});
  assert.equal(t.tv().sudden, true);
  t.away.add(0);
  t.go(200);
  t.away.delete(0);
  t.until(() => t.game.phase === "play");
  assert.equal(t.tv().sudden, true);
  t.beat({ 1: "left" });
  t.go(500);
  t.away.add(0);
  t.go(5000);
  assert.deepEqual([t.tv().phase, t.tv().winners], ["play", [1]], "Der Sturz bleibt stehen");
  t.away.delete(0);
  t.go(closeMs - 500);
  assert.equal(t.game.phase, "roundEnd");
  t.go(1000);
  t.away.add(0);
  t.go(60_000);
  assert.equal(t.tv().clock!.left, endMs - 1000);
  t.away.delete(0);
  t.go(endMs - 1010);
  assert.equal(t.game.phase, "roundEnd");
  t.go(10);
  assert.deepEqual([t.tv().phase, t.tv().round, t.tv().sudden], ["countdown", 2, undefined]);
});

test("Alle Handys weg: Pause wie ohne TV", () => {
  const t = table(2);
  t.begin();
  t.signal();
  t.away.add(1).add(2);
  t.go(1000);
  assert.deepEqual([t.tv().phase, t.tv().paused], ["countdown", "players"]);
  t.away.delete(2);
  t.until(() => t.game.phase === "play");
  assert.deepEqual(t.out(), [undefined, undefined]);
});

test("Einzelnes Handy weg: übersteht Finten, fliegt beim nächsten echten Kommando", () => {
  const t = table(4);
  t.begin();
  t.reach(5);
  t.signal();
  t.press(1, "left");
  t.away.add(1); // erst gedrückt, dann getrennt: Der Druck zählt
  for (const seat of [2, 3, 4]) t.press(seat, "left");
  t.verdict();
  t.plan("zuck", "left");
  t.signal();
  t.verdict();
  assert.deepEqual(t.out(), [undefined, undefined, undefined, undefined]);
  // Zurück, ohne Schonfrist und ohne Nachteil
  t.away.delete(1);
  assert.equal(t.pad(1).me!.alive, true);
  t.beat(t.all());
  assert.equal(t.out()[0], undefined);
  t.away.add(1);
  t.beat({ 2: "left", 3: "left", 4: "left" });
  assert.deepEqual(t.out(), ["gone", undefined, undefined, undefined]);
  t.away.delete(1);
  assert.deepEqual([t.pad(1).me!.alive, t.pad(1).seats[0].place], [false, 4]);
});

test("Alle fallen zugleich: Ins Stechen kommen nur die Verbundenen", () => {
  const three = table(3);
  three.begin();
  three.away.add(3);
  three.beat({});
  assert.deepEqual([three.out(), three.tv().sudden], [[undefined, undefined, "gone"], true]);

  const one = table(3);
  one.begin();
  one.away.add(2).add(3);
  one.beat({});
  assert.deepEqual(one.tv().winners, [1]);
  assert.deepEqual(one.tv().seats.map((s) => s.points), [2, 0, 0]);

  // Von den Verbliebenen ist niemand verbunden, aber jemand anderes schaut noch zu.
  const none = table(3);
  none.begin();
  none.beat({ 1: "left", 2: "left" });
  none.away.add(1).add(2);
  none.beat({});
  assert.deepEqual(none.tv().winners, [1, 2]);
});

test("Rundenbeginn: nur Verbundene treten an, unter zwei endet die Partie", () => {
  const t = table(3, 3);
  t.begin();
  t.beat({ 1: "left" });
  t.away.add(3);
  t.until(() => t.tv().round === 2);
  assert.deepEqual(t.tv().seats.map((s) => [s.alive, s.out]), [[true, undefined], [true, undefined], [false, undefined]]);
  t.away.delete(3);
  assert.equal(t.pad(3).me!.alive, false);
  t.until(() => t.game.phase === "play");
  t.beat({ 1: "left" });
  assert.deepEqual(t.tv().winners, [1]);
  t.away.add(2).add(3);
  t.until(() => t.game.phase === "finished");
  assert.deepEqual([t.tv().round, t.tv().champions], [2, [1]]);
  assert.deepEqual(t.tv().seats.map((s) => s.points), [3, 0, 0]);
});

test("Eigener Timer: treibt die Partie an und bleibt nach dispose() und Endstand still", (ctx) => {
  ctx.mock.timers.enable({ apis: ["setTimeout"] });
  const t = table(2, 1, { timer: true });
  const pass = (ms: number) => {
    for (let k = 0; k < ms; k += 5) {
      t.clock.now += 5;
      ctx.mock.timers.tick(5);
    }
  };
  t.game.act(0, 0, { type: "begin" });
  pass(countMs + ruleMs + tempos[0].rest + 20);
  assert.equal(t.tv().beat?.open, true);
  // Eine Trennung des Fernsehers fällt spätestens nach 100 ms auf.
  t.away.add(0);
  pass(105);
  assert.equal(t.game.phase, "countdown");
  t.away.delete(0);
  t.game.dispose();
  const quiet = t.notified();
  pass(20_000);
  assert.equal(t.notified(), quiet);

  const full = table(2, 1, { timer: true });
  full.game.act(0, 0, { type: "begin" });
  for (let k = 0; k < 120_000 && full.game.phase !== "finished"; k += 5) {
    full.clock.now += 5;
    ctx.mock.timers.tick(5);
  }
  assert.equal(full.game.phase, "finished");
  const done = full.notified();
  for (let k = 0; k < 5_000; k += 5) {
    full.clock.now += 5;
    ctx.mock.timers.tick(5);
  }
  assert.equal(full.notified(), done);
});

// --- Bots ----------------------------------------------------------------------------------------
test("Bots: Reaktionszeit, Verwechslung und Finten-Quote je Stufe", () => {
  const rng = seeded(11);
  const n = 4000;
  const ctx = (tempo: number, beat: object, memory: object) =>
    ({
      seat: 1,
      pace: "normal",
      rng,
      memory,
      game: { id: "x", step: 3, role: "pad", phase: "play", round: 1, tempo, beat, me: { alive: true } },
    }) as unknown as Parameters<typeof bot.cue>[0];
  const share = (tempo: number, sample: (k: number) => boolean) => {
    let hits = 0;
    for (let k = 0; k < n; k++) if (sample(k)) hits++;
    return hits / n;
  };
  const near = (value: number, goal: number, off: number, what: string) => assert(Math.abs(value - goal) < off, `${what}: ${value} statt ${goal}`);
  for (const tempo of [3, 5, 7]) {
    const { window } = tempos[tempo - 1];
    let total = 0;
    const wrong = share(tempo, (k) => {
      const c = ctx(tempo, { n: k, moves: 1, left: true, right: false, open: true }, {});
      const cue = bot.cue(c)!;
      assert.deepEqual(bot.cue(c), cue, "Je Bewegung nur einmal gewürfelt");
      assert(typeof cue.delay === "number" && cue.delay >= 240);
      total += cue.delay;
      const action = bot.act(c) as unknown as [string, string, number, { side: Side }];
      assert.deepEqual(action.slice(0, 3), ["flags", "x", 3]);
      return action[3].side === "right";
    });
    near(wrong, 0.02, 0.01, "falsche Seite");
    near(total / n, 380 + 0.17 * window, 6, "Reaktionszeit");
    const fooledBy = (second: object) =>
      share(tempo, (k) => {
        const memory = {};
        const first = bot.cue(ctx(tempo, { n: k, moves: 1, left: true, right: false, open: true }, memory))!;
        const cue = bot.cue(ctx(tempo, { n: k, moves: 2, open: true, ...second }, memory));
        return cue?.key === first.key;
      });
    const quota = (3 * (tempo - 1)) / 100;
    near(fooledBy({ left: false, right: false }), quota, 0.02, "zuck");
    near(fooledBy({ left: false, right: true }), quota, 0.02, "wechsel");
    near(share(tempo, (k) => !!bot.cue(ctx(tempo, { n: k, moves: 1, left: true, right: true, open: true }, {}))), 0.08, 0.02, "doppel");
  }
});

// --- Bild und Ton am Fernseher -------------------------------------------------------------------
test("Klänge: Finte beginnt wie ein echtes Kommando, Ticks in jeder Ruhe gleich", () => {
  const listen = (kind: FlagsKind, side: Side) => {
    const t = table(2);
    t.begin();
    t.reach(5);
    t.plan(kind, side);
    let last = t.tv();
    const heard: string[][] = [];
    const hear = () => {
      const now = t.tv();
      const cues = flagsCues(last, now).map((c) => c.sound);
      if (cues.length) heard.push(cues);
      last = now;
      return now;
    };
    t.until(() => !!hear().beat?.open);
    if (kind === "echt" || kind === "wechsel") for (const seat of [1, 2]) t.press(seat, side);
    t.until(() => !hear().beat?.open);
    return heard;
  };
  assert.deepEqual(listen("echt", "left"), [["left"], ["pling", "tick", "tick"]]);
  assert.deepEqual(listen("zuck", "left"), [["left"], ["squeak"], ["pling", "tick", "tick"]]);
  assert.deepEqual(listen("wechsel", "right"), [["left"], ["squeak", "right"], ["pling", "tick", "tick"]]);
  assert.deepEqual(listen("doppel", "left"), [["left", "right"], ["pling", "tick", "tick"]]);
});

test("Klänge und Bewegungen: Ausscheiden, neue Stufe, Stechen, Ende", () => {
  const t = table(3);
  let last = t.tv();
  const cues = () => {
    const now = t.tv();
    const list = flagsCues(last, now);
    last = now;
    return list.map((c) => c.sound);
  };
  t.game.act(0, 0, { type: "begin" });
  assert.deepEqual(flagsCues(last, t.tv()).map((c) => c.at), [ruleMs, ruleMs + 1000, ruleMs + 2000]);
  cues();
  t.until(() => t.game.phase === "play");
  assert.deepEqual(cues(), ["go", "tick", "tick"]);
  t.beat({ 1: "left", 2: "left" });
  assert.deepEqual(cues(), ["pling", "toot", "tick", "tick"]);
  t.beat({ 1: "left", 2: "left" });
  cues();
  t.beat({ 1: "left", 2: "left" });
  const ready = flagsCues(last, t.tv());
  assert.deepEqual(ready.map((c) => c.sound), ["pling", "faster", "tick", "tick"]);
  assert(ready.every((c) => c.at >= 0 && c.at < t.tv().clock!.left));
  // Das Bild holt genau zu den Ticks aus.
  for (const { sound, at } of ready) if (sound === "tick") assert(pulse(t.tv(), t.tv().clock!.left - at - 40) > 0.5);
  assert.equal(pulse(t.tv(), t.tv().clock!.left), 0);
  cues();
  t.beat({});
  assert.deepEqual(cues(), ["roll", "tick", "tick"], "Niemand lag richtig, niemand fliegt");
  assert.equal(fooled(t.tv()), false);
  t.beat({ 1: "left" });
  assert.deepEqual(cues(), ["pling", "toot"]);
  t.until(() => t.game.phase === "finished");
  assert.deepEqual(cues(), ["finale"]);

  // Acht Plätze passen auf die Bühne und lassen unten links das Zahnrad frei.
  assert(slotOf(0, 8).x - slotOf(0, 8).wide / 2 >= 50 - 1e-9);
  assert(slotOf(7, 8).x + slotOf(7, 8).wide / 2 <= 1230 + 1e-9);
  // Wer schon länger raus ist, steht still und abgedunkelt da, auch bei weniger Bewegung.
  for (const calm of [true, false]) assert.deepEqual([fallPose(Infinity, calm).y, fallPose(Infinity, calm).grey], [0, true]);
  assert(fallPose(dropMs - 1, false).y > 200 && fallPose(200, true).y === 0);
});

// --- Ablauf mit echten Verbindungen --------------------------------------------------------------
type Client = Socket<ServerEvents, ClientEvents>;

async function lobby(t: TestContext) {
  const server = createServer();
  const running = attachLobby(server, "https://party.example");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const clients: Client[] = [];
  t.after(async () => {
    for (const socket of clients) socket.disconnect();
    await running.close();
  });
  return async (action: Action) => {
    const socket: Client = io("http://127.0.0.1:" + (address as { port: number }).port, { forceNew: true, reconnection: false });
    clients.push(socket);
    const seen: { view?: View } = {};
    socket.on("view", (view) => (seen.view = view));
    const reply = await socket.timeout(3000).emitWithAck("enter", action);
    assert(!("error" in reply));
    seen.view ??= reply.view;
    return { socket, seen, token: reply.token, code: reply.view.code };
  };
}

test("Über Socket.IO: Start, Druck, Wiederverbinden, Zuschauer, TV-Ausfall und Ende", { timeout: 30_000 }, async (t) => {
  const enter = await lobby(t);
  const tv = await enter({ type: "create" });
  const { code } = tv;
  const ada = await enter({ type: "join", code, name: "Ada" });
  const ben = await enter({ type: "join", code, name: "Ben" });
  const wait = (check: () => void) => t.waitFor(check, { timeout: 12_000 });
  const game = (who: { seen: { view?: View } }) => who.seen.view!.flags!;

  tv.socket.emit("start", null, "flags");
  await wait(() => assert.equal(game(ada).phase, "setup"));
  const { id } = game(tv);
  ada.socket.emit("flags", id, 0, { type: "begin" });
  tv.socket.emit("flags", "falsch", 0, { type: "begin" });
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(game(tv).phase, "setup");
  tv.socket.emit("flags", id, 0, { type: "begin" });
  await wait(() => assert.equal(game(ada).phase, "countdown"));
  assert.equal(game(tv).role, "tv");

  // Später dazu: schaut zu.
  const cem = await enter({ type: "join", code, name: "Cem" });
  assert.equal((game(cem) as FlagsPadView).me, undefined);
  assert.equal(game(cem).seats.length, 2);

  await wait(() => assert(game(ada).beat?.open));
  const { left } = game(ada).beat!;
  ada.socket.emit("flags", "falsch", game(ada).step, { type: "press", side: left ? "right" : "left" });
  ada.socket.emit("flags", id, game(ada).step, { type: "press", side: left ? "left" : "right" });
  await wait(() => assert((game(ada) as FlagsPadView).me!.press));
  assert.equal(game(ben).seats[0].press, undefined);
  assert.equal(game(tv).seats[0].press, left ? "left" : "right");

  // Handy lädt mitten im Takt neu und sieht seinen Druck wieder.
  ada.socket.disconnect();
  const again = await enter({ type: "resume", token: ada.token });
  assert.equal((game(again) as FlagsPadView).me?.alive, true);
  await wait(() => assert.deepEqual(game(tv).winners, [1]));
  assert.equal(game(ben).seats[1].out, "late");
  await wait(() => assert.equal(game(ben).phase, "finished"));

  // Revanche ohne Setup, mit neuer ID. Dann fehlt der Fernseher.
  tv.socket.emit("start", id, "flags");
  await wait(() => assert(game(again).id !== id && game(again).phase === "countdown"));
  assert.equal(game(again).seats.length, 3);
  tv.socket.disconnect();
  await wait(() => assert.equal(game(again).paused, "tv"));
  const back = await enter({ type: "resume", token: tv.token });
  await wait(() => assert.equal(game(again).paused, undefined));
  back.socket.emit("leave", game(back).id);
  await wait(() => assert.equal(again.seen.view!.flags, undefined));
});
