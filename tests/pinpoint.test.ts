// Punktlandung (Spec docs/pinpoint-spec.md, 7.3): Physik und Wertung, Eingaben, Folge, Geheimhaltung, Ausfälle.
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { attachLobby, publicBase } from "../src/server/lobby.ts";
import { Pinpoint } from "../src/server/pinpoint/pinpoint.ts";
import { planCourse, planOrder } from "../src/server/pinpoint/plan.ts";
import { seeded } from "../src/server/tavern/rng.ts";
import {
  cliffCar,
  graceMs,
  halfOf,
  holdFor,
  holdMaxMs,
  holdValue,
  idealMs,
  inputOf,
  introMs,
  judge,
  jumper,
  lagMs,
  leadMs,
  pinDisciplines,
  pointsFor,
  revealTiming,
  tapDrop,
  tapRest,
  tapValue,
  valueText,
  windowMs,
  type PinCourse,
  type PinDiscipline,
  type PinPadView,
  type PinRounds,
  type PinTvView,
} from "../src/shared/pinpoint.ts";
import type { ClientEvents, ServerEvents, View } from "../src/shared/protocol.ts";

const near = (a: number | undefined, b: number, off = 1e-6) =>
  assert(a !== undefined && Math.abs(a - b) <= off, `${a} statt ${b}`);

// --- Physik und Wertung --------------------------------------------------------------------------
// Von Hand gerechnete Runden mit bekannter idealer Zeit.
const known: Record<PinDiscipline, { course: PinCourse; ideal: number }> = {
  cliff: {
    course: { facts: { kind: "cliff", kmh: 108, wet: false }, demo: { kind: "cliff", v: 30, skid: 37.5 }, target: 127.5 },
    ideal: 3_000,
  },
  parachute: {
    course: { facts: { kind: "parachute", big: true }, demo: { kind: "parachute", brake: 20 }, target: 98.48 }, // 9,81 · 4² / 2 + 20
    ideal: 4_000,
  },
  glass: {
    course: { facts: { kind: "glass", strong: false }, demo: { kind: "glass", holdMs: 1_000, ml: 125 }, target: 325 }, // 100 ml/s
    ideal: 3_000,
  },
  bowling: {
    course: { facts: { kind: "bowling", fast: false }, demo: { kind: "bowling", holdMs: 1_000, reach: 4 }, target: 16 },
    ideal: 2_000,
  },
  catapult: {
    course: { facts: { kind: "catapult", wind: 9.81 }, demo: { kind: "catapult", holdMs: 1_000, reach: 10 }, target: 48 }, // +20 %
    ideal: 2_000,
  },
};
const valueAt = (d: PinDiscipline, course: PinCourse, ms: number) =>
  inputOf[d] === "tap" ? tapValue(course, ms) : holdValue(course, ms);

for (const d of pinDisciplines)
  test(`Physik und Wertung: ${d}`, () => {
    const { course, ideal } = known[d];
    near(idealMs(course), ideal);
    const scored = (ms: number) => judge(d, valueAt(d, course, ms));
    assert.deepEqual(scored(idealMs(course)), { points: 1000, bust: false, bullseye: true });
    const early = scored(ideal - 60);
    assert(early.points > 0 && early.points < 1000 && !early.bust);
    assert(scored(ideal - 120).points < early.points);
    // Nur Kante, Boden und Glasrand kennen ein Zuviel, bei Bowling und Katapult zählt der Abstand.
    const late = scored(ideal + 20);
    const strict = d !== "bowling" && d !== "catapult";
    assert.equal(late.bust, strict);
    assert.equal(late.points > 0, !strict);

    // Grenzen in der Einheit der Disziplin: genau am Ziel, halbe Punktzahl, nichts mehr ab dem Vierfachen.
    const half = halfOf[d];
    const off = (x: number) => (d === "glass" ? 100 - x : x);
    assert.equal(judge(d, off(half)).points, 500);
    assert.equal(judge(d, off(4 * half)).points, 0);
    assert.equal(judge(d, off(half / 10)).bullseye, true);
    assert.equal(judge(d, off(half / 10 + 0.01)).bullseye, false);
    if (strict) assert.deepEqual(judge(d, off(-0.01)), { points: 0, bust: true, bullseye: false });
    else for (const x of [0.4, half, 9]) assert.deepEqual(judge(d, x), judge(d, -x));
    assert.deepEqual(judge(d), { points: 0, bust: inputOf[d] === "tap", bullseye: false });

    // Dieselben Grenzen in gelosten Runden, dazu das Verhältnis von Probelauf und Ziel.
    for (let seed = 0; seed < 12; seed++) {
      const drawn = planCourse(seeded(seed), d);
      const best = idealMs(drawn);
      assert.equal(judge(d, valueAt(d, drawn, best)).points, 1000, `Runde ${seed}`);
      assert(best >= 1_400 && best <= 4_401, `Zeit ${best}`);
      if ("holdMs" in drawn.demo) {
        assert(drawn.demo.holdMs <= 0.8 * best + 1, "Der Probelauf verrät die Dauer nicht");
        near(holdFor(drawn, holdValue(drawn, 1_234)), 1_234, 1e-3);
      }
    }
  });

