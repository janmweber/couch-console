// Balloon Burst (Spec docs/balloon-burst-spec.md, 7.2): Wertung, Haltedauer, Ballon-Typen, Ablauf, Geheimhaltung, Ausfälle.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { attachLobby, publicBase } from "../src/server/lobby.ts";
import { Balloon, drawBurst, planKinds } from "../src/server/balloon.ts";
import { seeded, type Rng } from "../src/server/tavern/rng.ts";
import {
  balloonKinds,
  balloons,
  countdownMs,
  endsAt,
  graceMs,
  lagMs,
  pctAt,
  pointsFor,
  revealTiming,
  runAt,
  score,
  windowOf,
  type BalloonPadView,
  type BalloonPhase,
  type BalloonRounds,
  type BalloonTvView,
} from "../src/shared/balloon.ts";
import type { ClientEvents, ServerEvents, View } from "../src/shared/protocol.ts";

// --- Wertung -------------------------------------------------------------------------------------
test("Wertung: knapp darunter zählt, genau auf der Grenze ist geplatzt", () => {
  for (const [pct, points] of [[50, 125], [70, 343], [84.2, 597], [90, 729], [96.8, 907], [99.9, 997]])
    assert.equal(pointsFor(pct), points, pct + " %");
  const of = (...holds: (number | undefined)[]) => score(holds.map((holdMs, i) => ({ seat: i + 1, holdMs })), 6_400);

  const [under, exact, over, none] = of(6_399, 6_400, 7_700, undefined);
  assert.deepEqual(under, { seat: 1, outcome: "safe", pct: 99.9, points: 997, winner: true });
  assert.deepEqual(exact, { seat: 2, outcome: "bust", overMs: 0, points: 0, winner: false });
  assert.deepEqual(over, { seat: 3, outcome: "bust", overMs: 1_300, points: 0, winner: false });
  assert.deepEqual(none, { seat: 4, outcome: "none", points: 0, winner: false });

  // 93,75 % und 93,77 % werden beide als 93,7 % angezeigt und deshalb gleich gewertet.
  const tied = of(6_000, 6_001, 3_000);
  assert.deepEqual(tied.map((r) => r.pct), [93.7, 93.7, 46.8]);
  assert.equal(tied[0].points, tied[1].points);
  assert.deepEqual(tied.map((r) => r.winner), [true, true, false]);

  for (const lost of [of(6_400, 9_000), of(undefined, 9_000), of(undefined, undefined)])
    assert(lost.every((r) => !r.winner && !r.points), "Der Ballon gewinnt");
});

test("Auflösung: runAt kehrt pctAt um, die gierigste Person platzt zuletzt", () => {
  for (let k = 0; k <= 1; k += 0.05) assert(Math.abs(runAt(pctAt(k)) - k) < 1e-9, String(k));
  assert.deepEqual([pctAt(0), pctAt(1)], [0, 1]);
  const { runAt: from, run, popGap, settleAt } = revealTiming;
  const results = score([9_000, 3_200, 6_500, undefined].map((holdMs, i) => ({ seat: i + 1, holdMs })), 6_400);
  assert.equal(endsAt(results, 3), from + run);
  assert.equal(endsAt(results, 1), from + run + popGap);
  assert.equal(endsAt(results, 2), from + run * runAt(0.5));
  assert.equal(endsAt(results, 4), 0);
  assert(from + run + 7 * popGap < settleAt, "Auch acht Platzer sind vor den Punkten durch");
});

// --- Ballon-Typen --------------------------------------------------------------------------------
test("Ballon-Typen: Grenze in der Spanne, Folge bei 1, 3 und 5 Runden", () => {
  const starts = new Set<string>();
  for (let seed = 0; seed < 60; seed++) {
    for (const kind of balloonKinds) {
      const burst = drawBurst(seeded(seed), kind);
      assert(burst >= balloons[kind].minMs && burst <= balloons[kind].maxMs, `${kind}: ${burst}`);
    }
    const plan = (rounds: BalloonRounds) => planKinds(seeded(seed), rounds);
    assert.equal(plan(1).length, 1);
    starts.add(plan(1)[0]);
    assert.deepEqual(plan(3).sort(), [...balloonKinds].sort());
    const five = plan(5);
    assert.equal(five.length, 5);
    assert.equal(new Set(five).size, balloonKinds.length);
    assert(five.every((kind, i) => kind !== five[i - 1]), five.join());
  }
  assert.equal(starts.size, balloonKinds.length, "Jeder Typ kann beginnen");
  for (const kind of balloonKinds) {
    const { minMs, maxMs } = balloons[kind];
    assert.equal(drawBurst({ int: () => 0 }, kind), minMs);
    assert.equal(drawBurst({ int: (max) => max - 1 }, kind), maxMs);
  }
});

