import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { DeckGame } from "../src/server/tavern/deck.ts";
import { Director } from "../src/server/tavern/director.ts";
import { load } from "../src/server/tavern/revolver.ts";
import { seeded } from "../src/server/tavern/rng.ts";
import { Tavern } from "../src/server/tavern/tavern.ts";
import type { DeckRank } from "../src/shared/tavern/deck.ts";
import {
  accuseMs,
  bangMs,
  clickMs,
  dealMs,
  flipMs,
  forcedMs,
  forfeitAfterMs,
  playMs,
  roundEndMs,
  spinMs,
  suspenseMs,
  triggerMs,
  verdictMs,
} from "../src/shared/tavern/timing.ts";

const names = ["", "Ada", "Ben", "Cem", "Dana", "Eli"];
// Node setzt beim Mock-Tick zuerst die Endzeit; Beats, die weitere Timer starten, laufen daher
// nur bei kleinen Schritten pünktlich. `slack` gleicht die Schrittweite aus.
const slack = 50;
function stepper(t: TestContext) {
  return (ms: number) => {
    for (let done = 0; done < ms; done += 10) t.mock.timers.tick(Math.min(10, ms - done));
  };
}
const people = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: names[i + 1], character: i }));

function table(t: TestContext, n = 3, clockMs = 30_000, starter = 1) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const director = new Director(() => {});
  const online = new Set(Array.from({ length: n + 1 }, (_, i) => i));
  const game = new DeckGame(people(n), {
    director,
    notify: () => {},
    online: (s) => online.has(s),
    rng: seeded(42),
    clockMs,
  });
  game.begin(starter);
  t.mock.timers.tick(dealMs);
  game.tableRank = "queen";
  let k = 0;
  return {
    game,
    director,
    online,
    tick: stepper(t),
    give(seat: number, ...ranks: DeckRank[]) {
      game.sit(seat)!.hand = ranks.map((rank) => ({ id: "t" + k++, rank }));
      return game.sit(seat)!.hand.map((c) => c.id);
    },
    bullet(seat: number, chamber: number) {
      game.sit(seat)!.revolver = load({ int: () => chamber });
    },
  };
}
// Aufdecken bis zum Urteil.
const revealMs = (cards: number) => accuseMs + flipMs * cards + verdictMs + slack;
// Längste mögliche Auflösung eines Schusses.
const shotMs = (r: "click" | "bang") =>
  spinMs + suspenseMs[1] + (r === "bang" ? bangMs : clickMs) + slack;

