// Ebbe & Flut (Spec: docs/party-board-spec.md, 5.2): Bretter, Gegenstände, Klauen, Duell, Abschluss, Ansichten, Ausfälle
// und die Minispiele am Rundenende. Für die Brettregeln steht an deren Stelle ein Platzhalter.
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { partyCues } from "../src/client/party/cues.ts";
import { party as bot } from "../src/server/bots/games/party.ts";
import { attachLobby } from "../src/server/lobby.ts";
import { createRoundBonus, rankBonus, type RoundBonusAdapter } from "../src/server/party/bonus.ts";
import { Party } from "../src/server/party/party.ts";
import { seeded } from "../src/server/tavern/rng.ts";
import type { IceTvView } from "../src/shared/ice.ts";
import {
  autoMs,
  boards,
  distance,
  graceMs,
  miniKinds,
  nextOf,
  payoutMs,
  ranking,
  type BoardId,
  type FieldKind,
  type IslandState,
  type MiniInput,
  type MiniKind,
  type PartyAction,
  type PartyItem,
  type PartyNode,
  type PartyRounds,
  type PartyView,
} from "../src/shared/party.ts";
import { freshTowers, investIn, raidIn, type HarborState } from "../src/shared/partyBoards/harbor.ts";
import { shoreOf } from "../src/shared/partyBoards/island.ts";
import { refugeOf } from "../src/shared/partyBoards/volcano.ts";
import type { Action, ClientEvents, ServerEvents, View } from "../src/shared/protocol.ts";

type Figure = { seat: number; at: PartyNode; coins: number; directPearls: number; items: PartyItem[]; shield: boolean; cursed: boolean; steps: number; used: number; wins: number };
// Damit jede Lage ohne lange Vorgeschichte entsteht, stellt der Test Figuren und Zug direkt.
type Inside = { players: Figure[]; order: number[]; turn: number; round: number; startTurn(): void; endRound(): void; nextBonus: RoundBonusAdapter };
type Setup = { board?: BoardId; rounds?: PartyRounds; count?: number; mini?: boolean };

// Statt eines Minispiels: nach einer Sekunde fertig, die Punkte je Platz gibt der Test vor (sonst keine).
const standIn = (scores: number[], inputs: unknown[]): RoundBonusAdapter => (ctx) => {
  let done = false;
  return {
    get done() {
      return done;
    },
    tick: (ms) => void (done = ms >= 1_000),
    action: (seat, payload) => void inputs.push([seat, payload]),
    view: () => ({ kind: "flags" }),
    clockOf: () => undefined,
    scores: () => ctx.players.map(({ seat }, i) => ({ seat, score: scores[i] ?? 0 })),
    dispose() {},
  };
};

// Laufende Partie mit angehaltener Uhr. `dice` gibt die nächsten Zufallswerte vor (ab 0), sonst fällt immer der höchste: Die
// Zugfolge bleibt dann 1, 2, 3 …, die Perle der Insel liegt auf e13. `on`: verbundene Plätze, 0 ist der Fernseher.
// `mini`: die echten Minispiele mit eigenem Zufall, sonst der Platzhalter mit `scores` und `inputs`.
function table(t: TestContext, { board = "island", rounds = 10, count = 2, mini = false }: Setup = {}) {
  const people = Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: "P" + (i + 1), character: i }));
  const on = new Set([0, ...people.map((p) => p.seat)]);
  const dice: number[] = [];
  let notes = 0;
  const rng = {
    int(max: number) {
      const value = dice.shift() ?? max - 1;
      assert(value < max, `Zufallswert ${value} von ${max}`);
      return value;
    },
  };
  const game = new Party(() => people, () => notes++, (seat) => on.has(seat), { board, rounds, seats: [1, 2, 3, 4] }, rng);
  t.after(() => game.dispose());
  const inside = game as unknown as Inside;
  const scores: number[] = [];
  const inputs: unknown[] = [];
  const real = createRoundBonus();
  const luck = seeded(7);
  inside.nextBonus = mini ? (ctx) => real({ ...ctx, rng: luck }) : standIn(scores, inputs);
  const view = (seat = 0) => game.view(seat);
  const act = (seat: number, action: PartyAction, step = game.step) => game.act(seat, step, action);
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 50) t.mock.timers.tick(50);
  };
  const until = (...phases: PartyView["phase"][]) => {
    for (let ms = 0; !phases.includes(game.phase); ms += 50) {
      assert(ms < 60_000, `${phases} kam nicht, steht in ${game.phase}`);
      pass(50);
    }
  };
  const figure = (seat: number) => inside.players.find((p) => p.seat === seat)!;
  const put = (seat: number, at: PartyNode, coins = 15, more: Partial<Figure> = {}) =>
    Object.assign(figure(seat), { at, coins, items: [], shield: false, cursed: false }, more);
  const turn = (seat: number) => {
    inside.turn = inside.order.indexOf(seat);
    inside.startTurn();
  };
  // Würfelt für die aktive Person und läuft bis zur nächsten Frage oder bis das Feld wirkt.
  const roll = (n: number, ...then: number[]) => {
    dice.push(n - 1, ...then);
    act(view().active!, { type: "roll" });
    walk();
  };
  const walk = () => {
    while (["roll", "move", "item", "shop", "pearl", "tower"].includes(game.phase)) pass(50);
  };
  // Setzt Seite, Feld und Münzen, dann würfeln
  const from = (seat: number, at: PartyNode, coins: number, n: number, ...then: number[]) => {
    put(seat, at, coins);
    turn(seat);
    roll(n, ...then);
  };
  const endRound = () => {
    inside.endRound();
    act(0, { type: "start" });
    until("round", "shift", "awards");
  };
  act(0, { type: "begin" });
  act(0, { type: "sceneReady" });
  assert.deepEqual(view().order, people.map((p) => p.seat).slice(0, 4));
  until("turn");
  return { game, inside, on, dice, people, scores, inputs, view, act, pass, until, figure, put, turn, roll, walk, from, endRound, notes: () => notes };
}

function freeze(t: TestContext) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  t.mock.method(performance, "now", () => Date.now());
}

const kindsOf = (board: BoardId) => {
  const n: Partial<Record<FieldKind, number>> = {};
  for (const { kind } of boards[board].fields.values()) n[kind] = (n[kind] ?? 0) + 1;
  return n;
};
const ebb: IslandState = { id: "island", tide: "ebb", tideLeft: 3, toll: 5 };
const flood: IslandState = { ...ebb, tide: "flood" };

// --- 1. Bretter ----------------------------------------------------------------------------------