test("Bahnen am Fernseher enden dort, wo gewertet wird", () => {
  const cliff = known.cliff.course;
  const run = { v: 30, skid: 37.5, edge: 127.5 };
  near(cliffCar(run, 2_900, tapRest(cliff, 2_900)).x, 127.5 - tapValue(cliff, 2_900));
  assert.equal(cliffCar(run, 2_900, 9_000).state, "stop");
  assert.equal(cliffCar(run, 3_100, tapRest(cliff, 3_100)).state, "fall");
  near(cliffCar(run, 3_100, tapRest(cliff, 3_100) - 0.001).x, 127.5, 0.01);
  assert.equal(cliffCar(run, undefined, tapDrop(cliff)).state, "fall");

  const jump = known.parachute.course;
  const chute = { brake: 20, height: 98.48 };
  assert.equal(jumper(chute, 3_900, tapRest(jump, 3_900)).state, "land");
  assert.equal(jumper(chute, 4_100, tapRest(jump, 4_100)).state, "crash");
  near(jumper(chute, 4_100, tapRest(jump, 4_100) - 0.001).height, 0, 0.05);
  assert.equal(jumper(chute, undefined, tapDrop(jump)).state, "crash");
  assert.equal(pointsFor(0, 3), 1000);
  assert.equal(valueText("bowling", { value: -0.12, bust: false }), "12 cm zu kurz");
  assert.equal(valueText("glass", { value: 103, bust: true }), "Übergelaufen!");
});

test("Folge: ohne Wiederholung, bei drei Disziplinen mit Tippen und Halten", () => {
  const starts = new Set<string>();
  for (let seed = 0; seed < 40; seed++) {
    const all = planOrder(seeded(seed), 5);
    assert.deepEqual([...all].sort(), [...pinDisciplines].sort());
    starts.add(all[0]);
    const three = planOrder(seeded(seed), 3);
    assert.equal(new Set(three).size, 3);
    assert.equal(new Set(three.map((d) => inputOf[d])).size, 2);
  }
  assert.equal(starts.size, 5, "Jede Disziplin kann beginnen");
});

// --- Partie mit eigener Uhr ----------------------------------------------------------------------
function table({ count = 3, rounds = 3 as PinRounds, seed = 1 } = {}) {
  const people = Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: "P" + (i + 1), character: i }));
  const off = new Set<number>();
  const state = { now: 10_000, notified: 0, pushed: [] as number[] };
  const game = new Pinpoint(
    () => people,
    () => state.notified++,
    (seat) => !off.has(seat),
    (seat) => state.pushed.push(seat),
    { rounds },
    { rng: seeded(seed), now: () => state.now, timer: false },
  );
  const tv = () => game.view(0) as PinTvView;
  const pad = (seat: number) => game.view(seat) as PinPadView;
  const act = (seat: number, action: unknown, step: unknown = game.step) => game.act(seat, step, action);
  const skip = (ms: number) => {
    for (let left = ms; left > 0; left -= 50) {
      state.now += Math.min(50, left);
      game.tick();
    }
  };
  // Bis zu einer Bedingung weiterlaufen; jede Phase hat eine Obergrenze.
  const until = (done: () => boolean, most = 30_000) => {
    for (let ms = 0; !done(); ms += 50) {
      assert(ms < most, `hängt in ${game.phase}`);
      skip(50);
    }
  };
  const course = () => {
    const { facts, demo, target } = tv();
    return { facts, demo, target } as PinCourse;
  };
  const at = (ms: number) => (state.now = tv().clock!.startAt! + ms); // Zeit nach dem Start, ohne Takt
  return { game, state, off, people, tv, pad, act, skip, until, course, at };
}
type Table = ReturnType<typeof table>;

