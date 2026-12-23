import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { DeckGame } from "../src/server/tavern/deck.ts";
import { Director } from "../src/server/tavern/director.ts";
import { load } from "../src/server/tavern/revolver.ts";
import { seeded } from "../src/server/tavern/rng.ts";
import { Tavern } from "../src/server/tavern/tavern.ts";
import { fullRanks, shares, suits, type DeckRank, type Suit } from "../src/shared/tavern/deck.ts";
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
import { tableLimit, type Card } from "../src/shared/tavern/types.ts";

// Kartenbluff mit echtem 52er-Deck: Einstellung, Verteilung, Regeln wie Klassisch, kein Leck.

const names = ["", "Ada", "Ben", "Cem", "Dana", "Eli", "Fynn", "Gül"];
const slack = 50;
const people = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: names[i + 1], character: i }));
function stepper(t: TestContext) {
  return (ms: number) => {
    for (let done = 0; done < ms; done += 10) t.mock.timers.tick(Math.min(10, ms - done));
  };
}
const revealMs = (cards: number) => accuseMs + flipMs * cards + verdictMs + slack;
const shotMs = (r: "click" | "bang") => spinMs + suspenseMs[1] + (r === "bang" ? bangMs : clickMs) + slack;
const timers = (t: TestContext) => t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });

function table(t: TestContext, n = 3, options: { clockMs?: number; jokers?: boolean; starter?: number; seed?: number } = {}) {
  timers(t);
  const director = new Director(() => {});
  const online = new Set(Array.from({ length: n + 1 }, (_, i) => i));
  const game = new DeckGame(people(n), {
    director,
    notify: () => {},
    online: (s) => online.has(s),
    rng: seeded(options.seed ?? 42),
    clockMs: options.clockMs ?? 30_000,
    variant: "basic",
    cards: "full",
    jokers: options.jokers,
  });
  game.begin(options.starter ?? 1);
  t.mock.timers.tick(dealMs);
  let k = 0;
  return {
    game,
    online,
    tick: stepper(t),
    // Hand für einen Testfall festlegen: „K♠“-artige Kurzschreibweise als [Rang, Farbe].
    give(seat: number, ...cards: [DeckRank, Suit?][]) {
      game.sit(seat)!.hand = cards.map(([rank, suit]) => ({ id: "f" + k++, rank, suit }));
      return game.sit(seat)!.hand.map((c) => c.id);
    },
    bullet(seat: number, chamber: number) {
      game.sit(seat)!.revolver = load({ int: () => chamber });
    },
  };
}

function checkDeal(game: DeckGame, jokers: boolean, starter: number) {
  const alive = game.sits.filter((s) => s.alive);
  const all = alive.flatMap((s) => s.hand);
  const total = 52 + (jokers ? 2 : 0);
  assert.equal(all.length, total, "alle Karten verteilt");
  assert.equal(new Set(all.map((c) => c.id)).size, total, "eindeutige IDs");
  assert.equal(new Set(all.map((c) => c.rank + ":" + (c.suit ?? c.id))).size, total, "keine doppelte Karte");
  for (const rank of fullRanks) {
    const real = all.filter((c) => c.rank === rank);
    assert.equal(real.length, 4, "genau vier " + rank);
    assert.deepEqual(real.map((c) => c.suit).sort(), [...suits].sort());
  }
  assert.equal(all.filter((c) => c.rank === "joker").length, jokers ? 2 : 0);
  assert(all.every((c) => (c.rank === "joker") === (c.suit === undefined)), "nur Joker ohne Farbe");
  assert.equal(all.filter((c) => c.rank === game.tableRank).length, 4, "genau vier echte Treffer");
  assert(fullRanks.includes(game.tableRank as (typeof fullRanks)[number]));
  const sizes = alive.map((s) => s.hand.length);
  assert(Math.max(...sizes) - Math.min(...sizes) <= 1, "Differenz höchstens 1");
  // Ab dem Startspieler je eine mehr.
  const from = game.order.indexOf(starter);
  const ring = game.order.map((_, i) => game.order[(from + i) % game.order.length]).filter((s) => game.sit(s)!.alive);
  assert.deepEqual(ring.map((s) => game.sit(s)!.hand.length), shares(total, ring.length));
  // Sortiert nach Wert, dann Farbe; Joker am Ende.
  for (const s of alive) {
    const key = (c: Card) => (c.rank === "joker" ? 99 : fullRanks.indexOf(c.rank as (typeof fullRanks)[number])) * 10 + (c.suit ? suits.indexOf(c.suit) : 0);
    assert.deepEqual(s.hand.map(key), [...s.hand.map(key)].sort((a, b) => a - b));
  }
}

