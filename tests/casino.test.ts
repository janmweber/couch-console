// Sofa-Casino (Spec: docs/casino-spec.md): Konten, Abend, Auszahlungen, Zero-Leak und Ausfälle.
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { io, type Socket } from "socket.io-client";
import { pausableClock, smoothClock } from "../src/client/casino/clock.ts";
import { resolveMusic } from "../src/client/music.ts";
import { Casino, type Person } from "../src/server/casino/casino.ts";
import { blackjack } from "../src/server/casino/games/blackjack.ts";
import { crash } from "../src/server/casino/games/crash.ts";
import { derby } from "../src/server/casino/games/derby.ts";
import { roulette } from "../src/server/casino/games/roulette.ts";
import type { TableCtx } from "../src/server/casino/games/types.ts";
import { Ledger, net } from "../src/server/casino/ledger.ts";
import { attachLobby } from "../src/server/lobby.ts";
import type { Rng } from "../src/server/tavern/rng.ts";
import type { BlackjackView } from "../src/shared/casino/blackjack.ts";
import { countdownMs, multiplierAt, type CrashView } from "../src/shared/casino/crash.ts";
import { gateMs, type DerbyView } from "../src/shared/casino/derby.ts";
import { outsideSpots, quoteOf, spinMs, spots, wheel, type RouletteView } from "../src/shared/casino/roulette.ts";
import {
  autoMs,
  awayBetMs,
  awayFlightMs,
  awayTurnMs,
  exitMs,
  payoutOf,
  type CasinoAction,
  type CasinoSetup,
  type CasinoView,
  type TableKind,
  type TableView,
} from "../src/shared/casino/types.ts";
import type { ClientEvents, ServerEvents, View } from "../src/shared/protocol.ts";
import { fullRanks, suits, type TableRank } from "../src/shared/tavern/deck.ts";

const tickMs = 100;

// Zufall nach Drehbuch: erst die vorgegebenen Werte, danach immer 0. Zu große Werte werden der höchste erlaubte.
function rigged() {
  let queue: number[] = [];
  return {
    int: (max: number) => Math.min(max - 1, queue.shift() ?? 0),
    feed(values: number[]) {
      queue = [...values];
    },
  };
}
const numberFeed = (n: number) => [wheel.indexOf(n)];
// Absturzpunkt in Hundertsteln: crash = floor(96 000 000 / (1 000 000 − u))
const crashFeed = (crash100: number) => [1_000_000 - Math.floor(96_000_000 / crash100)];
// Drehbuch fürs Mischen, damit die Karten in dieser Reihenfolge vom Stapel kommen.
function deckFeed(ranks: TableRank[]) {
  const out = suits.flatMap((suit) => fullRanks.map((rank) => ({ rank, suit })));
  const rest = [...out];
  const wanted = ranks.map((rank) => rest.splice(rest.findIndex((c) => c.rank === rank), 1)[0]);
  const feed: number[] = [];
  for (let i = out.length - 1; i > 0; i--) {
    const card = wanted[out.length - 1 - i];
    const j = card ? out.indexOf(card) : i;
    [out[i], out[j]] = [out[j], out[i]];
    feed.push(j);
  }
  return feed;
}

const mocked = new WeakSet<TestContext>();
// Abend mit `count` Personen auf den Plätzen 1…n. `on` sind die verbundenen Plätze, 0 ist der Fernseher.
function evening(t: TestContext, count: number, setup?: Partial<CasinoSetup>) {
  if (!mocked.has(t)) t.mock.timers.enable({ apis: ["setInterval"] });
  mocked.add(t);
  const people: Person[] = [];
  const on = new Set([0]);
  const arrive = (seat: number) => {
    people.push({ seat, name: "P" + seat, character: seat - 1 });
    on.add(seat);
  };
  for (let seat = 1; seat <= count; seat++) arrive(seat);
  const rng = rigged();
  const full: CasinoSetup = { credit: 1000, extra: 500, interest: 0, auto: true, ...setup };
  const seen = { notes: 0 };
  const game = new Casino(() => people, () => seen.notes++, (seat) => on.has(seat), full, rng);
  t.after(() => game.dispose());
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += tickMs) t.mock.timers.tick(tickMs);
  };
  const until = (done: () => boolean) => {
    for (let i = 0; i < 1200 && !done(); i++) pass(tickMs);
    assert(done(), "Zustand nicht erreicht");
  };
  const act = (seat: number, action: CasinoAction, step = game.step) => game.act(seat, step, action);
  const view = (seat = 0) => game.view(seat);
  const table = (seat = 0) => view(seat).table!;
  const stage = () => game.table?.stage;
  const beat = () => table().game.beat?.name;
  const account = (seat: number) => view().accounts.find((a) => a.seat === seat)!;
  const bet = (seat: number, spot: string, amount: number | "max") => act(seat, { type: "place", spot, amount });
  const ready = (seat: number) => act(seat, { type: "ready", ready: true });
  const sit = (kind: TableKind) => act(0, { type: "table", table: kind });
  // Setzt je Platz einen Zettel und schließt die Setzphase.
  const stake = (slips: Record<number, [spot: string, amount: number]>) => {
    for (const [seat, [spot, amount]] of Object.entries(slips)) bet(Number(seat), spot, amount);
    for (const { seat } of game.ledger.accounts) ready(seat);
    assert.equal(stage(), "play");
  };
  // Bringt ein Konto über eine gebuchte Runde auf einen festen Stand.
  const fund = (seat: number, chips: number) => {
    const all = game.ledger.chips(seat);
    assert(game.ledger.bind(seat, all));
    game.ledger.settle(new Map([[seat, chips]]));
  };
  act(0, { type: "open" });
  assert.equal(game.phase, "lounge");
  return { game, on, rng, seen, arrive, pass, until, act, view, table, stage, beat, account, bet, ready, sit, stake, fund };
}

