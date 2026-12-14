import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { diceAutopilot } from "../src/server/tavern/autopilot.ts";
import { DiceGame } from "../src/server/tavern/dice.ts";
import { Director } from "../src/server/tavern/director.ts";
import { seeded } from "../src/server/tavern/rng.ts";
import { Tavern } from "../src/server/tavern/tavern.ts";
import { bidText, countDice, higher, minBid, minCount, validBid } from "../src/shared/tavern/dice.ts";
import {
  accuseMs,
  bidMs,
  countMs,
  drinkMs,
  liftMs,
  poisonedMs,
  rollMs,
  roundEndMs,
  surviveMs,
  verdictMs,
} from "../src/shared/tavern/timing.ts";
import type { DiceVariant } from "../src/shared/tavern/types.ts";

const names = ["", "Ada", "Ben", "Cem", "Dana", "Eli", "Fynn", "Gül"];
const slack = 50;
const people = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: names[i + 1], character: i }));

function table(t: TestContext, variant: DiceVariant = "basic", n = 3, starter = 1) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const director = new Director(() => {});
  const online = new Set(Array.from({ length: n + 1 }, (_, i) => i));
  const game = new DiceGame(people(n), {
    director,
    notify: () => {},
    online: (s) => online.has(s),
    rng: seeded(11),
    clockMs: 30_000,
    variant,
  });
  game.begin(starter);
  t.mock.timers.tick(rollMs);
  return {
    game,
    director,
    online,
    tick(ms: number) {
      for (let done = 0; done < ms; done += 10) t.mock.timers.tick(Math.min(10, ms - done));
    },
    roll(seat: number, ...dice: number[]) {
      game.sit(seat)!.dice = dice;
    },
  };
}
// Aufdecken bis zum Urteil bei `hits` passenden Würfeln.
const revealMs = (hits: number) => accuseMs + liftMs + countMs * Math.max(2, hits) + verdictMs + slack;
const drinkingMs = (fatal: boolean) => drinkMs + (fatal ? poisonedMs : surviveMs) + slack;

test("Gebotsordnung, Grenzen und kleinstes Gebot", () => {
  assert(higher({ count: 3, face: 2 }, { count: 2, face: 6 }), "mehr Würfel, beliebige Augen");
  assert(higher({ count: 2, face: 5 }, { count: 2, face: 4 }), "gleich viele, höhere Augen");
  assert(!higher({ count: 2, face: 4 }, { count: 2, face: 4 }), "gleiches Gebot");
  assert(!higher({ count: 2, face: 3 }, { count: 2, face: 4 }));
  assert(!higher({ count: 1, face: 6 }, { count: 2, face: 1 }));
  assert(higher({ count: 1, face: 1 }, undefined));
  assert.equal(minCount(5, { count: 3, face: 4 }), 3);
  assert.equal(minCount(4, { count: 3, face: 4 }), 4);
  assert.equal(minCount(2, undefined), 1);
  assert.deepEqual(minBid({ count: 3, face: 6 }, 15), { count: 4, face: 1 });
  assert.deepEqual(minBid({ count: 3, face: 2 }, 15), { count: 3, face: 3 });
  assert.equal(minBid({ count: 15, face: 6 }, 15), undefined, "Höchstgebot");
  for (const bad of [
    null,
    "3x4",
    { count: 0, face: 3 },
    { count: 16, face: 3 },
    { count: 2, face: 0 },
    { count: 2, face: 7 },
    { count: 2.5, face: 3 },
    { count: "2", face: 3 },
  ])
    assert.equal(validBid(bad, 15), undefined, JSON.stringify(bad));
  assert.deepEqual(validBid({ count: 15, face: 6, extra: 1 }, 15), { count: 15, face: 6 }, "saubere Kopie");
  assert.equal(bidText({ count: 3, face: 5 }), "drei Fünfen");
  assert.equal(bidText({ count: 1, face: 6 }), "eine Sechs");
});

test("Zählung: Klassisch ohne Joker, Traditionell mit Einsen als Joker, Gebot auf Einsen nur Einsen", () => {
  const all = [1, 1, 4, 4, 6, 2, 4];
  assert.equal(countDice(all, 4, "basic"), 3);
  assert.equal(countDice(all, 4, "traditional"), 5);
  assert.equal(countDice(all, 1, "traditional"), 2);
  assert.equal(countDice(all, 3, "traditional"), 2);
});