test("Graphen: Felder, Wege und Abstände aller drei Bretter", () => {
  assert.deepEqual(kindsOf("island"), { blue: 17, red: 6, event: 4, shop: 2, steal: 2, versus: 2, bank: 1 });
  assert.deepEqual(kindsOf("volcano"), { blue: 18, red: 4, event: 3, shop: 2, steal: 2, versus: 2, summit: 1 });
  assert.deepEqual(kindsOf("harbor"), { blue: 15, red: 5, tower: 4, event: 4, shop: 2, steal: 2, versus: 2 });

  const harbor: HarborState = { id: "harbor", towers: freshTowers() };
  const nodes = (board: BoardId) => [...boards[board].fields.keys()];
  const land = nodes("island").filter((id) => !shoreOf(id));
  for (const state of [ebb, flood]) for (const a of land) for (const b of land) assert(distance(state, a, b) < Infinity, a + b);
  for (const a of nodes("harbor")) for (const b of nodes("harbor")) assert(distance(harbor, a, b) < Infinity, a + b);
  for (const a of nodes("volcano")) assert(distance({ id: "volcano", rumbleLeft: 3 }, a, "top") < Infinity, a);

  assert.deepEqual([nextOf(ebb, "w8"), nextOf(flood, "w8")], [["w9", "s1"], ["w9"]]);
  assert.deepEqual([distance(ebb, "w8", "e7"), distance(flood, "w8", "e7")], [6, 15]);
  const volcano = { id: "volcano", rumbleLeft: 3 } as const;
  assert.deepEqual([distance(volcano, "a1", "v8"), distance(volcano, "g1", "v8")], [5, 2]);
  assert.deepEqual([distance(volcano, "s1", "v14"), distance(volcano, "h1", "v14")], [5, 2]);
  assert.deepEqual(["q4", "q18"].map((to) => distance(harbor, "q1", to)), [3, 6]);
  assert.deepEqual(["q18", "q4"].map((to) => distance(harbor, "q15", to)), [3, 6]);
});

test("Sonnen-Insel: Gezeiten spülen die Sandbank frei, ein Ereignis stellt die Frist neu", (t) => {
  freeze(t);
  const g = table(t, { count: 4 });
  const island = () => g.view().board as IslandState;
  assert.deepEqual(island(), ebb);
  g.endRound();
  g.endRound();
  assert.deepEqual([g.game.phase, island().tideLeft], ["round", 1]);
  ["s1", "s2", "s3", "s4"].forEach((at, i) => g.put(i + 1, at, 0));
  g.endRound();
  assert.equal(g.game.phase, "shift");
  assert.deepEqual(g.view().effect, {
    kind: "tide",
    moved: [["s1", "w9"], ["s2", "w9"], ["s3", "e6"], ["s4", "e6"]].map(([from, to], i) => ({ seat: i + 1, from, to })),
  });
  const coins = g.view().seats.map((s) => s.coins);
  g.until("round");
  assert.deepEqual(g.view().seats.map((s) => s.coins), coins, "Zielfelder lösen nichts aus");
  assert.deepEqual([island().tide, island().tideLeft], ["flood", 3]);

  // Bei Flut gibt es an w8 nichts zu wählen.
  g.from(1, "w8", 15, 2);
  assert.deepEqual([g.view().asking, g.figure(1).at], [undefined, "w10"]);
  // `?` tauscht sofort, die laufende Runde zählt zusätzlich, danach ist die nächste Person dran.
  g.from(1, "w2", 15, 1, 1, 0);
  assert.deepEqual([g.game.phase, island().tide, island().tideLeft], ["shift", "ebb", 4]);
  g.until("turn");
  assert.equal(g.view().active, 2);
});

test("Sonnen-Insel: Zoll mit und ohne Geld, Zollhaus, Muschelbank und wandernde Perle", (t) => {
  freeze(t);
  const g = table(t);
  g.from(1, "w10", 20, 3);
  const { ask } = g.view(1).me!;
  assert(ask?.kind === "path");
  assert.deepEqual(ask.options.map((o) => [o.to, o.toll]), [["w11", undefined], ["b1", 5]]);
  g.act(1, { type: "path", to: "e10" }); // kein Nachbar
  assert.equal(g.game.phase, "ask");
  g.act(1, { type: "path", to: "b1" });
  assert.deepEqual([g.figure(1).coins, g.view().effect], [15, { kind: "toll", seat: 1, amount: 5 }]);
  g.walk();
  assert.deepEqual([g.figure(1).at, g.figure(1).coins], ["e11", 18]);

  // Wer zu wenig hat, zahlt den Rest. Das Zollhaus ändert immer den Zoll.
  g.from(2, "w10", 2, 1);
  g.act(2, { type: "path", to: "b1" });
  g.walk();
  assert.deepEqual([g.figure(2).coins, g.view().asking], [0, "toll"]);
  g.act(2, { type: "toll", value: 7 });
  assert.equal(g.view().asking, "toll");
  g.act(2, { type: "toll", value: 10 });
  assert.equal((g.view().board as IslandState).toll, 10);

  // Muschelbank: beim Landen +5, beim Überqueren +5 und dann das Zielfeld
  g.from(1, "s1", 10, 1);
  assert.equal(g.figure(1).coins, 15);
  g.from(1, "s1", 10, 2);
  assert.deepEqual([g.figure(1).at, g.figure(1).coins], ["s3", 18]);

  // Perle: Halt beim Überqueren und beim Landen, ohne Geld kein Halt
  for (const [steps, left] of [[2, 8], [1, 2]]) {
    const pearl = g.view().pearl!;
    const before = { e13: "e12", w1: "w0", w6: "w5", w11: "b2", e2: "e1", e7: "e6" }[pearl]!;
    g.from(1, before, 25, steps);
    assert.deepEqual([g.view().asking, g.figure(1).at, g.view().left], ["pearl", pearl, steps - 1]);
    const owned = g.figure(1).directPearls;
    g.act(1, { type: "pearl", buy: true });
    assert.deepEqual([g.figure(1).coins, g.figure(1).directPearls], [5, owned + 1]);
    assert.notEqual(g.view().pearl, pearl);
    g.walk();
    if (steps === 2) assert.equal(g.figure(1).coins, left);
  }
  g.from(1, g.view().pearl === "e13" ? "e12" : "w0", 19, 2);
  assert.notEqual(g.view().asking, "pearl");
});

