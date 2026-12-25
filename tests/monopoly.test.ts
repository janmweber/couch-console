// Monopoly (Spec docs/monopoly-spec.md, Abschnitt 10): Editionen, Regeln, Ausfälle und Geheimhaltung.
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
  bidMs,
  mortgageBlock,
  phaseMs,
  pilotMs,
  redeemCost,
  rentOf,
  worth,
  type AssetManifest,
  type Bundle,
  type Card,
  type Deed,
  type MonopolyAction,
  type MonopolyMode,
  type MonopolyView,
  type Rules,
} from "../src/shared/monopoly.ts";
import { monopolyCues } from "../src/client/monopoly/cues.ts";
import type { Action, ClientEvents, ServerEvents, View } from "../src/shared/protocol.ts";
import { monopoly as bot } from "../src/server/bots/games/monopoly.ts";
import { attachLobby } from "../src/server/lobby.ts";
import { listAssets } from "../src/server/monopoly/assets.ts";
import { cardText } from "../src/server/monopoly/cards.ts";
import { loadEditions } from "../src/server/monopoly/editions.ts";
import { Monopoly, type Person } from "../src/server/monopoly/monopoly.ts";
import { seeded } from "../src/server/tavern/rng.ts";

const classic = loadEditions().find((e) => e.id === "classic")!;
const noAssets: AssetManifest = { board: {}, tiles: {}, cards: {}, models: {}, tokens: {}, audio: {} };
const bundle = (patch: Partial<Bundle> = {}): Bundle => ({ tiles: [], cash: 0, pardons: 0, ...patch });
const four = (effect: Card["effect"]): Card[] => [1, 2, 3, 4].map((n) => ({ id: "k" + n, text: "Karte " + n, effect }));

const people = (count: number): Person[] => Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: "P" + (i + 1), character: i }));

// ---------- Editionen ----------

function folder(t: TestContext) {
  const path = mkdtempSync(join(tmpdir(), "monopoly-"));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  const put = (name: string, data: unknown) => {
    mkdirSync(dirname(join(path, name)), { recursive: true });
    writeFileSync(join(path, name), typeof data === "string" ? data : JSON.stringify(data));
  };
  const load = () => {
    const warnings: string[] = [];
    copyFileSync(new URL("../src/server/monopoly/editions/classic.json", import.meta.url), join(path, "classic.json"));
    const editions = loadEditions(pathToFileURL(path + "/"), (text) => warnings.push(text));
    return { warnings, ids: editions.map((e) => e.id), get: (id: string) => editions.find((e) => e.id === id)! };
  };
  return { path, put, load };
}

test("Editionen: classic ist vollständig, extends ändert nur Genanntes, fehlerhafte Dateien fallen aus", (t) => {
  assert.equal(classic.tiles.length, 40);
  assert.deepEqual([classic.cards.chance.length, classic.cards.chest.length], [16, 16]);
  assert.equal(classic.tokens, "cast");
  assert(Object.isFrozen(classic.tiles));

  const { put, load } = folder(t);
  put("neu.json", {
    id: "neu",
    extends: "classic",
    title: "Neu",
    tiles: { 19: { name: "Gerbergasse" }, 21: { price: 230 }, 38: { type: "chance", name: "Zufall" } },
    cards: { chance: { c01: null } },
    rules: { cash: 900 },
  });
  put("enkel.local.json", { id: "enkel", extends: "neu", title: "Enkel" });
  const bad = { extends: "classic", title: "Kaputt" };
  put("miete.json", { ...bad, id: "miete", tiles: { 39: { rent: [1, 2, 3, 4, 5] } }, titel: "?" });
  put("kreis-a.json", { ...bad, id: "kreis-a", extends: "kreis-b" });
  put("kreis-b.json", { ...bad, id: "kreis-b", extends: "kreis-a" });
  put("pfad.json", { ...bad, id: "pfad", board: { logo: "../geheim.png" } });
  put("syntax.json", "{ kaputt");
  put("name.json", { ...bad, id: "anders" });

  const { ids, get, warnings } = load();
  assert.deepEqual(ids, ["classic", "enkel", "neu"]);
  const neu = get("neu");
  assert.equal(neu.tiles[19].short, "Gerbergasse", "ein neuer Name verdrängt den geerbten Kurznamen");
  const street = neu.tiles[21];
  assert(street.type === "street" && street.price === 230 && street.rent[0] === 18, "der Rest bleibt geerbt");
  assert.deepEqual(neu.tiles[38], { type: "chance", name: "Zufall", short: "Zufall" }, "neuer Typ ohne alte Steuer");
  assert.equal(neu.cards.chance.length, 15);
  assert.deepEqual([neu.rules.cash, neu.rules.salary], [900, 200]);
  assert.equal(get("enkel").rules.cash, 900);
  assert.deepEqual(get("enkel").layers.map((l) => l.id), ["enkel", "neu", "classic"]);
  assert.deepEqual(get("classic").tiles, classic.tiles);

  const all = warnings.join("\n");
  for (const part of [
    /miete\.json übersprungen:\n {2}tiles\.39\.rent: braucht genau 6 Werte, gefunden 5/,
    /titel: ist unbekannt/,
    /extends: Kreis kreis-a → kreis-b → kreis-a/,
    /board\.logo: muss ein Dateiname ohne Pfad/,
    /syntax\.json übersprungen/,
    /id: muss „name“ heißen/,
  ])
    assert.match(all, part);
});