const gameOf = <T extends TableView>(view: CasinoView) => view.table!.game as T;
// Ansicht ohne die zufällige ID, für Vergleiche zweier Partien.
const bare = (view: CasinoView) => JSON.stringify({ ...view, id: "" });

// ---------- Konten ----------

test("Konten: binden, buchen, abbrechen, Nachkredit mit und ohne Zins", () => {
  const ledger = new Ledger(1000);
  const account = (seat: number) => ledger.accounts.find((a) => a.seat === seat)!;
  assert(ledger.open(1) && ledger.open(2));
  assert.equal(ledger.open(1), false, "je Platz nur ein Konto");

  assert(ledger.bind(1, 400));
  assert.deepEqual([ledger.chips(1), ledger.free(1), net(account(1))], [1000, 600, 0], "gebunden, nicht abgebucht");
  for (const bad of [610, 0, -10, 0.5, NaN, Infinity]) assert.equal(ledger.bind(1, bad), false);
  ledger.release();
  assert.deepEqual([ledger.free(1), account(1).roundsPlayed, account(1).totalWagered], [1000, 0, 0]);

  ledger.bind(1, 400);
  assert.deepEqual(ledger.settle(new Map([[1, 800]])), [{ seat: 1, stake: 400, payout: 800 }]);
  assert.deepEqual(ledger.settle(new Map([[1, 800]])), [], "keine zweite Buchung");
  assert.deepEqual([ledger.chips(1), account(1).biggestWin, account(1).totalWagered], [1400, 400, 400]);

  assert.equal(ledger.credit(1, 500, 0), false, "nur für Pleitiers");
  ledger.bind(1, 1400);
  assert.equal(ledger.canCredit(1), false, "nicht mit laufendem Einsatz");
  ledger.settle(new Map());
  assert(ledger.credit(1, 500, 0));
  assert.equal(ledger.credit(1, 500, 0), false, "Doppeltipp");
  assert.deepEqual([ledger.chips(1), account(1).extraCreditTaken, net(account(1))], [500, 500, -1000]);

  // Rest von 5 Chips bleibt stehen, 10 % Zins erhöhen nur die Schuld.
  ledger.bind(2, 995);
  ledger.settle(new Map());
  assert(ledger.credit(2, 500, 10));
  assert.deepEqual([ledger.chips(2), account(2).extraCreditTaken, net(account(2))], [505, 550, -1045]);
  assert.equal(ledger.summary().house + net(account(1)) + net(account(2)), 0);
});

test("Kassensturz: Ränge bei Gleichstand, Haus und Auszeichnungen", () => {
  const ledger = new Ledger(1000);
  for (const seat of [1, 2, 3, 4]) ledger.open(seat);
  assert.deepEqual(ledger.summary().awards, [], "ohne Runde keine Titel");
  for (const seat of [1, 2, 3, 4]) ledger.bind(seat, 1000);
  ledger.settle(new Map([[1, 1500], [3, 1500], [4, 1200]]));
  ledger.credit(2, 500, 10);
  const { ranks, house, awards } = ledger.summary();
  assert.deepEqual(ranks, [
    { seat: 1, rank: 1 },
    { seat: 3, rank: 1 },
    { seat: 4, rank: 3 },
    { seat: 2, rank: 4 },
  ]);
  assert.equal(house, -(500 + 500 + 200 - 1050));
  assert.deepEqual(awards, [
    { kind: "roller", seats: [1, 3], value: 500 },
    { kind: "debt", seats: [2], value: 550 },
    { kind: "lucky", seats: [1, 3], value: 500 },
  ]);
  const solo = new Ledger(1000);
  solo.open(1);
  solo.bind(1, 100);
  solo.settle(new Map([[1, 200]]));
  assert.deepEqual(solo.summary().awards.map((a) => a.kind), ["lucky"]);
});

// ---------- Abend ----------

