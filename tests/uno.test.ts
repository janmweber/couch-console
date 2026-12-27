// UNO (Spec docs/uno-spec.md, Abschnitt 7): Editionen, Regeln, Bots, Ausfälle und Geheimhaltung.
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { io, type Socket } from "socket.io-client";
import {
  awayMs,
  colorIds,
  dealMs,
  graceMs,
  pilotMs,
  turnMs,
  type AssetManifest,
  type ColorId,
  type Mode,
  type UnoAction,
  type UnoView,
} from "../src/shared/uno.ts";
import { unoCues } from "../src/client/uno/cues.ts";
import type { Action, ClientEvents, ServerEvents, View } from "../src/shared/protocol.ts";
import { uno as bot } from "../src/server/bots/games/uno.ts";
import { attachLobby } from "../src/server/lobby.ts";
import { seeded, type Rng } from "../src/server/tavern/rng.ts";
import { listAssets } from "../src/server/uno/assets.ts";
import { loadEditions, type Edition } from "../src/server/uno/editions.ts";
import { Uno, type Person } from "../src/server/uno/uno.ts";

const classic = loadEditions().find((e) => e.id === "classic")!;
const noAssets: AssetManifest = { cards: {}, table: {}, models: {}, tokens: {}, audio: {} };

// ---------- Werkzeug ----------

// Eigene Editionen in einem Wegwerfordner, `classic.json` liegt immer dabei.
function folder(t: TestContext) {
  const path = mkdtempSync(join(tmpdir(), "uno-"));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  const put = (name: string, data: unknown) => {
    mkdirSync(dirname(join(path, name)), { recursive: true });
    writeFileSync(join(path, name), typeof data === "string" ? data : JSON.stringify(data));
  };
  const load = () => {
    const warnings: string[] = [];
    copyFileSync(new URL("../src/server/uno/editions/classic.json", import.meta.url), join(path, "classic.json"));
    const editions = loadEditions(pathToFileURL(path + "/"), (text) => warnings.push(text));
    return { warnings, ids: editions.map((e) => e.id), get: (id: string) => editions.find((e) => e.id === id)! };
  };
  return { path, put, load };
}

// Karten heißen in den Tests „farbe:karte“, wild-Karten nur „karte“.
const keyOf = ({ card, color }: { card: string; color?: ColorId }) => (color ? `${color}:${card}` : card);

// Der Stapel in der Reihenfolge, in der der Server ihn aufbaut, bevor er mischt.
function deckOf({ cards }: Edition): string[] {
  const all: string[] = [];
  for (const { id, color, count } of Object.values(cards))
    for (const c of color === "each" ? colorIds : [color])
      for (let i = 0; i < count; i++) all.push(c === "wild" ? id : `${c}:${id}`);
  return all;
}

function without(list: string[], taken: string[]) {
  const rest = [...list];
  for (const key of taken) {
    const at = rest.indexOf(key);
    assert(at >= 0, "Karte gibt es nicht (oft genug): " + key);
    rest.splice(at, 1);
  }
  return rest;
}

// Die Zufallswerte, mit denen shuffle() aus `from` genau `to` macht.
function swaps(from: string[], to: string[]) {
  const now = [...from];
  const out: number[] = [];
  for (let i = now.length - 1; i > 0; i--) {
    const j = now.lastIndexOf(to[i], i);
    out.push(j);
    [now[i], now[j]] = [now[j], now[i]];
  }
  return out;
}

type Lay = {
  hands: string[][]; // je Platz, alle gleich lang
  top?: string; // Startkarte, farbig und ohne Effekt
  draws?: string[]; // die nächsten Karten des Nachziehstapels
  first?: number; // wer beginnt
};

// Zufall, der genau diese Lage austeilt.
function stacked(edition: Edition, { hands, top = "red:1", draws = [], first = 1 }: Lay): Rng {
  const all = deckOf(edition);
  const opened = [top, ...without(all, [top])];
  const order = [...hands[0].flatMap((_, i) => hands.map((hand) => hand[i])), ...draws];
  const pile = [...without(opened.slice(1), order), ...order.reverse()]; // gezogen wird vom Ende
  const values = [...swaps(all, opened), ...swaps(opened.slice(1), pile), first - 1];
  let at = 0;
  return { int: () => values[at++] ?? 0 };
}

const people = (count: number, bots: number[] = []): Person[] =>
  Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: "P" + (i + 1), character: i, bot: bots.includes(i + 1) }));

const wait = (t: TestContext, ms: number) => {
  for (let i = 0; i < ms; i += 100) t.mock.timers.tick(100);
};
const freeze = (t: TestContext) => t.mock.timers.enable({ apis: ["setInterval"] });