test("Anleitung: Das JSON-Beispiel aus docs/monopoly-customization.md lädt ohne Meldung", (t) => {
  const guide = readFileSync(new URL("../docs/monopoly-customization.md", import.meta.url), "utf8");
  const [example, tokens] = [...guide.matchAll(/```json\r?\n([\s\S]*?)```/g)].map((m) => m[1]);
  const { path, put, load } = folder(t);
  put("wg.local.json", example);
  const plain = load();
  assert.deepEqual(plain.warnings, []);
  const wg = plain.get("wg");
  assert.equal(wg.title, "WG-Edition");
  assert.equal(wg.labels.jail, "Putzdienst");
  assert.equal(wg.groups.g1.color, "#7a5a45");
  const balcony = wg.tiles[39];
  assert(balcony.type === "street" && balcony.short === "Balkon" && balcony.price === 420 && balcony.rent[5] === 2000);
  assert(!wg.cards.chance.some((c) => c.id === "c04"));
  assert.equal(cardText(wg, wg.cards.chance.find((c) => c.id === "pfand")!), "Pfand weggebracht. Du bekommst 50 Bier.");
  assert.deepEqual([wg.theme.lighting, wg.theme.boardStyle], ["sunset", "wood"]);

  // Der Figuren-Block wird laut Anleitung in dieselbe Datei eingetragen.
  put("wg.local.json", { ...JSON.parse(example), ...JSON.parse(`{${tokens}}`) });
  const full = load();
  assert.deepEqual(full.warnings, []);
  const own = full.get("wg");
  assert(own.tokens !== "cast" && own.tokens.list.length === 3);

  // Dateiliste: ohne Ordner leer, sonst privat vor eingecheckt vor geerbt. Was fehlt, wird gemeldet.
  const root = join(path, "assets");
  assert.deepEqual(listAssets(classic, root), noAssets);
  put("assets/classic/board/center.png", "x");
  put("assets/classic/tiles/3.png", "x");
  put("assets/wg/board/center.webp", "x");
  put("assets/local/wg/board/Center.PNG", "x");
  put("assets/local/wg/tokens/mimi.png", "x");
  const warnings: string[] = [];
  assert.deepEqual(listAssets(own, root, (text) => warnings.push(text)), {
    ...noAssets,
    board: { center: "/assets/monopoly/local/wg/board/Center.PNG" },
    tiles: { 3: "/assets/monopoly/classic/tiles/3.png" },
    tokens: { katze: "/assets/monopoly/local/wg/tokens/mimi.png" },
  });
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /tokens\/toaster\.glb fehlt/);
});

// ---------- Tisch mit angehaltener Uhr ----------

type Setup = {
  count?: number;
  mode?: MonopolyMode;
  bots?: number[];
  rules?: Partial<Rules>;
  chance?: Card[];
  spare?: (max: number) => number; // Zufall außer den Würfeln, sonst immer 0: Platz 1 beginnt
};

function table(t: TestContext, { count = 3, mode = "classic", bots = [], rules, chance, spare = () => 0 }: Setup = {}) {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const edition = { ...classic, rules: { ...classic.rules, ...rules }, cards: { ...classic.cards, ...(chance && { chance }) } };
  const roster = people(count).map((p) => ({ ...p, bot: bots.includes(p.seat) }));
  const dice: number[] = [];
  const off = new Set<number>();
  const calls = { notify: 0 };
  const game = new Monopoly(() => roster, () => calls.notify++, (seat) => !off.has(seat), undefined, {
    rng: { int: (max) => (max === 6 && dice.length ? dice.shift()! - 1 : spare(max)) },
    editions: [edition],
    assets: () => noAssets,
  });
  t.after(() => game.dispose());
  const tv = () => game.view(0);
  const act = (seat: number, action: MonopolyAction) => game.act(seat, tv().step, action);
  const skip = (ms: number) => t.mock.timers.tick(ms);
  act(0, { type: "setup", edition: "classic", mode });
  act(0, { type: "begin" });
  const kit = {
    game,
    dice,
    off,
    calls,
    tv,
    act,
    skip,
    can: (seat: number) => game.view(seat).me!.can,
    cash: (seat: number) => tv().seats.find((s) => s.seat === seat)!.cash,
    seat: (seat: number) => tv().seats.find((s) => s.seat === seat)!,
    own(seat: number, tiles: number[], patch: Partial<Deed> = {}) {
      for (const tile of tiles) game["bank"].deeds[tile] = { owner: seat, level: 0, ...patch };
    },
    // Stellt eine Lage her, ohne sie erst zu erspielen.
    put(seat: number, { cash, tile, jail, pardons }: { cash?: number; tile?: number; jail?: number; pardons?: number }) {
      const player = game["players"][seat - 1];
      if (cash !== undefined) game["bank"].grant(seat, cash - game["bank"].cash(seat));
      if (tile !== undefined) player.tile = tile;
      player.jail = jail;
      const card = classic.cards.chance.find((c) => c.effect.type === "pardon")!;
      if (pardons) player.pardons = Array.from({ length: pardons }, () => ({ deck: "chance", card }));
    },
    turn(seat: number) {
      game["index"] = seat - 1;
      game["doubles"] = 0;
      game["startTurn"]();
    },
    // Bis zur nächsten Entscheidung
    calm() {
      while (["rolling", "moving", "notice"].includes(tv().phase)) skip(100);
      return tv().phase;
    },
    roll(a: number, b: number) {
      dice.push(a, b);
      act(tv().actor!, { type: "roll" });
      return kit.calm();
    },
  };
  return kit;
}