test("Einsatzzettel: Prüfung, Hauslimit, Bereit und Wiederholen", (t) => {
  const { act, bet, ready, sit, view, table, stage, until, fund, stake } = evening(t, 2, { credit: 500 });
  const slip = () => view(1).me!.slip;
  sit("roulette");
  for (const bad of [15, 5, 0, -10, 10.5, NaN, 510, "100"]) bet(1, "red", bad as number);
  for (const spot of ["n37", "r1", "__proto__", 7]) bet(1, spot as string, 10);
  assert.deepEqual(slip(), []);
  bet(1, "red", 50);
  bet(1, "n7", 10);
  bet(1, "red", 50);
  assert.deepEqual(slip(), [{ spot: "red", amount: 100 }, { spot: "n7", amount: 10 }]);
  act(1, { type: "undo" });
  assert.deepEqual(slip(), [{ spot: "red", amount: 50 }, { spot: "n7", amount: 10 }]);
  act(1, { type: "clear" });
  fund(1, 9000);
  bet(1, "red", "max");
  bet(1, "black", 10);
  assert.equal(table().limit, 5000);
  assert.deepEqual(slip(), [{ spot: "red", amount: 5000 }], "zehnfacher Startkredit");
  ready(1);
  act(1, { type: "clear" });
  assert.equal(slip()!.length, 1, "Bereit sperrt den Zettel");
  const old = view().step;
  ready(2);
  assert.equal(stage(), "play");
  until(() => stage() === "bet");
  act(1, { type: "repeat" }, old);
  assert.deepEqual(slip(), [], "veralteter Schritt");
  // Die 0 hat 5000 gekostet, der Rest reicht nicht mehr zum Wiederholen.
  assert.equal(view(1).me!.repeat, 5000);
  act(1, { type: "repeat" });
  assert.deepEqual(slip(), []);
  fund(1, 5000);
  act(1, { type: "repeat" });
  assert.deepEqual(slip(), [{ spot: "red", amount: 5000 }]);

  // Derby: genau ein Läufer je Person
  act(0, { type: "exit", to: "lounge" });
  sit("derby");
  bet(1, "r1", "max");
  bet(1, "r2", 20);
  assert.deepEqual(slip(), [{ spot: "r2", amount: 20 }]);
  stake({ 2: ["r1", 10] });
});

test("Abend: Konten überdauern Tischwechsel, Vormerkung, automatischer Start, leere und abgebrochene Runde", (t) => {
  const e = evening(t, 2);
  const { act, sit, stake, stage, table, until, pass, account, rng, game } = e;
  const chips = () => [account(1).chips, account(2).chips];
  sit("roulette");
  rng.feed(numberFeed(1));
  stake({ 1: ["red", 100], 2: ["black", 100] });
  assert.deepEqual([chips(), account(1).inPlay], [[1000, 1000], 100], "vor der Auszahlung ändert sich kein Konto");
  until(() => stage() === "payout");
  assert.deepEqual(table().results, [{ seat: 1, stake: 100, payout: 200 }, { seat: 2, stake: 100, payout: 0 }]);
  assert.deepEqual(chips(), [1100, 900]);
  pass(autoMs - tickMs);
  assert.equal(stage(), "payout");
  pass(tickMs);
  assert.deepEqual([stage(), table().round], ["bet", 2], "nächste Runde von selbst");

  // Abbruch nur bei offenem Ausgang, danach wartet das Spiel auf den Host.
  stake({ 1: ["red", 100] });
  act(0, { type: "void" });
  assert.deepEqual([table().outcome, chips(), account(1).inPlay], ["void", [1100, 900], 0]);
  pass(60_000);
  assert.equal(stage(), "payout");
  act(0, { type: "next" });
  rng.feed(numberFeed(2));
  stake({ 1: ["red", 100] });
  until(() => e.beat() === "drop");
  act(0, { type: "void" });
  assert.equal(stage(), "play", "die Kugel fällt schon");

  // Vorgemerkter Wechsel ist widerrufbar und folgt nach der Auszahlung.
  act(0, { type: "exit", to: "summary" });
  act(0, { type: "exit", to: null });
  assert.equal(table().exit, undefined);
  act(0, { type: "exit", to: "lounge" });
  until(() => stage() === "payout");
  pass(exitMs);
  assert.deepEqual([game.phase, chips()], ["lounge", [1000, 900]]);

  // Leere Runde zählt nirgends und hält den Automatikstart an.
  sit("crash");
  pass(20_000);
  assert.equal(table().outcome, "empty");
  pass(60_000);
  assert.deepEqual([stage(), account(1).roundsPlayed], ["payout", 2]);
  act(0, { type: "next" });
  assert.equal(table().round, 1);

  act(0, { type: "exit", to: "summary" });
  const { summary } = e.view();
  assert.deepEqual([game.leavable(), summary!.ranks[0], summary!.house], [true, { seat: 1, rank: 1 }, 100]);
  const { step } = game;
  act(1, { type: "credit" });
  pass(60_000);
  assert.equal(game.step, step);
  assert.deepEqual(game.carry(), game.setup);
});

