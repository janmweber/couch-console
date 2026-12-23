import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { deckAutopilot } from "../src/server/tavern/autopilot.ts";
import { DeckGame } from "../src/server/tavern/deck.ts";
import { Director } from "../src/server/tavern/director.ts";
import { load } from "../src/server/tavern/revolver.ts";
import { seeded } from "../src/server/tavern/rng.ts";
import { deckFor, variantRules, type DeckRank } from "../src/shared/tavern/deck.ts";
import {
  accuseMs,
  aimMs,
  bangMs,
  chaosMs,
  clickMs,
  dealMs,
  devilMs,
  flipMs,
  playMs,
  roundEndMs,
  spinMs,
  suspenseMs,
  turnToMs,
  verdictMs,
  victoryMs,
} from "../src/shared/tavern/timing.ts";
import type { RevolverVariant } from "../src/shared/tavern/deck.ts";

const names = ["", "Ada", "Ben", "Cem", "Dana"];
const slack = 50;
const people = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: names[i + 1], character: i }));

function table(t: TestContext, variant: RevolverVariant, n = 3, starter = 1) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const director = new Director(() => {});
  const game = new DeckGame(people(n), {
    director,
    notify: () => {},
    online: () => true,
    rng: seeded(7),
    clockMs: 30_000,
    variant,
  });
  game.begin(starter);
  t.mock.timers.tick(dealMs);
  game.tableRank = variant === "chaos" ? "king" : "queen";
  let k = 0;
  return {
    game,
    director,
    tick(ms: number) {
      for (let done = 0; done < ms; done += 10) t.mock.timers.tick(Math.min(10, ms - done));
    },
    give(seat: number, ...ranks: DeckRank[]) {
      game.sit(seat)!.hand = ranks.map((rank) => ({ id: "v" + k++, rank }));
      return game.sit(seat)!.hand.map((c) => c.id);
    },
    // Kammer, in der die Kugel steckt (0-basiert ab dem nächsten Abzug).
    bullet(seat: number, chamber: number) {
      game.sit(seat)!.revolver = load({ int: () => chamber });
    },
  };
}
const selfShotMs = (r: "click" | "bang") => spinMs + suspenseMs[1] + (r === "bang" ? bangMs : clickMs) + slack;
const aimShotMs = (r: "click" | "bang") => turnToMs + suspenseMs[1] + (r === "bang" ? bangMs : clickMs) + slack;

test("Decks: Teufel 21 Karten, Chaos 12 Karten mit 3 je Hand und König/Dame-Tisch", (t) => {
  const devil = deckFor("devil");
  assert.equal(devil.length, 21);
  assert.equal(devil.filter((c) => c === "devil").length, 1);
  const chaos = deckFor("chaos");
  assert.equal(chaos.length, 12);
  assert.deepEqual(
    ["king", "queen", "master", "chaos"].map((r) => chaos.filter((c) => c === r).length),
    [5, 5, 1, 1],
  );
  assert.equal(variantRules.chaos.hand, 3);
  assert.equal(variantRules.chaos.maxPlay, 1);
  for (let i = 0; i < 20; i++) {
    const director = new Director(() => {});
    t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
    const game = new DeckGame(people(4), {
      director,
      notify: () => {},
      online: () => true,
      rng: seeded(100 + i),
      clockMs: 30_000,
      variant: "chaos",
    });
    game.begin(1);
    assert(["king", "queen"].includes(game.tableRank));
    assert(game.sits.every((s) => s.hand.length === 3));
    const ids = game.sits.flatMap((s) => s.hand.map((c) => c.id));
    assert.equal(new Set(ids).size, 12, "zu viert wird das ganze Chaos-Deck verteilt");
    t.mock.timers.reset();
  }
});

