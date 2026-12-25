// Blinde Stoppuhr (Spec docs/blind-stopwatch-spec.md, Kapitel 8): Wertung, Eingaben, Ablauf, Geheimhaltung, Störplan, Ausfälle.
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { beamOf, stampWide, wide } from "../src/client/stopwatch/beam.ts";
import { beatsOf, changeCues, dropsOf, roundCues, roundKey, swingAt, winnerAt } from "../src/client/stopwatch/cues.ts";
import { attachLobby, publicBase } from "../src/server/lobby.ts";
import { planRound } from "../src/server/stopwatch/plan.ts";
import { Stopwatch } from "../src/server/stopwatch/stopwatch.ts";
import { seeded } from "../src/server/tavern/rng.ts";
import type { ClientEvents, ServerEvents, View } from "../src/shared/protocol.ts";
import {
  countdownMs,
  judge,
  lagMs,
  noiseLanes,
  noiseTexts,
  nowText,
  offText,
  overMs,
  restMs,
  revealMs,
  roundEndMs,
  settleAt,
  targets,
  visibleMs,
  type SwNoise,
  type SwResult,
  type SwRounds,
  type SwTvView,
  type SwView,
} from "../src/shared/stopwatch.ts";

type Kind<K extends SwNoise["kind"]> = Extract<SwNoise, { kind: K }>;
const only = <K extends SwNoise["kind"]>(noise: readonly SwNoise[], kind: K) =>
  noise.filter((n): n is Kind<K> => n.kind === kind);

// Partie mit eigener Uhr. `run` geht in Schritten des echten Takts voran.
function table({ people = 3, seed = 1, rounds = 1 as SwRounds } = {}) {
  let time = 10_000;
  let notified = 0;
  const offline = new Set<number>();
  const roster = Array.from({ length: people }, (_, i) => ({ seat: i + 1, name: "P" + (i + 1), character: i % 8 }));
  const game = new Stopwatch(
    () => roster,
    () => notified++,
    (seat) => !offline.has(seat),
    { rounds },
    { rng: seeded(seed), now: () => time, timer: false },
  );
  const tv = () => game.view(0) as SwTvView;
  const run = (ms: number) => {
    for (const end = time + ms; time < end; ) {
      time = Math.min(end, time + 50);
      game.tick();
    }
  };
  const self = {
    game,
    offline,
    tv,
    run,
    now: () => time,
    notified: () => notified,
    clock: () => time - tv().clock!.startAt, // ms seit dem Start der Uhr
    begin: () => game.act(0, game.step, { type: "begin" }),
    to: (ms: number) => run(ms - self.clock()),
    stop: (seat: number, at?: unknown) => game.act(seat, game.step, at === undefined ? { type: "stop" } : { type: "stop", at }),
    until(phase: SwView["phase"], limit = 60_000) {
      for (const end = time + limit; game.phase !== phase; ) {
        assert(time < end, `${phase} kommt nicht, noch ${game.phase}`);
        run(50);
      }
    },
  };
  return self;
}
const stopsOf = (view: SwView) => view.seats.map((s) => s.stopped);

test("Wertung: Stützwerte, zu früh wie zu spät, Grenzen und Abzeichen", () => {
  const target = 7_500;
  const listed = [[0, 1000], [10, 998], [40, 984], [100, 940], [200, 839], [300, 725], [500, 500], [750, 280], [1_000, 141], [1_500, 27], [2_000, 0], [4_000, 0]];
  for (const [off, points] of listed)
    for (const side of [-1, 1]) {
      const result = judge(target, target + side * off);
      assert.equal(result.points, points, `${side * off} ms`);
      assert.equal(result.exact, off < 100);
      assert(Math.abs(result.offMs!) === off);
    }
  assert.equal(judge(target, target + 90).exact, true);
  // Gleiche Anzeige, gleiche Punkte: Gerundet wird vor der Wertung.
  assert.deepEqual(judge(target, 7_536), judge(target, 7_544));
  assert.deepEqual(judge(target), { points: 0, exact: false });
  const texts = [-40, 310, 0, undefined].map((offMs) => offText({ offMs }).replace("\u00a0", " "));
  assert.deepEqual(texts, ["−0,04 s", "+0,31 s", "±0,00 s", "Nicht gestoppt"]);
});