// ---------- Regeln ----------

test("Mieten, Hypothek und Vermögen", () => {
  const own = (owner: number, tiles: number[], patch: Partial<Deed> = {}) =>
    Object.fromEntries(tiles.map((tile) => [tile, { owner, level: 0, ...patch }]));
  const rent = (deeds: Record<number, Deed>, tile: number, factor?: number) => rentOf(classic, deeds, tile, 7, factor);
  assert.equal(rent({}, 39), 0);
  assert.equal(rent(own(1, [37]), 37), 35);
  assert.equal(rent(own(1, [37, 39]), 37), 70, "komplette Gruppe zahlt doppelt");
  assert.equal(rent({ ...own(1, [37]), ...own(1, [39], { level: 1 }) }, 39), 200);
  assert.equal(rent(own(1, [37, 39], { level: 5 }), 39), 2000);
  assert.equal(rent({ ...own(1, [37]), ...own(1, [39], { mortgaged: true }) }, 39), 0);
  assert.deepEqual([[5], [5, 15], [5, 15, 25], [5, 15, 25, 35]].map((tiles) => rent(own(1, tiles), 5)), [25, 50, 100, 200]);
  assert.equal(rent(own(1, [5, 15]), 5, 2), 100, "Karte verdoppelt");
  assert.deepEqual([rent(own(1, [12]), 12), rent(own(1, [12, 28]), 12)], [28, 70]);
  assert.deepEqual([redeemCost(classic, 1), redeemCost(classic, 5), redeemCost(classic, 12)], [33, 110, 83], "10 % aufgerundet");
  // Geld + 60 + 60 + zwei Häuser + halber Bahnhof
  assert.equal(worth(classic, { ...own(1, [1, 3], { level: 1 }), ...own(1, [5], { mortgaged: true }), ...own(2, [39]) }, 1, 100), 420);
});

test("Zug: kaufen, Miete kassieren, Gehalt über Los, fremde und veraltete Befehle bleiben wirkungslos", (t) => {
  const { game, act, roll, tv, cash, own, turn, put, can } = table(t);
  assert.deepEqual([tv().phase, tv().actor, cash(1)], ["turn", 1, 1500]);
  act(2, { type: "roll" });
  game.act(1, tv().step - 1, { type: "roll" });
  for (const junk of [null, 7, {}, { type: "build", tile: 99, to: 1 }, { type: "offer", to: 2, give: { tiles: "x" } }]) game.act(1, tv().step, junk);
  assert.equal(tv().phase, "turn");

  assert.equal(roll(2, 4), "buy");
  act(2, { type: "buy" });
  assert.equal(can(2).buy, undefined);
  act(1, { type: "buy" });
  assert.deepEqual([cash(1), tv().deeds[6]], [1400, { owner: 1, level: 0 }]);

  own(1, [8, 9]);
  turn(2);
  assert.equal(roll(2, 4), "manage");
  assert.deepEqual([cash(1), cash(2)], [1412, 1488], "doppelte Grundmiete der ganzen Gruppe");
  own(1, [6], { mortgaged: true });
  turn(3);
  roll(2, 4);
  assert.equal(cash(3), 1500, "keine Miete bei Hypothek");

  put(1, { tile: 38 });
  own(1, [1]);
  turn(1);
  assert.equal(roll(1, 2), "manage");
  assert.equal(cash(1), 1612, "Gehalt genau einmal");
});