test("Teufel nur allein; ungeprüft gelegt bleibt er ohne Wirkung", (t) => {
  const { game, give, tick } = table(t, "devil");
  const [d, q] = give(1, "devil", "queen", "ace");
  give(2, "king", "king");
  assert.deepEqual(game.legal(1), { play: { min: 1, max: 3, devilAlone: true }, liar: false });
  assert.equal(game.play(1, [d, q]), false, "Teufel mit anderer Karte");
  assert(game.play(1, [d]));
  tick(playMs + slack);
  assert.deepEqual(game.actors, [2]);
  const [k] = give(2, "king", "queen");
  assert(game.play(2, [k]), "Ben glaubt – der Teufel verschwindet im Stapel");
  tick(playMs + slack);
  assert.equal(game.phase, "turn");
  assert.equal(game.table().pile, 2);
});

test("Teufel aufgedeckt: alle anderen inklusive Ankläger drücken ab, der Ausspielende nicht", (t) => {
  const { game, give, tick, bullet } = table(t, "devil", 4, 2);
  const [d] = give(2, "devil", "ace");
  give(3, "ace");
  bullet(3, 5);
  bullet(4, 0); // Dana stirbt beim ersten Abzug
  bullet(1, 5);
  assert(game.play(2, [d]));
  tick(playMs + slack);
  assert(game.liar(3));
  tick(accuseMs + flipMs + slack);
  assert.equal(game.table().reveal?.effect, "devil");
  assert.equal(game.table().reveal?.truthful, undefined, "Sonderkarte statt Urteil");
  tick(devilMs);
  assert.equal(game.phase, "trigger");
  assert.deepEqual(game.actors, [3, 4, 1], "Sitzreihenfolge ab dem Ausspielenden");
  assert.deepEqual(game.legal(2), {});
  assert.equal(game.trigger(2), false);
  assert(game.trigger(4));
  assert(game.trigger(1));
  assert.equal(game.phase, "trigger", "wartet auf alle");
  assert(game.trigger(3));
  assert.equal(game.phase, "resolve");
  tick(selfShotMs("click") + selfShotMs("bang") + selfShotMs("click"));
  assert.deepEqual(
    game.table().shots?.map((s) => [s.shooter, s.target, s.result]),
    [
      [3, 3, "click"],
      [4, 4, "bang"],
      [1, 1, "click"],
    ],
  );
  assert.equal(game.sit(4)!.alive, false);
  assert.equal(game.sit(2)!.revolver.pulls, 0, "Ausspielender schießt nicht");
  tick(roundEndMs + dealMs + slack);
  assert.deepEqual(game.actors, [3], "Start beim Nächsten nach dem Ausspielenden");
});

test("Chaos: höchstens 1 Karte; gelogen ⇒ Ankläger zielt geheim auf einen Gegner", (t) => {
  const { game, director, give, tick, bullet } = table(t, "chaos", 3, 1);
  const [q, k] = give(1, "queen", "king");
  give(2, "king");
  bullet(2, 0); // Bens Revolver feuert beim ersten Abzug
  assert.deepEqual(game.legal(1), { play: { min: 1, max: 1 }, liar: false });
  assert.equal(game.play(1, [q, k]), false);
  assert(game.play(1, [q]));
  tick(playMs + slack);
  assert(game.liar(2));
  tick(accuseMs + flipMs + verdictMs + slack);
  assert.equal(game.table().reveal?.truthful, false);
  assert.equal(game.phase, "aim");
  assert.deepEqual(game.actors, [2]);
  assert.deepEqual(game.legal(2), { aim: [1, 3] });
  assert.equal(game.aim(2, 2), false, "nicht auf sich selbst");
  assert.equal(game.aim(2, 9), false, "kein Platz");
  assert.equal(game.aim(2, "3"), false);
  assert.equal(game.aim(1, 2), false, "nicht am Zug");
  assert.equal(game.trigger(2), false, "Abzug läuft über das Zielen");
  assert(game.aim(2, 3));
  assert.equal(game.phase, "resolve");
  assert.equal(game.aimOf(2), 3);
  assert.equal(director.beatView()?.kind, "aim");
  assert.equal(game.table().shots?.[0].target, 3, "mit dem Beat „aim“ öffentlich");
  tick(aimShotMs("bang"));
  assert.equal(game.sit(3)!.alive, false, "Ziel ist raus");
  assert.equal(game.table().shots?.[0].chamber, 1, "Kugel aus Bens eigenem Revolver");
  assert.equal(game.sit(2)!.revolver.pulls, 0, "nach dem Treffer neu geladen");
  assert.equal(game.sit(3)!.revolver.pulls, 0);
  tick(roundEndMs + dealMs + slack);
  assert.deepEqual(game.actors, [1], "Start beim Nächsten nach dem toten Ziel");
});