test("Nachkredit und Nachzügler am laufenden Tisch", (t) => {
  const { act, sit, bet, ready, view, stage, account, fund, arrive, stake, until } = evening(t, 2, { interest: 10 });
  fund(1, 0);
  sit("roulette");
  ready(1); // setzt aus
  assert(view(1).me!.canCredit);
  act(1, { type: "credit" });
  act(1, { type: "credit" });
  act(2, { type: "credit" });
  const { chips, extraCreditTaken, creditCount, totalCredit, net } = account(1);
  assert.deepEqual([chips, extraCreditTaken, creditCount, totalCredit, net], [500, 550, 1, 1550, -1050]);
  assert.deepEqual(view().credit, { n: 1, seat: 1, amount: 500 });
  assert.deepEqual(view().table!.ready, [], "mit frischem Geld darf man noch setzen");

  arrive(3);
  bet(3, "red", 10);
  assert.deepEqual([view(3).me!.spectator, view().accounts.length], [true, 2]);
  stake({ 1: ["red", 100] });
  act(3, { type: "join" });
  act(3, { type: "join" });
  assert.deepEqual([view(3).me!.spectator, account(3).chips, account(3).net], [false, 1000, 0]);
  assert.equal(stage(), "play");
  until(() => stage() === "bet");
  bet(3, "red", 10);
  assert.equal(view(3).me!.slip!.length, 1);
});

// ---------- Auszahlungen ----------

const ctxOf = (rng: Rng, more?: Partial<TableCtx>): TableCtx => ({
  rng,
  free: () => 1000,
  raise: () => true,
  away: () => 0,
  ...more,
});

test("Roulette: Quoten je Feld, die 0 gewinnt nur auf ihrer Zahl", () => {
  assert.equal(new Set(wheel).size, 37);
  // Jedes Feld zahlt über alle 37 Zahlen genau 36 Einsätze zurück (97,3 %).
  for (const spot of spots) assert.equal(wheel.reduce((sum, n) => sum + quoteOf(spot, n), 0), 3600, spot);
  for (const spot of outsideSpots) assert.equal(quoteOf(spot, 0), 0, spot);
  assert.deepEqual(["n17", "d2", "black", "odd", "low", "red", "even"].map((s) => quoteOf(s, 17)), [3600, 300, 200, 200, 200, 0, 0]);
  const rng = rigged();
  rng.feed(numberFeed(17));
  const round = roulette.open(ctxOf(rng));
  round.start(new Map([
    [1, [{ spot: "n17", amount: 10 }, { spot: "red", amount: 50 }]],
    [2, [{ spot: "d2", amount: 100 }, { spot: "black", amount: 100 }]],
  ]));
  while (round.tick(tickMs) !== "done");
  assert.deepEqual([...round.payouts()], [[1, 360], [2, 500]]);
  assert.equal(payoutOf(10, 237), 23, "Bruchteile behält das Haus");
});

test("Blackjack: Auszahlungen, Verdoppeln und Croupierregeln", () => {
  // Reihenfolge der Karten: Spieler, Croupier offen, Spieler, Croupier verdeckt, dann gezogene Karten
  function play(ranks: TableRank[], moves: ("hit" | "stand" | "double")[] = []) {
    const rng = rigged();
    rng.feed(deckFeed(ranks));
    const raised: number[] = [];
    const round = blackjack.open(ctxOf(rng, { raise: (_, amount) => raised.push(amount) > 0 }));
    round.start(new Map([[1, [{ spot: "hand", amount: 100 }]]]));
    const left = [...moves];
    while (round.tick(tickMs) !== "done") {
      const { turn } = round.view(1, "play") as BlackjackView;
      if (!turn || !left.length) continue;
      assert.equal(round.act(1, { type: "hit", turn: turn.n - 1 }), false, "alter Zug");
      assert.equal(round.act(2, { type: "hit", turn: turn.n }), false, "fremde Hand");
      assert(round.act(1, { type: left.shift(), turn: turn.n }));
    }
    const { dealer } = round.view(0, "payout") as BlackjackView;
    return { payout: round.payouts().get(1), raised, dealer: dealer.length };
  }
  assert.equal(play(["ace", "9", "king", "9"]).payout, 250, "Blackjack");
  assert.equal(play(["ace", "king", "king", "ace"]).payout, 100, "Blackjack gegen Blackjack");
  assert.equal(play(["10", "ace", "queen", "king"]).payout, 0, "Croupier mit Blackjack");
  assert.equal(play(["10", "10", "8", "8"], ["stand"]).payout, 100, "Gleichstand");
  assert.deepEqual(play(["5", "6", "6", "10", "10", "king"], ["double"]), { payout: 400, raised: [100], dealer: 3 });
  assert.deepEqual(play(["10", "7", "6", "9", "king"], ["hit"]), { payout: 0, raised: [], dealer: 2 }, "überkauft");
  assert.deepEqual(play(["10", "ace", "8", "6"], ["stand"]), { payout: 200, raised: [], dealer: 2 }, "hält auf weicher 17");
  assert.equal(play(["10", "10", "7", "9"]).payout, 0, "Zeitablauf hält automatisch");
});