test("Vulkan-Gipfel: Halt am Tempel, Rückflug, Preise 10/20/30 und Grollen", (t) => {
  freeze(t);
  const g = table(t, { board: "volcano", count: 4 });
  // Mit Kauf: Restschritte verfallen, der Preis springt immer auf einen anderen Wert.
  for (const [pickAt, price] of [[1, 30], [0, 10], [0, 20]]) {
    const old = g.view().price;
    g.from(1, "v16", 30, 5);
    assert.deepEqual([g.view().asking, g.figure(1).at, g.view().left], ["pearl", "top", 4]);
    g.dice.push(pickAt);
    g.act(1, { type: "pearl", buy: true });
    assert.deepEqual([g.view().price, g.figure(1).coins], [price, 30 - old]);
    g.until("fly");
    assert.deepEqual(g.view().effect, { kind: "fly", seat: 1, from: "top", to: "v0", bought: true });
    g.until("turn");
    assert.deepEqual([g.figure(1).at, g.figure(1).coins, g.view().active], ["v0", 30 - old, 2]);
  }
  assert.equal(g.figure(1).directPearls, 3);
  // Zu wenig Münzen: keine Frage, trotzdem Rückflug
  g.from(2, "v15", 5, 6);
  assert.equal(g.game.phase, "fly");
  assert.deepEqual([g.figure(2).coins, g.view().effect], [5, { kind: "fly", seat: 2, from: "top", to: "v0", bought: false }]);

  // Der Risiko-Pfad ist gekennzeichnet, h1 ändert immer den Preis.
  g.from(1, "v13", 15, 1);
  const { ask } = g.view(1).me!;
  assert(ask?.kind === "path");
  assert.deepEqual(ask.options.map((o) => [o.to, o.risk]), [["s1", undefined], ["h1", 2]]);
  const { price } = g.view();
  g.act(1, { type: "path", to: "h1" });
  g.walk();
  assert.equal(g.view().effect?.kind, "price");
  assert.notEqual(g.view().price, price);

  // Grollen nach drei Runden: Von allen vier Risiko-Feldern geht es zurück zum Sammelpunkt, sonst bleibt jeder stehen.
  g.endRound();
  g.endRound();
  ["g1", "g2", "h1", "h2"].forEach((at, i) => g.put(i + 1, at));
  g.endRound();
  assert.equal(g.view().effect?.kind, "rumble");
  assert.deepEqual(g.view().seats.map((s) => s.at), ["v5", "v5", "v11", "v11"]);
  assert.deepEqual([...boards.volcano.fields.keys()].filter(refugeOf), ["g1", "g2", "h1", "h2"]);
  // Ausgelöst durch `?`: trifft auch, wer es war
  g.from(1, "g1", 15, 1, 1, 1);
  assert.deepEqual([g.game.phase, g.figure(1).at, g.view().board], ["shift", "v5", { id: "volcano", rumbleLeft: 4 }]);
});

test("Schatz-Hafen: Turm-Stufen, Gleichstand, Überbieten und Perlen aus Besitz", (t) => {
  // Reine Rechnung: Stufen ab 10, 30 und 50
  const [tower] = freshTowers();
  assert.deepEqual([5, 10, 25, 30, 45, 50].map((coins) => investIn(tower, 1, coins).level), [0, 1, 1, 2, 2, 3]);
  const tie = investIn(investIn(tower, 1, 30), 2, 30);
  assert.deepEqual([tie.owner, tie.level], [1, 2]);
  assert.deepEqual([investIn(tie, 2, 5).owner, raidIn(tie, 15).owner, raidIn(tie, 15).level], [2, 2, 2]);
  assert.deepEqual(raidIn(investIn(tower, 1, 15), 15), { id: "A", stakes: [], owner: undefined, level: 0 });

  freeze(t);
  const g = table(t, { board: "harbor" });
  const stand = (seat: number) => {
    const { pearls, directPearls, towerPearls } = g.view().seats.find((s) => s.seat === seat)!;
    assert.equal(pearls, directPearls + towerPearls);
    return [directPearls, towerPearls];
  };
  const pay = (seat: number, coins: number, amount: number) => {
    g.from(seat, "q3", coins, 2);
    assert.deepEqual([g.view().asking, g.figure(seat).at], ["tower", "q4"]);
    g.act(seat, { type: "invest", amount });
  };
  g.figure(1).directPearls = 2;
  pay(1, 18, 20);
  assert.equal(g.game.phase, "ask", "mehr als vorhanden gilt nicht");
  for (const amount of [7, -5, 25]) g.act(1, { type: "invest", amount });
  assert.equal(g.figure(1).coins, 18);
  g.act(1, { type: "invest", amount: 15 });
  assert.deepEqual([g.figure(1).coins, stand(1)], [3, [2, 1]]);
  g.walk();
  assert.deepEqual([g.figure(1).at, g.figure(1).coins], ["q5", 6], "der Halt kostet keinen Schritt");

  pay(2, 20, 15);
  assert.deepEqual([stand(1), stand(2)], [[2, 1], [0, 0]], "Gleichstand ändert nichts");
  pay(2, 20, 15);
  assert.deepEqual([stand(1), stand(2)], [[2, 0], [0, 2]], "Überbieten nimmt Turm und Perlen sofort");
  const { effect } = g.view();
  assert(effect?.kind === "tower" && effect.taken && effect.from === 1 && effect.level === 2);
  pay(2, 20, 20);
  assert.deepEqual(stand(2), [0, 3]);

  // Unter 5 Münzen kein Halt. Wer landet und überspringt, bekommt 3.
  g.from(1, "q3", 4, 2);
  assert.equal(g.figure(1).at, "q5");
  g.from(1, "q3", 10, 1);
  g.act(1, { type: "invest", amount: 0 });
  assert.equal(g.figure(1).coins, 13);
});

// --- 2. Gegenstände, Shop, Klauen, Ereignisse, Duell ------------------------------------------------

