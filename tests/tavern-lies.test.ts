import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { liesAutopilot } from "../src/server/tavern/autopilot.ts";
import { Director } from "../src/server/tavern/director.ts";
import { LiesGame } from "../src/server/tavern/lies.ts";
import { seeded } from "../src/server/tavern/rng.ts";
import { Tavern } from "../src/server/tavern/tavern.ts";
import { liesDeck, liesRanks, type TableRank } from "../src/shared/tavern/deck.ts";
import { accuseMs, dealMs, flipMs, playMs, setMs, takeMs, verdictMs } from "../src/shared/tavern/timing.ts";
import type { Card, TavernView } from "../src/shared/tavern/types.ts";

const card = (rank: TableRank, i: number): Card => ({ id: rank + i, rank, suit: (["spades", "hearts", "diamonds", "clubs"] as const)[i] });
const people = (n: number) => Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: "P" + (i + 1), character: i }));

// Partie mit vorgegebenen Händen, Platz 1 eröffnet.
function table(t: TestContext, hands: Card[][]) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const director = new Director(() => {});
  const game = new LiesGame(people(hands.length), { director, notify: () => {}, online: () => true, rng: seeded(3), clockMs: 30_000 });
  game.begin(1);
  game.sits.forEach((s, i) => (s.hand = hands[i]));
  // In kleinen Schritten, damit aufeinanderfolgende Beats jeweils zur richtigen Zeit starten.
  const tick = (ms: number) => {
    for (let i = 0; i < ms; i += 100) t.mock.timers.tick(100);
  };
  tick(dealMs);
  return { game, tick };
}
const judge = (n: number) => accuseMs + flipMs * n + verdictMs;

test("Lügen: Eröffnung verlangt eine gültige Ansage, danach gilt sie für alle", (t) => {
  const { game, tick } = table(t, [
    [card("ace", 0), card("7", 0), card("8", 0), card("9", 0)],
    [card("king", 0), card("king", 1)],
    [card("queen", 0), card("queen", 1)],
  ]);
  assert.deepEqual(game.legal(1), { play: { min: 1, max: 3, ranks: [...liesRanks.classic] }, liar: false });
  assert.equal(game.play(1, ["ace0"]), false, "ohne Ansage");
  assert.equal(game.play(1, ["ace0"], "2"), false, "nicht im Skatblatt");
  assert.equal(game.play(1, ["ace0"], "joker"), false);
  assert.equal(game.play(1, ["ace0", "7", "80", "90"], "king"), false, "zu viele oder fremde Karten");
  assert.equal(game.play(1, ["ace0", "ace0"], "king"), false);
  assert.equal(game.play(1, [], "king"), false);
  assert.equal(game.play(2, ["king0"], "king"), false, "nicht am Zug");
  assert.equal(game.liar(1), false, "nichts anzuzweifeln");
  assert.equal(game.play(1, ["ace0", "70"], "king"), true);
  assert.equal(game.table().tableRank, "king");
  tick(playMs);
  assert.deepEqual(game.actors, [2]);
  assert.deepEqual(game.legal(2), { play: { min: 1, max: 2 }, liar: true });
  assert.equal(game.play(2, ["king0"], "queen"), false, "Ansage lässt sich nicht wechseln");
  assert.equal(game.play(2, ["king0"]), true);
  assert.equal(game.table().pile, 3);
});

test("Lügen: gelogen – der Lügner nimmt den ganzen Stapel, der Zweifler eröffnet", (t) => {
  const { game, tick } = table(t, [
    [card("ace", 0), card("7", 0)],
    [card("king", 0), card("9", 0)],
    [card("queen", 0), card("queen", 1)],
  ]);
  game.play(1, ["ace0"], "ace");
  tick(playMs);
  game.play(2, ["90"]);
  tick(playMs);
  assert.equal(game.liar(3), true);
  assert.equal(game.table().reveal!.cards, undefined, "vor dem Aufdecken geheim");
  tick(accuseMs);
  assert.deepEqual(game.table().reveal!.cards, ["9"]);
  assert.equal(game.table().reveal!.truthful, undefined);
  tick(flipMs);
  assert.equal(game.table().reveal!.truthful, false);
  tick(verdictMs);
  assert.deepEqual(game.table().lies!.take, { seat: 2, count: 2 });
  assert.deepEqual(game.hand(2)!.map((c) => c.id), ["90", "king0", "ace0"]);
  assert.equal(game.table().pile, 0);
  tick(takeMs);
  assert.deepEqual(game.actors, [3]);
  assert.equal(game.table().tableRank, undefined);
  assert.equal(game.round, 2);
  assert(game.legal(3).play!.ranks);
});

test("Lügen: ehrlich – der Zweifler nimmt den Stapel, der Beschuldigte eröffnet", (t) => {
  const { game, tick } = table(t, [
    [card("ace", 0), card("ace", 1), card("7", 0)],
    [card("king", 0)],
  ]);
  game.play(1, ["ace0", "ace1"], "ace");
  tick(playMs);
  game.liar(2);
  tick(judge(2) + takeMs);
  assert.equal(game.hand(2)!.length, 3);
  assert.deepEqual(game.actors, [1]);
});