test("Standard bleibt Klassisch: 20er-Deck, höchstens vier, kein Feld „full“", (t) => {
  timers(t);
  const bar = new Tavern(people(6), () => {}, () => true, undefined, seeded(1));
  assert.equal(bar.setup.cards, "classic");
  assert.equal(bar.setup.jokers, false);
  assert.deepEqual(bar.setup.seats, [1, 2, 3, 4]);
  assert.deepEqual(tableLimit(bar.setup), { min: 2, max: 4 });
  bar.act(0, 0, { type: "begin" });
  t.mock.timers.tick(dealMs);
  const v = bar.view(0);
  assert.equal(v.deck?.full, undefined);
  assert(v.seats.every((s) => s.cards === 5));
  assert(["ace", "king", "queen"].includes(v.deck!.tableRank!));
  assert(bar.view(1).me!.hand!.every((c) => c.suit === undefined));
});

test("Umschalten Klassisch ↔ Echtes Deck: Tischgröße, Joker, Rückschalten auf vier", (t) => {
  timers(t);
  const bar = new Tavern(people(7), () => {}, () => true);
  const base = { mode: "deck", variant: "basic", clock: 30 };
  // Klassisch mit sechs Plätzen: Überzählige schauen zu.
  bar.act(0, 0, { type: "setup", setup: { ...base, seats: [1, 2, 3, 4, 5, 6] } });
  assert.deepEqual(bar.setup.seats, [1, 2, 3, 4]);
  bar.act(0, 0, { type: "setup", setup: { ...base, cards: "full", seats: [1, 2, 3, 4, 5, 6, 7] } });
  assert.equal(bar.setup.cards, "full");
  assert.deepEqual(bar.setup.seats, [1, 2, 3, 4, 5, 6], "echtes Deck: bis zu sechs");
  assert.deepEqual(tableLimit(bar.setup), { min: 2, max: 6 });
  assert.equal(bar.view(7).me?.spectator, true);
  bar.act(0, 0, { type: "setup", setup: { ...bar.setup, jokers: true } });
  assert.equal(bar.setup.jokers, true);
  // Zurück auf Klassisch: Plätze 5 und 6 gehen an den Tresen, Joker-Schalter fällt weg.
  bar.act(0, 0, { type: "setup", setup: { ...bar.setup, cards: "classic" } });
  assert.equal(bar.setup.cards, "classic");
  assert.equal(bar.setup.jokers, false);
  assert.deepEqual(bar.setup.seats, [1, 2, 3, 4]);
  assert.equal(bar.view(5).me?.spectator, true);
  // Joker ohne echtes Deck und echtes Deck bei Teufel/Chaos greifen nicht.
  bar.act(0, 0, { type: "setup", setup: { ...base, seats: [1, 2], jokers: true } });
  assert.equal(bar.setup.jokers, false);
  for (const variant of ["devil", "chaos"]) {
    bar.act(0, 0, { type: "setup", setup: { ...base, variant, cards: "full", jokers: true, seats: [1, 2, 3, 4, 5, 6] } });
    assert.equal(bar.setup.variant, variant);
    assert.equal(bar.setup.cards, "classic", variant + ": nur 20er-Deck");
    assert.deepEqual(bar.setup.seats, [1, 2, 3, 4]);
  }
  // Würfelbluff ignoriert die Kartenwahl.
  bar.act(0, 0, { type: "setup", setup: { mode: "dice", variant: "basic", clock: 30, cards: "full", seats: [1, 2, 3, 4, 5, 6] } });
  assert.equal(bar.setup.cards, "classic");
  assert.deepEqual(bar.setup.seats, [1, 2, 3, 4, 5, 6]);
  // Kaputte Werte werden verworfen.
  const before = JSON.stringify(bar.setup);
  for (const bad of [{ cards: "52" }, { cards: 52 }, { jokers: "ja" }])
    bar.act(0, 0, { type: "setup", setup: { ...base, seats: [1, 2], ...bad } });
  assert.equal(JSON.stringify(bar.setup), before);
  // Spieler dürfen nicht umschalten.
  bar.act(1, 0, { type: "setup", setup: { ...base, cards: "full", seats: [1, 2] } });
  assert.equal(JSON.stringify(bar.setup), before);
  // Revanche behält echtes Deck und Joker.
  bar.act(0, 0, { type: "setup", setup: { ...base, cards: "full", jokers: true, seats: [2, 3, 4, 5, 6, 7] } });
  const again = new Tavern(people(7), () => {}, () => true, bar.setup);
  assert.equal(again.setup.cards, "full");
  assert.equal(again.setup.jokers, true);
  assert.deepEqual(again.setup.seats, [2, 3, 4, 5, 6, 7]);
  // Start mit sechs Gästen.
  again.act(0, 0, { type: "begin" });
  t.mock.timers.tick(dealMs);
  const v = again.view(0);
  assert.equal(v.seats.length, 6);
  assert.deepEqual(v.deck?.full, { hits: 4, jokers: 2 });
  assert.equal(v.seats.reduce((sum, s) => sum + s.cards, 0), 54);
});