test("Eingaben: Nur ein gültiger Stopp zählt, alles Unpassende bleibt wirkungslos", () => {
  const { game, tv, run, to, stop, begin, now } = table();
  // Setup: nur der Host, nur bekannte Rundenzahlen
  game.act(1, game.step, { type: "setup", rounds: 3 });
  for (const rounds of [2, "3", null]) game.act(0, game.step, { type: "setup", rounds });
  for (const junk of [null, 7, "begin", {}, { type: "stop" }]) game.act(0, game.step, junk);
  game.act(1, game.step, { type: "begin" });
  assert.deepEqual([game.phase, tv().rounds], ["setup", 1]);
  game.act(0, game.step, { type: "setup", rounds: 3 });
  assert.equal(tv().rounds, 3);
  begin();
  assert.equal(game.phase, "countdown");
  stop(1);
  run(countdownMs);
  assert.equal(game.phase, "run");

  to(visibleMs - 50);
  stop(1); // Uhr noch sichtbar
  stop(1, now() + 5_000); // auch mit erfundener Zeit nicht
  assert.deepEqual(stopsOf(tv()), [false, false, false]);

  const { startAt } = tv().clock!;
  to(5_000);
  assert.equal(tv().blind, true);
  for (const at of ["5000", NaN, Infinity, null, {}]) stop(1, at);
  game.act(1, game.step - 1, { type: "stop" });
  game.act(1, String(game.step), { type: "stop" });
  for (const seat of [0, 4, 99]) stop(seat);
  assert.deepEqual(stopsOf(tv()), [false, false, false]);

  stop(1, startAt + 100); // weit in der Vergangenheit: höchstens lagMs zurück
  stop(2, now() + 9_000); // Zukunft: Eingang zählt
  to(6_000);
  stop(3, now() - 80); // glaubhafte Verzögerung zählt genau
  stop(1); // Doppel-Stopp
  stop(1, startAt + 5_000);
  run(restMs + 50);
  assert.equal(game.phase, "reveal");
  assert.deepEqual(tv().results!.map((r) => r.stoppedMs), [5_000 - lagMs, 5_000, 5_920]);
  stop(2);
  assert.equal(tv().results![1].stoppedMs, 5_000);
});

test("Zeitablauf: Die Grenze zählt noch, danach heißt es „Nicht gestoppt“", () => {
  const { game, tv, run, to, stop, begin } = table();
  begin();
  run(countdownMs);
  const limit = tv().targetMs! + overMs;
  const { startAt } = tv().clock!;
  to(limit + lagMs); // langsamer Tipp, der genau an der Grenze lag
  assert.equal(game.phase, "run");
  stop(1, startAt + limit);
  stop(2, startAt + limit + 1);
  assert.deepEqual(stopsOf(tv()), [true, false, false]);
  run(50);
  assert.equal(game.phase, "reveal");
  const [first, second, third] = tv().results!;
  assert.equal(first.offMs, overMs);
  for (const r of [second, third]) assert.deepEqual(r, { seat: r.seat, points: 0, exact: false, winner: false });
  // Ohne einen einzigen Punkt gewinnt niemand.
  assert.equal(first.winner, false);
});

test("Ablauf: eine Runde direkt in den Endstand, fünf mit Zwischenstand und neuen Zielzeiten", () => {
  const single = table();
  single.begin();
  single.run(countdownMs);
  const { targetMs } = single.tv();
  single.to(targetMs! - 40);
  single.stop(1);
  single.stop(2);
  single.to(targetMs! + 500);
  single.stop(3);
  single.run(restMs - 50);
  assert.equal(single.game.phase, "run", "erst nach kurzer Ruhe");
  single.run(50);
  assert.equal(single.game.phase, "reveal");
  assert.deepEqual(single.tv().results!.map((r) => [r.points, r.exact, r.winner]), [[984, true, true], [984, true, true], [500, false, false]]);
  single.run(settleAt - 50);
  assert.deepEqual(single.tv().seats.map((s) => s.points), [0, 0, 0]);
  single.run(50);
  assert.deepEqual(single.tv().seats.map((s) => s.points), [984, 984, 500]);
  single.run(revealMs - settleAt);
  assert.equal(single.game.phase, "finished");
  assert.equal(single.tv().results!.length, 3);

  const long = table({ people: 2, rounds: 5 });
  const phases: string[] = [];
  const seen: number[] = [];
  long.begin();
  while (long.game.phase !== "finished") {
    long.until("run");
    seen.push(long.tv().targetMs!);
    long.to(3_000);
    long.stop(1);
    long.stop(2);
    long.until("reveal");
    long.run(revealMs);
    phases.push(long.game.phase);
    if (long.game.phase === "roundEnd") long.run(roundEndMs);
  }
  assert.deepEqual(phases, ["roundEnd", "roundEnd", "roundEnd", "roundEnd", "finished"]);
  assert.equal(new Set(seen).size, 5);
  assert(seen.every((t) => targets.includes(t)));
  assert.deepEqual(long.game.carry(), { rounds: 5 });
});