test("Lügen: letzte Karten werden immer geprüft – ehrlich gewinnt, gelogen geht es weiter", (t) => {
  const { game, tick } = table(t, [[card("ace", 0)], [card("king", 0)], [card("9", 0), card("8", 0)]]);
  game.play(1, ["ace0"], "7");
  tick(playMs);
  assert.equal(game.phase, "reveal");
  assert.equal(game.table().reveal!.forced, true);
  tick(judge(1) + takeMs);
  assert.deepEqual(game.actors, [2], "gelogen: Karte zurück, Platz 2 eröffnet");
  assert.equal(game.hand(1)!.length, 1);
  game.play(2, ["king0"], "king");
  tick(playMs + judge(1));
  assert.equal(game.phase, "finished");
  assert.equal(game.winner, 2);
  assert.deepEqual(game.legal(1), {});
});

test("Lügen: Quartett verlässt das Spiel und kann nicht mehr angesagt werden", (t) => {
  const tens = [0, 1, 2, 3].map((i) => card("10", i));
  const { game, tick } = table(t, [[...tens.slice(0, 3), card("7", 0), card("7", 1)], [tens[3], card("8", 0)]]);
  game.play(1, ["70"], "9");
  tick(playMs);
  game.play(2, ["103"]);
  tick(playMs);
  game.liar(1);
  tick(judge(1) + takeMs); // Platz 2 nimmt auf: kein Quartett
  assert.equal(game.table().lies!.set, undefined);
  game.play(1, ["100", "101", "102"], "10");
  tick(playMs);
  game.liar(2);
  tick(judge(3) + takeMs);
  assert.deepEqual(game.table().lies!.set, { seat: 2, ranks: ["10"] });
  assert.deepEqual(game.table().lies!.gone, ["10"]);
  tick(setMs);
  assert.deepEqual(game.hand(2)!.map((c) => c.id), ["70", "80"]);
  assert(!game.legal(1).play!.ranks!.includes("10"));
  assert.equal(game.play(1, ["71"], "10"), false);
});

test("Lügen: mehrere Quartette gehen in einem Schritt weg, wer dadurch leer ist, gewinnt", (t) => {
  const { game, tick } = table(t, [
    [card("ace", 0), card("king", 0), card("9", 0)],
    [1, 2, 3].flatMap((i) => [card("ace", i), card("king", i)]),
  ]);
  game.play(1, ["king0"], "ace");
  tick(playMs);
  game.play(2, ["ace1"]);
  tick(playMs);
  game.play(1, ["ace0"]);
  tick(playMs);
  game.liar(2);
  tick(judge(1) + takeMs);
  assert.deepEqual(game.table().lies!.set, { seat: 2, ranks: ["king", "ace"] });
  tick(setMs);
  assert.equal(game.phase, "finished");
  assert.equal(game.winner, 2);
});

test("Lügen: Aufgeben – Zug geht weiter, die letzte Person gewinnt", (t) => {
  const { game, tick } = table(t, [
    [card("ace", 0), card("7", 0)],
    [card("king", 0), card("9", 0)],
    [card("queen", 0), card("queen", 1)],
  ]);
  game.play(1, ["ace0"], "ace");
  tick(playMs);
  assert.equal(game.forfeit(1), true);
  assert.deepEqual(game.actors, [2]);
  assert.equal(game.legal(2).liar, false, "die Karten des Aufgebers sind nicht mehr anzuzweifeln");
  assert.equal(game.legal(2).play!.ranks, undefined, "die Ansage bleibt");
  assert.equal(game.forfeit(2), true);
  assert.equal(game.winner, 3);
});

test("Lügen: Autopilot eröffnet ehrlich und zweifelt nur bei unmöglichen Ansagen", () => {
  const rng = seeded(1);
  const hand = [card("7", 0), card("ace", 0), card("ace", 1), card("ace", 2)];
  assert.deepEqual(liesAutopilot(hand, undefined, 0, rng), { type: "play", cards: ["ace0", "ace1", "ace2"], rank: "ace" });
  assert.deepEqual(liesAutopilot(hand, "ace", 2, rng), { type: "liar" });
  assert.equal(liesAutopilot(hand, "ace", 1, rng).type, "play");
  assert.equal(liesAutopilot(hand, "king", 3, rng).type, "play");
});