test("52-Karten-Integrität für 2–6 Spieler, mit und ohne Joker, jede Runde neu", (t) => {
  for (const jokers of [false, true])
    for (let n = 2; n <= 6; n++)
      for (const starter of [1, n]) {
        const { game, tick } = table(t, n, { jokers, starter, seed: n * 10 + starter + (jokers ? 100 : 0) });
        checkDeal(game, jokers, starter);
        assert.deepEqual(game.actors, [starter]);
        assert.equal(game.hand(starter)!.every((c) => (c.rank === "joker" ? !c.suit : !!c.suit)), true);
        // Runde ausspielen bis zur nächsten Verteilung: IDs sind neu, Deck wieder komplett.
        const ids = new Set(game.sits.flatMap((s) => s.hand.map((c) => c.id)));
        const first = game.sit(starter)!.hand[0].id;
        assert(game.play(starter, [first]));
        tick(playMs);
        const accuser = game.actors[0];
        assert(game.liar(accuser));
        tick(revealMs(1));
        const shooter = game.actors[0];
        game.sit(shooter)!.revolver = load({ int: () => 5 });
        assert(game.trigger(shooter));
        tick(shotMs("click") + roundEndMs + dealMs + slack);
        assert.equal(game.round, 2);
        checkDeal(game, jokers, shooter);
        assert(game.sits.every((s) => s.hand.every((c) => !ids.has(c.id))), "neue IDs je Runde");
        t.mock.timers.reset();
      }
});

test("Tischwert ist zufällig über alle 13 Werte verteilt", (t) => {
  const seen = new Set<string>();
  for (let seed = 0; seed < 200 && seen.size < 13; seed++) {
    const { game } = table(t, 2, { seed });
    seen.add(game.tableRank);
    t.mock.timers.reset();
  }
  assert.equal(seen.size, 13);
});

test("Wahrheit: echter Treffer und Joker zählen, andere Werte sind gelogen; Farben erst beim Umdrehen", (t) => {
  const { game, give, tick, bullet } = table(t, 3, { jokers: true });
  game.tableRank = "king";
  const [k, j] = give(1, ["king", "hearts"], ["joker"], ["7", "clubs"]);
  bullet(2, 5);
  assert(game.play(1, [k, j]));
  tick(playMs);
  assert(game.liar(2));
  assert.equal(game.table().reveal?.suits, undefined);
  tick(accuseMs);
  assert.deepEqual(game.table().reveal?.cards, ["king", "joker"]);
  assert.deepEqual(game.table().reveal?.suits, ["hearts", null]);
  tick(flipMs * 2);
  assert.equal(game.table().reveal?.truthful, true);
  tick(verdictMs);
  assert.deepEqual(game.actors, [2], "wahr: Ankläger drückt ab");
  game.trigger(2);
  tick(shotMs("click") + roundEndMs + dealMs + slack);
  game.tableRank = "king";
  const [seven] = give(game.actors[0], ["7", "spades"]);
  const liarSeat = game.actors[0];
  bullet(liarSeat, 5);
  assert(game.play(liarSeat, [seven]));
  tick(playMs);
  assert(game.liar(game.actors[0]));
  tick(revealMs(1));
  assert.equal(game.table().reveal?.truthful, false);
  assert.deepEqual(game.actors, [liarSeat], "gelogen: Beschuldigter drückt ab");
});