// Partie, deren erste Disziplin gerade läuft.
function playing(discipline: PinDiscipline, options: { count?: number; rounds?: PinRounds } = {}): Table {
  for (let seed = 1; seed < 200; seed++) {
    const tab = table({ ...options, seed });
    tab.act(0, { type: "begin" });
    if (tab.tv().discipline !== discipline) continue;
    tab.until(() => tab.game.phase === "play");
    return tab;
  }
  throw Error("Kein passender Zufall für " + discipline);
}
const pointsOf = (tab: Table) => tab.tv().seats.map((s) => s.points);
const tapOf = (tab: Table, seat: number) => tab.tv().taps?.find((p) => p.seat === seat)?.t;

test("Setup und fremde Eingaben: nur der Host richtet ein, alles Unpassende bleibt wirkungslos", () => {
  const tab = table({ rounds: 5 });
  const { game, act, tv } = tab;
  act(1, { type: "setup", rounds: 3 });
  act(1, { type: "begin" });
  for (const rounds of [4, "3", undefined]) act(0, { type: "setup", rounds });
  act(0, { type: "setup", rounds: 3 }, game.step + 1);
  assert.equal(tv().rounds, 5);
  assert.equal(game.phase, "setup");
  act(0, { type: "setup", rounds: 3 });
  assert.equal(tv().rounds, 3);
  assert.deepEqual(game.carry(), { rounds: 3 });

  tab.off.add(2).add(3);
  act(0, { type: "begin" });
  assert.equal(game.phase, "setup", "Eine Person genügt nicht");
  tab.off.delete(2);
  act(0, { type: "begin" });
  assert.equal(game.phase, "intro");
  tab.off.delete(3);
  // Platz 3 war beim Start getrennt und schaut deshalb zu.
  assert.deepEqual(tv().seats.map((s) => s.seat), [1, 2]);
  assert.equal(tab.pad(3).me, undefined);

  tab.until(() => game.phase === "play");
  tab.skip(leadMs + 200);
  const before = JSON.stringify([tv(), tab.pad(1), tab.pad(3)]);
  for (const move of [{ type: "tap" }, { type: "down" }, { type: "up", holdMs: 500 }]) {
    act(3, move);
    act(0, move);
    act(1, move, game.step - 1);
    act(1, move, String(game.step));
  }
  for (const junk of [null, 7, "tap", {}, { type: "begin" }, { type: "setup", rounds: 5 }]) act(1, junk);
  assert.equal(JSON.stringify([tv(), tab.pad(1), tab.pad(3)]), before);
});

test("Tippen: Der Zeitpunkt der Berührung zählt, aber nur in engen Grenzen", () => {
  const tab = playing("cliff", { count: 5 });
  const { act, at, tv } = tab;
  const start = tv().clock!.startAt!;
  at(-100);
  act(1, { type: "tap" });
  act(1, { type: "tap", at: start + 5_000 });
  assert.equal(tv().taps!.length, 0, "vor dem Start");
  at(1_000);
  for (const wrong of ["1", NaN, Infinity, null]) act(1, { type: "tap", at: wrong });
  assert.equal(tv().taps!.length, 0);
  act(1, { type: "tap", at: start + 960 });
  near(tapOf(tab, 1), 960);
  act(1, { type: "tap", at: start + 1_000 });
  near(tapOf(tab, 1), 960); // nur der erste Versuch
  act(2, { type: "tap", at: start });
  near(tapOf(tab, 2), 1_000 - lagMs);
  act(3, { type: "tap", at: start + 9_000 });
  near(tapOf(tab, 3), 1_000);

  // Kurz vor dem Sturz berührt, aber erst danach angekommen: zählt noch, solange der WLAN-Ausgleich reicht.
  const drop = tapDrop(tab.course());
  at(drop + 100);
  tab.game.tick();
  act(4, { type: "tap" });
  assert.equal(tapOf(tab, 4), undefined);
  act(4, { type: "tap", at: start + drop - 20 });
  near(tapOf(tab, 4), drop - 20);
  assert.equal(tab.pad(5).me!.state, "ready");
  at(drop + lagMs + 1);
  tab.game.tick();
  assert.equal(tab.pad(5).me!.state, "missed");
  act(5, { type: "tap", at: start + drop - 20 });
  assert.equal(tapOf(tab, 5), undefined);

  tab.until(() => tab.game.phase === "reveal");
  const result = (seat: number) => tv().results!.find((r) => r.seat === seat)!;
  near(result(1).value, tapValue(tab.course(), 960));
  assert.deepEqual([result(4).bust, result(5).bust, result(5).value], [true, true, undefined]);
});