test("Crash: Absturz am Start, m = crash, Mond bei 50×, alle gelandet", () => {
  function launch(crash100: number, seats: number[]) {
    const rng = rigged();
    rng.feed(crashFeed(crash100));
    const round = crash.open(ctxOf(rng));
    round.start(new Map(seats.map((seat) => [seat, [{ spot: "rocket", amount: 100 }]])));
    for (let ms = 0; ms < countdownMs; ms += tickMs) round.tick(tickMs);
    const fly = (ms: number) => {
      for (let i = 0; i < ms; i += tickMs) round.tick(tickMs);
    };
    return { round, fly, end: () => (round.view(0, "play") as CrashView).end };
  }
  const flop = launch(100, [1]);
  flop.fly(tickMs);
  assert.deepEqual([flop.end(), flop.round.payouts().size], [{ how: "boom", crash100: 100, reached100: 100 }, 0]);

  const exact = launch(200, [1, 2]);
  exact.fly(6000);
  assert.equal(exact.end(), undefined, "bei m = crash fliegt sie noch");
  assert(exact.round.act(1, { type: "cashout" }));
  assert.equal(exact.round.act(1, { type: "cashout" }), false, "nur einmal");
  exact.fly(tickMs);
  assert.equal(exact.end()?.how, "boom");
  assert.equal(exact.round.act(2, { type: "cashout" }), false, "zu spät");
  assert.deepEqual([...exact.round.payouts()], [[1, 200]]);

  const moon = launch(5000, [1]);
  moon.fly(33_900);
  assert.deepEqual([moon.end()?.how, moon.round.payouts().get(1)], ["moon", 5000]);

  const safe = launch(731, [1]);
  safe.fly(3000);
  safe.round.act(1, { type: "cashout" });
  assert.deepEqual(safe.end(), { how: "safe", crash100: 731, reached100: multiplierAt(3000) });
});

test("Derby: jedes Quotenblatt zahlt rund 96 % zurück, nur der Sieger gewinnt", () => {
  for (let sheet = 0; sheet < 4; sheet++) {
    let pick = 0;
    let total = 0;
    // Die Ziehung des Siegers ist der einzige Aufruf mit so großem Bereich.
    const rng: Rng = { int: (max) => (max > 1_000_001 ? ((total = max), pick) : max === 4 && !total ? sheet : max >> 1) };
    let low = 0;
    for (let runner = 0; runner < 6; runner++) {
      total = 0;
      const round = derby.open(ctxOf(rng));
      const { odds } = round.view(0, "bet") as DerbyView;
      const weight = Math.floor(1e9 / odds[runner]);
      pick = runner % 2 ? low : low + weight - 1; // Rand des eigenen Abschnitts
      round.start(new Map(odds.map((_, i) => [i + 1, [{ spot: "r" + (i + 1), amount: 100 }]])));
      while (round.tick(tickMs) !== "done");
      const { winner, track } = round.view(0, "payout") as DerbyView;
      assert.equal(winner, runner);
      assert.deepEqual([...round.payouts().values()], odds.map((quote, i) => (i === runner ? quote : 0)));
      assert.deepEqual(track!.map((points) => points.at(-1)![0] === 1), odds.map((_, i) => i === runner));
      const rtp = (odds[runner] * weight) / total / 100;
      assert(rtp > 0.955 && rtp < 0.962, `Blatt ${sheet}: ${rtp}`);
      low += weight;
    }
    assert.equal(low, total);
  }
});

// ---------- Zero-Leak ----------

test("Zero-Leak: fremde Zettel bleiben in der Setzphase geheim", (t) => {
  const [a, b] = [evening(t, 2), evening(t, 2)];
  for (const e of [a, b]) e.sit("roulette");
  a.bet(1, "red", 100);
  b.bet(1, "n7", 500);
  b.bet(1, "black", 10);
  for (const e of [a, b]) e.ready(1);
  for (const seat of [0, 2]) assert.equal(bare(a.view(seat)), bare(b.view(seat)));
  assert.notEqual(bare(a.view(1)), bare(b.view(1)));
  assert.deepEqual([a.table().ready, a.table().stakes, a.view().me], [[1], undefined, undefined]);
});

// Zwei Partien, die sich nur im geheimen Ausgang unterscheiden, sehen bis zur Bekanntgabe gleich aus.
function twins(t: TestContext, kind: TableKind, spot: string, feeds: [number[], number[]]) {
  const pair = feeds.map((feed) => {
    const e = evening(t, 2);
    e.sit(kind);
    e.rng.feed(feed);
    e.stake({ 1: [spot, 100], 2: [spot, 100] });
    return e;
  });
  const same = (...seats: number[]) => seats.every((seat) => bare(pair[0].view(seat)) === bare(pair[1].view(seat)));
  return { pair, same, pass: pair[0].pass, until: pair[0].until };
}

test("Zero-Leak: Roulette-Zahl erst mit der Kugel, am Handy erst zur Auszahlung", (t) => {
  const { pair, same, pass, until } = twins(t, "roulette", "red", [numberFeed(1), numberFeed(2)]);
  for (let ms = 0; ms < spinMs; ms += tickMs) {
    assert(same(0, 1, 2));
    pass(tickMs);
  }
  assert.equal(gameOf<RouletteView>(pair[0].view()).number, 1);
  while (pair[0].stage() === "play") {
    assert(same(1, 2));
    assert.equal(gameOf<RouletteView>(pair[0].view(1)).number, undefined);
    pass(tickMs);
  }
  until(() => pair[0].stage() === "payout");
  assert.equal(gameOf<RouletteView>(pair[0].view(1)).number, 1);
});