test("E1–E4: ohne Karten übersprungen, Anklage auf letzte Karte, Pflichtanklage ohne Deadlock", (t) => {
  const { game, give, tick, bullet } = table(t, 3);
  game.tableRank = "5";
  const [a] = give(1, ["5", "spades"]);
  const two = give(2, ["5", "hearts"], ["9", "clubs"], ["2", "hearts"]);
  const [c] = give(3, ["ace", "spades"]);
  bullet(3, 0);
  game.play(1, [a]);
  tick(playMs);
  game.play(2, [two[0]]);
  tick(playMs);
  game.play(3, [c]);
  tick(playMs);
  assert.deepEqual(game.actors, [2], "Ada (0 Karten) übersprungen");
  assert.deepEqual(game.legal(2), { liar: true, forcedLiar: true });
  assert.equal(game.play(2, [two[1]]), false);
  tick(forcedMs);
  assert.equal(game.phase, "reveal");
  assert.equal(game.table().reveal?.seat, 3, "Cem mit 0 Karten bleibt anklagbar");
  tick(revealMs(1));
  tick(triggerMs);
  tick(shotMs("bang"));
  assert.equal(game.sit(3)!.alive, false);
  tick(roundEndMs + dealMs + slack);
  // E11: Ausgeschiedene bekommen nichts; die Überlebenden teilen alle 52 Karten.
  assert.equal(game.sit(3)!.hand.length, 0);
  assert.equal(game.sit(1)!.hand.length + game.sit(2)!.hand.length, 52);
  checkDeal(game, false, 1);
});

test("E5–E9: ungültige Eingaben verworfen, Bluff erzwungen ohne Treffer", (t) => {
  const { game, give } = table(t, 3);
  game.tableRank = "queen";
  const mine = give(1, ["2", "spades"], ["3", "spades"], ["4", "spades"], ["5", "spades"], ["6", "spades"], ["7", "spades"], ["8", "spades"]);
  const foreign = give(2, ["queen", "hearts"])[0];
  const turn = game.turn;
  assert.equal(game.liar(1), false, "E5: LÜGNER ohne Zug");
  assert.equal(game.play(2, [foreign]), false, "E6: nicht am Zug");
  assert.equal(game.play(1, []), false, "E7: 0 Karten");
  assert.equal(game.play(1, mine.slice(0, 4)), false, "E7: mehr als 3");
  assert.equal(game.play(1, [mine[0], mine[0]]), false, "E7: doppelt");
  assert.equal(game.play(1, [foreign]), false, "E7: fremd");
  assert.equal(game.trigger(1), false, "E8: falsche Phase");
  assert.equal(game.turn, turn);
  assert.deepEqual(game.legal(1), { play: { min: 1, max: 3 }, liar: false }, "E9: legen ist Pflicht");
  assert(game.play(1, mine.slice(0, 3)), "drei Karten ohne Treffer sind ein erlaubter Bluff");
});

test("E12: Zeitablauf und Offline – Autopilot legt eine passende Karte und drückt ab", (t) => {
  const { game, give, tick, online } = table(t, 3, { clockMs: 20_000 });
  game.tableRank = "jack";
  const ids = give(1, ["3", "hearts"], ["jack", "clubs"], ["ace", "spades"]);
  tick(20_000);
  assert.equal(game.autopilot, 1);
  assert.deepEqual(game.sit(1)!.hand.map((c) => c.id), [ids[0], ids[2]], "Bube gelegt");
  tick(playMs);
  assert(game.liar(2));
  tick(revealMs(1));
  assert.deepEqual(game.actors, [2]);
  online.delete(2);
  tick(triggerMs);
  assert.equal(game.phase, "resolve", "Abzug automatisch");
});

test("E13: Aufgeben während der Runde – Zug geht weiter, Anfechtbarkeit verfällt", (t) => {
  const { game, give, tick } = table(t, 3);
  const [a] = give(1, ["4", "spades"], ["5", "spades"]);
  give(2, ["6", "spades"]);
  give(3, ["7", "spades"]);
  game.play(1, [a]);
  tick(playMs);
  assert.deepEqual(game.actors, [2]);
  assert(game.forfeit(1));
  assert.equal(game.sit(1)!.out, "forfeit");
  assert.equal(game.table().last, undefined, "letzter Zug von Ada nicht mehr anfechtbar");
  assert.deepEqual(game.legal(2), { play: { min: 1, max: 1 }, liar: false });
  assert(game.forfeit(2));
  assert.equal(game.phase, "finished");
  assert.equal(game.winner, 3);
});