test("Halten: Die Dauer des Handys gilt nur nahe an der gemessenen Spanne", () => {
  const tab = playing("bowling", { count: 7 });
  const { act, at, tv, pad, game } = tab;
  const hold = (seat: number, from: number, to: number, holdMs: unknown) => {
    at(from);
    act(seat, { type: "down" });
    at(to);
    act(seat, { type: "up", holdMs });
  };
  act(1, { type: "up", holdMs: 900 });
  assert.equal(pad(1).me!.state, "ready", "Loslassen ohne Drücken");
  at(100);
  act(1, { type: "down" });
  at(1_100);
  for (const wrong of ["900", NaN, -1, Infinity, undefined]) act(1, { type: "up", holdMs: wrong });
  assert.equal(pad(1).me!.state, "holding");
  act(1, { type: "up", holdMs: 960 }); // im Rahmen
  assert.equal(pad(1).me!.state, "done");
  act(1, { type: "down" });
  act(1, { type: "cancel" });
  assert.equal(pad(1).me!.state, "done", "nur ein Versuch");
  hold(2, 1_200, 2_200, 5_000); // zu lang behauptet
  hold(3, 2_200, 3_200, 0); // zu kurz behauptet

  // Fehlberührung und Abbruch geben den Versuch frei.
  hold(4, 3_200, 3_300, 90);
  assert.equal(pad(4).me!.state, "ready");
  act(4, { type: "down" });
  at(3_600);
  act(4, { type: "cancel" });
  assert.equal(pad(4).me!.state, "ready");
  act(4, { type: "down" }); // liegt bis zur Höchstdauer
  at(8_000);
  act(5, { type: "down" }); // liegt noch am Ende des Fensters
  at(3_600 + holdMaxMs);
  game.tick();
  assert.equal(pad(4).me!.state, "done");
  at(windowMs - 100);
  act(6, { type: "down" }); // drückt am Ende zu kurz
  at(windowMs + 1);
  act(7, { type: "down" });
  assert.equal(pad(7).me!.state, "ready", "Das Fenster ist zu");
  at(windowMs + lagMs);
  game.tick();
  assert.equal(game.phase, "reveal");
  const held = tv().results!.map((r) => (r.value === undefined ? undefined : Math.round(holdFor(tab.course(), r.value))));
  assert.deepEqual(held, [960, 1_000 + lagMs, 1_000 - lagMs, holdMaxMs, windowMs - 8_000, undefined, undefined]);
  assert.equal(tv().results![6].points, 0);
});

// --- Geheimhaltung -------------------------------------------------------------------------------
const secrets = ["demo", "target", "clock", "taps", "rush", "settled"];