type Options = Lay & { mode?: Mode; base?: Edition; bots?: number[]; assets?: AssetManifest };

// Eine laufende Partie mit vorgegebener Lage, direkt nach dem Austeilen. Braucht vorher `freeze(t)`.
function table(t: TestContext, { mode = "classic", base = classic, bots, assets = noAssets, ...lay }: Options) {
  const startingHand = lay.hands[0].length;
  const edition: Edition = {
    ...base,
    rules: { classic: { ...base.rules.classic, startingHand }, chaos: { ...base.rules.chaos, startingHand } },
  };
  const offline = new Set<number>();
  const pushed: number[] = [];
  const game = new Uno(
    () => people(lay.hands.length, bots),
    () => {},
    (seat) => !offline.has(seat),
    (seat) => pushed.push(seat),
    { edition: edition.id, mode },
    { rng: stacked(edition, lay), editions: [edition], assets: () => assets },
  );
  t.after(() => game.dispose());
  game.act(0, 0, { type: "begin" });
  wait(t, dealMs);

  const view = (seat = 0) => game.view(seat);
  const hand = (seat: number) => view(seat).me!.hand.map(keyOf);
  const count = (seat: number) => view().seats.find((s) => s.seat === seat)!.handCount;
  const act = (seat: number, action: UnoAction) => game.act(seat, game.step, action);
  const play = (seat: number, key: string, on = view().top!.n) => {
    const card = view(seat).me!.hand.find((c) => keyOf(c) === key)!;
    assert(card, `Platz ${seat} hat ${key} nicht`);
    act(seat, { type: "play", card: card.id, on });
  };
  // Lässt Ablege- und Ziehpausen ablaufen, bis wieder jemand gefragt ist oder die Partie endet.
  const settle = () => {
    for (let i = 0; i < 100 && view().phase === "settle"; i++) t.mock.timers.tick(100);
  };
  const events = (kind: UnoView["log"][number]["kind"]) => view().log.filter((e) => e.kind === kind);
  return { game, offline, pushed, view, hand, count, act, play, settle, events };
}

// ---------- Editionen ----------

test("Editionen: classic hat 108 Karten, extends ändert nur Genanntes, fehlerhafte Dateien fallen mit Pfad aus", (t) => {
  assert.equal(deckOf(classic).length, 108);
  assert.equal(classic.tokens, "cast");
  assert(Object.isFrozen(classic.cards));

  const { put, load } = folder(t);
  put("neu.json", {
    id: "neu",
    extends: "classic",
    name: "Neu",
    colors: { red: { name: "Feuer" } },
    cards: { "9": null },
    rules: { unoPenalty: 4, classic: { startingHand: 5 } },
  });
  put("enkel.local.json", { id: "enkel", extends: "neu", name: "Zuletzt" });
  const bad = { extends: "classic", name: "Kaputt" };
  put("effekt.json", { ...bad, id: "effekt", customCards: { x: { count: 1, effects: [{ type: "draw", amount: 99 }] } } });
  put("farbe.local.json", { ...bad, id: "farbe", colors: { red: { hex: "rot" } } });
  put("kreis-a.json", { ...bad, id: "kreis-a", extends: "kreis-b" });
  put("kreis-b.json", { ...bad, id: "kreis-b", extends: "kreis-a" });
  put("syntax.json", "{ kaputt");
  put("name.json", { ...bad, id: "anders" });

  const { ids, get, warnings } = load();
  assert.deepEqual(ids, ["classic", "neu", "enkel"]);
  const neu = get("neu");
  assert.equal(neu.cards["9"], undefined);
  assert.equal(neu.cards["8"].count, 2);
  assert.deepEqual([neu.colors.red.name, neu.colors.red.hex], ["Feuer", classic.colors.red.hex]);
  assert.deepEqual([neu.rules.classic.startingHand, neu.rules.chaos.startingHand], [5, 7]);
  assert.deepEqual([neu.rules.classic.unoPenalty, neu.rules.chaos.unoPenalty], [4, 4]);
  assert.equal(get("enkel").rules.classic.startingHand, 5);
  const text = warnings.join("\n");
  for (const part of [
    "customCards.x.effects.0.amount",
    "colors.red.hex",
    "Kreis",
    "syntax.json übersprungen",
    "id: muss „name“",
  ])
    assert(text.includes(part), part + " fehlt in:\n" + text);
});