test("Bauen und Rückbau nur gleichmäßig, Hypothek erst ohne Gebäude, Ablösen mit 10 %", (t) => {
  const { act, own, cash, can, tv, off, game } = table(t);
  own(1, [1]);
  assert.deepEqual(can(1).build, [], "Gruppe unvollständig");
  own(1, [3]);
  act(1, { type: "build", tile: 1, to: 1 });
  act(1, { type: "build", tile: 1, to: 2 });
  assert.deepEqual([tv().deeds[1].level, can(1).build], [1, [3]], "erst Kiesweg nachziehen");
  act(1, { type: "build", tile: 3, to: 1 });
  act(1, { type: "build", tile: 3, to: 1 });
  assert.deepEqual([tv().deeds[3].level, cash(1)], [1, 1400], "Doppeltipp baut nur einmal");
  for (let level = 2; level <= 5; level++) for (const tile of [1, 3]) act(1, { type: "build", tile, to: level });
  assert.deepEqual([tv().deeds[1].level, tv().deeds[3].level, cash(1), can(1).build], [5, 5, 1000, []]);

  assert.deepEqual(can(1).mortgage, []);
  assert.equal(mortgageBlock(classic, tv().deeds, 1, 1)?.why, "built");
  act(1, { type: "sell", tile: 1, to: 4 });
  act(1, { type: "sell", tile: 1, to: 3 });
  assert.deepEqual([tv().deeds[1].level, cash(1), can(1).sell], [4, 1025, [3]], "halber Preis zurück, dann erst Kiesweg");

  // Auch außerhalb des eigenen Zugs, aber nicht mit fremdem Besitz oder ohne Fernseher.
  own(2, [5]);
  act(1, { type: "mortgage", tile: 5 });
  off.add(0);
  act(2, { type: "mortgage", tile: 5 });
  assert.equal(game.view(1).deeds[5].mortgaged, undefined);
  off.delete(0);
  act(2, { type: "mortgage", tile: 5 });
  assert.deepEqual([tv().deeds[5].mortgaged, cash(2)], [true, 1600]);
  act(2, { type: "redeem", tile: 5 });
  assert.deepEqual([tv().deeds[5].mortgaged, cash(2)], [undefined, 1490]);
});

test("Auktion: Zielbetrag, Bargeldgrenze, Passen, Zuschlag und Ablauf ohne Gebot", (t) => {
  const { act, roll, tv, cash, calm, skip, put, turn } = table(t);
  roll(1, 2);
  act(1, { type: "decline" });
  const { n } = tv().auction!;
  assert.deepEqual([tv().phase, tv().auction?.active], ["auction", [1, 2, 3]]);
  act(2, { type: "bid", n, to: 5 });
  act(2, { type: "bid", n: n - 1, to: 50 });
  assert.equal(tv().auction?.leader, undefined, "unter dem Mindestgebot oder zu einer alten Auktion");
  act(2, { type: "bid", n, to: 50 });
  act(3, { type: "bid", n, to: 50 });
  assert.deepEqual([tv().auction?.price, tv().auction?.leader, tv().clock?.left], [50, 2, bidMs], "das zweite gleiche Gebot verfällt");
  act(2, { type: "bid", n, to: 100 });
  act(3, { type: "bid", n, to: 1501 });
  assert.equal(tv().auction?.price, 50, "nicht gegen sich selbst, nicht über das Bargeld hinaus");
  act(1, { type: "pass", n });
  act(1, { type: "bid", n, to: 200 });
  act(3, { type: "bid", n, to: 60 });
  assert.equal(tv().auction?.leader, 3, "gepasst gilt bis zum Ende");
  act(2, { type: "pass", n });
  assert.deepEqual([tv().deeds[3], cash(3), cash(2)], [{ owner: 3, level: 0 }, 1440, 1500]);
  assert.equal(calm(), "manage");

  // Zu wenig Geld führt direkt in die Auktion, ohne Gebot bleibt das Feld frei.
  put(2, { cash: 40 });
  turn(2);
  assert.equal(roll(2, 4), "auction");
  skip(phaseMs.auction);
  assert.deepEqual([tv().notice?.kind, tv().deeds[6]], ["unsold", undefined]);
});

test("Handel: annehmen, ablehnen, erneute Prüfung beim Annehmen und höchstens drei Angebote", (t) => {
  const { act, own, put, tv, cash, calm, skip, can, seat } = table(t);
  own(1, [1]);
  own(1, [6, 8, 9], { level: 1 });
  own(2, [3]);
  put(1, { pardons: 1 });
  const offer = (give: Partial<Bundle>, get: Partial<Bundle>, from = 1, to = 2) =>
    act(from, { type: "offer", to, give: bundle(give), get: bundle(get) });
  offer({ tiles: [1] }, {});
  offer({ tiles: [3] }, { cash: 10 });
  offer({ tiles: [6] }, { cash: 10 });
  offer({ cash: 1501 }, { tiles: [3] });
  offer({ cash: 10 }, { tiles: [1] }, 2, 1);
  assert.equal(tv().phase, "turn", "einseitig, fremd, bebaute Gruppe, zu teuer, nicht am Zug");

  skip(5000);
  offer({ tiles: [1] }, { tiles: [3] });
  assert.deepEqual([tv().phase, can(1).withdraw, can(2).answer, can(3).answer], ["trade", true, true, undefined]);
  assert(!can(1).mortgage.includes(1), "Angebotenes ist gesperrt");
  act(3, { type: "answer", n: tv().trade!.n, accept: true });
  skip(phaseMs.trade);
  assert.equal(tv().notice?.kind, "refuse", "keine Antwort heißt nein");
  assert.equal(calm(), "turn");
  assert.equal(tv().clock?.left, phaseMs.turn - 5000, "zurück mit der alten Restzeit");

  offer({ tiles: [1], cash: 100, pardons: 1 }, { tiles: [3] });
  act(2, { type: "answer", n: tv().trade!.n, accept: true });
  assert.deepEqual([tv().deeds[1].owner, tv().deeds[3].owner, cash(1), cash(2)], [2, 1, 1400, 1600]);
  assert.deepEqual([seat(1).pardons, seat(2).pardons], [0, 1]);
  calm();

  offer({ tiles: [3] }, { cash: 500 });
  put(2, { cash: 499 });
  act(2, { type: "answer", n: tv().trade!.n, accept: true });
  assert.deepEqual([tv().notice?.kind, tv().deeds[3].owner, cash(2)], ["void", 1, 499]);
  calm();
  assert.equal(can(1).partners, undefined, "drei Angebote je Zug");
});