test("Zero-Leak: Handys kennen nie Probelauf, Ziel oder fremde Versuche", () => {
  for (const discipline of pinDisciplines) {
    const tab = playing(discipline, { count: 3, rounds: 5 });
    const { game, act, tv, pad, at, state } = tab;
    // Zuschauer auf Platz 9 eingeschlossen; `clean` prüft jede Handy-Ansicht der Partie.
    const pads = () => [1, 2, 3, 9].map(pad);
    const clean = () => {
      for (const view of pads()) {
        for (const key of secrets) assert(!(key in view), `${key} am Handy in ${game.phase}`);
        if (game.phase === "play" || !tv().settled) assert.equal(view.results, undefined);
        const allowed = ["role", "id", "step", "phase", "paused", "rounds", "round", "seats", "discipline", "facts", "results", "me"];
        assert.deepEqual(Object.keys(view).filter((k) => !allowed.includes(k)), []);
        for (const s of view.seats) assert.deepEqual(Object.keys(s).sort(), ["character", "done", "name", "online", "points", "seat"]);
      }
    };
    clean();
    const { target, demo, facts } = tv();
    assert(target !== undefined && demo && facts?.kind === discipline);
    at(500);
    if (inputOf[discipline] === "hold") {
      // Dass jemand hält, erfährt nur das eigene Handy, auch der Fernseher nicht.
      const others = () => JSON.stringify([tv(), pad(2), pad(3), pad(9)]);
      const before = others();
      const { notified } = state;
      state.pushed.length = 0;
      act(1, { type: "down" });
      assert.equal(pad(1).me!.state, "holding");
      assert.equal(others(), before);
      assert.deepEqual([state.notified - notified, ...state.pushed], [0, 1]);
      at(500 + holdMaxMs - 50);
      act(1, { type: "up", holdMs: holdMaxMs - 50 }); // beim Glas läuft es über
      // Sonst ändert sich nur „fertig“; Weite und Überlaufen bleiben geheim.
      const plain = (view: PinTvView) =>
        JSON.stringify({ ...view, clock: undefined, seats: view.seats.map((s) => ({ ...s, done: false })) });
      assert.equal(plain(tv()), plain(JSON.parse(before)[0]));
      assert.deepEqual(tv().seats.map((s) => s.done), [true, false, false]);
      assert.equal(tv().taps, undefined);
    } else {
      act(1, { type: "tap" });
      assert.equal(tv().taps!.length, 1);
      assert.deepEqual(pad(2).seats.map((s) => s.done), [true, false, false]);
    }
    clean();
    tab.until(() => game.phase === "reveal");
    clean();
    assert(tv().results && !tv().settled);
    assert.deepEqual(pointsOf(tab), [0, 0, 0], "gebucht wird erst nach dem Foto-Finish");
    tab.until(() => !!tv().settled);
    clean();
    assert.deepEqual(pad(9).results, tv().results);
    // Die nächste Disziplin steht in keiner Ansicht, ihr Ziel fehlt im Intro auch am Fernseher.
    tab.until(() => game.phase === "intro");
    assert.equal(tv().target, undefined);
    assert.equal(tv().clock!.startAt, undefined);
    assert.equal(tv().results, undefined);
    assert(tv().demo);
    clean();
    const upcoming = pinDisciplines.filter((d) => d !== tv().discipline);
    for (const text of [tv(), ...pads()].map((v) => JSON.stringify(v))) for (const d of upcoming) assert(!text.includes(`"${d}"`), d);
  }
});

// --- Ablauf und Ausfälle -------------------------------------------------------------------------
// Alle Online-Plätze spielen die laufende Disziplin gleich gut.
function perform(tab: Table, seats = [1, 2, 3], miss = 100) {
  const { act, at, course, tv } = tab;
  const ideal = idealMs(course()) - miss;
  const tap = inputOf[tv().discipline!] === "tap";
  at(tap ? ideal : 100);
  for (const seat of seats) act(seat, tap ? { type: "tap" } : { type: "down" });
  if (tap) return;
  at(100 + ideal);
  for (const seat of seats) act(seat, { type: "up", holdMs: ideal });
}

test("Ganze Partie: vorzeitiges Ende, gebuchte Punkte, geteilter Sieg und Endstand", () => {
  const tab = table({ rounds: 5 });
  const { game, tv, act } = tab;
  act(0, { type: "begin" });
  const seen: PinDiscipline[] = [];
  let sum = 0;
  for (let round = 1; round <= 5; round++) {
    assert.equal(tv().round, round);
    seen.push(tv().discipline!);
    const { phaseAt } = tv().clock!;
    tab.until(() => game.phase === "play");
    near(tv().clock!.phaseAt - phaseAt, introMs, 51);
    perform(tab);
    // Haben alle losgelassen, geht es sofort weiter, sonst spätestens, wenn alle stehen.
    if (inputOf[seen.at(-1)!] === "hold") assert.equal(game.phase, "reveal");
    tab.until(() => game.phase === "reveal", 9_000);
    const { results } = tv();
    assert(results!.every((r) => r.winner && r.points === results![0].points && r.points > 0));
    sum += results![0].points;
    tab.skip(revealTiming[inputOf[seen.at(-1)!]].settleAt);
    assert.deepEqual(pointsOf(tab), [sum, sum, sum]);
    tab.until(() => game.phase !== "reveal", 5_000);
  }
  assert.equal(new Set(seen).size, 5);
  assert.equal(game.phase, "finished");
  assert.deepEqual(pointsOf(tab), [sum, sum, sum]);
  assert.equal(tv().discipline, undefined);
  const { step } = game;
  tab.skip(5_000);
  assert.equal(game.step, step);
});