test("Lügen: Vorphase, Deckwahl, Revanche und Ansichten", () => {
  const make = (previous?: Tavern["setup"]) => new Tavern(people(6), () => {}, () => true, previous, seeded(9));
  const bar = make();
  const setup = { mode: "deck", variant: "lies", seats: [1, 2, 3, 4, 5, 6], clock: 30, cards: "full", jokers: true };
  bar.act(0, 0, { type: "setup", setup });
  assert.equal(bar.setup.seats.length, 6);
  assert.equal(bar.setup.cards, "full");
  assert.equal(bar.setup.jokers, false, "keine Joker beim Lügen");
  assert.deepEqual(make(bar.setup).setup, bar.setup);
  bar.act(0, 0, { type: "begin" });
  const host = bar.view(0);
  assert.equal(host.seats.reduce((n, s) => n + s.cards, 0), 52);
  assert.equal(host.me, undefined);
  assert(!JSON.stringify(host).includes('"suit"'), "der Fernseher bekommt keine Hand");
  assert.equal(new Set([1, 2, 3, 4, 5, 6].flatMap((s) => bar.view(s).me!.hand!.map((c) => c.id))).size, 52);
  bar.dispose();
});

// Zufällige gültige und ungültige Eingaben: jede Partie endet, keine Karte geht verloren, nichts leckt.
for (const cards of ["classic", "full"] as const)
  test("Simulation Lügen (" + liesDeck(cards).length + " Karten): 2–6 Spieler, jede Partie endet", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
    const total = liesDeck(cards).length;
    const turns: Record<number, number[]> = {};
    for (let g = 0; g < 150; g++) {
      const n = 2 + (g % 5);
      const seats = people(n).map((p) => p.seat);
      const bar = new Tavern(people(n), () => {}, () => true, undefined, seeded(100 + g));
      const pick = seeded(9_000 + g);
      bar.act(0, 0, { type: "setup", setup: { mode: "deck", variant: "lies", seats, clock: 30, cards } });
      bar.act(0, 0, { type: "begin" });
      let steps = 0,
        moves = 0;
      while (bar.phase !== "finished") {
        assert(++steps < 20_000, "Partie " + g + " endet nicht");
        const host = bar.view(0);
        check(bar, host, seats, total);
        if (host.phase !== "turn" || !host.actors.length) {
          t.mock.timers.tick(200);
          continue;
        }
        moves++;
        const actor = host.actors[0];
        const { hand, legal } = bar.view(actor).me!;
        const roll = pick.int(100);
        if (roll < 3) t.mock.timers.tick(31_000);
        else if (roll < 6) {
          bar.act(seats.find((s) => s !== actor)!, host.turn, { type: "liar" });
          bar.act(actor, host.turn, { type: "play", cards: [...hand!.slice(0, 3).map((c) => c.id), "fremd"], rank: "ace" });
          bar.act(actor, host.turn, { type: "play", cards: [hand![0].id], rank: "devil" });
          bar.act(actor, host.turn, { type: "trigger" });
          assert.equal(bar.turn, host.turn, "ungültige Eingaben ändern nichts");
        } else {
          const rank = host.deck!.tableRank;
          const hits = hand!.filter((c) => c.rank === rank);
          // Zweifelt eher bei großen Ansagen und wenn der Vorgänger fast fertig ist.
          const last = host.deck!.last;
          const left = last ? host.seats.find((s) => s.seat === last.seat)!.cards : 9;
          if (legal.liar && (hits.length + last!.count > 4 || pick.int(100) < 12 + last!.count * 10 + (left < 3 ? 25 : 0)))
            bar.act(actor, host.turn, { type: "liar" });
          else {
            const said = legal.play!.ranks && hand![pick.int(hand!.length)].rank;
            const pool = said ? hand!.filter((c) => c.rank === said) : hits.length ? hits : [...hand!].sort(() => pick.int(3) - 1).slice(0, 1 + pick.int(2));
            bar.act(actor, host.turn, { type: "play", cards: pool.slice(0, 3).map((c) => c.id), rank: said });
          }
          assert.notEqual(bar.turn, host.turn, "gültiger Zug angenommen");
        }
      }
      const end = bar.view(0);
      assert.equal(end.seats.find((s) => s.seat === end.winner)!.cards, 0);
      (turns[n] ??= []).push(moves);
      bar.dispose();
    }
    for (const [n, list] of Object.entries(turns)) {
      list.sort((a, b) => a - b);
      t.diagnostic(n + " Spieler: Züge Median " + list[list.length >> 1] + ", 90 % " + list[Math.floor(list.length * 0.9)] + ", max. " + list.at(-1));
    }
  });

function check(bar: Tavern, host: TavernView, seats: number[], total: number) {
  const { deck } = host;
  const inHands = host.seats.reduce((n, s) => n + s.cards, 0);
  assert.equal(inHands + deck!.pile + deck!.lies!.gone.length * 4, total, "keine Karte verschwindet");
  if (host.phase !== "reveal" || host.beat?.kind === "accuse") assert.equal(deck!.reveal?.cards, undefined);
  for (const seat of seats) {
    const { me, ...open } = bar.view(seat);
    const { forfeitable: _, ...tv } = host;
    assert.deepEqual(open, tv, "Handy sieht vom Tisch nur Öffentliches");
    assert.equal(me!.hand!.length, host.seats.find((s) => s.seat === seat)!.cards);
  }
}