test("Zero-Leak: verdeckte Karte und Reststapel beim Blackjack", (t) => {
  const open: TableRank[] = ["10", "9", "7", "8", "9"];
  const { pair, same, pass } = twins(t, "blackjack", "hand", [
    deckFeed([...open, "2", "king"]),
    deckFeed([...open, "10", "3"]),
  ]);
  while (pair[0].beat() !== "dealer") {
    assert(same(0, 1, 2));
    const { dealer, ...rest } = gameOf<BlackjackView>(pair[0].view());
    assert(dealer.length < 2 || dealer[1] === null);
    assert.deepEqual(Object.keys(rest).sort(), ["beat", "hands", "kind", "turn"]);
    pass(tickMs);
  }
  pass(1000);
  assert.equal(gameOf<BlackjackView>(pair[0].view(1)).dealer[1]?.rank, "2");
});

test("Zero-Leak: Crash-Punkt erst nach dem Flug", (t) => {
  const { pair, same, pass } = twins(t, "crash", "rocket", [crashFeed(300), crashFeed(900)]);
  for (let ms = 0; ms < countdownMs + 9000; ms += tickMs) {
    assert(same(0, 1, 2));
    assert.equal(gameOf<CrashView>(pair[0].view()).end, undefined);
    pass(tickMs);
  }
  pair[0].until(() => !!gameOf<CrashView>(pair[0].view()).end);
  assert.equal(gameOf<CrashView>(pair[0].view()).end!.crash100, 300);
  assert.equal(gameOf<CrashView>(pair[1].view()).end, undefined);
});

test("Zero-Leak: Rennverlauf höchstens eine Sekunde voraus, Sieger am Handy zuletzt", (t) => {
  const { pair, same, pass } = twins(t, "derby", "r1", [[0], [1e12]]);
  let points = 0;
  for (let ms = 0; pair[0].stage() === "play"; ms += tickMs) {
    assert(same(1, 2));
    if (ms < gateMs) assert(same(0));
    const { beat, track, winner } = gameOf<DerbyView>(pair[0].view());
    if (beat!.name === "race") {
      assert.equal(winner, undefined);
      for (const lane of track!) assert(lane.length <= Math.floor(beat!.elapsed / 1000) + 2);
      points = Math.max(points, track![0].length);
    }
    const phone = gameOf<DerbyView>(pair[0].view(1));
    assert.deepEqual([phone.track, phone.winner], [undefined, undefined]);
    pass(tickMs);
  }
  assert.equal(points, 13);
  assert.deepEqual(pair.map((e) => gameOf<DerbyView>(e.view(1)).winner), [0, 5]);
});

// ---------- Ausfälle ----------

test("Handy getrennt in der Setzphase: kurz warten, dann aussetzen ohne Verlust", (t) => {
  const { on, sit, bet, ready, pass, stage, table, account, view, act, until } = evening(t, 3);
  sit("roulette");
  bet(1, "red", 100);
  bet(2, "red", 200);
  bet(3, "red", 300);
  ready(3);
  on.delete(2);
  on.delete(3);
  // Kurzes Funkloch: Der Zettel steht bei der Rückkehr noch da.
  pass(awayBetMs - tickMs);
  on.add(2);
  assert.deepEqual(view(2).me!.slip, [{ spot: "red", amount: 200 }]);
  pass(tickMs);
  on.delete(2);
  ready(1);
  pass(awayBetMs - tickMs);
  assert.equal(stage(), "bet", "wartet kurz auf Platz 2");
  pass(tickMs);
  assert.equal(stage(), "play");
  assert.deepEqual(table().stakes!.map((s) => s.seat), [1, 3], "unbestätigt verfällt, bestätigt gilt");
  assert.deepEqual([account(2).chips, account(2).inPlay], [1000, 0]);

  // Zeitablauf: Jetons Verbundener gelten auch ohne „Bereit“.
  until(() => stage() === "bet");
  bet(1, "red", 100);
  on.add(2);
  bet(2, "red", 100);
  on.delete(2);
  act(1, { type: "ready", ready: false });
  pass(40_000);
  assert.deepEqual(table().stakes!.map((s) => s.seat), [1]);
});

test("Blackjack: getrennte Hand hält nach 3 s, wer vorher schon weg war sofort", (t) => {
  const { on, rng, sit, stake, until, pass, view, stage, account } = evening(t, 3);
  sit("blackjack");
  // je zwei Karten für drei Hände und den Croupier: 17, 17, 17 gegen 18
  rng.feed(deckFeed(["10", "10", "10", "10", "7", "7", "7", "8"]));
  stake({ 1: ["hand", 100], 2: ["hand", 100], 3: ["hand", 100] });
  const cards = () => gameOf<BlackjackView>(view());
  until(() => cards().turn?.seat === 1);
  on.delete(1);
  on.delete(2);
  pass(awayTurnMs - tickMs);
  assert.equal(cards().turn?.seat, 1);
  pass(tickMs);
  assert.deepEqual([cards().turn, cards().hands[0].state], [undefined, "stand"]);
  until(() => cards().turn?.seat === 2);
  pass(tickMs);
  assert.equal(cards().hands[1].state, "stand");
  // Rückkehr: laufende Hand und gebundener Einsatz stehen in der ersten Ansicht.
  on.add(1);
  const back = view(1);
  assert.equal(gameOf<BlackjackView>(back).hands[0].cards.length, 2);
  assert.deepEqual([back.accounts[0].chips, back.accounts[0].inPlay], [1000, 100]);
  until(() => cards().turn?.seat === 3);
  pass(11_000);
  assert.equal(cards().turn?.seat, 3, "verbunden gelten die vollen 12 s");
  until(() => stage() === "payout");
  assert.equal(account(1).chips, 900);
});