test("Gefängnis: dritter Pasch, drei Versuche, Pasch, Kaution und Karte", (t) => {
  const { act, roll, turn, put, tv, cash, seat, calm } = table(t);
  assert.equal(roll(2, 2), "turn", "nach dem Pasch noch einmal");
  assert.equal(cash(1), 1300, "Steuer");
  roll(3, 3);
  roll(4, 4);
  assert.deepEqual([seat(1).tile, seat(1).jail, tv().actor, tv().phase], [10, 0, 2, "turn"], "der Zug ist vorbei");

  for (const tries of [1, 2]) {
    turn(1);
    assert.equal(roll(1, 2), "manage");
    assert.deepEqual([seat(1).tile, seat(1).jail], [10, tries]);
  }
  turn(1);
  assert.equal(roll(1, 2), "buy");
  assert.deepEqual([seat(1).tile, seat(1).jail, cash(1)], [13, undefined, 1250], "Pflichtkaution, dann mit diesem Wurf gezogen");

  put(1, { tile: 10, jail: 0 });
  turn(1);
  roll(2, 2);
  act(1, { type: "buy" });
  assert.deepEqual([seat(1).tile, seat(1).jail], [14, undefined]);
  assert.equal(calm(), "manage", "ein befreiender Pasch gibt keinen weiteren Wurf");

  const before = cash(1);
  put(1, { tile: 10, jail: 1 });
  turn(1);
  act(1, { type: "bail" });
  assert.deepEqual([tv().phase, seat(1).jail, cash(1)], ["turn", undefined, before - 50]);
  put(1, { tile: 10, jail: 1, pardons: 1 });
  turn(1);
  act(1, { type: "pardon" });
  assert.deepEqual([tv().phase, seat(1).jail, seat(1).pardons, cash(1)], ["turn", undefined, 0, before - 50]);
});

test("Schulden: Rückbau und Begleichen, Notverkauf nach Ablauf, Bankrott an Spieler und Bank", (t) => {
  const { act, own, put, turn, roll, tv, cash, skip, can, calm, seat } = table(t);
  // Miete 50 auf Feld 39
  const owe = (money: number) => {
    put(1, { cash: money, tile: 36 });
    turn(1);
    assert.equal(roll(1, 2), "debt");
  };
  own(2, [39]);
  own(1, [1, 3], { level: 1 });
  owe(10);
  assert.deepEqual([tv().debt?.amount, tv().debt?.to, can(1).pay, can(1).build], [50, 2, undefined, []]);
  act(1, { type: "sell", tile: 1, to: 0 });
  act(1, { type: "pay" });
  assert.equal(tv().phase, "debt", "35 reichen nicht");
  act(1, { type: "sell", tile: 3, to: 0 });
  act(1, { type: "pay" });
  assert.deepEqual([cash(1), cash(2)], [10, 1550]);
  assert.equal(calm(), "manage");

  own(1, [1, 3], { level: 1 });
  owe(0);
  skip(phaseMs.debt);
  assert.deepEqual([cash(1), cash(2), tv().deeds[1].level, tv().deeds[1].mortgaged], [0, 1600, 0, undefined], "Notverkauf nur so weit wie nötig");

  own(1, [1, 3], { level: 2 });
  own(1, [5], { mortgaged: true });
  owe(7);
  act(1, { type: "bankrupt" });
  assert.deepEqual([seat(1).out, cash(1), cash(2)], [1, 0, 1707], "Geld und halbe Baukosten");
  assert.deepEqual([tv().deeds[1], tv().deeds[5]], [{ owner: 2, level: 0 }, { owner: 2, level: 0, mortgaged: true }]);
  calm();
  assert.equal(tv().actor, 2, "der Zug endet");

  own(3, [15], { mortgaged: true });
  put(3, { cash: 100, tile: 1 });
  turn(3);
  assert.equal(roll(1, 2), "debt");
  act(3, { type: "bankrupt" });
  assert.equal(tv().deeds[15], undefined, "fällt frei an die Bank zurück");
  assert.deepEqual([tv().phase, tv().reason, tv().results?.map((r) => [r.seat, r.rank])], ["finished", "last", [[2, 1], [3, 2], [1, 3]]]);
});