test("Chaos: wahr ⇒ Beschuldigter zielt; Meister ⇒ Ausspielender zielt", (t) => {
  const { game, give, tick } = table(t, "chaos", 3, 1);
  const [k] = give(1, "king", "queen");
  assert(game.play(1, [k]));
  tick(playMs + slack);
  assert(game.liar(2));
  tick(accuseMs + flipMs + verdictMs + slack);
  assert.equal(game.table().reveal?.truthful, true);
  assert.deepEqual(game.actors, [1]);
  t.mock.timers.reset();

  const second = table(t, "chaos", 3, 3);
  const [m] = second.give(3, "master", "king");
  assert(second.game.play(3, [m]));
  second.tick(playMs + slack);
  assert(second.game.liar(1));
  second.tick(accuseMs + flipMs + verdictMs + slack);
  assert.equal(second.game.table().reveal?.effect, "master");
  assert.equal(second.game.phase, "aim");
  assert.deepEqual(second.game.actors, [3], "Meister: der Ausspielende schießt");
});

test("Chaos-Karte: alle zielen gleichzeitig; gegenseitiger Treffer ⇒ das Haus gewinnt", (t) => {
  const { game, give, tick, bullet } = table(t, "chaos", 2, 1);
  const [c] = give(1, "chaos", "king");
  give(2, "queen");
  bullet(1, 0);
  bullet(2, 0);
  assert(game.play(1, [c]));
  tick(playMs + slack);
  assert(game.liar(2));
  tick(accuseMs + flipMs + slack);
  assert.equal(game.table().reveal?.effect, "chaos");
  tick(chaosMs);
  assert.equal(game.phase, "aim");
  assert.deepEqual(game.actors, [1, 2]);
  assert(game.aim(2, 1));
  assert.equal(game.phase, "aim");
  assert.equal(game.table().shots?.[0].target, undefined, "fremde Ziele bleiben geheim");
  assert(game.aim(1, 2));
  tick(aimShotMs("bang") * 2);
  assert.deepEqual(
    game.table().shots?.map((s) => [s.shooter, s.target, s.result]),
    [
      [1, 2, "bang"],
      [2, 1, "bang"],
    ],
    "Getroffene schießen trotzdem noch",
  );
  tick(roundEndMs + slack);
  assert.equal(game.phase, "finished");
  assert.equal(game.winner, null);
  tick(victoryMs);
});

test("Chaos: ohne Wahl trifft die Uhr ein zufälliges lebendes Ziel", (t) => {
  const { game, give, tick } = table(t, "chaos", 3, 1);
  const [q] = give(1, "queen");
  assert(game.play(1, [q]));
  tick(playMs + slack);
  assert(game.liar(2));
  tick(accuseMs + flipMs + verdictMs + slack);
  assert.equal(game.phase, "aim");
  tick(aimMs + slack);
  assert.equal(game.phase, "resolve");
  assert.equal(game.autopilot, 2);
  tick(turnToMs);
  const target = game.table().shots?.[0].target;
  assert(target === 1 || target === 3);
});

test("Autopilot legt den Teufel nie freiwillig", () => {
  const rng = seeded(3);
  for (let i = 0; i < 50; i++) {
    const move = deckAutopilot(
      [
        { id: "a", rank: "devil" },
        { id: "b", rank: "king" },
      ],
      "queen",
      false,
      rng,
    );
    assert.deepEqual(move, { type: "play", cards: ["b"] });
  }
  assert.deepEqual(deckAutopilot([{ id: "a", rank: "devil" }], "queen", false, rng, true), { type: "liar" });
  assert.deepEqual(deckAutopilot([{ id: "a", rank: "devil" }], "queen", false, rng, false), {
    type: "play",
    cards: ["a"],
  });
});
