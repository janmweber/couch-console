import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { pokerAutopilot } from "../src/server/tavern/autopilot.ts";
import { Director } from "../src/server/tavern/director.ts";
import { PokerGame } from "../src/server/tavern/poker.ts";
import { seeded } from "../src/server/tavern/rng.ts";
import { Tavern } from "../src/server/tavern/tavern.ts";
import type { Suit, TableRank } from "../src/shared/tavern/deck.ts";
import { compare, evaluate, handName, type PlayingCard } from "../src/shared/tavern/poker.ts";
import {
  betMs,
  boardMs,
  foldMs,
  pokerDealMs,
  showMs,
  triggerMs,
  verdictMs,
} from "../src/shared/tavern/timing.ts";

const names = ["", "Ada", "Ben", "Cem", "Dana", "Eli", "Fynn", "Gül"];
const slack = 50;
const people = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: names[i + 1], character: i }));

// Kurzschrift: „Ah“ = Herz-Ass, „Td“ = Karo-Zehn, „9c“ = Kreuz-Neun, „2s“ = Pik-Zwei.
const ranks: Record<string, TableRank> = {
  "2": "2", "3": "3", "4": "4", "5": "5", "6": "6", "7": "7", "8": "8", "9": "9",
  T: "10", J: "jack", Q: "queen", K: "king", A: "ace",
};
const suitOf: Record<string, Suit> = { s: "spades", h: "hearts", d: "diamonds", c: "clubs" };
const card = (x: string): PlayingCard => ({ rank: ranks[x[0]], suit: suitOf[x[1]] });
const cards = (x: string) => x.split(" ").map(card);
const rate = (x: string) => evaluate(cards(x));

function table(t: TestContext, n = 3, starter = 1, seed = 11) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const director = new Director(() => {});
  const online = new Set(Array.from({ length: n + 1 }, (_, i) => i));
  const game = new PokerGame(people(n), {
    director,
    notify: () => {},
    online: (s) => online.has(s),
    rng: seeded(seed),
    clockMs: 30_000,
  });
  game.begin(starter);
  t.mock.timers.tick(pokerDealMs);
  const internal = game as unknown as { deck: { id: string; rank: TableRank; suit: Suit }[] };
  const tick = (ms: number) => {
    for (let done = 0; done < ms; done += 10) t.mock.timers.tick(Math.min(10, ms - done));
  };
  return {
    game,
    online,
    tick,
    // Weiterlaufen, bis der Zustand erreicht ist (Schüsse haben zufällige Spannungspausen).
    until(ok: () => boolean, max = 60_000) {
      for (let done = 0; !ok(); done += 10) {
        assert(done < max, "Zustand nie erreicht");
        t.mock.timers.tick(10);
      }
    },
    // Hände und kommende Gemeinschaftskarten festlegen (IDs bleiben zufällig).
    rig(hands: Record<number, string>, board = "") {
      for (const [seat, h] of Object.entries(hands))
        game.sit(Number(seat))!.hand = cards(h).map((c, i) => ({ ...c, id: "r" + seat + "." + i }));
      board.split(" ").filter(Boolean).forEach((x, i) => (internal.deck[i] = { ...card(x), id: "b." + i }));
    },
    // Alle in Reihenfolge schieben bzw. mitgehen, bis die Setzrunde vorbei ist.
    checkAround() {
      for (let i = 0; i < 10 && game.phase === "turn" && game.actors.length; i++) {
        const a = game.actors[0];
        const s = game.sit(a)!;
        assert(game.move(a, s.stake === game.bet ? "check" : "call"));
        tick(betMs + slack);
      }
    },
  };
}