test("Austeilen: je 5 Karten, eindeutige IDs, Startspieler am Zug", (t) => {
  for (const n of [2, 3, 4]) {
    const { game } = table(t, n, 30_000, 2);
    const hands = game.sits.map((s) => game.hand(s.seat)!);
    assert(hands.every((h) => h.length === 5));
    const ids = hands.flat().map((c) => c.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.deepEqual(game.actors, [2]);
    assert.equal(game.phase, "turn");
    assert.equal(game.table().pile, 0);
    t.mock.timers.reset();
  }
});

test("Ungültige Züge werden still verworfen", (t) => {
  const { game, give } = table(t);
  const [a, b, c, d] = give(1, "queen", "queen", "king", "ace", "joker");
  const foreign = give(2, "ace")[0];
  const turn = game.turn;
  assert.equal(game.liar(1), false, "LÜGNER ohne vorherigen Zug");
  assert.equal(game.play(2, [foreign]), false, "nicht am Zug");
  assert.equal(game.play(1, []), false);
  assert.equal(game.play(1, [a, b, c, d]), false, "mehr als 3");
  assert.equal(game.play(1, [a, a]), false, "doppelt");
  assert.equal(game.play(1, [foreign]), false, "fremde Karte");
  assert.equal(game.play(1, "a"), false);
  assert.equal(game.trigger(1), false, "kein Abzug im Zug");
  assert.equal(game.turn, turn);
  assert.equal(game.sit(1)!.hand.length, 5);
  assert.equal(game.play(1, [a, b]), true);
  assert.equal(game.play(1, [c]), false, "während die Karten fliegen");
  assert.equal(game.liar(2), false, "während die Karten fliegen");
});

test("Wahre Karten (inkl. Joker): Ankläger schießt; Revolverstand bleibt über Runden", (t) => {
  const { game, give, bullet, tick } = table(t);
  const [q, j] = give(1, "queen", "joker", "ace");
  give(2, "king", "king");
  bullet(2, 1); // zweite Kammer
  assert(game.play(1, [q, j]));
  tick(playMs);
  assert.deepEqual(game.actors, [2]);
  assert.deepEqual(game.legal(2), { play: { min: 1, max: 2 }, liar: true });
  assert(game.liar(2));
  assert.equal(game.phase, "reveal");
  assert.equal(game.table().reveal?.cards, undefined, "Ränge erst beim Umdrehen");
  tick(accuseMs);
  assert.deepEqual(game.table().reveal?.cards, ["queen", "joker"]);
  assert.equal(game.table().reveal?.truthful, undefined, "Urteil erst im Urteil-Beat");
  tick(flipMs * 2);
  assert.equal(game.table().reveal?.truthful, true);
  tick(verdictMs);
  assert.equal(game.phase, "trigger");
  assert.deepEqual(game.actors, [2]);
  assert.deepEqual(game.legal(2), { trigger: true });
  assert.equal(game.trigger(1), false);
  assert(game.trigger(2));
  assert.equal(game.phase, "resolve");
  assert.equal(game.table().shots?.[0].result, undefined, "Ergebnis erst im eigenen Beat");
  tick(shotMs("click"));
  assert.equal(game.table().shots?.[0].result, "click");
  assert.equal(game.sit(2)!.revolver.pulls, 1);
  tick(roundEndMs + dealMs + slack);
  assert.equal(game.round, 2);
  assert.deepEqual(game.actors, [2], "Schütze überlebt und beginnt");
  assert.equal(game.sit(2)!.revolver.pulls, 1, "Trommelstand bleibt");
  assert(game.sits.every((s) => s.hand.length === 5));
  // Zweiter Abzug von Ben: jetzt Kammer 2 – Schuss.
  const [k] = give(2, "king");
  game.tableRank = "ace";
  assert(game.play(2, [k]));
  tick(playMs);
  assert(game.liar(3));
  tick(revealMs(1));
  assert(game.trigger(2));
  tick(shotMs("bang"));
  assert.equal(game.table().shots?.[0].result, "bang");
  assert.equal(game.table().shots?.[0].chamber, 2);
  assert.equal(game.sit(2)!.alive, false);
  assert.equal(game.sit(2)!.out, "shot");
  tick(roundEndMs + dealMs + slack);
  assert.deepEqual(game.actors, [3], "nach dem Tod: nächster Lebender");
  assert.equal(game.sit(2)!.hand.length, 0, "Ausgeschiedene bekommen keine Karten");
});

test("Gelogen: Beschuldigter schießt und beginnt die nächste Runde", (t) => {
  const { game, give, bullet, tick } = table(t);
  const [k] = give(1, "king", "queen");
  bullet(1, 5);
  game.play(1, [k]);
  tick(playMs);
  game.liar(2);
  tick(revealMs(1));
  assert.equal(game.table().reveal?.truthful, false);
  assert.deepEqual(game.actors, [1]);
  game.trigger(1);
  tick(shotMs("click") + roundEndMs + dealMs + slack);
  assert.deepEqual(game.actors, [1]);
  assert.equal(game.sit(1)!.revolver.pulls, 1);
});

test("Ohne Karten übersprungen, Anklage nach letzter Karte, Pflichtanklage ohne Deadlock", (t) => {
  const { game, give, tick, bullet } = table(t);
  const [q1] = give(1, "queen");
  const two = give(2, "queen", "ace", "ace", "ace", "ace");
  const [k3] = give(3, "king");
  bullet(3, 0);
  game.play(1, [q1]);
  tick(playMs);
  assert.equal(game.sit(1)!.hand.length, 0);
  game.play(2, [two[0]]);
  tick(playMs);
  assert.deepEqual(game.actors, [3]);
  game.play(3, [k3]);
  tick(playMs);
  // Ada hat keine Karten mehr und wird übersprungen; Ben hat als Einziger noch Karten.
  assert.deepEqual(game.actors, [2]);
  assert.equal(game.forced, true);
  assert.deepEqual(game.legal(2), { liar: true, forcedLiar: true });
  assert.equal(game.play(2, [two[1]]), false, "Legen ist bei Pflicht verboten");
  tick(forcedMs);
  assert.equal(game.phase, "reveal", "Pflichtanklage läuft automatisch");
  assert.equal(game.autopilot, 2);
  assert.equal(game.table().reveal?.forced, true);
  assert.equal(game.table().reveal?.seat, 3, "Cem ist trotz 0 Karten anklagbar");
  tick(revealMs(1));
  assert.deepEqual(game.actors, [3]);
  tick(triggerMs);
  assert.equal(game.phase, "resolve", "Abzug automatisch nach Frist");
  tick(shotMs("bang"));
  assert.equal(game.sit(3)!.alive, false);
});

test("Pflichtanklage auch direkt nach dem letzten Kartenzug des Vorgängers", (t) => {
  const { game, give, tick } = table(t, 2);
  const [a] = give(1, "ace");
  give(2, "queen", "queen");
  game.play(1, [a]);
  tick(playMs);
  assert.deepEqual(game.legal(2), { liar: true, forcedLiar: true });
  assert(game.liar(2));
});

test("Zuguhr: Autopilot legt genau eine passende Karte", (t) => {
  const { game, give, tick } = table(t, 3, 20_000);
  const ids = give(1, "ace", "king", "queen");
  tick(19_999);
  assert.equal(game.phase, "turn");
  tick(1);
  assert.equal(game.autopilot, 1);
  assert.deepEqual(
    game.sit(1)!.hand.map((c) => c.id),
    [ids[0], ids[1]],
    "Dame (Tischkarte) gelegt",
  );
  tick(playMs);
  assert.deepEqual(game.actors, [2]);
});

test("Ohne Uhr: nur Offline-Spieler bekommen eine Frist", (t) => {
  const { game, online, tick } = table(t, 3, 0);
  tick(120_000);
  assert.deepEqual(game.actors, [1], "online: keine Frist");
  online.delete(1);
  game.presence();
  tick(30_000);
  assert.equal(game.autopilot, 1);
});

test("Partieende mit Sieger", (t) => {
  const { game, give, tick, bullet } = table(t, 2);
  const [k] = give(1, "king", "ace");
  bullet(1, 0);
  game.play(1, [k]);
  tick(playMs);
  game.liar(2);
  tick(revealMs(1));
  game.trigger(1);
  tick(shotMs("bang") + roundEndMs + slack);
  assert.equal(game.phase, "finished");
  assert.equal(game.winner, 2);
  assert.deepEqual(game.actors, []);
});

function tavern(t: TestContext, n = 3, clock = 30) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const online = new Set(Array.from({ length: n + 1 }, (_, i) => i));
  const bar = new Tavern(people(n), () => {}, (s) => online.has(s), undefined, seeded(3));
  bar.act(0, 0, {
    type: "setup",
    setup: { mode: "deck", variant: "basic", seats: people(n).map((p) => p.seat), clock },
  });
  bar.act(0, 0, { type: "begin" });
  t.mock.timers.tick(dealMs);
  return { bar, online, tick: stepper(t) };
}