test("Zero-Leak: In run verrät keine Ansicht, wann jemand gestoppt hat", () => {
  const seats = [0, 1, 2, 3, 4]; // Fernseher, drei Mitspieler, Zuschauer
  const play = (at: number) => {
    const t = table({ seed: 5 });
    t.begin();
    t.run(countdownMs);
    t.to(at);
    t.stop(1);
    const views = () => seats.map((seat) => ({ ...t.game.view(seat), id: "" }));
    return { ...t, views };
  };
  const early = play(3_100);
  const late = play(5_400);
  const fast = early.views();
  assert.deepEqual(fast, late.views());
  early.to(5_400);
  assert.deepEqual(early.views(), fast, "auch Warten ändert nichts");
  const [screen, ...pads] = fast;
  assert(screen.role === "tv" && screen.clock!.now === undefined && screen.noise!.length > 0);
  assert.deepEqual(stopsOf(screen), [true, false, false]);
  for (const view of fast) assert.equal(view.results, undefined);

  const bare = (view: SwView) => {
    assert(view.role === "pad");
    for (const key of ["clock", "noise", "startAt"]) assert(!(key in view), key);
  };
  pads.forEach((v) => bare(v as SwView));
  assert.deepEqual(pads.map((v) => v.role === "pad" && v.playing), [true, true, true, false]);

  // Auflösung: der Fernseher sofort, die Handys erst mit den Punkten.
  early.stop(2);
  early.stop(3);
  early.until("reveal");
  assert(early.tv().results && !early.tv().noise);
  for (const seat of [1, 4]) {
    const view = early.game.view(seat);
    bare(view);
    assert.equal(view.results, undefined);
  }
  early.run(settleAt);
  for (const seat of [1, 4]) assert.deepEqual(early.game.view(seat).results, early.tv().results);
});

test("Störplan: gleicher Seed, gleicher Plan, und nie sagt er die Wahrheit", () => {
  assert.deepEqual(planRound(seeded(42), []), planRound(seeded(42), []));
  const within = (value: number, min: number, max: number, what: string) => assert(value >= min && value <= max, `${what}: ${value}`);
  const gaps = (list: SwNoise[], min: number, max: number, end: number) => {
    within(list[0].at - visibleMs, 0, max, "Beginn");
    list.slice(1).forEach((n, i) => within(n.at - list[i].at, min, max, "Abstand"));
    assert(list.at(-1)!.at + max >= end, "reicht nicht bis zum Ende");
  };
  let loud = 0;
  for (let seed = 0; seed < 400; seed++) {
    const { targetMs, noise } = planRound(seeded(seed), []);
    const end = targetMs + overMs;

    const digits = only(noise, "digits");
    gaps(digits, 1_200, 2_200, end);
    digits.forEach((n, i) => {
      within(n.ms, 700, 1_100, "Dauer");
      within(n.rate, 0.7, 1.4, "Gang");
      assert(Math.abs(n.rate - 1) >= 0.12 - 1e-9, "läuft fast richtig");
      within(n.lane, 0, noiseLanes - 1, "Platz");
      assert.notEqual(n.lane, digits[i - 1]?.lane);
      // Der Abstand zur echten Zeit ändert sich gleichmäßig, die beiden Enden genügen.
      const [from, to] = [0, n.ms].map((ms) => n.from + n.rate * ms - (n.at + ms));
      assert(n.from >= 0 && from * to > 0 && Math.min(Math.abs(from), Math.abs(to)) >= 600, `${from} bis ${to}`);
    });

    const tempo = only(noise, "tempo");
    assert.equal(tempo[0].at, visibleMs);
    tempo.forEach((n, i) => {
      within(n.ms, 2_000, 3_500, "Wechsel");
      assert((n.bpm >= 44 && n.bpm <= 54) || (n.bpm >= 66 && n.bpm <= 86), `${n.bpm} Schläge`);
      if (!i) return;
      assert.equal(n.at, tempo[i - 1].at + tempo[i - 1].ms, "lückenlos");
      assert.notEqual(n.bpm, tempo[i - 1].bpm);
    });
    assert(tempo.at(-1)!.at + tempo.at(-1)!.ms >= end);

    const flashes = only(noise, "flash");
    gaps(flashes, 1_600, 2_600, end);
    for (const n of flashes) {
      assert(n.ms === 800 && noiseTexts[n.text]);
      if (n.text !== nowText) continue;
      loud++;
      assert(n.at > targetMs + 600 || n.at + n.ms < targetMs - 600, "„JETZT!“ am Ziel");
    }
  }
  assert(loud > 100, "„JETZT!“ kommt sonst durchaus vor");
});