test("Bewertung: alle Kategorien, Ass unten, Kicker, Gleichstand, beste Fünf aus Sieben", () => {
  const ladder = [
    "Ah Kd 9c 7s 3h",
    "Ah Ad 9c 7s 3h",
    "Ah Ad 9c 9s 3h",
    "Ah Ad Ac 7s 3h",
    "5h 4d 3c 2s Ah",
    "6h 5d 4c 3s 2h",
    "Ah Jh 9h 7h 3h",
    "Ah Ad Ac 3s 3h",
    "9h 9d 9c 9s 3h",
    "5h 4h 3h 2h Ah",
    "Ah Kh Qh Jh Th",
  ].map(rate);
  for (let i = 1; i < ladder.length; i++) assert(compare(ladder[i], ladder[i - 1]) > 0, "Stufe " + i);
  assert.equal(handName(rate("5h 4d 3c 2s Ah")), "Straße bis Fünf", "Ass unten");
  assert.equal(handName(rate("Ah Kh Qh Jh Th")), "Royal Flush");
  assert.equal(handName(rate("Qh Qd 5c 5s 3h")), "Zwei Paare: Damen und Fünfen");
  assert.equal(handName(rate("Qh Qd Qc 5s 5h")), "Full House: Damen über Fünfen");
  assert.equal(handName(rate("Kh 9d 7c 4s 2h")), "Höchste Karte: König");
  assert.equal(handName(rate("Ah Ad")), "Paar Asse", "Teilhand vor dem Flop");
  // Kicker und Gleichstand
  assert(compare(rate("Ah Ad Kc 7s 3h"), rate("As Ac Qc 7d 3d")) > 0, "Kicker König schlägt Dame");
  assert(compare(rate("Kh Kd 5c 5s Ah"), rate("Ks Kc 5d 5h Qh")) > 0, "zwei Paare: Kicker");
  assert.equal(compare(rate("Ah Kd 9c 7s 3h"), rate("As Kc 9d 7d 3s")), 0, "Farben sind gleichwertig");
  assert(compare(rate("Ah Kh Qh Jh 9h"), rate("Ad Kd Qd Jd Tc")) > 0, "Flush schlägt Straße");
  // Sieben Karten: beste Fünf finden
  const seven = rate("2c 3c Ah Kh Qh Jh Th");
  assert.equal(seven.category, 8);
  assert.deepEqual(seven.best, [2, 3, 4, 5, 6]);
  assert.equal(handName(rate("7h 7d Ac Ad As 2c 9h")), "Full House: Asse über Siebenen");
  assert.equal(rate("2h 3d 4c 5s 9h Kh Kc").category, 1, "Vier in Reihe ist keine Straße");
  assert.equal(rate("Ah 2d 3c 4s 5h 6h 9c").score[1], 6, "höchste Straße gewinnt, nicht die mit Ass unten");
});

test("Ante, Schieben durch alle Setzrunden, Showdown: Verlierer schießen, Startspieler rotiert", (t) => {
  const { game, tick, until, rig, checkAround } = table(t, 3, 1);
  assert.equal(game.phase, "turn");
  assert.deepEqual(game.actors, [1], "Startspieler eröffnet");
  assert(game.sits.every((s) => s.stake === 1 && s.hand.length === 2), "Ante: eine Kugel je Platz");
  rig({ 1: "Ah Ad", 2: "Kh Kd", 3: "7c 2d" }, "As 9c 5d 3h Js");
  assert.deepEqual(game.table().board, []);
  checkAround();
  tick(boardMs + slack);
  assert.equal(game.table().street, "flop");
  assert.deepEqual(game.table().board, cards("As 9c 5d"));
  assert.deepEqual(game.actors, [1], "jede Setzrunde beginnt beim Startspieler");
  checkAround();
  tick(boardMs + slack);
  assert.equal(game.table().board.length, 4);
  checkAround();
  tick(boardMs + slack);
  assert.equal(game.table().board.length, 5);
  assert.equal(game.legal(1).poker?.swap, false, "kein Tausch mehr nach dem River");
  checkAround();
  assert.equal(game.phase, "reveal");
  const hands = game.table().showdown!.hands!;
  assert.equal(hands.length, 3);
  assert.equal(hands[0].name, "Drilling Asse");
  assert.equal(game.table().showdown?.winners, undefined, "Gewinner erst mit dem Urteil");
  tick(showMs * 3 + verdictMs);
  assert.deepEqual(game.table().showdown?.winners, [1]);
  assert.equal(game.phase, "trigger");
  assert.deepEqual(game.actors, [2, 3], "alle Verlierer halten gleichzeitig ab");
  assert.deepEqual(game.legal(2), { trigger: true });
  assert.deepEqual(
    game.table().shots!.map((s) => [s.shooter, s.bullets]),
    [
      [2, 1],
      [3, 1],
    ],
    "mit dem Höchsteinsatz",
  );
  assert(game.trigger(2));
  assert.equal(game.trigger(2), false, "doppelt");
  assert(game.trigger(3));
  assert.equal(game.phase, "resolve");
  until(() => game.phase === "roundEnd");
  for (const s of game.table().shots!) assert.equal(game.sit(s.shooter)!.alive, s.result === "click");
  until(() => game.round === 2 && game.actors.length > 0);
  assert.deepEqual(game.actors, [game.sit(2)!.alive ? 2 : 3], "Startspieler rotiert zum nächsten Lebenden");
  assert(game.sit(1)!.alive, "der Gewinner schießt nie");
});