test("Werfen: je 5 Würfel, eigene Würfel nur am eigenen Handy, Becher erst beim Aufdecken offen", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const online = new Set([0, 1, 2, 3]);
  const bar = new Tavern(people(3), () => {}, (s) => online.has(s), undefined, seeded(5));
  bar.act(0, 0, { type: "setup", setup: { mode: "dice", variant: "basic", seats: [1, 2, 3], clock: 30 } });
  bar.act(0, 0, { type: "begin" });
  assert.equal(bar.phase, "deal");
  t.mock.timers.tick(rollMs);
  const host = bar.view(0);
  assert.equal(host.dice?.total, 15);
  assert(host.seats.every((s) => s.dice === 5 && s.lives === 2));
  assert(!JSON.stringify(host).includes('"faces"') && host.me === undefined, "TV sieht keine Würfel");
  const mine = bar.view(1).me!.dice!;
  assert.equal(mine.length, 5);
  assert(mine.every((v) => v >= 1 && v <= 6));
  assert.equal(bar.view(2).me!.dice!.length, 5);
  assert(!JSON.stringify(bar.view(2)).includes('"faces"'), "keine fremden Würfel vor dem Heben");
  t.mock.timers.reset();
});

test("LÜGNER: genug Würfel ⇒ Rufer trinkt, zu wenig ⇒ Bieter trinkt; zweite Flasche scheidet aus", (t) => {
  const { game, tick, roll } = table(t, "basic", 3, 1);
  roll(1, 4, 4, 2, 2, 2);
  roll(2, 4, 1, 1, 6, 6);
  roll(3, 3, 3, 3, 5, 5);
  assert.deepEqual(game.legal(1), { bid: { min: { count: 1, face: 1 }, maxCount: 15 }, liar: false, spotOn: false, forcedLiar: undefined });
  assert.equal(game.liar(1), false, "LÜGNER ohne Gebot");
  assert.equal(game.bidAction(2, { count: 1, face: 2 }), false, "nicht am Zug");
  assert(game.bidAction(1, { count: 3, face: 4 }));
  assert.equal(game.bidAction(1, { count: 4, face: 4 }), false, "während das Gebot erscheint");
  tick(bidMs + slack);
  assert.deepEqual(game.actors, [2]);
  assert.equal(game.bidAction(2, { count: 3, face: 3 }), false, "nicht höher");
  assert(game.liar(2));
  assert.equal(game.phase, "reveal");
  assert.equal(game.table().reveal?.dice, undefined, "Becher noch zu");
  tick(accuseMs + slack);
  assert.equal(game.table().reveal?.dice?.length, 3, "nach dem Heben sieht jeder alle Würfel");
  tick(revealMs(3) - accuseMs - slack);
  assert.equal(game.table().reveal?.result, 3);
  assert.deepEqual(game.table().reveal?.drinkers, [2], "drei Vieren liegen – Ben trinkt");
  tick(drinkingMs(false));
  assert.equal(game.sit(2)!.poison.lives, 1);
  assert(game.sit(2)!.alive);
  tick(roundEndMs + rollMs + slack);
  assert.equal(game.round, 2);
  assert.deepEqual(game.actors, [2], "wer zuletzt trank, beginnt");
  assert(game.sits.every((s) => s.dice.length === 5), "neu geworfen");

  roll(1, 1, 1, 1, 1, 1);
  roll(2, 2, 2, 2, 2, 2);
  roll(3, 3, 3, 3, 3, 3);
  assert(game.bidAction(2, { count: 6, face: 2 }));
  tick(bidMs + slack);
  assert(game.liar(3));
  tick(revealMs(5) + drinkingMs(true));
  assert.equal(game.sit(2)!.alive, false, "zweite Flasche");
  assert.equal(game.sit(2)!.out, "poison");
  tick(roundEndMs + rollMs + slack);
  assert.deepEqual(game.actors, [3], "Nächster nach dem Ausgeschiedenen beginnt");
  assert.equal(game.sit(2)!.dice.length, 0);
  assert.equal(game.table().total, 10);
});