test("Editionen: Die Vorlage aus docs/uno-customization.md lädt ohne Meldung", (t) => {
  const doc = readFileSync(new URL("../docs/uno-customization.md", import.meta.url), "utf8");
  const [edition, figures] = [...doc.matchAll(/```json\r?\n([\s\S]*?)```/g)].map((match) => match[1]);
  const { put, load } = folder(t);
  put("wg.local.json", edition);
  put("figuren.local.json", { id: "figuren", extends: "wg", name: "Figuren", ...JSON.parse(`{${figures}}`) });

  const { ids, get, warnings } = load();
  assert.deepEqual(warnings, []);
  assert.deepEqual(ids, ["classic", "figuren", "wg"]);
  const wg = get("wg");
  assert.equal(wg.labels.uno, "FEIERABEND!");
  assert.equal(wg.cards.skip.name, "Klopause");
  assert.equal(wg.cards.petze.points, 50);
  assert.deepEqual([wg.rules.classic.unoPenalty, wg.rules.chaos.zeroRotate], [3, false]);
  const { tokens } = get("figuren");
  assert(tokens !== "cast");
  assert.deepEqual(tokens.list.map((token) => token.type), ["cast", "glb", "standee"]);
});

test("Dateiliste: ohne Ordner leer, lokale Dateien gehen vor, die Elternedition liefert den Rest", (t) => {
  const warnings: string[] = [];
  const warn = (text: string) => warnings.push(text);
  const { path, put, load } = folder(t);
  assert.deepEqual(listAssets(classic, join(path, "gibt-es-nicht"), warn), noAssets);
  assert.deepEqual(warnings, []);

  put("wg.local.json", {
    id: "wg",
    extends: "classic",
    name: "WG",
    tokens: { list: [{ id: "toaster", name: "Toaster", type: "glb", file: "toaster.glb" }] },
  });
  const wg = load().get("wg");
  const root = join(path, "assets");
  put("assets/wg/cards/back.png", "x");
  put("assets/local/wg/cards/back.png", "x");
  put("assets/classic/table/felt.png", "x");
  const files = listAssets(wg, root, warn);
  assert.deepEqual(files.cards, { back: "/assets/uno/local/wg/cards/back.png" });
  assert.deepEqual(files.table, { felt: "/assets/uno/classic/table/felt.png" });
  assert.deepEqual(files.tokens, {});
  assert.match(warnings.join(), /tokens\/toaster\.glb fehlt/);
});

// ---------- Klassik ----------

test("Klassik: Farbe, Zahl und wild passen, Aussetzen und Richtungswechsel wirken, zu zweit wie Aussetzen", (t) => {
  freeze(t);
  const fit = table(t, { hands: [["red:5", "blue:1", "green:3", "wild"], ["blue:2", "blue:3", "blue:4", "blue:5"]] });
  assert.deepEqual(fit.view(1).me!.can.play.length, 3);
  fit.play(1, "green:3"); // passt nicht
  fit.act(2, { type: "draw" }); // nicht am Zug
  assert.deepEqual([fit.view().phase, fit.count(1), fit.count(2)], ["turn", 4, 4]);

  const three = table(t, {
    hands: [
      ["red:skip", "red:2", "green:2"],
      ["red:4", "green:4", "green:5"],
      ["red:reverse", "yellow:2", "yellow:3"],
    ],
  });
  three.play(1, "red:skip");
  three.settle();
  assert.equal(three.view().actor, 3);
  three.play(3, "red:reverse");
  assert.equal(three.view().direction, -1);
  three.settle();
  assert.equal(three.view().actor, 2);

  const two = table(t, { hands: [["red:reverse", "green:2", "green:3"], ["blue:2", "blue:3", "blue:4"]] });
  two.play(1, "red:reverse");
  two.settle();
  assert.deepEqual([two.view().actor, two.view().direction], [1, 1]);
});

test("Klassik: +2 und +4 ziehen automatisch, wild wählt die Farbe", (t) => {
  freeze(t);
  const g = table(t, {
    hands: [
      ["red:draw2", "green:2", "green:3"],
      ["blue:draw2", "blue:2", "blue:3"],
      ["wild4", "wild", "yellow:3"],
    ],
  });
  g.play(1, "red:draw2");
  g.settle(); // Strafe ziehen
  g.settle();
  assert.deepEqual([g.count(2), g.view().actor, g.view().penalty], [5, 3, 0]);

  g.play(3, "wild4");
  assert.deepEqual([g.view().phase, g.view().choosing], ["choose", "color"]);
  g.act(3, { type: "color", color: "blue" });
  g.settle();
  g.settle();
  assert.deepEqual([g.view().color, g.count(1), g.view().actor], ["blue", 6, 2]);
});