test("Setzen: Erhöhen um genau eine Kugel, All-in auf sechs, ungültige Züge ignoriert", (t) => {
  const { game, tick } = table(t, 3, 1);
  assert.deepEqual(game.legal(1).poker, { check: true, call: false, raise: true, allin: true, fold: 1, coward: true, swap: true });
  assert.equal(game.move(1, "call"), false, "nichts zum Mitgehen");
  assert.equal(game.move(2, "check"), false, "nicht am Zug");
  assert.equal(game.move(1, "bet"), false);
  assert(game.move(1, "raise"));
  assert.equal(game.bet, 2);
  assert.equal(game.move(1, "raise"), false, "während der Ansage");
  tick(betMs + slack);
  assert.equal(game.move(2, "check"), false, "Schieben bei offenem Einsatz");
  assert.deepEqual(game.legal(2).poker?.call, true);
  assert(game.move(2, "raise"));
  tick(betMs + slack);
  assert.equal(game.bet, 3);
  assert(game.move(3, "allin"));
  tick(betMs + slack);
  assert.equal(game.bet, 6);
  assert.deepEqual(game.table().last, { seat: 3, move: "allin", stake: 6 });
  assert.equal(game.legal(1).poker?.raise, false, "über sechs geht nichts");
  assert.equal(game.move(1, "allin"), false);
  assert(game.move(1, "call"));
  tick(betMs + slack);
  assert(game.move(2, "call"));
  tick(betMs + slack);
  // Alle halten sechs: Flop, Turn, River kommen ohne weitere Setzrunden.
  assert.equal(game.table().street, "flop");
  assert.equal(game.actors.length, 0);
  tick(boardMs * 3 + slack * 3);
  assert.equal(game.phase, "reveal");
  assert.equal(game.table().board.length, 5);
});

test("Aussteigen: sofort mit eigenem Einsatz abdrücken; der Vorletzte lässt den Letzten kampflos gewinnen", (t) => {
  const { game, tick, until } = table(t, 3, 1, 4);
  assert(game.move(1, "raise"));
  tick(betMs + slack);
  assert(game.fold(2));
  assert.equal(game.phase, "resolve");
  assert.deepEqual(game.table().shots, [{ shooter: 2, target: 2, bullets: 1, result: undefined }], "Ben hatte nur die Ante drin");
  assert.equal(game.table().last?.move, "fold");
  until(() => game.table().shots?.[0].result !== undefined);
  assert.equal(game.sit(2)!.alive, game.table().shots?.[0].result === "click");
  until(() => game.phase === "turn");
  assert.deepEqual(game.actors, [3]);
  assert.equal(game.sit(2)!.folded, true);
  assert.equal(game.table().shots, undefined, "neuer Zug, Schuss vorbei");
  assert(game.move(3, "call"));
  tick(betMs + slack);
  assert.equal(game.table().street, "flop", "Ada hält den Höchsteinsatz und hat gesprochen – Setzrunde vorbei");
  tick(boardMs + slack);
  assert.deepEqual(game.actors, [1]);
  assert(game.move(1, "allin"));
  tick(betMs + slack);
  assert(game.fold(3));
  assert.deepEqual(game.table().shots?.[0].bullets, 2, "Cem schießt mit seinem eigenen Einsatz, nicht mit sechs");
  until(() => game.phase === "roundEnd");
  assert.deepEqual(game.table().winners, [1], "Ada gewinnt kampflos");
  assert.equal(game.table().showdown, undefined, "nichts wird aufgedeckt");
});