test("Alle sechs Gegenstände wirken, je Zug höchstens einer", (t) => {
  freeze(t);
  const g = table(t);
  const use = (item: PartyItem, extra: object = {}, held: PartyItem[] = [item], more: Partial<Figure> = {}, at = "w0") => {
    g.put(1, at, 15, { items: held, ...more });
    g.turn(1);
    g.act(1, { type: "item", item, ...extra } as PartyAction);
  };
  g.dice.push(3, 5);
  use("double");
  assert.deepEqual([g.view().dice, g.view().roll, g.figure(1).items], [[4, 6], 10, []]);
  g.dice.push(2, 2);
  use("double", {}, ["double"], { cursed: true });
  assert.deepEqual(g.view().dice, [3, 3], "der Fluch gilt für beide Fässer");
  g.until("move", "ask");
  assert.equal(g.figure(1).cursed, false);

  use("wish", { value: 7 });
  assert.equal(g.game.phase, "turn");
  g.act(1, { type: "item", item: "wish", value: 6 });
  assert.equal(g.view().roll, 6);
  use("wish", { value: 4 }, ["wish"], { cursed: true });
  assert.equal(g.game.phase, "turn", "unter dem Fluch höchstens 3");

  g.put(2, "e4", 15);
  use("swap", { target: 2 }, ["swap", "shield"]);
  assert.deepEqual([g.figure(1).at, g.figure(2).at], ["e4", "w0"]);
  g.until("turn");
  g.act(1, { type: "item", item: "shield" });
  assert.deepEqual([g.game.phase, g.figure(1).items], ["turn", ["shield"]], "nur ein Gegenstand je Zug");

  // Schnecken-Fluch: drückt den nächsten Wurf, der Schild fängt ihn einmal ab
  use("curse", { target: 2 });
  assert.equal(g.figure(2).cursed, true);
  g.turn(2);
  g.act(2, { type: "roll" });
  assert.equal(g.view().roll, 3);
  g.put(2, "e4");
  g.turn(2);
  g.figure(2).items = ["shield"];
  g.act(2, { type: "item", item: "shield" });
  assert.equal(g.figure(2).shield, true);
  use("curse", { target: 2 });
  assert.deepEqual([g.figure(2).cursed, g.figure(2).shield], [false, false]);
  assert.deepEqual(g.view().effect, { kind: "curse", seat: 1, target: 2, blocked: true });

  // Strudel: auf der Insel vor die Muschel, am Vulkan vor den Gipfel, am Hafen vor den gewählten Turm
  use("whirl");
  assert.equal(g.figure(1).at, "e12");
  for (const [board, tower, node] of [["volcano", undefined, "v16"], ["harbor", "A", "q17"], ["harbor", "D", "q3"]] as const) {
    const other = table(t, { board });
    other.figure(1).items = ["whirl"];
    if (tower) {
      other.act(1, { type: "item", item: "whirl" });
      assert.equal(other.game.phase, "turn", "ohne Turm keine Wirkung");
    }
    other.act(1, { type: "item", item: "whirl", tower });
    assert.deepEqual([other.figure(1).at, other.figure(1).steps], [node, 0]);
    other.until("turn");
    assert.equal(other.view().active, 1, "danach folgt der normale Wurf");
  }
});

test("Shop: öffnet beim Vorbeilaufen, ein Kauf je Halt, volle Tasche ohne Halt", (t) => {
  freeze(t);
  const g = table(t);
  g.from(1, "w4", 10, 2);
  assert.deepEqual([g.view().asking, g.figure(1).at], ["shop", "w5"]);
  g.act(1, { type: "shop", item: "whirl" }); // 18 Münzen
  assert.equal(g.figure(1).items.length, 0);
  g.act(1, { type: "shop", item: "shield" });
  g.walk();
  assert.deepEqual([g.figure(1).at, g.figure(1).coins, g.figure(1).items], ["w6", 10 - 6 + 3, ["shield"]]);
  g.from(1, "w4", 4, 2);
  assert.equal(g.figure(1).at, "w6", "ohne Geld kein Halt");
  g.put(1, "w4", 50, { items: ["wish", "wish", "wish"] });
  g.turn(1);
  g.roll(1);
  assert.deepEqual(g.view().effect, { kind: "shut", seat: 1, why: "full" });
});

test("Klau-Stand: Münzen, Perle, Sabotage und Schild ohne Gebühr", (t) => {
  freeze(t);
  const g = table(t);
  const stall = (coins: number, victim: Partial<Figure>) => {
    g.put(2, "e4", 15, victim);
    g.figure(1).directPearls = 0;
    g.from(1, "w11", coins, 1);
    assert.equal(g.view().asking, "steal");
  };
  stall(10, { coins: 4 });
  g.act(1, { type: "steal", loot: "coins", target: 1 });
  assert.equal(g.game.phase, "ask");
  g.act(1, { type: "steal", loot: "coins", target: 2 });
  assert.deepEqual([g.figure(1).coins, g.figure(2).coins], [14, 0], "höchstens, was da ist");
  stall(39, { directPearls: 1 });
  g.act(1, { type: "steal", loot: "pearl", target: 2 });
  assert.equal(g.game.phase, "ask", "Gebühr nicht bezahlbar");
  stall(45, { directPearls: 1 });
  g.act(1, { type: "steal", loot: "pearl", target: 2 });
  assert.deepEqual([g.figure(1).coins, g.figure(1).directPearls, g.figure(2).directPearls], [5, 1, 0]);
  stall(45, { directPearls: 1, shield: true });
  g.act(1, { type: "steal", loot: "pearl", target: 2 });
  assert.deepEqual([g.figure(1).coins, g.figure(2).directPearls, g.figure(2).shield], [45, 1, false]);
  g.put(2, "e4", 0, { directPearls: 0 });
  g.from(1, "w11", 10, 1);
  assert.equal(g.figure(1).coins, 13, "nichts zu holen zählt wie Blau");

  const h = table(t, { board: "harbor" });
  const pearls = () => h.view().seats.map((s) => s.pearls);
  const raid = (shield: boolean) => {
    h.put(2, "q0", 15, { shield });
    h.from(1, "q23", 30, 1);
    h.act(1, { type: "raid", tower: "D" });
  };
  h.from(2, "q3", 20, 1);
  h.act(2, { type: "invest", amount: 20 });
  assert.deepEqual(pearls(), [0, 1]);
  raid(true);
  assert.deepEqual([h.figure(1).coins, h.figure(2).shield, pearls()], [30, false, [0, 1]]);
  raid(false);
  assert.deepEqual([h.figure(1).coins, pearls()], [5, [0, 0]]);
});

test("Ereignisse: Münzregen, Platztausch, Fundstück, Hafen-Steuer, -Bonus und Zuschuss", (t) => {
  freeze(t);
  const g = table(t);
  // Nach dem Wurf: 0 = allgemeines Ereignis, dann Regen, Tausch oder Fundstück
  g.put(2, "e4", 10);
  g.from(1, "w2", 10, 1, 0, 0);
  assert.deepEqual([g.figure(1).coins, g.figure(2).coins], [16, 13]);
  g.from(1, "w2", 10, 1, 0, 1);
  assert.deepEqual([g.figure(1).at, g.figure(2).at, g.figure(1).coins], ["e4", "w3", 10]);
  g.put(2, "e4");
  g.from(1, "w2", 10, 1, 0, 2, 5);
  assert.deepEqual(g.figure(1).items, ["shield"]);

  const h = table(t, { board: "harbor" });
  h.from(1, "q9", 10, 1, 1, 1); // Bonus, aber noch gehört niemandem ein Turm
  assert.equal(h.view().asking, "grant");
  h.act(1, { type: "grant", tower: "B" });
  assert.deepEqual([h.figure(1).coins, (h.view().board as HarborState).towers[1].stakes], [10, [{ seat: 1, coins: 5 }]]);
  h.from(1, "q12", 5, 1);
  h.act(1, { type: "invest", amount: 5 });
  h.from(2, "q9", 10, 1, 1, 1);
  assert.deepEqual([h.figure(1).coins, h.figure(2).coins], [3, 10]);
  h.put(1, "q0", 2);
  h.from(2, "q9", 10, 1, 1, 2);
  assert.deepEqual([h.figure(1).coins, h.figure(2).coins], [0, 10], "die Steuer nimmt höchstens, was da ist");
});