test("Klassik: gezogene Karte sofort legen oder behalten", (t) => {
  freeze(t);
  const g = table(t, {
    hands: [["green:2", "green:3", "green:4"], ["red:5", "blue:2", "blue:3"]],
    draws: ["red:9", "red:8"],
  });
  g.act(1, { type: "draw" });
  const { me, phase } = g.view(1);
  assert.equal(phase, "drawn");
  assert.equal(keyOf(me!.hand.find((c) => c.id === me!.drawn)!), "red:9");
  assert.deepEqual([me!.can.play, me!.can.keep], [[me!.drawn], true]);
  g.play(1, "red:9");
  g.settle();
  assert.deepEqual([keyOf(g.view().top!), g.view().actor, g.count(1)], ["red:9", 2, 3]);

  g.act(2, { type: "draw" });
  assert.deepEqual(g.view(2).me!.can.play.length, 1); // nur die gezogene, nicht red:5
  g.act(2, { type: "keep" });
  g.settle();
  assert.deepEqual([g.view().actor, g.count(2)], [1, 4]);
});

test("Klassik: Ist der Stapel leer, wird die Ablage unter der obersten Karte neu gemischt", (t) => {
  freeze(t);
  const cards = Object.fromEntries(["1", "2"].map((id) => [id, { ...classic.cards[id], count: 1 }]));
  const g = table(t, {
    base: { ...classic, cards },
    hands: [["red:2", "blue:2"], ["green:2", "yellow:2"]],
    draws: ["green:1", "yellow:1", "blue:1"],
  });
  g.play(1, "red:2");
  g.settle();
  for (const seat of [2, 1, 2]) {
    g.act(seat, { type: "draw" });
    wait(t, 2_000); // passt nicht, wird behalten
  }
  assert.deepEqual([g.view().pileCount, g.view().actor, g.events("shuffle").length], [0, 1, 0]);
  g.act(1, { type: "draw" });
  assert.equal(g.events("shuffle").length, 1);
  assert.deepEqual([g.hand(1).sort(), keyOf(g.view().top!)], [["blue:2", "red:1", "yellow:1"], "red:2"]);
});

test("Klassik: Die letzte Karte beendet die Runde, Restpunkte entscheiden die Rangliste", (t) => {
  freeze(t);
  const g = table(t, {
    hands: [["red:2", "red:3"], ["blue:5", "wild"], ["green:draw2", "yellow:9"]],
    draws: ["blue:7", "blue:8"],
  });
  g.act(1, { type: "uno" });
  g.play(1, "red:2");
  g.settle();
  for (const seat of [2, 3]) {
    g.act(seat, { type: "draw" });
    wait(t, 2_000);
  }
  g.play(1, "red:3");
  g.settle();
  const end = g.view();
  assert.deepEqual([end.phase, end.reason, end.clock, end.actor], ["finished", "empty", undefined, undefined]);
  assert.deepEqual(end.results, [
    { seat: 1, rank: 1, points: 0, cards: 0 },
    { seat: 3, rank: 2, points: 37, cards: 3 },
    { seat: 2, rank: 3, points: 62, cards: 3 },
  ]);
  g.act(2, { type: "draw" });
  wait(t, 60_000);
  assert.deepEqual(g.view(), end);
  const { edition, mode } = g.game.carry();
  assert.deepEqual([edition, mode], ["classic", "classic"]); // „Nochmal“ behält beides
});

test("UNO: vorab oder in der Schonfrist rufen, sonst erwischt und zwei Strafkarten", (t) => {
  freeze(t);
  const hands = [["red:2", "green:3"], ["blue:4", "blue:5"], ["blue:6", "blue:7"]];

  const early = table(t, { hands });
  early.act(1, { type: "uno" });
  assert.deepEqual([early.view(1).me!.called, early.pushed], [true, [1]]);
  assert.deepEqual([early.events("uno").length, early.view(2).me!.called], [0, undefined]);
  early.play(1, "red:2");
  assert.deepEqual([early.events("uno").length, early.view().seats[0].uno, early.view().owed], [1, true, undefined]);

  const late = table(t, { hands });
  late.play(1, "red:2");
  assert.equal(late.view().owed!.open, false);
  assert.equal(late.view(2).me!.can.catch, undefined);
  wait(t, graceMs - 100);
  late.act(1, { type: "uno" });
  assert.deepEqual([late.view().seats[0].uno, late.view().owed], [true, undefined]);

  const caught = table(t, { hands });
  caught.play(1, "red:2");
  wait(t, graceMs);
  assert.equal(caught.view(2).me!.can.catch, true);
  const { seat, n } = caught.view().owed!;
  caught.act(2, { type: "catch", seat, n });
  caught.act(3, { type: "catch", seat, n }); // nur einmal
  assert.deepEqual([caught.count(1), caught.events("caught").map((e) => e.other)], [3, [2]]);

  const closed = table(t, { hands, draws: ["yellow:8"] });
  closed.play(1, "red:2");
  const open = closed.view().owed!;
  wait(t, 3_000);
  closed.act(2, { type: "draw" }); // die nächste Aktion schließt das Fenster
  closed.act(3, { type: "catch", seat: open.seat, n: open.n });
  assert.deepEqual([closed.count(1), closed.view().owed], [1, undefined]);
});