// --- Partie mit eigener Uhr ----------------------------------------------------------------------
// Fester Zufall: Die erste Runde ist immer die Mega-Kugel (6–14 s). `over` sagt je gezogener Grenze, wie weit sie über
// dem Minimum liegt; der letzte Wert gilt für alle weiteren.
function table({ count = 3, rounds = 1 as BalloonRounds, over = [2_000] } = {}) {
  const people = Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: "P" + (i + 1), character: i }));
  const off = new Set<number>();
  const state = { now: 10_000, notified: 0, pushed: [] as number[] };
  let drawn = 0;
  const rng: Rng = { int: (max) => (max > 10 ? over[Math.min(drawn++, over.length - 1)] : 0) };
  const game = new Balloon(
    () => people,
    () => state.notified++,
    (seat) => !off.has(seat),
    (seat) => state.pushed.push(seat),
    { rounds },
    { rng, now: () => state.now, timer: false },
  );
  const tv = () => game.view(0) as BalloonTvView;
  const pad = (seat: number) => game.view(seat) as BalloonPadView;
  const act = (seat: number, action: unknown, step: unknown = game.step) => game.act(seat, step, action);
  const skip = (ms: number) => {
    for (let left = ms; left > 0; left -= 100) {
      state.now += Math.min(100, left);
      game.tick();
    }
  };
  const until = (phase: BalloonPhase) => {
    for (let ms = 0; game.phase !== phase; ms += 100) {
      assert(ms < 30_000, `hängt in ${game.phase}`);
      skip(100);
    }
  };
  const at = (ms: number) => (state.now = tv().clock!.phaseAt + ms); // Zeit in der Phase, ohne Takt
  // Alle genannten Plätze halten gleichzeitig, jeder seine eigene Dauer.
  const hold = (times: Record<number, number>) => {
    const from = state.now;
    for (const seat of Object.keys(times)) act(+seat, { type: "down" });
    for (const [seat, ms] of Object.entries(times).sort((a, b) => a[1] - b[1])) {
      state.now = from + ms;
      act(+seat, { type: "up", holdMs: ms });
    }
  };
  return { game, state, off, tv, pad, act, skip, until, at, hold };
}
function pumping(options: Parameters<typeof table>[0] = {}) {
  const tab = table(options);
  tab.act(0, { type: "begin" });
  tab.until("pump");
  assert.equal(tab.tv().balloon, "mega");
  return tab;
}
const resultOf = (tab: ReturnType<typeof table>, seat: number) => tab.tv().results!.find((r) => r.seat === seat)!;

test("Setup und fremde Eingaben: Unpassendes bleibt wirkungslos", () => {
  const tab = table({ rounds: 5 });
  const { game, act, tv, pad, off } = tab;
  act(1, { type: "setup", rounds: 3 });
  act(1, { type: "begin" });
  for (const rounds of [2, "3", undefined]) act(0, { type: "setup", rounds });
  act(0, { type: "setup", rounds: 3 }, game.step + 1);
  assert.deepEqual([game.phase, tv().rounds], ["setup", 5]);
  act(0, { type: "setup", rounds: 3 });
  assert.deepEqual(game.carry(), { rounds: 3 });

  off.add(2).add(3);
  act(0, { type: "begin" });
  assert.equal(game.phase, "setup", "Eine Person genügt nicht");
  off.delete(2);
  act(0, { type: "begin" });
  off.delete(3); // beim Start getrennt, schaut also zu
  assert.deepEqual(tv().seats.map((s) => s.seat), [1, 2]);
  assert.equal(pad(3).me, undefined);
  act(1, { type: "down" });
  assert.equal(pad(1).me!.state, "ready", "Im Countdown ist Pumpen gesperrt");

  tab.until("pump");
  const seen = () => JSON.stringify([tv(), pad(1), pad(2), pad(3)]);
  const before = seen();
  for (const move of [{ type: "down" }, { type: "up", holdMs: 500 }, { type: "cancel" }]) {
    act(3, move);
    act(0, move);
    act(1, move, game.step - 1);
    act(1, move, String(game.step));
  }
  for (const junk of [null, 7, "down", {}, { type: "begin" }, { type: "setup", rounds: 5 }]) act(1, junk);
  assert.equal(seen(), before);
});