test("Ton: Ticks sitzen auf den Schlägen des Metronoms, Übergänge klingen genau einmal", () => {
  const t = table({ seed: 8 });
  t.begin();
  const countdown = t.tv();
  const noise = countdown.noise!;
  const beats = beatsOf(noise);
  assert(beats.length > 5 && beats[0] > visibleMs);
  // Ganze Zahlen sind die Anschläge des Pendels, auch über Tempowechsel hinweg.
  beats.forEach((at, i) => assert(Math.abs(swingAt(noise, at) - (i + 1)) < 1e-6));
  const cues = roundCues(countdown);
  assert.deepEqual(cues.filter((c) => c.sound === "beat").map((c) => c.at), [-3_000, -2_000, -1_000]);
  assert.deepEqual(cues.filter((c) => c.sound === "stray").map((c) => c.at), beats);
  assert(cues.every((c) => c.sound === "stray" || c.at <= visibleMs), "ehrliche Ticks nur bei sichtbarer Uhr");

  t.run(countdownMs);
  assert.equal(roundKey(t.tv()), roundKey(countdown), "countdown → run bricht nichts ab");
  assert.deepEqual(changeCues(countdown, t.tv()), []);
  t.to(t.tv().targetMs! + 30);
  const before = t.tv();
  t.stop(1);
  assert.deepEqual(changeCues(before, t.tv()), [{ sound: "click", at: 0 }]);
  t.stop(2);
  t.to(t.tv().targetMs! + 900);
  t.stop(3);
  const last = t.tv();
  t.until("reveal");
  const reveal = t.tv();
  assert.equal(roundKey(reveal), undefined);
  assert.deepEqual(changeCues(last, reveal).map((c) => c.sound), ["pop", "drum", "fanfare"]);
  assert.deepEqual(changeCues(reveal, reveal), []);
  t.run(settleAt);
  assert.deepEqual(changeCues(reveal, t.tv()), [{ sound: "exact", at: 0 }]);
});