test("Vorphase: nur gültige Einstellungen, nur der Host", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const online = new Set([0, 1, 2, 3, 4, 5]);
  const bar = new Tavern(people(5), () => {}, (s) => online.has(s));
  assert.deepEqual(bar.setup.seats, [1, 2, 3, 4], "Standard: die ersten vier");
  const good = { mode: "deck", variant: "basic", seats: [5, 2], clock: 20 };
  bar.act(1, 0, { type: "setup", setup: good });
  assert.deepEqual(bar.setup.seats, [1, 2, 3, 4], "Spieler dürfen nicht einstellen");
  for (const bad of [
    { ...good, variant: "traditional" },
    { ...good, variant: "nope" },
    { ...good, mode: "poker" },
    { ...good, mode: "dice", variant: "devil" },
    { ...good, seats: [1, 2, 3, 4, 5] },
    { ...good, seats: [1, 1] },
    { ...good, seats: [1, 9] },
    { ...good, clock: 7 },
  ]) {
    bar.act(0, 0, { type: "setup", setup: bad });
    assert.deepEqual(bar.setup.seats, [1, 2, 3, 4]);
  }
  bar.act(0, 0, { type: "setup", setup: good });
  assert.deepEqual(bar.setup.seats, [2, 5], "Reihenfolge nach Platz");
  assert.equal(bar.setup.clock, 20);
  assert.equal(bar.view(1).me?.spectator, true);
  online.delete(5);
  bar.act(0, 0, { type: "begin" });
  assert.equal(bar.phase, "setup", "alle Gewählten müssen online sein");
  online.add(5);
  bar.act(0, 0, { type: "begin" });
  assert.equal(bar.phase, "deal");
  const revanche = new Tavern(people(5), () => {}, () => true, bar.setup);
  assert.deepEqual(revanche.setup.seats, [2, 5]);
  assert.equal(revanche.setup.clock, 20);
  const devil = new Tavern(people(5), () => {}, () => true);
  devil.act(0, 0, { type: "setup", setup: { ...good, variant: "devil" } });
  assert.equal(devil.setup.variant, "devil", "Teufelskarte ist spielbar");
  assert.equal(new Tavern(people(5), () => {}, () => true, devil.setup).setup.variant, "devil", "Revanche behält die Variante");
});