test("Zero-Leak: Host, Zuschauer und Mitspieler sehen keine fremden Karten, Farben oder Kammern", (t) => {
  timers(t);
  const online = new Set([0, 1, 2, 3, 4, 5, 6, 7]);
  const bar = new Tavern(people(7), () => {}, (s) => online.has(s), undefined, seeded(5));
  bar.act(0, 0, { type: "setup", setup: { mode: "deck", variant: "basic", clock: 30, cards: "full", jokers: true, seats: [1, 2, 3, 4, 5, 6] } });
  bar.act(0, 0, { type: "begin" });
  t.mock.timers.tick(dealMs);
  const step = stepper(t);
  const hands = new Map<number, Card[]>();
  for (let s = 1; s <= 6; s++) hands.set(s, bar.view(s).me!.hand!);
  const check = () => {
    const host = JSON.stringify(bar.view(0));
    const guest = JSON.stringify(bar.view(7));
    for (const text of [host, guest]) {
      assert(!text.includes('"hand"') && !text.includes('"suit"') && !text.includes("chambers") && !text.includes("bullet"));
      for (const hand of hands.values()) for (const c of hand) assert(!text.includes('"' + c.id + '"'));
    }
    assert.equal(bar.view(7).me?.spectator, true);
    for (let s = 1; s <= 6; s++) {
      const own = JSON.stringify(bar.view(s));
      assert(!own.includes("chambers") && !own.includes("bullet"));
      for (const [other, hand] of hands) if (other !== s) for (const c of hand) assert(!own.includes('"' + c.id + '"'));
    }
  };
  check();
  const actor = bar.view(0).actors[0];
  const played = hands.get(actor)!.slice(0, 2);
  bar.act(actor, bar.turn, { type: "play", cards: played.map((c) => c.id) });
  hands.set(actor, bar.view(actor).me!.hand!);
  check();
  step(playMs);
  const accuser = bar.view(0).actors[0];
  bar.act(accuser, bar.turn, { type: "liar" });
  assert.equal(bar.view(0).deck?.reveal?.cards, undefined);
  assert.equal(bar.view(0).deck?.reveal?.suits, undefined, "Farben erst beim Umdrehen");
  check();
  step(accuseMs + 10);
  const shown = bar.view(7).deck!.reveal!;
  assert.deepEqual(shown.cards, played.map((c) => c.rank));
  assert.deepEqual(shown.suits, played.map((c) => c.suit ?? null), "aufgedeckt für alle gleich");
});

test("Tischgrenzen: Klassisch 2–4, Echtes Deck 2–6, nur im klassischen Kartenbluff", () => {
  assert.deepEqual(tableLimit({ mode: "deck", variant: "basic" }), { min: 2, max: 4 });
  assert.deepEqual(tableLimit({ mode: "deck", variant: "basic", cards: "classic" }), { min: 2, max: 4 });
  assert.deepEqual(tableLimit({ mode: "deck", variant: "basic", cards: "full" }), { min: 2, max: 6 });
  assert.deepEqual(tableLimit({ mode: "deck", variant: "devil", cards: "full" }), { min: 2, max: 4 });
  assert.deepEqual(shares(52, 6), [9, 9, 9, 9, 8, 8]);
  assert.deepEqual(shares(54, 4), [14, 14, 13, 13]);
  assert.deepEqual(shares(52, 2), [26, 26]);
});

test("E13 über die Fassade: Host lässt nach 30 s offline aufgeben, Partie läuft weiter", (t) => {
  timers(t);
  const online = new Set([0, 1, 2, 3, 4, 5]);
  const bar = new Tavern(people(5), () => {}, (s) => online.has(s), undefined, seeded(8));
  bar.act(0, 0, { type: "setup", setup: { mode: "deck", variant: "basic", clock: 0, cards: "full", seats: [1, 2, 3, 4, 5] } });
  bar.act(0, 0, { type: "begin" });
  const tick = stepper(t);
  tick(dealMs + slack);
  const actor = bar.view(0).actors[0];
  const other = [1, 2, 3, 4, 5].find((s) => s !== actor)!;
  online.delete(other);
  tick(500 + forfeitAfterMs);
  assert.deepEqual(bar.view(0).forfeitable, [other]);
  bar.act(0, bar.turn, { type: "forfeit", seat: other });
  const v = bar.view(0);
  const seat = v.seats.find((s) => s.seat === other)!;
  assert.equal(seat.out, "forfeit");
  assert.equal(seat.cards, 0);
  assert.equal(v.phase, "turn", "Partie läuft weiter");
  assert.deepEqual(v.actors, [actor]);
});