test("Schuldenfolge einer Karte: Beide zahlen nacheinander, auch ohne am Zug zu sein", (t) => {
  const { roll, act, tv, calm, cash, seat } = table(t, { chance: four({ type: "each", amount: 2000 }) });
  assert.equal(roll(3, 4), "card");
  act(1, { type: "next" });
  assert.equal(calm(), "debt");
  assert.equal(tv().debt?.seat, 2);
  act(2, { type: "bankrupt" });
  assert.equal(calm(), "debt");
  assert.deepEqual([tv().debt?.seat, seat(2).out, cash(1)], [3, 1, 3000]);
  act(3, { type: "bankrupt" });
  assert.deepEqual([tv().phase, cash(1)], ["finished", 4500]);
});

test("Turbo: zwei Startstraßen ohne komplette Gruppe, Auswertung nach dem Rundenlimit", (t) => {
  const { tv, skip, act, game, own } = table(t, { mode: "turbo", rules: { turboRoundLimit: 1 } });
  assert.deepEqual([tv().phase, tv().rounds, tv().lastRound], ["intro", 1, true]);
  for (const { seat, cash } of tv().seats) {
    const mine = Object.entries(tv().deeds).filter(([, deed]) => deed.owner === seat);
    assert.deepEqual([mine.length, cash], [2, 1500]);
    const groups = mine.map(([tile]) => (classic.tiles[Number(tile)] as { group: string }).group);
    assert.notEqual(groups[0], groups[1]);
  }
  skip(phaseMs.intro);
  // Alle lassen ihre Zeit verstreichen, die Fristen spielen die Runde zu Ende.
  for (let minute = 0; minute < 30 && tv().phase !== "finished"; minute++) skip(60_000);
  assert.deepEqual([tv().reason, tv().round], ["rounds", 1]);

  // „Partie auswerten“ steht nur dem Host zu und gilt in jeder Phase.
  const next = new Monopoly(() => people(2), () => undefined, () => true, game.carry(), { rng: seeded(1), editions: [classic], assets: () => noAssets });
  t.after(() => next.dispose());
  assert.deepEqual(next.view(0).setup, { edition: "classic", mode: "turbo" });
  next.act(0, 0, { type: "begin" });
  next.act(1, next.step, { type: "evaluate" });
  assert.notEqual(next.phase, "finished");
  next.act(0, -1, { type: "evaluate" });
  assert.equal(next.view(0).reason, "evaluated");
  own(1, [1]);
  act(1, { type: "roll" });
  assert.equal(tv().phase, "finished");
});

// ---------- Ausfälle ----------

test("Ohne Fernseher stehen Zug, Auktion, Handel und Schulden mit ihrer Restzeit still", (t) => {
  const { off, skip, tv, act, roll, own, put, turn, calm, can, calls, game } = table(t);
  const hold = (phase: MonopolyView["phase"]) => {
    skip(1000);
    const { step, clock } = tv();
    off.add(0);
    skip(200_000);
    const now = tv();
    assert.deepEqual(monopolyCues(now, now), [], "der wiederverbundene Fernseher spielt nichts nach");
    assert.deepEqual([now.phase, now.paused, now.step, now.clock], [phase, true, step, clock]);
    for (const seat of [1, 2, 3]) assert.deepEqual(can(seat), { build: [], sell: [], mortgage: [], redeem: [] });
    off.delete(0);
    skip(100);
    assert.deepEqual([tv().paused, tv().clock?.left], [false, clock!.left - 100]);
  };
  hold("turn");
  own(1, [1]);
  act(1, { type: "offer", to: 2, give: bundle({ tiles: [1] }), get: bundle({ cash: 50 }) });
  hold("trade");
  act(1, { type: "withdraw", n: tv().trade!.n });
  calm();
  roll(2, 4);
  act(1, { type: "decline" });
  hold("auction");
  skip(phaseMs.auction);
  own(2, [39]);
  put(3, { cash: 0, tile: 36 });
  own(3, [5]);
  turn(3);
  roll(1, 2);
  hold("debt");

  game.dispose();
  const { notify } = calls;
  skip(600_000);
  assert.equal(calls.notify, notify, "nach dispose() läuft kein Takt mehr");
});

test("Autopilot: nach 10 s würfeln, nicht kaufen, passen, beenden; Rückkehr setzt die Frist zurück", (t) => {
  const { off, skip, tv, act, dice, seat, cash, calm } = table(t);
  off.add(1);
  skip(awayMs - 100);
  off.delete(1);
  skip(100);
  off.add(1);
  dice.push(1, 2);
  skip(awayMs - 100);
  assert.deepEqual([tv().phase, seat(1).auto], ["turn", undefined], "die Frist begann von vorn");
  skip(100);
  assert.deepEqual([tv().phase, seat(1).auto], ["rolling", true]);
  assert.equal(calm(), "buy");
  skip(pilotMs - 200); // der Takt des Phasenwechsels zählt schon mit
  assert.equal(tv().phase, "buy", "auch der Autopilot lässt Zeit zum Hinsehen");
  skip(100);
  assert.equal(tv().phase, "auction");
  skip(pilotMs);
  const { n, passed } = tv().auction!;
  assert.deepEqual(passed, [1]);
  for (const seat of [2, 3]) act(seat, { type: "pass", n });
  assert.equal(calm(), "manage");
  skip(pilotMs);
  assert.deepEqual([tv().phase, tv().actor, cash(1)], ["turn", 2, 1500]);
  assert.deepEqual(tv().deeds, {});
});