test("Zeitstrahl: Acht Marker liegen überschneidungsfrei im Bild und fallen vom schlechtesten zum besten", () => {
  const target = 8_000;
  const rate = (stops: (number | undefined)[]): SwResult[] => {
    const judged = stops.map((ms, i) => ({ seat: i + 1, ...judge(target, ms) }));
    const best = Math.max(...judged.map((r) => r.points));
    return judged.map((r) => ({ ...r, winner: best > 0 && r.points === best }));
  };
  const rng = seeded(3);
  const cases: (number | undefined)[][] = [
    Array(8).fill(target), // alle gleich, alle mit Abzeichen
    Array(8).fill(target + overMs), // alle weit hinter der Skala
    Array(8).fill(undefined),
    [target, target + 90, target - 90, target + 400, 2_000, undefined, undefined, undefined],
    ...Array.from({ length: 300 }, () =>
      Array.from({ length: 8 }, () => (rng.int(6) ? visibleMs + rng.int(target + overMs - visibleMs) : undefined))),
    ...Array.from({ length: 300 }, () => Array.from({ length: 8 }, () => target - 300 + rng.int(600))),
  ];
  for (const stops of cases) {
    const results = rate(stops);
    const { marks, left, right } = beamOf(results);
    assert.equal(marks.length, 8);
    const boxes = marks.map((m) => {
      const half = (wide + (m.result.exact ? stampWide : 0)) / 2;
      return { left: m.x - half, right: m.x + half, top: m.y - 23, bottom: m.y + 23 };
    });
    boxes.forEach((a, i) => {
      // Oben liegt die Kopfzeile, ab 586 beginnen die Spielerkarten.
      assert(a.left >= 0 && a.right <= 1_280 && a.top >= 70 && a.bottom <= 586, JSON.stringify(a));
      for (const b of boxes.slice(i + 1))
        assert(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, `Überschneidung bei ${stops}`);
    });
    for (const m of marks) {
      assert.equal(m.point === undefined, m.result.offMs === undefined);
      if (m.point !== undefined) assert(m.point >= left && m.point <= right);
      assert.equal(m.beyond, Math.abs(m.result.offMs ?? 0) > 2_500 ? Math.sign(m.result.offMs!) : 0);
      if (m.result.winner) assert.equal(m.at, winnerAt);
    }
    const drops = dropsOf(results);
    const off = drops.map((d) => Math.abs(results[d.seat - 1].offMs ?? Infinity));
    off.slice(1).forEach((o, i) => assert(o <= off[i]));
    drops.slice(1).forEach((d, i) => assert(d.at > drops[i].at));
    assert(drops.every((d) => d.at >= 800 && d.at <= 3_400));
  }
});

test("Ausfall eines Handys: Die Runde wartet nicht, wer rechtzeitig zurück ist, darf noch stoppen", () => {
  const t = table();
  t.begin();
  t.run(countdownMs);
  t.to(3_000);
  t.offline.add(2);
  t.to(4_000);
  assert.equal(t.tv().paused, undefined);
  t.stop(1);
  t.offline.delete(2);
  t.to(5_000);
  t.stop(2);
  // Ein gewerteter Stopp bleibt nach dem Wiederverbinden gesperrt.
  t.offline.add(1);
  t.to(5_300);
  t.offline.delete(1);
  t.stop(1);
  t.offline.add(3);
  t.run(restMs + 50);
  assert.equal(t.game.phase, "reveal");
  assert.deepEqual(t.tv().results!.map((r) => r.stoppedMs), [4_000, 5_000, undefined]);
  t.offline.delete(3);
  t.until("finished");
});

for (const [who, seats] of [["tv", [0]], ["players", [1, 2, 3]]] as const)
  test(`Pause (${who}): countdown und run beginnen neu, reveal und roundEnd laufen weiter`, () => {
    const t = table({ rounds: 3 });
    const leave = () => seats.forEach((s) => t.offline.add(s));
    const back = () => seats.forEach((s) => t.offline.delete(s));
    t.begin();
    const goals: number[] = [];
    for (const at of [-2_000, 4_000]) {
      t.to(at);
      if (at > 0) t.stop(1);
      const { step, targetMs, round, noise } = t.tv();
      goals.push(targetMs!);
      leave();
      assert.equal(t.tv().paused, who);
      const { notified } = t;
      t.run(100);
      const during = notified();
      t.stop(2);
      t.run(30_000);
      assert.equal(notified(), during, "in der Pause bleibt es still");
      back();
      t.run(50);
      const now = t.tv();
      assert.deepEqual([now.phase, now.paused, now.round], ["countdown", undefined, round]);
      assert(now.step > step && !goals.includes(now.targetMs!));
      assert.notDeepEqual(now.noise, noise);
      assert.deepEqual(stopsOf(now), [false, false, false]);
      assert(t.clock() <= -countdownMs + 100, "voller Countdown nach der Rückkehr");
    }
    t.until("run");
    t.to(4_000);
    for (const seat of [1, 2, 3]) t.stop(seat);
    t.until("reveal");
    const freeze = (phase: string, passed: number, left: number) => {
      t.run(passed);
      const { step } = t.game;
      leave();
      t.run(60_000);
      assert.deepEqual([t.game.phase, t.game.step], [phase, step]);
      back();
      t.run(left - 100);
      assert.equal(t.game.phase, phase);
      t.run(200);
      assert.notEqual(t.game.phase, phase);
    };
    const { results } = t.tv();
    freeze("reveal", 2_000, revealMs - 2_000);
    assert.equal(t.game.phase, "roundEnd");
    assert.deepEqual(t.tv().seats.map((s) => s.points), results!.map((r) => r.points), "Punkte genau einmal gebucht");
    freeze("roundEnd", 1_000, roundEndMs - 1_100);
    assert.deepEqual([t.game.phase, t.tv().round], ["countdown", 2]);
  });