test("Duell: Einsatz, Sieg, Gleichstand, Bank und keine Frist", (t) => {
  freeze(t);
  const g = table(t, { count: 3 });
  const challenge = (mine: number, theirs: number, stake: number) => {
    g.put(2, "e4", theirs);
    g.from(1, "e11", mine, 1);
    assert.equal(g.view().asking, "path");
    g.act(1, { type: "path", to: "e12" });
    g.walk();
    assert.equal(g.view().asking, "versus");
    g.act(1, { type: "versus", target: 2, stake });
  };
  challenge(20, 7, 10);
  assert.equal(g.game.phase, "ask", "mehr als beide haben geht nicht");
  g.act(1, { type: "versus", target: 2, stake: 5 });
  // Beide Eingaben tragen denselben `step`, vorher steht in keiner Ansicht eine Zahl.
  const { step } = g.game;
  g.act(3, { type: "draw" });
  g.act(2, { type: "draw" }, step);
  g.act(2, { type: "draw" }, step);
  for (const seat of [0, 1, 2, 3]) assert.deepEqual(g.view(seat).duel, { seats: [1, 2], stake: 5, bank: false, ready: [2] });
  assert.deepEqual([1, 2, 3].map((seat) => g.view(seat).me?.ask?.kind), ["draw", undefined, undefined]);
  g.dice.push(8, 2);
  g.act(1, { type: "draw" }, step);
  assert.deepEqual([g.view().duel?.rolls, g.view().duel?.winner], [[9, 3], 1]);
  assert.deepEqual([g.figure(1).coins, g.figure(2).coins, g.figure(1).wins], [25, 2, 1]);

  challenge(20, 20, 10);
  g.pass(60_000); // ohne Frist, erst beide Eingaben lösen auf
  assert.equal(g.game.phase, "duel");
  g.act(1, { type: "draw" });
  g.act(2, { type: "draw" }); // beide werfen 10
  assert.deepEqual([g.game.phase, g.view().duel?.winner, g.figure(1).coins, g.figure(2).coins], ["clash", undefined, 20, 20]);
  challenge(20, 0, 3);
  g.dice.push(8, 2);
  g.act(1, { type: "draw" });
  g.act(2, { type: "draw" });
  assert.deepEqual([g.view().duel?.bank, g.figure(1).coins, g.figure(2).coins], [true, 23, 0]);
});

// --- 3. Endspurt und Abschluss ---------------------------------------------------------------------

test("Endspurt verdoppelt Blau und Rot, Münzen aus dem Minispiel und drei Bonus-Perlen mit Gleichstand", (t) => {
  freeze(t);
  const g = table(t, { rounds: 5, count: 3 });
  const land = () => {
    const result = [];
    for (const [at, coins] of [["w0", 10], ["w1", 10], ["w1", 4]] as const) {
      g.from(1, at, coins, 1);
      result.push(g.figure(1).coins - coins);
    }
    return result;
  };
  assert.deepEqual([g.view().rush, land()], [false, [3, -3, -3]]);
  g.inside.round = 3;
  assert.deepEqual([g.view().rush, land()], [true, [6, -6, -4]]);
  g.from(1, "s1", 10, 1);
  assert.equal(g.figure(1).coins, 15, "die Muschelbank bleibt bei 5");

  assert.deepEqual(rankBonus([{ seat: 1, score: 7 }, { seat: 2, score: 7 }, { seat: 3, score: 4 }, { seat: 4, score: 0 }]).map((r) => [r.place, r.coins]), [[1, 10], [1, 10], [3, 2], [4, 0]]);
  assert.equal(rankBonus([{ seat: 1, score: 0 }, { seat: 2, score: 0 }]).some((r) => r.coins), false);

  // Letzte Runde: im Minispiel 6, 5 und 5 Punkte, danach je Statistik eine Perle an alle Führenden, bei 0 an niemanden.
  g.inside.round = 5;
  [[9, 0, 2], [9, 0, 0], [4, 0, 1]].forEach(([steps, used, wins], i) => Object.assign(g.put(i + 1, "w0", 20), { steps, used, wins, directPearls: 0 }));
  g.scores.push(6, 5, 5);
  g.endRound();
  assert.deepEqual(g.view().seats.map((s) => s.coins), [30, 25, 25]);
  g.until("finished");
  assert.deepEqual(g.view().awards, [
    { kind: "steps", value: 9, seats: [1, 2] },
    { kind: "items", value: 0, seats: [] },
    { kind: "wins", value: 3, seats: [1] },
  ]);
  assert.deepEqual(ranking(g.view().seats).map((r) => [r.who.seat, r.place, r.who.pearls]), [[1, 1, 2], [2, 2, 1], [3, 3, 0]]);
  const same = { pearls: 1, coins: 5, wins: 0 };
  assert.deepEqual(ranking([same, same, { ...same, coins: 4 }]).map((r) => r.place), [1, 1, 3]);
});

// --- 4. Ansichten, Bots und Ausfälle -----------------------------------------------------------------

test("Zuschauer und Unbeteiligte sehen keine Auswahl und bewirken nichts", (t) => {
  freeze(t);
  const g = table(t, { count: 5 });
  assert.deepEqual([0, 1, 5].map((seat) => g.view(seat).role), ["tv", "pad", "watch"]);
  assert.deepEqual([g.view().me, g.view(5).me, g.view(2).me], [undefined, undefined, { ask: undefined }]);
  const publicPart = ({ role: _, me: __, ...rest }: PartyView) => rest;
  assert.deepEqual(publicPart(g.view(5)), publicPart(g.view(0)));

  const before = [JSON.stringify(g.view()), g.notes()];
  const tries: unknown[] = [{ type: "roll" }, { type: "item", item: "double" }, { type: "begin" }, { type: "setup", rounds: 5 }, { type: "draw" }, { type: "bonus" }, null, 7];
  for (const seat of [0, 2, 5, 9]) for (const action of tries) g.act(seat, action as PartyAction);
  g.act(1, { type: "roll" }, g.game.step - 1);
  assert.deepEqual([JSON.stringify(g.view()), g.notes()], before);
});