test("Fernseher weg: Intro und Versuche beginnen neu, das Foto-Finish läuft weiter", () => {
  const tab = playing("glass");
  const { game, tv, pad, off, act, at } = tab;
  const first = tab.course();
  at(500);
  act(1, { type: "down" });
  tab.skip(1_000);
  const old = game.step;
  off.add(0);
  assert.equal(pad(1).paused, "tv");
  act(1, { type: "up", holdMs: 1_000 });
  tab.skip(60_000);
  assert.deepEqual([game.phase, tv().discipline, tv().round], ["intro", "glass", 1]);
  assert.equal(game.step, old + 1, "genau ein Neustart, egal wie lange die Pause dauert");
  assert.equal(pad(1).me!.state, "ready");
  off.delete(0);
  assert.equal(tv().paused, undefined);
  tab.skip(introMs - 100);
  assert.equal(game.phase, "intro", "Der Probelauf läuft nach der Rückkehr ganz");
  tab.until(() => game.phase === "play");
  assert.notDeepEqual(tab.course(), first);

  perform(tab);
  assert.equal(game.phase, "reveal");
  tab.skip(1_000);
  const { results, clock } = tv();
  const shown = tab.state.now - clock!.phaseAt;
  // Auch ohne ein einziges Handy steht die Uhr; die Ergebnisse bleiben.
  for (const seats of [[0], [1, 2, 3]]) {
    seats.forEach((s) => off.add(s));
    tab.skip(20_000);
    assert.equal(tv().paused, seats[0] ? "players" : "tv");
    seats.forEach((s) => off.delete(s));
  }
  assert.equal(game.phase, "reveal");
  near(tab.state.now - tv().clock!.phaseAt, shown, 51);
  assert.deepEqual(tv().results, results);
  assert.equal(tv().settled, undefined);
  tab.until(() => !!tv().settled, 4_000);
});

test("Handy weg: Halten verfällt, die Runde wartet höchstens die Schonfrist; beim Tippen läuft alles weiter", () => {
  const tab = playing("catapult");
  const { game, tv, pad, off, act, at } = tab;
  at(200);
  for (const seat of [1, 2, 3]) act(seat, { type: "down" });
  off.add(3);
  tab.skip(1_000);
  assert.equal(tv().paused, undefined, "Ein einzelnes Handy hält niemanden auf");
  off.delete(3);
  tab.skip(100);
  // Zurück mit freiem Versuch: Ein liegender Finger zählt nicht weiter.
  assert.equal(pad(3).me!.state, "ready");
  act(3, { type: "up", holdMs: 900 });
  assert.equal(pad(3).me!.state, "ready");
  for (const seat of [1, 2]) act(seat, { type: "up", holdMs: 1_100 });
  off.add(3);
  tab.skip(graceMs - 100);
  assert.equal(game.phase, "play");
  tab.skip(200);
  assert.equal(game.phase, "reveal");
  assert.deepEqual([tv().results![2].value, tv().results![2].points], [undefined, 0]);
  off.delete(3);
  assert.equal(pad(3).phase, "reveal");

  const jump = playing("parachute");
  const ideal = idealMs(jump.course());
  jump.off.add(2).add(3);
  jump.at(ideal - 300);
  jump.act(1, { type: "tap" });
  jump.off.delete(2);
  jump.at(ideal - 50);
  jump.act(2, { type: "tap" });
  jump.until(() => jump.game.phase === "reveal", 9_000);
  const { results } = jump.tv();
  assert.deepEqual(results!.map((r) => r.winner), [false, true, false]);
  assert.equal(results![2].bust, true);
});

test("dispose() stoppt den einzigen Takt", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let now = 0;
  let notified = 0;
  const people = [1, 2].map((seat) => ({ seat, name: "P" + seat, character: 0 }));
  const make = () => new Pinpoint(() => people, () => notified++, () => true, () => {}, { rounds: 3 }, { rng: seeded(3), now: () => now });
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 50) {
      now += 50;
      t.mock.timers.tick(50);
    }
  };
  const game = make();
  game.act(0, game.step, { type: "begin" });
  pass(introMs + 100);
  assert.equal(game.phase, "play");
  game.dispose();
  const { step } = game;
  const before = notified;
  pass(60_000);
  assert.deepEqual([game.step, notified], [step, before]);

  // Nach dem Endstand räumt die Partie selbst auf, auch wenn niemand etwas tut.
  const idle = make();
  idle.act(0, idle.step, { type: "begin" });
  pass(90_000);
  assert.equal(idle.phase, "finished");
  const after = notified;
  pass(10_000);
  assert.equal(notified, after);
});