test("Der einzige Takt endet mit dispose() und mit dem Endstand", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let now = 0;
  let notified = 0;
  const people = [1, 2].map((seat) => ({ seat, name: "P" + seat, character: 0 }));
  const make = () => new Stopwatch(() => people, () => notified++, () => true, undefined, { rng: seeded(3), now: () => now });
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 50) {
      now += 50;
      t.mock.timers.tick(50);
    }
  };
  const game = make();
  game.act(0, game.step, { type: "begin" });
  pass(countdownMs + 100);
  assert.equal(game.phase, "run");
  game.dispose();
  const before = [game.step, notified];
  pass(60_000);
  assert.deepEqual([game.step, notified], before);

  const idle = make();
  idle.act(0, idle.step, { type: "begin" });
  pass(60_000);
  assert.equal(idle.phase, "finished");
  const after = notified;
  pass(10_000);
  assert.equal(notified, after);
});

// --- Über echte Verbindungen ---------------------------------------------------------------------
type Client = Socket<ServerEvents, ClientEvents>;

test("Socket: Uhrabgleich, Wiederverbinden, Pause des Fernsehers und vorzeitiges Ende", { timeout: 15_000 }, async (t: TestContext) => {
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
    return { socket, token: made.token, game: () => seen.view?.stopwatch, code: made.view.code };
  }
  const host = await enter({ type: "create" });
  const ada = await enter({ type: "join", code: host.code, name: "Ada" });
  const ben = await enter({ type: "join", code: host.code, name: "Ben" });
  host.socket.emit("start", null, "stopwatch");
  await t.waitFor(() => assert.equal(host.game()?.phase, "setup"));
  const { id, step } = host.game()!;
  ada.socket.emit("stopwatch", id, step, { type: "begin" }); // Handys starten nicht
  host.socket.emit("stopwatch", id, step, { type: "begin" });
  await t.waitFor(() => assert.equal(ada.game()?.phase, "countdown"));
  assert.equal(ada.game()!.step, step + 1);

  const sync = () => ada.socket.timeout(2_000).emitWithAck("stopwatchSync", id);
  const [a, b] = [await sync(), await sync()];
  const tv = host.game();
  assert(tv?.role === "tv" && b >= a && a >= tv.clock!.phaseAt);
  await assert.rejects(ada.socket.timeout(200).emitWithAck("stopwatchSync", "falsch"));

  // Dieselbe Sitzung auf neuer Verbindung: gleicher Platz, die alte meldet ihn nicht ab.
  const again = await enter({ type: "resume", token: ben.token });
  assert.equal(again.game()?.phase, "countdown");
  ben.socket.disconnect();
  await new Promise((r) => setTimeout(r, 100));
  assert.deepEqual(host.game()!.seats.map((s) => [s.seat, s.online]), [[1, true], [2, true]]);

  // Fernseher weg und wieder da: Handys sehen die Pause, dieselbe Runde beginnt mit neuer Zielzeit.
  const { targetMs, step: running } = host.game()!;
  host.socket.disconnect();
  await t.waitFor(() => assert(ada.game()?.paused === "tv" && ada.game()!.step > running));
  const back = await enter({ type: "resume", token: host.token });
  await t.waitFor(() => {
    const game = back.game();
    assert(game?.role === "tv" && !game.paused && game.phase === "countdown" && game.round === 1);
    assert(game.targetMs !== targetMs && game.noise!.length > 0);
  });
  await t.waitFor(() => assert.equal(ada.game()!.paused, undefined));

  // „Spiel beenden“ führt zurück zur Auswahl; die alte ID ist danach wirkungslos.
  back.socket.emit("leave", id);
  await t.waitFor(() => assert.equal(ada.game(), undefined));
  await assert.rejects(ada.socket.timeout(200).emitWithAck("stopwatchSync", id));
  back.socket.emit("start", null, "stopwatch");
  await t.waitFor(() => assert.equal(back.game()?.phase, "setup", "ohne Vorgänger beginnt es im Setup"));
  assert.notEqual(back.game()!.id, id);
});