// Jede Art von Frage, mit der ein Platz den Ablauf aufhalten könnte
const questions: { name: string; board: BoardId; at: PartyNode; coins: number; roll?: [number, ...number[]]; items?: PartyItem[] }[] = [
  { name: "roll", board: "island", at: "w0", coins: 15 },
  { name: "roll mit Doppelfass", board: "island", at: "w0", coins: 15, items: ["double"] },
  { name: "roll mit Strudel", board: "harbor", at: "q5", coins: 20, items: ["whirl"] },
  { name: "roll mit Fluch", board: "volcano", at: "v1", coins: 10, items: ["curse"] },
  { name: "path", board: "island", at: "w10", coins: 30, roll: [3] },
  { name: "path", board: "volcano", at: "v7", coins: 10, roll: [3] },
  { name: "path", board: "harbor", at: "q1", coins: 20, roll: [3] },
  { name: "pearl", board: "island", at: "e12", coins: 25, roll: [2] },
  { name: "tower", board: "harbor", at: "q3", coins: 25, roll: [2] },
  { name: "shop", board: "island", at: "w4", coins: 40, roll: [2] },
  { name: "steal", board: "volcano", at: "v1", coins: 50, roll: [1] },
  { name: "steal", board: "harbor", at: "q23", coins: 30, roll: [1] },
  { name: "versus", board: "volcano", at: "v8", coins: 20, roll: [1] },
  { name: "toll", board: "island", at: "w2", coins: 10, roll: [1, 1, 2] },
  { name: "grant", board: "harbor", at: "q9", coins: 10, roll: [1, 1, 0] },
];

test("Bots und Autopilot treffen aus view(seat) dieselbe gültige Entscheidung", (t) => {
  freeze(t);
  for (const { name, board, at, coins, roll, items } of questions) {
    const [asked, away] = [1, 2].map(() => {
      const g = table(t, { board });
      g.put(2, boards[board].start, 30, { directPearls: 1 });
      g.put(1, at, coins, { items: [...(items ?? [])] });
      g.turn(1);
      if (roll) g.roll(...roll);
      assert.equal(g.view(1).me?.ask?.kind, name.split(" ")[0], `${board} ${name}`);
      return g;
    });
    const result = (g: typeof asked) => {
      const { phase, effect, walk, dice, board, asking, seats } = g.view();
      return { phase, effect, walk, dice, board, asking, seats: seats.map(({ online: _, auto: __, ...s }) => s) };
    };
    // Der Bot bekommt nur eine Kopie der eigenen Ansicht, wer nicht gefragt ist, schweigt.
    const context = (seat: number) => ({ game: structuredClone(asked.view(seat)), seat }) as unknown as Parameters<typeof bot.act>[0];
    assert.deepEqual([0, 2].map((seat) => bot.cue(context(seat))), [undefined, undefined]);
    assert(bot.cue(context(1)));
    const [event, id, step, action] = bot.act(context(1)) as ["party", string, number, PartyAction];
    assert.deepEqual([event, id, step], ["party", asked.game.id, asked.game.step]);
    asked.act(1, action);
    assert(asked.game.step > step, `${board} ${name}: ${JSON.stringify(action)} wurde abgelehnt`);

    const wanted = result(asked); // beide Tische teilen sich die Uhr
    away.on.delete(1);
    away.pass(graceMs - 50);
    assert.deepEqual([away.game.step, away.view().seats[0].auto], [step, undefined], name + " in der Schonfrist");
    away.pass(50);
    assert.equal(away.view().seats[0].auto, true);
    assert.deepEqual(result(away), wanted, `${board} ${name}`);
  }
});

test("Keine Frist für verbundene Menschen: Wurf und Auswahl warten beliebig lange", (t) => {
  freeze(t);
  const g = table(t, { board: "harbor" });
  g.pass(120_000);
  assert.deepEqual([g.game.phase, g.figure(1).items], ["turn", ["double"]]);
  g.from(1, "q3", 20, 1);
  assert.equal(g.view().asking, "tower");
  g.pass(120_000);
  assert.deepEqual([g.game.phase, g.view().asking], ["ask", "tower"]);
});

test("Getrenntes Handy: Schonfrist, Autopilot, Rückkehr in die offene Frage und Duell", (t) => {
  freeze(t);
  const g = table(t);
  g.on.delete(1);
  g.pass(graceMs);
  assert.equal(g.view().dice?.length, 2, "wie der Bot mit Doppelfass");
  // Im nächsten eigenen Zug wartet er nur noch kurz.
  g.put(1, "e12", 25);
  g.turn(1);
  g.dice.push(1);
  g.pass(autoMs - 50);
  assert.equal(g.game.phase, "turn");
  g.pass(50);
  g.walk();
  assert.equal(g.view().asking, "pearl");
  // Zurück: dieselbe Frage, der Autopilot ruht sofort.
  g.pass(500);
  g.on.add(1);
  const { step } = g.game;
  assert.deepEqual([g.view(1).me?.ask, g.view().seats[0].auto], [{ kind: "pearl" }, undefined]);
  g.pass(3_000);
  assert.equal(g.game.step, step);
  g.act(1, { type: "pearl", buy: false });
  assert.equal(g.figure(1).directPearls, 0);
  // Eine kurze Trennung zählt danach wieder von vorn.
  g.put(1, "w0");
  g.turn(1);
  g.on.delete(1);
  g.pass(graceMs - 50);
  assert.equal(g.game.phase, "turn");
  g.on.add(1);

  // Im Duell stößt er für beide Seiten an.
  g.put(2, "w0", 20);
  g.from(1, "e11", 20, 1);
  g.act(1, { type: "path", to: "e12" });
  g.walk();
  g.act(1, { type: "versus", target: 2, stake: 5 });
  g.on.delete(2);
  g.pass(graceMs);
  assert.deepEqual([g.game.phase, g.view().duel?.ready], ["duel", [2]]);
  g.act(1, { type: "draw" });
  assert.equal(g.game.phase, "clash");
});

test("Getrennter Fernseher: Uhr und Schonfrist stehen, danach geht es ohne nachgespielte Klänge weiter", (t) => {
  freeze(t);
  const g = table(t);
  g.pass(5_000);
  g.on.delete(1);
  g.pass(1_000);
  const live = g.view();
  g.on.delete(0);
  const { elapsed, step } = g.view();
  const notes = g.notes();
  g.pass(60_000);
  g.act(1, { type: "roll" });
  assert.deepEqual([g.view().paused, g.view().elapsed, g.game.step, g.notes()], [true, elapsed, step, notes]);
  assert.equal(bot.act({ game: g.view(1), seat: 1 } as unknown as Parameters<typeof bot.act>[0]), undefined);
  g.on.add(0);
  const back = g.view();
  assert.equal(back.paused, undefined);
  assert.deepEqual([partyCues(live, back), partyCues({ ...back, paused: true }, back)], [[], []]);
  g.pass(graceMs - 1_050);
  assert.equal(g.game.phase, "turn");
  g.pass(50);
  assert.equal(g.game.phase, "roll");
  // Auch mitten im Weg und im Rundenbonus
  g.on.delete(2); // sonst wartet das Brett beliebig lange auf diesen Platz
  for (const phase of ["move", "bonus"] as const) {
    g.until(phase);
    g.on.delete(0);
    const held = g.game.step;
    g.pass(30_000);
    assert.equal(g.game.step, held, phase);
    g.on.add(0);
  }
  g.until("round");
});