test("Showdown mit sechs Kugeln ist sicher tödlich; Gleichstand der Besten ist sicher", (t) => {
  const { game, tick, until, rig } = table(t, 4, 1);
  rig({ 1: "Ah Kd", 2: "As Kc", 3: "2c 7d", 4: "3c 8d" }, "Ac Kh 9s 5d Jc");
  assert(game.move(1, "allin"));
  tick(betMs + slack);
  for (const s of [2, 3, 4]) {
    assert(game.move(s, "call"));
    tick(betMs + slack);
  }
  tick(boardMs * 3 + showMs * 4 + verdictMs + slack * 4);
  assert.deepEqual(game.table().showdown?.winners, [1, 2], "gleiche Zwei Paare: beide sicher");
  assert.deepEqual(game.actors, [3, 4]);
  tick(triggerMs + slack);
  assert.equal(game.autopilot, 3, "Abzugsfrist abgelaufen");
  until(() => game.phase === "roundEnd");
  assert.deepEqual(
    game.table().shots!.map((s) => s.result),
    ["bang", "bang"],
    "sechs Kugeln",
  );
  assert(!game.sit(3)!.alive && !game.sit(4)!.alive);
  assert(game.sit(1)!.alive && game.sit(2)!.alive);
  until(() => game.round === 2 && game.actors.length > 0);
  assert.deepEqual(game.actors, [2], "Nächster Lebender nach Ada eröffnet");
  assert(game.sits.filter((s) => !s.alive).every((s) => s.hand.length === 0 && s.stake === 0), "Ausgeschiedene sitzen draußen");
});

test("Feiglingsausstieg: nur im ersten eigenen Zug einer Hand, einmal pro Partie, ohne Schuss", (t) => {
  const { game, tick, until } = table(t, 3, 1);
  assert(game.move(1, "check"));
  tick(betMs + slack);
  assert(game.coward(2));
  assert.equal(game.table().last?.move, "coward");
  tick(foldMs + slack);
  assert(game.sit(2)!.alive && game.sit(2)!.folded && game.sit(2)!.coward);
  assert.equal(game.table().shots, undefined, "kein Schuss");
  assert.deepEqual(game.actors, [3]);
  assert(game.move(3, "raise"));
  tick(betMs + slack);
  assert.equal(game.legal(1).poker?.coward, false, "Ada hat in dieser Hand schon gehandelt");
  assert.equal(game.coward(1), false);
  // Zweite Hand: Ben hat seinen Ausstieg verbraucht.
  assert(game.fold(1));
  until(() => game.phase === "roundEnd");
  assert.deepEqual(game.table().winners, [3], "Ben ist feige raus, Ada ausgestiegen: Cem gewinnt kampflos");
  until(() => game.round === 2 && game.actors.length > 0);
  assert.deepEqual(game.actors, [2], "Ben eröffnet die zweite Hand");
  assert.equal(game.legal(2).poker?.coward, false, "einmal pro Partie");
  assert.equal(game.coward(2), false);
});

test("Tausch: einmal pro Hand, nur eigene Karte, der Zug geht weiter", (t) => {
  const { game, tick, rig } = table(t, 2, 1);
  rig({ 1: "2c 7d", 2: "Kh Kd" }, "Ah 9c 5d 3h Js");
  const turn = game.turn;
  assert.equal(game.swap(1, "r2.0"), false, "fremde Karte");
  assert.equal(game.swap(1, 5), false);
  assert(game.swap(1, "r1.0"));
  assert.deepEqual(game.sit(1)!.hand.map((c) => c.rank + c.suit), ["acehearts", "7diamonds"], "oberste Deckkarte kommt auf die Hand");
  assert.equal(game.turn, turn + 1, "alte Taps verfallen");
  assert.deepEqual(game.actors, [1], "Ada ist weiter dran");
  assert.equal(game.swap(1, "r1.1"), false, "nur einmal pro Hand");
  assert.equal(game.legal(1).poker?.swap, false);
  assert.equal(game.table().last?.move, "swap");
  assert(!JSON.stringify(game.table()).includes("ace"), "nur dass getauscht wurde ist öffentlich");
  assert(game.move(1, "check"));
  tick(betMs + slack);
  assert.equal(game.legal(2).poker?.swap, true);
  assert(game.move(2, "check"));
  tick(betMs + boardMs + slack);
  assert.deepEqual(game.table().board, cards("9c 5d 3h"), "Gemeinschaftskarten rücken nach");
});