test("PUNKTGENAU (Traditionell): Treffer ⇒ alle anderen trinken, Fehlschlag ⇒ Rufer; Klassisch ignoriert", (t) => {
  const basic = table(t, "basic", 3, 1);
  assert(basic.game.bidAction(1, { count: 2, face: 3 }));
  basic.tick(bidMs + slack);
  assert.equal(basic.game.spotOn(2), false);
  assert.equal(basic.game.legal(2).spotOn, false);
  t.mock.timers.reset();

  const { game, tick, roll } = table(t, "traditional", 4, 1);
  for (const s of game.sits) s.poison.lives = 1; // alle schon mit einer Flasche
  roll(1, 5, 5, 2, 2, 2);
  roll(2, 1, 6, 6, 6, 6);
  roll(3, 3, 3, 3, 3, 3);
  roll(4, 4, 4, 4, 4, 4);
  assert(game.bidAction(1, { count: 3, face: 5 }));
  tick(bidMs + slack);
  assert.equal(game.legal(2).spotOn, true);
  assert(game.spotOn(2), "zwei Fünfen + Joker-Eins = genau drei");
  tick(revealMs(3));
  assert.equal(game.table().reveal?.result, 3);
  assert.deepEqual(game.table().reveal?.drinkers, [1, 3, 4]);
  tick(drinkingMs(true) * 3 + roundEndMs + slack);
  assert.equal(game.phase, "finished", "mehrere scheiden gleichzeitig aus");
  assert.equal(game.winner, 2, "der Rufer überlebt immer");
});

test("PUNKTGENAU daneben: Rufer trinkt und beginnt", (t) => {
  const { game, tick, roll } = table(t, "traditional", 3, 1);
  roll(1, 2, 2, 2, 2, 2);
  roll(2, 3, 3, 3, 3, 3);
  roll(3, 4, 4, 4, 4, 4);
  assert(game.bidAction(1, { count: 4, face: 2 }));
  tick(bidMs + slack);
  assert(game.spotOn(2));
  tick(revealMs(5));
  assert.deepEqual(game.table().reveal?.drinkers, [2]);
  tick(drinkingMs(false) + roundEndMs + rollMs + slack);
  assert.deepEqual(game.actors, [2]);
});

test("Höchstgebot: nur noch LÜGNER", (t) => {
  const { game, tick } = table(t, "basic", 2, 1);
  assert(game.bidAction(1, { count: 10, face: 6 }));
  tick(bidMs + slack);
  assert.deepEqual(game.legal(2), { bid: undefined, liar: true, spotOn: false, forcedLiar: true });
  assert.equal(game.bidAction(2, { count: 10, face: 6 }), false);
  assert(game.liar(2));
});

test("Zeitablauf: Autopilot bietet oder zweifelt; Ablauf nie ohne Zug", (t) => {
  const { game, tick, roll } = table(t, "basic", 3, 1);
  roll(1, 6, 6, 6, 2, 3);
  tick(30_000 + slack);
  assert.equal(game.autopilot, 1);
  assert.deepEqual(game.table().bid, { count: 1, face: 6, seat: 1 }, "Autopilot eröffnet billig auf die eigene Stärke");
  tick(bidMs + slack);
  assert.deepEqual(game.actors, [2]);
  assert.deepEqual(diceAutopilot([1, 2, 3, 4, 5], { count: 12, face: 3 }, 15, "basic"), { type: "liar" });
  assert.deepEqual(diceAutopilot([1, 2, 3, 4, 5], undefined, 15, "basic").type, "bid");
  assert.deepEqual(diceAutopilot([1, 1, 1, 1, 1], { count: 15, face: 6 }, 15, "basic"), { type: "liar" }, "Höchstgebot");
});

test("Vorphase: Würfelbluff erlaubt sechs am Tisch, Kartenbluff höchstens vier", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const bar = new Tavern(people(7), () => {}, () => true);
  const six = [1, 2, 3, 4, 5, 6];
  bar.act(0, 0, { type: "setup", setup: { mode: "deck", variant: "basic", seats: six, clock: 30 } });
  assert.equal(bar.setup.seats.length, 4, "Kartenbluff: fünf oder mehr abgelehnt");
  bar.act(0, 0, { type: "setup", setup: { mode: "dice", variant: "traditional", seats: six, clock: 30 } });
  assert.deepEqual(bar.setup.seats, six);
  bar.act(0, 0, { type: "setup", setup: { mode: "dice", variant: "devil", seats: six, clock: 30 } });
  assert.equal(bar.setup.variant, "traditional", "Kartenvariante im Würfelbluff abgelehnt");
  bar.act(0, 0, { type: "begin" });
  t.mock.timers.tick(rollMs);
  assert.equal(bar.view(0).dice?.total, 30);
  const again = new Tavern(people(7), () => {}, () => true, bar.setup);
  assert.equal(again.setup.mode, "dice", "Revanche bleibt beim Würfelbluff");
  assert.deepEqual(again.setup.seats, six);
  t.mock.timers.reset();
});