test("Ohne ein einziges Handy endet jede Partie, danach und nach dispose() läuft kein Takt mehr", (t) => {
  freeze(t);
  for (const board of ["island", "volcano", "harbor"] as const) {
    const g = table(t, { board, rounds: 5, count: 4, mini: true });
    for (const { seat } of g.people) g.on.delete(seat);
    for (let s = 0; s < 1_200 && g.game.phase !== "finished"; s++) g.pass(1_000);
    assert.equal(g.game.phase, "finished", board);
    const notes = g.notes();
    g.pass(5_000);
    assert.equal(g.notes(), notes);
  }
  for (const phase of ["turn", "bonus"] as const) {
    const g = table(t, { mini: true });
    if (phase === "bonus") {
      g.inside.endRound();
      g.act(0, { type: "start" });
      g.pass(1_000); // mitten im Minispiel
      assert(g.view().bonus?.game.view);
    }
    assert.equal(g.game.phase, phase);
    g.game.dispose();
    const before = [g.notes(), g.view().elapsed];
    g.pass(30_000);
    assert.deepEqual([g.notes(), g.view().elapsed], before);
  }
});

// --- 5. Minispiele am Rundenende -----------------------------------------------------------------

// Was alle acht Ansichten gemeinsam haben, `role`, `me` und `playing` nur manche.
type Inner = { id: string; step: number; phase: string; paused?: string; role?: string; me?: unknown; playing?: boolean; seats: { seat: number; points: number }[] };
const inner = (view: PartyView) => view.bonus!.game.view as unknown as Inner;

test("Minispiel: erst alle bereit, Eingaben nur von Mitspielern, danach Münzen, Sieg und die nächste Runde", (t) => {
  freeze(t);
  const g = table(t, { count: 5 });
  g.scores.push(7, 7, 4, 0);
  g.inside.endRound();
  assert.deepEqual([g.game.phase, g.view().bonus], ["ready", { game: { kind: "flags" }, ranks: undefined }]);
  for (const seat of [5, 1, 2, 3]) g.act(seat, { type: "ready" });
  g.pass(60_000);
  assert.deepEqual([g.game.phase, g.view().ready], ["ready", [1, 2, 3]]);
  g.act(4, { type: "ready" });
  assert.equal(g.game.phase, "bonus");
  const input = { id: "x", step: 1, action: { type: "press" } };
  g.act(0, { type: "bonus", input });
  g.act(5, { type: "bonus", input });
  g.act(2, { type: "bonus", input }, g.game.step - 1);
  g.act(2, { type: "bonus", input });
  assert.deepEqual(g.inputs, [[2, input]]);

  const coins = () => [1, 2, 3, 4].map((seat) => g.figure(seat).coins);
  const before = coins();
  g.until("payout");
  assert.deepEqual(coins().map((c, i) => c - before[i]), [10, 10, 2, 0]);
  assert.deepEqual(g.view().bonus!.ranks!.map((r) => [r.seat, r.place]), [[1, 1], [2, 1], [3, 3], [4, 4]]);
  assert.deepEqual([1, 2, 3, 4].map((seat) => g.figure(seat).wins), [1, 1, 0, 0]);
  g.pass(payoutMs);
  assert.deepEqual([g.game.phase, g.view().round, g.view().bonus], ["round", 2, undefined]);
});

test("Zugfolge: ab der zweiten Runde nach der Platzierung im Minispiel, bei Gleichstand wie zuvor", (t) => {
  freeze(t);
  const g = table(t, { count: 4 });
  assert.deepEqual(g.view().order, [1, 2, 3, 4]); // die erste Runde ist ausgelost
  const play = (...scores: number[]) => {
    g.scores.splice(0, Infinity, ...scores);
    g.inside.endRound();
    g.act(0, { type: "start" });
    g.until("payout");
    return g.view().order;
  };
  assert.deepEqual(play(0, 4, 7, 7), [3, 4, 2, 1]);
  g.pass(payoutMs);
  g.until("turn");
  assert.equal(g.view().active, 3);
  // Gleichstand oben und unten: Wer bisher früher dran war, bleibt es.
  assert.deepEqual(play(5, 5, 9, 9), [3, 4, 2, 1]);
  g.pass(payoutMs);
  // Ein abgebrochenes Minispiel ohne Punkte ändert nichts.
  assert.deepEqual(play(), [3, 4, 2, 1]);
});

test("Beutel: alle acht Minispiele, bevor eines wiederkommt, und nie zweimal hintereinander", () => {
  for (let seed = 0; seed < 40; seed++) {
    const next = createRoundBonus();
    const rng = seeded(seed);
    const kinds = Array.from({ length: 24 }, (_, i) => {
      const bonus = next({ players: [], round: i + 1, rng, online: () => true, notify() {}, push() {} });
      const { kind } = bonus.view(0);
      bonus.dispose();
      return kind;
    });
    for (const start of [0, 8, 16]) assert.deepEqual(kinds.slice(start, start + 8).sort(), [...miniKinds].sort(), "Seed " + seed);
    assert(kinds.every((kind, i) => kind !== kinds[i - 1]), "Seed " + seed);
  }
});