test("Haltedauer: begrenzt auf die gemessene Spanne, Fehlberührung und Abbruch geben den Versuch frei", () => {
  const tab = pumping({ count: 8, over: [8_000] }); // Grenze = Höchstdauer = 14 s
  const { game, act, at, pad } = tab;
  const { maxMs } = balloons.mega;
  const end = windowOf("mega");
  const state = (seat: number) => pad(seat).me!.state;
  const up = (seat: number, holdMs: unknown) => act(seat, { type: "up", holdMs });

  up(1, 900);
  assert.equal(state(1), "ready", "Loslassen ohne Drücken");
  at(100);
  act(1, { type: "down" });
  at(600);
  act(1, { type: "down" }); // zählt nicht, sonst wäre die Spanne kürzer
  at(700);
  act(2, { type: "down" });
  at(800);
  act(3, { type: "down" });
  at(900);
  act(4, { type: "down" });
  at(990);
  up(4, 90); // Fehlberührung
  assert.equal(state(4), "ready");
  at(1_000);
  act(4, { type: "down" });
  at(1_500);
  act(4, { type: "cancel" });
  assert.equal(state(4), "ready");
  at(1_600);
  act(4, { type: "down" }); // liegt bis zur Höchstdauer
  at(4_700);
  up(2, 9_000); // zu lang behauptet
  at(4_800);
  up(3, 0); // zu kurz behauptet
  at(5_100);
  for (const wrong of ["900", NaN, -1, Infinity, undefined]) up(1, wrong);
  assert.equal(state(1), "holding");
  up(1, 4_960); // im Rahmen
  assert.equal(state(1), "done");
  act(1, { type: "down" });
  act(1, { type: "cancel" });
  assert.equal(state(1), "done", "nur ein Versuch");
  at(8_000);
  act(5, { type: "down" }); // lässt kurz vor dem Ende los, kommt aber erst danach an
  at(9_000);
  act(8, { type: "down" }); // hält über das Ende hinaus
  at(1_600 + maxMs + lagMs - 1);
  game.tick();
  assert.equal(state(4), "holding", "Ein rechtzeitiges Loslassen darf noch ankommen");
  at(1_600 + maxMs + lagMs);
  game.tick();
  assert.equal(state(4), "done");
  at(end - 100);
  act(6, { type: "down" }); // drückt am Ende zu kurz
  at(end + 1);
  act(7, { type: "down" });
  assert.equal(state(7), "ready", "Das Fenster ist zu");
  at(end + 100);
  up(5, 9_990);
  assert.equal(game.phase, "pump");
  at(end + lagMs);
  game.tick();
  assert.equal(game.phase, "reveal");

  const pctOf = (ms: number) => Math.floor((1_000 * ms) / maxMs) / 10;
  const held = [1, 2, 3, 5, 8].map((seat) => resultOf(tab, seat).pct);
  assert.deepEqual(held, [4_960, 4_000 + lagMs, 4_000 - lagMs, 9_990, end - 9_000].map(pctOf));
  assert.deepEqual([resultOf(tab, 4).outcome, resultOf(tab, 4).overMs], ["bust", 0]);
  assert.deepEqual([6, 7].map((seat) => resultOf(tab, seat).outcome), ["none", "none"]);
});

// --- Ablauf --------------------------------------------------------------------------------------
test("Eine Runde: von der Auflösung direkt in den Endstand", () => {
  const tab = pumping(); // Grenze 8 s
  const { game, tv, hold, skip } = tab;
  assert.equal(tv().clock!.now - 10_000, countdownMs);
  hold({ 1: 4_000, 2: 7_600, 3: 8_000 });
  assert.equal(game.phase, "reveal", "Haben alle losgelassen, geht es sofort weiter");
  assert.equal(tv().burstMs, 8_000);
  assert.deepEqual(tv().seats.map((s) => s.points), [0, 0, 0], "gebucht wird erst mit settled");
  skip(revealTiming.settleAt);
  const points = [125, pointsFor(95), 0];
  assert.equal(tv().settled, true);
  assert.deepEqual(tv().seats.map((s) => s.points), points);
  skip(revealTiming.total - revealTiming.settleAt - 100);
  assert.equal(game.phase, "reveal");
  skip(100);
  assert.equal(game.phase, "finished");
  skip(5_000);
  assert.deepEqual(tv().seats.map((s) => s.points), points, "genau einmal gebucht");
  assert.deepEqual(tv().results!.filter((r) => r.winner).map((r) => r.seat), [2]);
});