test("Autopilot: Angebote ablehnen, Gefängnis absitzen, Schulden schrittweise tilgen und übergeben", (t) => {
  const { off, skip, tv, act, own, put, turn, roll, dice, seat, calm, cash, can } = table(t);
  own(1, [1]);
  act(1, { type: "offer", to: 2, give: bundle({ tiles: [1] }), get: bundle({ cash: 50 }) });
  off.add(2);
  skip(awayMs);
  assert.equal(tv().notice?.kind, "refuse");
  assert.equal(calm(), "turn");
  assert.deepEqual(can(1).partners, [3], "Getrennte bekommen keine Angebote");

  // Dritter Versuch im Gefängnis: Pflichtkaution, danach steht der Verkauf an.
  put(2, { cash: 10, tile: 10, jail: 2 });
  own(2, [5, 15]);
  own(2, [6, 8, 9], { level: 1 });
  dice.push(1, 2);
  turn(2);
  skip(pilotMs);
  assert.equal(tv().phase, "rolling");
  assert.equal(calm(), "debt");
  skip(pilotMs);
  assert.deepEqual([tv().phase, cash(2)], ["debt", 110], "erst eine Hypothek");
  skip(pilotMs);
  assert.deepEqual([tv().notice?.kind, cash(2)], ["bail", 60]);
  calm();

  // Rückkehr mitten in den Schulden: Die Person entscheidet selbst weiter, mit der Restzeit.
  own(3, [39]);
  own(3, [37]);
  put(2, { cash: 0, tile: 36 });
  own(2, [5, 15], { mortgaged: true });
  turn(2);
  off.delete(2);
  roll(1, 2);
  off.add(2);
  skip(awayMs);
  const [money, left] = [cash(2), tv().clock!.left];
  assert(money > 0 && money < 100);
  off.delete(2);
  skip(5000);
  assert.deepEqual([tv().phase, cash(2), tv().clock?.left, seat(2).auto], ["debt", money, left - 5000, undefined]);
  assert.equal(can(2).bankrupt, true);

  // Reicht alles nicht, meldet der Autopilot Bankrott an, statt die Partie aufzuhalten.
  off.add(2);
  own(2, [6, 8, 9], { mortgaged: true });
  put(2, { cash: 0 });
  skip(awayMs);
  assert.equal(seat(2).out, 1);
  calm();
  assert.equal(tv().actor, 3);
});

test("Ist kein Mensch mehr verbunden, wartet die Partie, statt mit Bots zu Ende zu laufen", (t) => {
  const { off, skip, tv, act } = table(t, { bots: [3] });
  off.add(1);
  off.add(2);
  skip(120_000);
  assert.deepEqual([tv().phase, tv().paused, tv().clock?.left], ["turn", true, phaseMs.turn]);
  off.delete(2);
  skip(awayMs);
  assert.equal(tv().phase, "rolling", "ein Mensch genügt, der Autopilot spielt für den anderen");
  off.add(2);
  act(0, { type: "evaluate" });
  assert.equal(tv().phase, "finished", "auswerten geht auch in der Pause");
});

// ---------- Geheimhaltung und Bots ----------

test("Zero-Leak: Stapel, Würfel und Entwürfe stehen in keiner Ansicht", (t) => {
  const first = table(t);
  const { game, act, skip, dice, tv } = first;
  const all = () => [0, 1, 2, 3, 4].map((seat) => ({ ...game.view(seat), id: "" }));

  // Der nächste Wurf entsteht erst beim Würfeln, Handys sehen ihn erst, wenn die Figur zieht.
  dice.push(3, 4);
  skip(5000);
  assert.equal(dice.length, 2);
  act(1, { type: "roll" });
  assert.deepEqual(tv().dice, [3, 4]);
  for (const seat of [1, 2, 3, 4]) assert.equal(game.view(seat).dice, null);
  first.calm();
  assert.deepEqual(game.view(2).dice, [3, 4]);
  first.turn(1);

  // Ein Entwurf, der kein gültiges Angebot ist, hinterlässt keine Spur.
  const before = all();
  act(1, { type: "offer", to: 2, give: bundle({ cash: 77 }), get: bundle({ tiles: [39] }) });
  act(2, { type: "offer", to: 1, give: bundle({ cash: 77 }), get: bundle({ cash: 1 }) });
  assert.deepEqual(all(), before);
});

test("Zero-Leak: Anders gemischte Stapel ergeben bis zur gezogenen Karte dieselben Ansichten", (t) => {
  const play = (spare: (max: number) => number) => {
    const one = table(t, { spare });
    const seen: unknown[] = [];
    const look = () => seen.push(...[0, 1, 2, 3, 4].map((seat) => ({ ...one.game.view(seat), id: "" })));
    look();
    one.roll(2, 4);
    look();
    one.act(1, { type: "buy" });
    one.calm();
    look();
    one.turn(2);
    one.roll(3, 4);
    const text = one.tv().card!.text;
    one.game.dispose();
    t.mock.timers.reset();
    return { seen, text };
  };
  const a = play(() => 0);
  const b = play((max) => (max === 3 ? 0 : max - 1));
  assert.deepEqual(a.seen, b.seen);
  assert.notEqual(a.text, b.text);
});