// ---------- Chaos ----------

test("Chaos ist der Standard: Ziehkarten stapeln, +4 kontert +2, +2 nicht +4", (t) => {
  freeze(t);
  assert.equal(new Uno(() => [], () => {}, () => true, () => {}).view(0).setup.mode, "chaos");
  const g = table(t, {
    mode: "chaos",
    hands: [
      ["red:draw2", "green:draw2", "blue:3"],
      ["blue:draw2", "red:3", "green:4"],
      ["wild4", "red:4", "green:5"],
    ],
  });
  g.play(1, "red:draw2");
  g.settle();
  assert.deepEqual([g.view().actor, g.view().penalty, g.view(2).me!.can.play.length], [2, 2, 1]);
  g.play(2, "blue:draw2");
  g.settle();
  g.play(3, "wild4");
  g.act(3, { type: "color", color: "green" });
  g.settle();
  assert.deepEqual([g.view().actor, g.view().penalty, g.view(1).me!.can.play], [1, 8, []]);
  g.act(1, { type: "draw" });
  g.settle();
  assert.deepEqual([g.count(1), g.view().penalty, g.view().actor], [10, 0, 2]);
});

test("Zwischenwerfen: die erste Nachricht zählt, danach geht es ab der werfenden Person weiter", (t) => {
  freeze(t);
  const hands = [
    ["red:5", "green:2", "green:3"],
    ["blue:2", "blue:3", "blue:4"],
    ["red:5", "yellow:2", "yellow:3"],
    ["red:6", "yellow:4", "yellow:6"],
  ];
  const g = table(t, { mode: "chaos", hands });
  g.play(1, "red:5");
  const on = g.view().top!.n;
  g.settle();
  assert.equal(g.view().actor, 2);
  g.play(3, "red:5", on); // dazwischen
  g.play(1, "green:2", on); // überholt
  g.act(2, { type: "play", card: g.view(2).me!.hand[0].id, on }); // ebenso, wer regulär dran war
  assert.deepEqual(g.events("jump").map((e) => e.seat), [3]);
  g.settle();
  assert.deepEqual([g.view().actor, g.count(2), g.count(3)], [4, 3, 2]);

  // Auch auf die Startkarte, aber nicht mehr, sobald jemand gezogen hat.
  const start = table(t, { mode: "chaos", top: "red:5", hands: [hands[1], hands[3], hands[2]], draws: ["blue:9"] });
  assert.equal(start.view(3).me!.can.jump.length, 1);
  start.act(1, { type: "draw" });
  wait(t, 2_000);
  assert.deepEqual(start.view(3).me!.can.jump, []);
});

test("Chaos: Die 7 tauscht Hände, die 0 lässt sie wandern, die letzte Ziehkarte trifft noch", (t) => {
  freeze(t);
  const hands = [["red:7", "blue:2", "blue:3"], ["yellow:2", "yellow:3", "yellow:4"], ["green:4", "green:5", "green:6"]];
  const seven = table(t, { mode: "chaos", hands });
  seven.play(1, "red:7");
  assert.deepEqual([seven.view().choosing, seven.view(1).me!.can.targets], ["target", [2, 3]]);
  seven.act(1, { type: "target", seat: 3 });
  assert.deepEqual([seven.hand(1), seven.hand(3).sort()], [["green:4", "green:5", "green:6"], ["blue:2", "blue:3"]]);
  assert.equal(seven.view().owed, undefined);

  const zero = table(t, { mode: "chaos", hands: [["red:0", "blue:2", "blue:3"], hands[1], hands[2]] });
  zero.play(1, "red:0");
  assert.deepEqual([zero.hand(2).sort(), zero.hand(3).length, zero.hand(1)], [["blue:2", "blue:3"], 3, hands[2]]);

  const last = table(t, { mode: "chaos", hands: [["red:draw2"], ["blue:draw2"], ["green:5"]] });
  last.play(1, "red:draw2");
  last.settle();
  last.settle();
  assert.deepEqual([last.view().phase, last.count(2), last.view().results![0].seat], ["finished", 3, 1]);
});