test("Crash: getrenntes Ticket steigt nach 2 s zum aktuellen Multiplikator aus", (t) => {
  const { on, rng, sit, stake, until, pass, view, stage, account, act } = evening(t, 2);
  const rocket = () => gameOf<CrashView>(view());
  sit("crash");
  rng.feed(crashFeed(400));
  stake({ 1: ["rocket", 100], 2: ["rocket", 100] });
  until(() => rocket().beat?.name === "flight");
  pass(1000);
  on.delete(2);
  pass(awayFlightMs - tickMs);
  assert.equal(rocket().outs.length, 0);
  pass(tickMs);
  const m = multiplierAt(1000 + awayFlightMs);
  assert.deepEqual(rocket().outs, [{ seat: 2, at100: m, payout: m }]);
  assert.equal(account(2).chips, 1000, "gebucht wird erst zur Auszahlung");
  on.add(2);
  act(2, { type: "play", move: { type: "cashout" } });
  assert.equal(rocket().outs.length, 1, "keine doppelte Auszahlung");
  until(() => stage() === "payout");
  assert.deepEqual([account(1).chips, account(2).chips], [900, 900 + m]);
});

test("Fernseher getrennt: Spielzeit steht in jedem Abschnitt, Aktionen sind gesperrt", (t) => {
  const { game, on, rng, sit, bet, ready, stake, until, pass, view, stage, table, act, account } = evening(t, 2);
  // Hält an, lässt lange warten und vergleicht den Stand davor und danach.
  function outage(tries: () => void) {
    const before = bare(view(1));
    on.delete(0);
    assert.equal(view(1).paused, "tv");
    pass(60_000);
    tries();
    on.add(0);
    assert.equal(bare(view(1)), before);
  }
  sit("crash");
  pass(5000);
  bet(1, "rocket", 100);
  outage(() => {
    bet(1, "rocket", 100);
    act(1, { type: "clear" });
    ready(1);
    ready(2);
  });
  assert.equal(table().clock!.left, 15_000);
  rng.feed(crashFeed(5000));
  stake({ 2: ["rocket", 100] });
  until(() => gameOf<CrashView>(view()).beat?.name === "flight");
  pass(2000);
  on.delete(2);
  pass(1000);
  outage(() => act(1, { type: "play", move: { type: "cashout" } }));
  // Auch die Offline-Dauer von Platz 2 stand still: Es fehlt noch die zweite Sekunde.
  pass(900);
  assert.equal(gameOf<CrashView>(view()).outs.length, 0);
  pass(100);
  assert.equal(gameOf<CrashView>(view()).outs[0].at100, multiplierAt(4000));
  act(1, { type: "play", move: { type: "cashout" } });
  until(() => stage() === "payout");
  pass(4000);
  outage(() => undefined);
  pass(autoMs - 4000 - tickMs);
  assert.equal(stage(), "payout");
  pass(tickMs);
  assert.equal(stage(), "bet");
  act(0, { type: "exit", to: "lounge" });
  on.delete(0);
  assert.equal(view(1).paused, "tv");
  on.add(0);
  act(0, { type: "exit", to: "summary" });
  on.delete(0);
  assert.equal(view(1).paused, undefined, "im Kassensturz läuft keine Uhr");
  assert.equal(game.phase, "summary");
  assert.equal(account(1).roundsPlayed, 1);
});

test("Alle Handys getrennt: Pause am Tisch, der Host und Nachzügler können weitermachen", (t) => {
  const { game, on, sit, stake, pass, view, stage, table, act, arrive } = evening(t, 1);
  on.delete(1);
  assert.equal(view().paused, undefined, "Lounge ohne Pause");
  on.add(1);
  sit("roulette");
  stake({ 1: ["red", 100] });
  pass(1000);
  on.delete(1);
  const { elapsed } = table().game.beat!;
  assert.equal(view().paused, "players");
  pass(60_000);
  assert.deepEqual([stage(), table().game.beat!.elapsed], ["play", elapsed]);
  arrive(2);
  assert.equal(view().paused, "players", "Zuschauer zählen nicht");
  act(2, { type: "join" });
  assert.equal(view().paused, undefined);
  on.delete(2);
  act(0, { type: "void" });
  act(0, { type: "exit", to: "summary" });
  assert.equal(game.phase, "summary");
  assert.deepEqual(resolveMusic({ role: "host", casino: { paused: "players", phase: "table" } } as unknown as View), {
    track: "casino",
    intensity: "calm",
    active: false,
  });
});