test("Bots spielen nur mit ihrer eigenen Ansicht, dabei verrät keine Ansicht eine fremde Karte", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const texts = [...classic.cards.chance, ...classic.cards.chest].map((card) => cardText(classic, card));
  const kinds = new Set<string>();
  // Mit wenig Startgeld kommen auch Auktionen und Schulden vor.
  const edition = { ...classic, rules: { ...classic.rules, cash: 500 } };
  const game: Monopoly = new Monopoly(
    () => people(3),
    () => {
      for (const seat of [0, 1, 2, 3, 4]) {
        const view = game.view(seat);
        const json = JSON.stringify(view);
        for (const text of texts) if (text !== view.card?.text) assert(!json.includes(text), `Platz ${seat} sieht: ${text}`);
        if (seat && view.phase === "rolling") assert.equal(view.dice, null);
        assert.equal(view.assets === undefined, seat !== 0);
        for (const s of view.seats) assert(s.cash >= 0);
      }
    },
    () => true,
    undefined,
    { rng: seeded(4), editions: [edition], assets: () => noAssets },
  );
  t.after(() => game.dispose());
  game.act(0, 0, { type: "begin" });
  const seats = [1, 2, 3].map((seat) => ({ seat, memory: bot.memory() }));
  for (let second = 0; second < 1800 && game.round < 8 && game.phase !== "finished"; second++) {
    t.mock.timers.tick(1000);
    for (const { seat, memory } of seats) {
      const context = { game: game.view(seat), seat, memory } as Parameters<typeof bot.act>[0];
      const cue = bot.cue(context);
      const action = bot.act(context);
      assert.equal(!!cue, !!action);
      if (!action) continue;
      const [event, id, step, move] = action as ["monopoly", string, number, MonopolyAction];
      assert.deepEqual([event, id], ["monopoly", game.id]);
      const before = JSON.stringify(game.view(seat));
      game.act(seat, step, move);
      assert.notEqual(JSON.stringify(game.view(seat)), before, "wirkungslos: " + JSON.stringify(move));
      kinds.add(move.type);
    }
  }
  assert(game.round >= 8 || game.phase === "finished");
  for (const kind of ["roll", "buy", "end", "bid", "pass"]) assert(kinds.has(kind), kind + " kam nie vor");
});

// ---------- Über echte Verbindungen ----------

test("Socket: Rückkehr auf den eigenen Platz, Pause des Fernsehers und Ende ohne Nachzügler", { timeout: 20_000 }, async (t) => {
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
    const socket: Socket<ServerEvents, ClientEvents> = io("http://127.0.0.1:" + port, { forceNew: true, reconnection: false });
    sockets.push(socket);
    const reply = await socket.timeout(3000).emitWithAck("enter", action);
    assert(!("error" in reply));
    const client = { socket, token: reply.token, view: reply.view as View, views: 0 };
    socket.on("view", (view) => {
      client.view = view;
      client.views++;
    });
    return client;
  }
  const wait = (check: () => void) => t.waitFor(check, { timeout: 5000 });
  let host = await enter({ type: "create" });
  let ada = await enter({ type: "join", code: host.view.code, name: "Ada" });
  const ben = await enter({ type: "join", code: host.view.code, name: "Ben" });
  const online = () => ben.view.monopoly?.seats.map((s) => s.online);
  host.socket.emit("start", null, "monopoly");
  await wait(() => assert.equal(host.view.monopoly?.phase, "setup"));
  const { id } = host.view.monopoly!;
  host.socket.emit("monopoly", id, 0, { type: "begin" });
  await wait(() => assert.deepEqual([ben.view.monopoly?.phase, online()], ["intro", [true, true]]));

  // Neue Verbindung, während die alte noch steht: Deren spätes Ende meldet niemanden ab.
  const old = ada;
  ada = await enter({ type: "resume", token: old.token });
  await wait(() => assert.equal(old.socket.connected, false));
  assert.equal(ada.view.monopoly?.me?.seat, 1);
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.deepEqual(online(), [true, true]);
  ada.socket.disconnect();
  await wait(() => assert.deepEqual(online(), [false, true]));
  ada = await enter({ type: "resume", token: old.token });
  await wait(() => assert.deepEqual(online(), [true, true]));

  host.socket.disconnect();
  await wait(() => assert.equal(ben.view.monopoly?.paused, true));
  const { left } = ben.view.monopoly!.clock!;
  await new Promise((resolve) => setTimeout(resolve, 400));
  host = await enter({ type: "resume", token: host.token });
  const back = host.view.monopoly!;
  assert.deepEqual([back.id, back.paused], [id, false]);
  assert(left - back.clock!.left <= 200, "die Pause kostet keine Zeit");

  host.socket.emit("leave", id);
  await wait(() => assert(!host.view.monopoly && !ada.view.monopoly && !ben.view.monopoly));
  const { views } = host;
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(host.views, views);
});