test("Eigene Karten: jeder Baustein wirkt, auch kombiniert", (t) => {
  freeze(t);
  const card = (...effects: object[]) => ({ color: "red", count: 1, effects });
  const { put, load } = folder(t);
  put("bau.json", {
    id: "bau",
    extends: "classic",
    name: "Bau",
    customCards: {
      tausch: card({ type: "swapHand" }),
      rad: card({ type: "rotateHands" }),
      weg: card({ type: "discardColor" }),
      ziel: card({ type: "targetDraw", amount: 3 }),
      pause: card({ type: "skip", count: 2 }),
      petze: { ...card({ type: "wild" }, { type: "targetDraw", amount: 2 }, { type: "reverse" }), color: "wild" },
    },
  });
  const { get, warnings } = load();
  assert.deepEqual(warnings, []);
  const base = get("bau");
  const others = [["blue:2", "blue:3", "blue:4"], ["green:2", "green:3", "green:4"], ["yellow:2", "yellow:3", "yellow:4"]];
  const start = (mine: string[]) => table(t, { base, hands: [mine, ...others] });
  const counts = (g: ReturnType<typeof table>) => [1, 2, 3, 4].map(g.count);

  const swap = start(["red:tausch", "green:5", "green:6"]);
  swap.play(1, "red:tausch");
  swap.act(1, { type: "target", seat: 2 });
  assert.deepEqual(swap.hand(1), others[0]);
  assert.deepEqual(counts(swap), [3, 2, 3, 3]);

  const wheel = start(["red:rad", "green:5", "green:6"]);
  wheel.play(1, "red:rad");
  assert.deepEqual([wheel.hand(1), wheel.hand(2).sort()], [others[2], ["green:5", "green:6"]]);

  const dump = start(["red:weg", "red:5", "green:6"]);
  dump.play(1, "red:weg");
  assert.deepEqual([dump.hand(1), dump.events("discard")[0].amount], [["green:6"], 1]);
  assert.equal(dump.view().owed!.seat, 1); // eine Karte: Rufpflicht

  const aim = start(["red:ziel", "green:5", "green:6"]);
  aim.play(1, "red:ziel");
  aim.act(1, { type: "target", seat: 3 });
  aim.settle();
  assert.deepEqual([counts(aim), aim.view().actor], [[2, 3, 6, 3], 2]); // wer zieht, setzt nicht aus

  const rest = start(["red:pause", "green:5", "green:6"]);
  rest.play(1, "red:pause");
  rest.settle();
  assert.equal(rest.view().actor, 4);

  const both = start(["petze", "green:5", "green:6"]);
  both.play(1, "petze");
  both.act(1, { type: "color", color: "green" });
  both.act(1, { type: "target", seat: 2 });
  both.settle();
  assert.deepEqual([both.view().direction, both.view().color, both.count(2), both.view().actor], [-1, "green", 5, 4]);
});

// ---------- Bots ----------

test("Bots entscheiden allein aus view(seat): dazwischenwerfen, rufen, erwischen, Farbe wählen", (t) => {
  freeze(t);
  const sure: Rng = { int: () => 0 };
  const move = (game: Uno, seat: number) => {
    const ctx = { game: game.view(seat), seat, memory: bot.memory(), rng: sure, pace: "normal" as const };
    const action = bot.act(ctx);
    assert.equal(!!bot.cue(ctx), !!action);
    return action as ["uno", string, number, UnoAction] | undefined;
  };
  const apply = (game: Uno, seat: number) => {
    const [, id, step, action] = move(game, seat)!;
    assert.equal(id, game.id);
    game.act(seat, step, action);
    return action.type;
  };
  const g = table(t, {
    mode: "chaos",
    hands: [["red:5", "wild"], ["blue:4", "blue:5"], ["red:5", "yellow:2"]],
  });
  assert.equal(apply(g.game, 1), "play"); // wild bleibt bis zuletzt
  assert.equal(keyOf(g.view().top!), "red:5");
  wait(t, graceMs);
  assert.equal(apply(g.game, 2), "catch");
  assert.equal(g.count(1), 3);
  assert.equal(apply(g.game, 3), "play");
  assert.equal(g.events("jump")[0].seat, 3);
  assert.equal(apply(g.game, 3), "uno");
  assert.equal(g.view().seats[2].uno, true);

  const color = table(t, { hands: [["wild", "blue:2", "blue:3"], ["green:4", "green:5", "green:6"]] });
  color.play(1, "wild");
  assert.equal(apply(color.game, 1), "color");
  assert.equal(color.view().color, "blue");
});