test("dispose() stoppt Setzzeit, Runde, automatischen Start und Offline-Fristen", (t) => {
  const stages: ((e: ReturnType<typeof evening>) => void)[] = [
    (e) => e.bet(1, "red", 100),
    (e) => e.stake({ 1: ["red", 100] }),
    (e) => {
      e.stake({ 1: ["red", 100] });
      e.until(() => e.stage() === "payout");
    },
  ];
  for (const prepare of stages) {
    const e = evening(t, 2);
    e.sit("roulette");
    prepare(e);
    e.on.delete(2);
    e.pass(1000);
    e.game.dispose();
    const [{ step }, { notes }] = [e.game, { ...e.seen }];
    e.pass(120_000);
    assert.deepEqual([e.game.step, e.seen.notes], [step, notes]);
  }
});

test("Lokale Uhr: steht in der Pause, läuft nie rückwärts und holt nur große Rückstände auf", () => {
  let real = 0;
  const clock = pausableClock(() => real);
  real = 1000;
  clock.hold(true);
  real = 9000;
  clock.hold(true);
  assert.equal(clock.now(), 1000);
  clock.hold(false);
  real = 9500;
  assert.equal(clock.now(), 1500);

  const smooth = smoothClock();
  assert.equal(smooth("a", 1000, 0, 0), 1000);
  assert.equal(smooth("a", 900, 100, 100), 1050, "kleiner Vorsprung baut sich ab");
  assert.equal(smooth("a", 900, 100, 100), 1050, "stehende Uhr, stehende Anzeige");
  assert.equal(smooth("a", 500, 200, 200), 1050, "nicht rückwärts");
  assert.equal(smooth("a", 0, 300, 300), 0, "TV-Abbruch zu spät bemerkt: Serverstand gilt");
});

// ---------- Über echte Verbindungen ----------

test("Socket: Rückkehr von Handy und Fernseher, danach keine Ansicht der beendeten Partie", { timeout: 20_000 }, async (t) => {
  const server = createServer();
  const lobby = attachLobby(server, "https://party.example");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const url = "http://127.0.0.1:" + address.port;
  const sockets: Socket<ServerEvents, ClientEvents>[] = [];
  t.after(async () => {
    for (const socket of sockets) socket.disconnect();
    await lobby.close();
  });
  async function enter(action: Parameters<ClientEvents["enter"]>[0]) {
    const socket: Socket<ServerEvents, ClientEvents> = io(url, { forceNew: true, reconnection: false });
    sockets.push(socket);
    const seen: { view?: View; frames: number } = { frames: 0 };
    socket.on("view", (view) => {
      seen.view = view;
      seen.frames++;
    });
    const reply = await socket.timeout(3000).emitWithAck("enter", action);
    assert(!("error" in reply));
    const send = (a: CasinoAction) => {
      const { id, step } = seen.view!.casino!;
      socket.emit("casino", id, step, a);
    };
    return { socket, seen, send, token: reply.token, first: reply.view };
  }
  let host = await enter({ type: "create" });
  const join = (name: string) => enter({ type: "join", code: host.first.code, name });
  const ada = await join("Ada");
  let ben = await join("Ben");
  host.socket.emit("start", null, "casino");
  await t.waitFor(() => assert.equal(host.seen.view?.casino?.phase, "setup"));
  host.send({ type: "open" });
  await t.waitFor(() => assert.equal(host.seen.view?.casino?.phase, "lounge"));
  host.send({ type: "table", table: "roulette" });
  await t.waitFor(() => assert.equal(ben.seen.view?.casino?.table?.stage, "bet"));
  ben.send({ type: "place", spot: "red", amount: 100 });
  await t.waitFor(() => assert.equal(ben.seen.view?.casino?.me?.slip?.length, 1));

  ben.socket.disconnect();
  await t.waitFor(() => assert.equal(ada.seen.view?.casino?.accounts[1].online, false));
  ben = await enter({ type: "resume", token: ben.token });
  const back: CasinoView = ben.first.casino!;
  assert.deepEqual(back.me!.slip, [{ spot: "red", amount: 100 }]);
  assert.deepEqual(back.accounts.map((a) => [a.name, a.chips, a.online]), [["Ada", 1000, true], ["Ben", 1000, true]]);

  host.socket.disconnect();
  await t.waitFor(() => assert.equal(ada.seen.view?.casino?.paused, "tv"));
  const { left } = ada.seen.view!.casino!.table!.clock!;
  ada.send({ type: "ready", ready: true });
  await new Promise((resolve) => setTimeout(resolve, 400));
  assert.deepEqual(ada.seen.view!.casino!.table!.ready, []);
  host = await enter({ type: "resume", token: host.token });
  assert.deepEqual([host.first.casino!.paused, host.first.casino!.table!.clock!.left], [undefined, left]);

  await t.waitFor(() => assert.equal(ada.seen.view?.casino?.paused, undefined));
  ada.send({ type: "ready", ready: true });
  ben.send({ type: "ready", ready: true });
  await t.waitFor(() => assert.equal(ada.seen.view?.casino?.table?.stage, "play"));
  host.socket.emit("leave", host.seen.view!.casino!.id);
  await t.waitFor(() => assert.equal(ada.seen.view?.casino, undefined));
  const { frames } = ada.seen;
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.equal(ada.seen.frames, frames);
});