test("Drei Runden: Zwischenstand nur dazwischen, Punkte zählen zusammen", () => {
  const tab = table({ rounds: 3 });
  const { game, tv, act, skip, hold } = tab;
  const phases: string[] = [];
  const kinds: string[] = [];
  act(0, { type: "begin" });
  let sum = 0;
  for (let ms = 0, step = -1; game.phase !== "finished"; ms += 100) {
    assert(ms < 120_000, "Die Partie endet nicht");
    if (game.step !== step) {
      step = game.step;
      phases.push(game.phase);
      if (game.phase === "countdown") {
        kinds.push(tv().balloon!);
        assert.equal(tv().results, undefined, "Alte Ergebnisse sind weg");
      }
      if (game.phase === "pump") {
        hold({ 1: 2_000, 2: 1_000, 3: 1_000 });
        sum += resultOf(tab, 1).points;
        continue;
      }
    }
    skip(100);
  }
  const lap = ["countdown", "pump", "reveal"];
  // `pump` endet im selben Schritt, in dem alle loslassen, `reveal` ist danach der nächste Stand.
  assert.deepEqual(phases, [...lap, "roundEnd", ...lap, "roundEnd", ...lap]);
  assert.deepEqual([...kinds].sort(), [...balloonKinds].sort());
  assert.equal(tv().seats[0].points, sum);
  assert(sum > 0);
});

// --- Geheimhaltung -------------------------------------------------------------------------------
test("Zero-Leak: Die Grenze verändert bis zur Auflösung weder Ansichten noch Meldungen", () => {
  // Gleiche Eingaben, Grenze einmal bei 6,5 s und einmal bei 13,5 s
  const run = (over: number) => {
    const tab = pumping({ over: [over] });
    const { game, act, at, state } = tab;
    const seen: string[] = [];
    const look = () =>
      seen.push(JSON.stringify([[0, 1, 2, 3, 9].map((seat) => ({ ...game.view(seat), id: "" })), state.notified, state.pushed]));
    look();
    for (const seat of [1, 2, 3]) act(seat, { type: "down" });
    for (let ms = 100; ; ms += 100) {
      at(ms);
      if (ms === 5_000) act(1, { type: "up", holdMs: 5_000 });
      if (ms === 9_000) act(2, { type: "up", holdMs: 9_000 }); // in der ersten Partie geplatzt
      game.tick();
      if (game.phase !== "pump") break;
      look();
    }
    return { seen, outcomes: tab.tv().results!.map((r) => r.outcome) };
  };
  const [low, high] = [run(500), run(7_500)];
  assert.deepEqual(low.outcomes, ["safe", "bust", "bust"]);
  assert.deepEqual(high.outcomes, ["safe", "safe", "bust"]);
  assert(low.seen.length > 100);
  assert.deepEqual(low.seen, high.seen);
});