// --- Über echte Verbindungen ---------------------------------------------------------------------
type Client = Socket<ServerEvents, ClientEvents>;

test("Socket: Uhrabgleich, Wiederverbinden, Pause des Fernsehers und vorzeitiges Ende", { timeout: 15_000 }, async (t: TestContext) => {
  const server = createServer();
  const lobby = attachLobby(server, publicBase(3000, "https://party.example/"));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const url = "http://127.0.0.1:" + address.port;
  const clients: Client[] = [];
  t.after(async () => {
    for (const c of clients) c.disconnect();
    await lobby.close();
  });
  async function enter(request: Parameters<ClientEvents["enter"]>[0]) {
    const socket: Client = io(url, { forceNew: true, reconnection: false });
    clients.push(socket);
    const seen: { view?: View } = {};
    socket.on("view", (v) => (seen.view = v));
    const made = await socket.timeout(3_000).emitWithAck("enter", request);
    assert(!("error" in made));
    seen.view ??= made.view;
    return { socket, token: made.token, game: () => seen.view?.pinpoint, code: made.view.code };
  }
  const host = await enter({ type: "create" });
  const ada = await enter({ type: "join", code: host.code, name: "Ada" });
  const ben = await enter({ type: "join", code: host.code, name: "Ben" });
  host.socket.emit("start", null, "pinpoint");
  await t.waitFor(() => assert.equal(host.game()?.phase, "setup"));
  const { id, step } = host.game()!;
  host.socket.emit("pinpoint", id, step, { type: "begin" });
  await t.waitFor(() => assert.equal(ada.game()?.phase, "intro"));

  // Uhrabgleich: zwei Antworten im selben Maß wie die Uhr des Fernsehers
  const sync = () => ada.socket.timeout(2_000).emitWithAck("pinpointSync", id);
  const [a, b] = [await sync(), await sync()];
  const tv = host.game();
  assert(tv?.role === "tv" && b >= a && a >= tv.clock!.phaseAt);

  // Dieselbe Sitzung auf neuer Verbindung: gleicher Platz, die alte meldet ihn nicht ab.
  const again = await enter({ type: "resume", token: ben.token });
  await t.waitFor(() => assert.equal(again.game()?.phase, "intro"));
  ben.socket.disconnect();
  await new Promise((r) => setTimeout(r, 100));
  assert.deepEqual(host.game()!.seats.map((s) => [s.seat, s.online]), [[1, true], [2, true]]);
  again.socket.disconnect();
  await t.waitFor(() => assert.equal(host.game()!.seats[1].online, false));
  assert.equal(host.game()!.paused, undefined);

  // Fernseher weg und wieder da: Handys sehen die Pause, die Disziplin beginnt neu.
  const { discipline, step: running } = host.game()!;
  host.socket.disconnect();
  await t.waitFor(() => assert.equal(ada.game()?.paused, "tv"));
  const back = await enter({ type: "resume", token: host.token });
  await t.waitFor(() => {
    const game = back.game();
    assert(game?.role === "tv" && !game.paused && game.phase === "intro" && game.step > running);
    assert.equal(game.discipline, discipline);
  });
  assert.equal(ada.game()!.id, id);

  // Ben kehrt mitten in der Partie zurück und bekommt sofort seinen eigenen, freien Versuch.
  const returned = (await enter({ type: "resume", token: ben.token })).game();
  assert(returned?.role === "pad" && returned.id === id);
  assert.equal(returned.me?.state, "ready");
  await t.waitFor(() => assert.equal(back.game()!.seats[1].online, true));

  // „Spiel beenden“ führt zurück zur Auswahl; die alte ID ist danach wirkungslos.
  back.socket.emit("leave", id);
  await t.waitFor(() => assert.equal(ada.game(), undefined));
  ada.socket.emit("pinpoint", id, running, { type: "tap" });
  back.socket.emit("start", null, "pinpoint");
  await t.waitFor(() => assert.equal(back.game()?.phase, "setup", "ohne Vorgänger beginnt es im Setup"));
});