// ---------- Ausfälle ----------

const hands = [["green:2", "green:3", "green:4"], ["blue:2", "blue:3", "blue:4"], ["yellow:2", "yellow:3", "yellow:4"]];

test("Pause: Ohne Fernseher oder ohne Menschen stehen alle Fristen, danach gilt die Restzeit", (t) => {
  freeze(t);
  const g = table(t, { hands });
  wait(t, 5_000);
  g.offline.add(0);
  const frozen = g.view();
  assert.deepEqual([frozen.paused, frozen.clock!.left, g.view(1).me!.can.draw], [true, turnMs - 5_000, undefined]);
  assert.deepEqual(unoCues(g.view(), g.view()), []);
  wait(t, 60_000);
  g.act(1, { type: "draw" });
  assert.deepEqual(g.view(), frozen);
  g.offline.delete(0);
  assert.equal(g.view().paused, false);
  wait(t, turnMs - 5_100);
  assert.equal(g.view().actor, 1);
  assert.equal(g.view().phase, "turn");
  wait(t, 100);
  assert.equal(g.events("draw")[0].seat, 1); // Frist abgelaufen: ziehen und behalten

  const bots = table(t, { hands, bots: [2, 3] });
  bots.offline.add(1);
  assert.equal(bots.view().paused, true);
  wait(t, 60_000);
  assert.deepEqual([bots.view().phase, bots.view().seats[0].auto], ["turn", undefined]);
  bots.offline.delete(1);
  assert.equal(bots.view().paused, false);
});

test("Autopilot: nach 10 s zieht, legt, wählt und ruft er für Getrennte; wer zurückkehrt, ist selbst dran", (t) => {
  freeze(t);
  const gone = awayMs - 100;

  // Zug, dann Farbwahl
  const wild = table(t, { hands: [["wild", "blue:2", "blue:3"], hands[0], hands[2]] });
  wild.offline.add(1);
  wait(t, gone);
  assert.deepEqual([wild.view().phase, wild.view().seats[0].auto], ["turn", undefined]);
  wait(t, 100);
  assert.deepEqual([wild.view().phase, wild.view().seats[0].auto], ["choose", true]);
  wait(t, pilotMs);
  assert.equal(wild.view().color, "blue");

  // Zielwahl mitten in der Frist, Rückkehr beendet die Vertretung
  const seven = table(t, { mode: "chaos", hands: [["red:7", "blue:2", "blue:3"], hands[0], hands[2]] });
  seven.play(1, "red:7");
  seven.offline.add(1);
  wait(t, gone);
  assert.equal(seven.view().phase, "choose");
  wait(t, 100);
  assert.deepEqual([seven.view().phase, seven.events("swap")[0].other], ["settle", 2]);
  seven.offline.delete(1);
  assert.equal(seven.view().seats[0].auto, undefined);

  // Kurz weg: die Restzeit bleibt, niemand übernimmt
  const back = table(t, { hands });
  back.offline.add(1);
  wait(t, 5_000);
  back.offline.delete(1);
  wait(t, 6_000);
  assert.deepEqual([back.view(1).me!.can.draw, back.view(1).clock!.left], [1, turnMs - 11_000]);

  // UNO ruft er sofort
  const call = table(t, { hands: [["red:2", "green:3"], hands[0].slice(1), hands[2].slice(1)] });
  call.offline.add(1);
  wait(t, awayMs + 200);
  assert.deepEqual([call.view().seats[0].uno, call.view().owed, call.events("uno").length], [true, undefined, 1]);

  // Er wirft nie dazwischen und erwischt niemanden
  const idle = table(t, { mode: "chaos", hands: [["red:5", "green:3"], ["blue:2", "blue:3"], ["red:5", "yellow:2"]] });
  idle.offline.add(3);
  wait(t, awayMs + 1_000);
  idle.play(1, "red:5");
  wait(t, 4_000);
  assert.deepEqual([idle.events("jump"), idle.events("caught"), idle.count(3)], [[], [], 2]);

  // dispose stoppt jede Frist
  idle.game.dispose();
  const still = idle.view();
  wait(t, 120_000);
  assert.deepEqual(idle.view(), still);
});

// ---------- Geheimhaltung ----------