test("Alle acht Minispiele: ganze Runde am Brett, je Platz die eigene Ansicht, Eingaben nur mit richtiger ID", (t) => {
  freeze(t);
  const g = table(t, { count: 5, mini: true });
  const seen: MiniKind[] = [];
  for (let n = 0; n < miniKinds.length; n++) {
    g.on.delete(2); // auch wer beim Start getrennt ist, spielt mit
    g.inside.endRound();
    assert.equal(g.view().bonus!.game.view, undefined, "erst die Regel");
    g.act(0, { type: "start" });
    g.on.add(2);
    const { kind } = g.view().bonus!.game;
    seen.push(kind);
    assert.deepEqual(inner(g.view()).seats.map((s) => s.seat), [1, 2, 3, 4], kind);
    // Platz 5 schaut zu und hat in keinem Spiel etwas Eigenes.
    assert.deepEqual([inner(g.view(5)).me, inner(g.view(5)).playing ?? false], [undefined, false], kind);
    if (inner(g.view()).role) assert.deepEqual([0, 1, 5].map((seat) => inner(g.view(seat)).role), ["tv", "pad", "pad"], kind);

    // Wer dran ist, entscheidet der Bot aus seiner eigenen Ansicht, so wie ein Handy.
    const memories = [1, 2, 3, 4].map(() => bot.memory());
    const context = (seat: number) =>
      ({ game: structuredClone(g.view(seat)), screen: g.view(0), seat, memory: memories[seat - 1], rng: seeded(seat), pace: "normal" }) as Parameters<
        typeof bot.act
      >[0];
    let seat = 0;
    let sent: unknown;
    for (let ms = 0; !sent; ms += 50) {
      assert(ms < 60_000, kind + ": niemand ist dran");
      g.pass(50);
      let delay: unknown;
      seat = [1, 2, 3, 4].find((s) => (delay = bot.cue(context(s))?.delay) !== undefined) ?? 0;
      if (!seat) continue;
      if (typeof delay === "number") g.pass(delay);
      sent = bot.act(context(seat));
    }
    const [, , , action] = sent as ["party", string, number, { type: "bonus"; input: MiniInput }];
    const { input } = action;
    assert.equal(input.id, inner(g.view()).id, kind);
    assert.equal(g.game.clockOf(input.id) !== undefined, kind === "stopwatch", kind);
    // Der Stick von Bumper Balls wirkt erst mit den nächsten Takten, und zu sehen ist er nur am Fernseher.
    const own = () => JSON.stringify(kind === "ice" ? (g.view().bonus!.game.view as IceTvView).bodies.find((b) => b.seat === seat) : g.view(seat));
    const settle = () => kind === "ice" && g.pass(500);
    const before = own();
    g.act(seat, { type: "bonus", input: { ...input, id: "falsch" } });
    g.act(5, { type: "bonus", input });
    settle();
    assert.equal(own(), before, kind + ": fremde ID oder Zuschauer");
    g.act(seat, action);
    settle();
    assert.notEqual(own(), before, kind + ": Eingabe kam nicht an");

    // Ohne weitere Eingaben kommt jedes Spiel selbst zum Ende.
    const coins = [1, 2, 3, 4].map((s) => g.figure(s).coins);
    let ended = 0;
    for (; g.game.phase === "bonus"; g.pass(50)) if (inner(g.view()).phase === "finished") ended += 50;
    assert.equal(inner(g.view()).phase, "finished", kind);
    // Bumper Balls und Kartoffel zeigen erst noch ihr Schlussbild.
    assert.equal(ended >= 6_000, kind === "ice" || kind === "potato", `${kind}: ${ended}`);
    const { ranks } = g.view().bonus!;
    // Im K.o. der Kartoffel hat jeder seinen eigenen Platz.
    if (kind === "potato") assert.deepEqual(ranks!.map((r) => [r.place, r.coins]), [[1, 10], [2, 5], [3, 2], [4, 0]]);
    if (kind === "ice") assert(ranks!.every((r) => r.score > 0));
    assert.deepEqual(ranks!.map((r) => r.seat).sort(), [1, 2, 3, 4], kind);
    assert.deepEqual(ranks!.map((r) => g.figure(r.seat).coins - coins[r.seat - 1]), ranks!.map((r) => r.coins), kind);
    g.until("turn");
  }
  assert.deepEqual(seen.sort(), [...miniKinds].sort());
});

test("Minispiel ohne Fernseher steht, ohne Handys geht es ohne Münzen zurück aufs Brett", (t) => {
  freeze(t);
  const g = table(t, { mini: true });
  g.inside.endRound();
  g.act(0, { type: "start" });
  g.pass(500);
  g.on.delete(0);
  g.pass(50);
  const stand = () => [inner(g.view()).phase, inner(g.view()).step, inner(g.view()).paused];
  const held = stand();
  assert.equal(held[2], "tv");
  g.pass(300_000);
  assert.deepEqual([g.game.phase, stand()], ["bonus", held]);
  g.on.add(0);

  const coins = g.view().seats.map((s) => s.coins);
  g.on.delete(1);
  g.on.delete(2);
  g.until("payout");
  assert.equal(g.view().bonus!.ranks!.some((r) => r.coins), false);
  assert.deepEqual(g.view().seats.map((s) => s.coins), coins);
  g.until("turn");
});

test("Lobby: Zuschauer, Wiederverbinden, getrennter Fernseher und Spiel beenden", { timeout: 25_000 }, async (t) => {
  const server = createServer();
  const running = attachLobby(server, "https://party.example");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const url = "http://127.0.0.1:" + address.port;
  const clients: Socket[] = [];
  t.after(async () => {
    for (const socket of clients) socket.disconnect();
    await running.close();
  });
  async function enter(action: Action) {
    const socket: Socket<ServerEvents, ClientEvents> = io(url, { forceNew: true, reconnection: false });
    clients.push(socket);
    const seen: { view?: View } = {};
    socket.on("view", (view) => (seen.view = view));
    const reply = await socket.timeout(3000).emitWithAck("enter", action);
    if ("error" in reply) throw Error(reply.error);
    return { socket, token: reply.token, code: reply.view.code, party: () => (seen.view ?? reply.view).party as PartyView };
  }
  const until = (check: () => void) => t.waitFor(check, { timeout: 6000 });

  let tv = await enter({ type: "create" });
  const pads = [await enter({ type: "join", code: tv.code, name: "Ada" }), await enter({ type: "join", code: tv.code, name: "Ben" })];
  tv.socket.emit("start", null, "party");
  await until(() => assert.equal(tv.party()?.phase, "setup"));
  const { id } = tv.party();
  tv.socket.emit("party", id, tv.party().step, { type: "begin" });
  await until(() => assert.equal(tv.party().phase, "loading"));
  tv.socket.emit("party", id, tv.party().step, { type: "sceneReady" });
  await until(() => assert.equal(tv.party().phase, "turn"));
  const late = await enter({ type: "join", code: tv.code, name: "Cem" });
  assert.equal(late.party().role, "watch");

  // Neu geladenes Handy: gleicher Platz, gleiche Frage. Die späte Trennung der alten Verbindung meldet es nicht ab.
  const seat = tv.party().active!;
  const old = pads[seat - 1];
  await until(() => assert(old.party().me?.ask));
  const back = await enter({ type: "resume", token: old.token });
  assert.deepEqual(back.party().me, old.party().me);
  old.socket.disconnect();
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(tv.party().seats.find((s) => s.seat === seat)!.online, true);

  // Ohne Fernseher Pause, nach der Rückkehr dieselbe Partie an derselben Stelle.
  const { step } = tv.party();
  tv.socket.disconnect();
  await until(() => assert.equal(back.party().paused, true));
  tv = await enter({ type: "resume", token: tv.token });
  assert.deepEqual([tv.party().id, tv.party().step, tv.party().paused], [id, step, undefined]);

  back.socket.emit("party", id, step, { type: "roll" });
  await until(() => assert(tv.party().step > step));
  back.socket.emit("leave", id); // Handys dürfen das nicht
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(tv.party().id, id);
  tv.socket.emit("leave", id);
  await until(() => assert.equal(tv.party(), undefined));
});