test("Zero-Leak: Halten sieht nur das eigene Handy, Ergebnisse kommen erst nach der Auflösung", () => {
  const tab = pumping({ rounds: 3 });
  const { game, act, tv, pad, state } = tab;
  const hidden = () => {
    for (const view of [tv(), ...[1, 2, 3, 9].map(pad)]) assert.deepEqual([view.results, view.burstMs], [undefined, undefined]);
  };
  hidden();
  const others = () => JSON.stringify([tv(), pad(2), pad(3), pad(9)]);
  const before = others();
  const { notified } = state;
  act(1, { type: "down" });
  assert.equal(pad(1).me!.state, "holding");
  act(1, { type: "cancel" });
  act(1, { type: "down" });
  assert.equal(others(), before);
  assert.deepEqual([state.notified - notified, state.pushed], [0, [1, 1, 1]]);
  state.now += 5_000;
  act(1, { type: "up", holdMs: 5_000 });
  hidden();
  // „Gestoppt“ sehen alle, mehr nicht.
  assert.deepEqual(pad(2).seats.map((s) => s.done), [true, false, false]);
  for (const s of tv().seats) assert.deepEqual(Object.keys(s).sort(), ["character", "done", "name", "online", "points", "seat"]);

  act(2, { type: "down" });
  act(3, { type: "down" });
  state.now += 4_000;
  act(2, { type: "up", holdMs: 4_000 });
  act(3, { type: "up", holdMs: 4_000 });
  assert.equal(game.phase, "reveal");
  assert(tv().results && tv().burstMs);
  for (const seat of [1, 9]) {
    assert.equal(pad(seat).results, undefined);
    assert.equal(pad(seat).burstMs, undefined);
    assert(!("clock" in pad(seat)) && !("settled" in pad(seat)));
  }
  tab.skip(revealTiming.settleAt);
  assert.deepEqual([pad(9).results, pad(9).burstMs], [tv().results, tv().burstMs]);
  // Der nächste Typ steht vorher in keiner Ansicht.
  tab.until("roundEnd");
  for (const seat of [0, 1, 9]) assert(!/"(thin|classic)"/.test(JSON.stringify(game.view(seat))));
  tab.until("countdown");
  hidden();
});

// --- Ausfälle ------------------------------------------------------------------------------------
test("Getrenntes Handy: Versuch verfällt, die Runde wartet höchstens drei Sekunden am Stück", () => {
  const tab = pumping();
  const { game, act, off, pad, skip } = tab;
  for (const seat of [1, 2, 3]) act(seat, { type: "down" });
  skip(1_000);
  act(1, { type: "up", holdMs: 1_000 });
  act(3, { type: "up", holdMs: 1_000 });
  off.add(1).add(2);
  skip(graceMs - 100);
  assert.equal(game.phase, "pump");

  // Zurück: Wer losgelassen hatte, bleibt gesperrt. Der abgerissene Versuch ist frei, die Frist beginnt neu.
  off.clear();
  skip(100);
  assert.deepEqual([pad(1).me!.state, pad(2).me!.state], ["done", "ready"]);
  act(1, { type: "down" });
  assert.equal(pad(1).me!.state, "done");
  act(2, { type: "down" });
  assert.equal(pad(2).me!.state, "holding");
  skip(500);
  off.add(2);
  skip(graceMs - 100);
  assert.equal(game.phase, "pump");
  skip(100);
  assert.equal(game.phase, "reveal");
  assert.equal(resultOf(tab, 2).outcome, "none");
  assert.equal(resultOf(tab, 1).outcome, "safe");
});

test("Fernseher weg beim Pumpen: dieselbe Runde beginnt mit neuer Grenze von vorn", () => {
  const tab = pumping({ over: [2_000, 5_000] });
  const { game, act, off, tv, pad, skip } = tab;
  const { step } = game;
  act(1, { type: "down" });
  skip(1_000);
  act(1, { type: "up", holdMs: 1_000 });
  act(2, { type: "down" });
  off.add(0);
  assert.equal(pad(1).paused, "tv");
  act(3, { type: "down" });
  assert.equal(pad(3).me!.state, "ready", "In der Pause ist alles gesperrt");
  skip(60_000);
  assert.deepEqual([game.phase, tv().round, tv().balloon], ["countdown", 1, "mega"]);
  assert(game.step > step);
  assert.deepEqual([1, 2, 3].map((seat) => pad(seat).me!.state), ["ready", "ready", "ready"]);
  off.clear();
  skip(countdownMs - 100);
  assert.deepEqual([game.phase, tv().paused], ["countdown", undefined]);
  tab.until("pump");
  tab.hold({ 1: 9_000, 2: 1_000, 3: 1_000 });
  assert.equal(tv().burstMs, 11_000);
  assert.equal(resultOf(tab, 1).outcome, "safe");
});