test("Zero-Leak: fremde Hände und der Stapel erscheinen in keiner Ansicht", (t) => {
  freeze(t);
  const assets: AssetManifest = { ...noAssets, cards: { back: "/b.png" }, audio: { play: "/p.mp3" } };
  const mine = ["red:2", "green:3", "green:4"];
  const one = table(t, { assets, hands: [mine, ["blue:2", "blue:3", "green:5"], ["blue:6", "blue:7", "blue:8"]], draws: ["blue:9"] });
  const two = table(t, { assets, hands: [mine, ["wild", "yellow:2", "red:8"], ["red:6", "wild4", "red:7"]], draws: ["red:9"] });
  const same = () => {
    for (const seat of [0, 1]) assert.deepEqual({ ...one.view(seat), id: "" }, { ...two.view(seat), id: "" }, "Platz " + seat);
  };
  // Gleich lange Spielzeit für beide: `two` wurde erst nach `one` ausgeteilt, `one` stand solange im ersten Zug.
  one.play(1, "red:2");
  two.play(1, "red:2");
  one.settle();
  two.settle();
  same();
  one.act(2, { type: "draw" }); // passt nicht
  two.act(2, { type: "draw" }); // passt: nur das eigene Handy erfährt es
  same();
  assert.equal(two.view(2).me!.can.keep, true);
  assert.equal(one.view(2).me!.can.keep, undefined);

  const tv = one.view(0);
  assert.equal(tv.me, undefined);
  assert.deepEqual(tv.seats.map((s) => s.handCount), [2, 4, 3]);
  assert.deepEqual(one.view(1).me!.hand.map(keyOf), ["green:3", "green:4"]);
  const spectator = one.view(4).me!;
  assert.deepEqual([spectator.spectator, spectator.hand, spectator.can], [true, [], { play: [], jump: [] }]);
  assert.deepEqual([tv.assets, one.view(1).assets], [assets, { cards: assets.cards }]);
});

// ---------- Über echte Verbindungen ----------

test("Socket: Rückkehr auf den eigenen Platz, Pause ohne Fernseher oder Handys, Ende räumt ab", { timeout: 20_000 }, async (t) => {
  const server = createServer();
  const lobby = attachLobby(server, "https://party.example");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const { port } = address;
  const sockets: Socket<ServerEvents, ClientEvents>[] = [];
  t.after(async () => {
    for (const socket of sockets) socket.disconnect();
    await lobby.close();
  });
  async function enter(action: Action) {
    const socket: Socket<ServerEvents, ClientEvents> = io("http://127.0.0.1:" + port, {
      forceNew: true,
      reconnection: false,
    });
    sockets.push(socket);
    const reply = await socket.timeout(3000).emitWithAck("enter", action);
    assert(!("error" in reply));
    const client = { socket, token: reply.token, view: reply.view as View };
    socket.on("view", (view) => (client.view = view));
    return client;
  }
  const wait = (check: () => void) => t.waitFor(check, { timeout: 5000 });
  let host = await enter({ type: "create" });
  let ada = await enter({ type: "join", code: host.view.code, name: "Ada" });
  host.socket.emit("bot", { type: "add" });
  await wait(() => assert.equal(host.view.role === "host" && host.view.players.length, 2));
  host.socket.emit("start", null, "uno");
  await wait(() => assert.equal(host.view.uno?.phase, "setup"));
  const { id } = host.view.uno!;
  host.socket.emit("uno", id, 0, { type: "begin" });
  await wait(() => assert.equal(ada.view.uno?.me?.hand.length, 7));
  const held = ada.view.uno!.me!.hand;

  // Neue Verbindung, während die alte noch steht: Deren spätes Ende meldet niemanden ab.
  const old = ada;
  ada = await enter({ type: "resume", token: old.token });
  await wait(() => assert.equal(old.socket.connected, false));
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.deepEqual([ada.view.uno!.me!.seat, ada.view.uno!.seats[0].online, ada.view.uno!.paused], [1, true, false]);
  assert.deepEqual(ada.view.uno!.me!.hand, held);

  ada.socket.disconnect(); // nur noch der Bot
  await wait(() => assert.equal(host.view.uno!.paused, true));
  ada = await enter({ type: "resume", token: old.token });
  await wait(() => assert.equal(host.view.uno!.paused, false));

  host.socket.disconnect();
  await wait(() => assert.equal(ada.view.uno!.paused, true));
  host = await enter({ type: "resume", token: host.token });
  assert.deepEqual([host.view.uno!.id, host.view.uno!.paused], [id, false]);

  host.socket.emit("leave", id);
  await wait(() => assert.deepEqual([host.view.uno, ada.view.uno], [undefined, undefined]));
});