test("Zeitablauf: Autopilot schiebt oder geht mit, steigt nie aus", (t) => {
  const { game, tick } = table(t, 3, 1);
  assert.deepEqual(pokerAutopilot(true), { type: "check" });
  assert.deepEqual(pokerAutopilot(false), { type: "call" });
  tick(30_000 + slack);
  assert.equal(game.autopilot, 1);
  assert.deepEqual(game.table().last, { seat: 1, move: "check", stake: 1 });
  tick(betMs + slack);
  assert(game.move(2, "allin"));
  tick(betMs + slack + 30_000 + slack);
  assert.deepEqual(game.table().last, { seat: 3, move: "call", stake: 6 });
  assert.equal(game.sit(3)!.folded, false);
});

test("Aufgeben: am Zug geht es weiter, zuletzt Übrige gewinnt die Hand, ≤ 1 lebt beendet", (t) => {
  const { game, tick } = table(t, 3, 1);
  assert(game.forfeit(1));
  assert.equal(game.sit(1)!.out, "forfeit");
  assert.deepEqual(game.actors, [2]);
  assert(game.forfeit(3));
  assert.equal(game.phase, "finished");
  assert.equal(game.winner, 2);
  void tick;
});

test("Projektion über die Fassade: eigene Karten nur am eigenen Handy, Board erst mit dem Beat", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const bar = new Tavern(people(4), () => {}, () => true, undefined, seeded(9));
  bar.act(0, 0, { type: "setup", setup: { mode: "poker", variant: "holdem", seats: [1, 2, 3], clock: 30 } });
  assert.equal(bar.setup.mode, "poker");
  bar.act(0, 0, { type: "begin" });
  t.mock.timers.tick(pokerDealMs);
  const host = bar.view(0);
  assert.equal(host.me, undefined);
  assert(!JSON.stringify(host).includes('"hand"'));
  assert.deepEqual(host.poker?.board, []);
  assert(host.seats.every((s) => s.cards === 2 && s.stake === 1));
  const hands = [1, 2, 3].map((s) => bar.view(s).me!.hand!);
  assert(hands.every((h) => h.length === 2));
  for (const seat of [1, 2, 3, 4]) {
    const json = JSON.stringify(bar.view(seat));
    for (const [i, h] of hands.entries())
      if (i + 1 !== seat) for (const c of h) assert(!json.includes('"' + c.id + '"'), "fremde Karte bei " + seat);
  }
  assert.equal(bar.view(4).me?.spectator, true);
  assert.deepEqual(bar.view(4).me?.legal, {});
  // Aktionen nur mit passendem Zugzähler und nur vom Spieler am Zug.
  const actor = host.actors[0];
  const other = [1, 2, 3].find((s) => s !== actor)!;
  bar.act(other, host.turn, { type: "check" });
  bar.act(actor, host.turn - 1, { type: "check" });
  bar.act(actor, host.turn, { type: "swap", card: hands[other - 1][0].id });
  bar.act(actor, host.turn, { type: "liar" });
  bar.act(actor, host.turn, { type: "play", cards: [hands[actor - 1][0].id] });
  assert.equal(bar.view(0).turn, host.turn, "nichts davon zählt");
  bar.act(actor, host.turn, { type: "raise" });
  assert.equal(bar.view(0).poker?.bet, 2);
  // Revanche behält den Modus.
  const again = new Tavern(people(4), () => {}, () => true, bar.setup);
  assert.equal(again.setup.mode, "poker");
  assert.equal(again.setup.variant, "holdem");
  t.mock.timers.reset();
});

test("Vorphase: Kugelpoker erlaubt sechs am Tisch", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const bar = new Tavern(people(7), () => {}, () => true);
  const six = [1, 2, 3, 4, 5, 6];
  bar.act(0, 0, { type: "setup", setup: { mode: "poker", variant: "holdem", seats: [...six, 7], clock: 20 } });
  assert.deepEqual(bar.setup.seats, six, "der siebte schaut zu");
  bar.act(0, 0, { type: "setup", setup: { mode: "poker", variant: "basic", seats: six, clock: 20 } });
  assert.equal(bar.setup.clock, 20);
  assert.equal(bar.setup.variant, "holdem", "fremde Variante abgelehnt");
  bar.act(0, 0, { type: "begin" });
  t.mock.timers.tick(pokerDealMs);
  assert.equal(bar.view(0).seats.reduce((n, s) => n + s.cards, 0), 12);
  t.mock.timers.reset();
});