test("Ausfall in der Auflösung: Die Uhr steht, danach geht es an derselben Stelle weiter", () => {
  for (const gone of [[0], [1, 2, 3]]) {
    const tab = pumping();
    const { game, off, tv, skip } = tab;
    tab.hold({ 1: 3_000, 2: 2_000, 3: 1_000 });
    skip(3_000);
    const spot = () => tv().clock!.now - tv().clock!.phaseAt;
    const { step } = game;
    const { results } = tv();
    for (const seat of gone) off.add(seat);
    skip(20_000);
    assert.equal(tv().paused, gone[0] ? "players" : "tv");
    assert.equal(spot(), 3_000);
    off.clear();
    skip(100);
    assert.deepEqual([game.step, game.phase, tv().paused, tv().results], [step, "reveal", undefined, results]);
    assert(spot() >= 3_000 && spot() <= 3_100);
    tab.until("finished");
    assert.deepEqual(tv().seats.map((s) => s.points), results!.map((r) => r.points));
  }
});

test("Nach dispose() und im Endstand läuft kein Takt mehr", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const people = [1, 2].map((seat) => ({ seat, name: "P" + seat, character: 0 }));
  let now = 0,
    calls = 0;
  const make = () => {
    const game = new Balloon(() => people, () => {}, () => true, () => {}, undefined, {
      rng: seeded(1),
      now: () => (calls++, now),
    });
    game.act(0, game.step, { type: "begin" });
    return game;
  };
  // Lässt die Uhr laufen und zählt, wie oft das Spiel sie noch abliest.
  const run = (ms: number) => {
    calls = 0;
    for (let i = 0; i < ms; i += 100) {
      now += 100;
      t.mock.timers.tick(100);
    }
    return calls;
  };
  const left = make();
  assert(run(500) > 0);
  left.dispose();
  assert.equal(run(5_000), 0);

  const played = make();
  run(60_000); // niemand pumpt, das Fenster läuft ab
  assert.equal(played.phase, "finished");
  assert.equal(run(5_000), 0);
});

// --- Raum ----------------------------------------------------------------------------------------
type Client = Socket<ServerEvents, ClientEvents>;

test("Raum: falsche Partie-ID, Wiederverbinden und Beenden", { timeout: 20_000 }, async (t) => {
  const server = createServer();
  const lobby = attachLobby(server, publicBase(3000, "https://party.example/"));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const url = "http://127.0.0.1:" + address.port;
  const clients: Client[] = [];
  t.after(async () => {
    for (const c of clients) c.disconnect();
    await lobby.close();
  });
  async function enter(request: Parameters<ClientEvents["enter"]>[0]) {
    const socket: Client = io(url, { forceNew: true, reconnection: false });
    clients.push(socket);
    const seen: { view?: View } = {};
    socket.on("view", (v) => (seen.view = v));
    const made = await socket.timeout(3_000).emitWithAck("enter", request);
    assert(!("error" in made));
    seen.view ??= made.view;
    return { socket, token: made.token, game: () => seen.view?.balloon, code: made.view.code };
  }
  const host = await enter({ type: "create" });
  const ada = await enter({ type: "join", code: host.code, name: "Ada" });
  const ben = await enter({ type: "join", code: host.code, name: "Ben" });
  host.socket.emit("start", null, "balloon");
  await t.waitFor(() => assert.equal(host.game()?.phase, "setup"));
  const { id, step } = host.game()!;
  // Beide Befehle kommen der Reihe nach an: Wirkte der falsche, stünden danach fünf Runden da.
  host.socket.emit("balloon", id, step, { type: "setup", rounds: 3 });
  host.socket.emit("balloon", "fremd", step, { type: "setup", rounds: 5 });
  host.socket.emit("balloon", id, step, { type: "begin" });
  await t.waitFor(() => assert.equal(ada.game()?.phase, "countdown"));
  assert.equal(host.game()!.rounds, 3);

  ben.socket.disconnect();
  await t.waitFor(() => assert.equal(host.game()!.seats[1].online, false));
  const back = (await enter({ type: "resume", token: ben.token })).game();
  assert(back?.role === "pad" && back.id === id && back.me?.state === "ready");

  const { step: running, balloon } = host.game()!;
  host.socket.disconnect();
  await t.waitFor(() => assert.equal(ada.game()?.paused, "tv"));
  const tv = await enter({ type: "resume", token: host.token });
  await t.waitFor(() => {
    const game = tv.game();
    assert(game?.role === "tv" && !game.paused && game.phase === "countdown" && game.step > running);
    assert.equal(game.balloon, balloon);
  });

  tv.socket.emit("leave", id);
  await t.waitFor(() => assert.equal(ada.game(), undefined));
});