test("Ohne Fernseher pausiert die Kneipe samt Uhr", (t) => {
  const { bar, online, tick } = tavern(t);
  const turn = bar.turn;
  tick(10_000);
  online.delete(0);
  tick(500);
  assert.equal(bar.paused, true);
  const left = bar.view(1).clock?.left;
  tick(120_000);
  assert.equal(bar.turn, turn, "kein Autopilot während der Pause");
  assert.equal(bar.view(1).clock?.left, left);
  const actor = bar.view(0).actors[0];
  bar.act(actor, turn, { type: "play", cards: [bar.view(actor).me!.hand![0].id] });
  assert.equal(bar.turn, turn, "keine Züge während der Pause");
  online.add(0);
  tick(500);
  assert.equal(bar.paused, false);
  tick(left! + slack);
  assert.notEqual(bar.turn, turn, "Uhr läuft mit Restzeit weiter");
});

test("Aufgeben lassen: erst nach 30 s offline, nur durch den Host", (t) => {
  const { bar, online, tick } = tavern(t, 3, 0);
  const actor = bar.view(0).actors[0];
  const other = [1, 2, 3].find((s) => s !== actor)!;
  online.delete(other);
  tick(500);
  bar.act(0, bar.turn, { type: "forfeit", seat: other });
  assert.equal(bar.view(0).seats.find((s) => s.seat === other)?.alive, true, "zu früh");
  tick(forfeitAfterMs);
  assert.deepEqual(bar.view(0).forfeitable, [other]);
  bar.act(actor, bar.turn, { type: "forfeit", seat: other });
  assert.equal(bar.view(0).seats.find((s) => s.seat === other)?.alive, true, "nur Host");
  bar.act(0, bar.turn, { type: "forfeit", seat: actor });
  assert.equal(bar.view(0).seats.find((s) => s.seat === actor)?.alive, true, "online");
  bar.act(0, bar.turn, { type: "forfeit", seat: other });
  const seat = bar.view(0).seats.find((s) => s.seat === other)!;
  assert.equal(seat.alive, false);
  assert.equal(seat.out, "forfeit");
  assert.equal(seat.cards, 0);
  assert.equal(bar.phase, "turn");
  assert.deepEqual(bar.view(0).actors, [actor]);
});

test("Aufgeben des letzten Gegners beendet die Partie", (t) => {
  const { bar, online, tick } = tavern(t, 2, 0);
  online.delete(2);
  tick(forfeitAfterMs + 500);
  bar.act(0, bar.turn, { type: "forfeit", seat: 2 });
  assert.equal(bar.phase, "finished");
  assert.equal(bar.view(0).winner, 1);
});
