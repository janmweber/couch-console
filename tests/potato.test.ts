// Heiße Kartoffel (Spec: docs/hot-potato-spec.md): Zündzeit, Zero-Leak, Aufgaben, Weitergabe und Ausfälle.
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { attachLobby } from "../src/server/lobby.ts";
import { heatAt, isOver, makeFuse, type Fuse } from "../src/server/potato/fuse.ts";
import { Potato } from "../src/server/potato/potato.ts";
import { check, makeTask, nextKind, projectTask, totalOf } from "../src/server/potato/tasks.ts";
import { seeded } from "../src/server/tavern/rng.ts";
import {
  autoMs,
  bar,
  barAt,
  boomMs,
  countdownMs,
  flightMs,
  graceMs,
  lockMs,
  modes,
  rivals,
  swipeDir,
  taskKinds,
  type Dir,
  type PotatoAction,
  type PotatoMode,
  type PotatoPhase,
  type PotatoTask,
  type PotatoView,
} from "../src/shared/potato.ts";
import type { Action, ClientEvents, ServerEvents, View } from "../src/shared/protocol.ts";

const landMs = flightMs + 100; // der Abwurf fällt zwischen zwei Ticks
const long: Fuse = [100, 100, 100, 9_000];
const strokes: Record<Dir, [number, number]> = { up: [0, -120], down: [0, 120], left: [-120, 0], right: [120, 0] };

type Setup = { mode?: PotatoMode; seed?: number; fuse?: Fuse };

// Partie mit `count` Personen auf den Plätzen 1…n und angehaltener Uhr. `on`: verbundene Plätze, 0 ist der Fernseher.
function table(t: TestContext, count: number, { mode = "single", seed = 1, fuse = long }: Setup = {}) {
  const people: { seat: number; name: string; character: number }[] = [];
  const on = new Set([0]);
  const join = (seat: number) => {
    people.push({ seat, name: "P" + seat, character: seat - 1 });
    on.add(seat);
  };
  for (let seat = 1; seat <= count; seat++) join(seat);
  let notes = 0;
  const game = new Potato(() => people, () => notes++, (seat) => on.has(seat), mode, { rng: seeded(seed), fuse: () => fuse });
  t.after(() => game.dispose());
  const view = (seat = 0) => game.view(seat);
  const act = (seat: number, action: PotatoAction, step = game.step) => game.act(seat, step, action);
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 100) t.mock.timers.tick(100);
  };
  const holder = () => view().holder!;
  // Eine richtige Eingabe, wie sie ein Mensch aus der Ansicht seines Handys ableitet.
  const hit = () => {
    const seat = holder();
    const { me, doing } = view(seat);
    const input = solve(me!.task!, doing!.done);
    if (input.type === "stop") while (!inZone(me!.task!, view().elapsed)) pass(100);
    act(seat, input.type === "stop" ? { type: "stop", t: view().elapsed } : input);
  };
  // Löst die laufende Aufgabe und wirft; zu zweit fliegt die Kartoffel von selbst.
  const hand = (to?: number) => {
    const from = holder();
    while (game.phase === "solve") hit();
    if (game.phase === "aim") act(from, { type: "throw", to: to ?? view(from).me!.targets![0] });
    assert.equal(game.phase, "flight");
    return from;
  };
  const begin = () => {
    act(0, { type: "begin" });
    pass(countdownMs);
    assert.equal(game.phase, "solve");
  };
  return { game, on, join, view, act, pass, holder, hit, hand, begin, notes: () => notes };
}

function freeze(t: TestContext) {
  t.mock.timers.enable({ apis: ["setInterval", "Date"] });
  t.mock.method(performance, "now", () => Date.now());
}

// Zündzeit, die kurz nach dem ersten Abwurf einer Partie mit diesem Seed abläuft.
function endsInFlight(t: TestContext, count: number, seed: number): Fuse {
  const probe = table(t, count, { seed });
  probe.begin();
  const before = Date.now();
  probe.hand();
  probe.game.dispose();
  return [1, 1, 1, Math.max(1, (Date.now() - before) / 100 - 1)];
}

const inZone = (task: PotatoTask, t: number) => task.kind === "bar" && barAt(t) >= task.from && barAt(t) <= task.to;

function solve(task: PotatoTask, done: number): PotatoAction {
  if (task.kind === "bar") return { type: "stop", t: 0 };
  if (task.kind === "swipe") {
    const [dx, dy] = strokes[task.want[done]];
    return { type: "swipe", at: done, dx, dy };
  }
  if (task.kind === "math") {
    const [a, sign, b] = task.text.split(" ");
    const result = sign === "+" ? Number(a) + Number(b) : Number(a) - Number(b);
    return { type: "tap", at: done, pick: task.options.indexOf(result) };
  }
  if (task.kind === "order") return { type: "tap", at: done, pick: task.keys.indexOf(task.want[done]) };
  return { type: "tap", at: done, pick: (task.tiles as string[]).indexOf(task.want) };
}

// --- 1. Zündzeit ---------------------------------------------------------------------------------

test("Zündzeit: Abschnitte in den Grenzen, gestreut, reproduzierbar, Stufen wechseln genau an den Kanten", () => {
  const bounds = {
    single: [[60, 130], [50, 110], [40, 100], [20, 120]],
    ko: [[45, 98], [38, 83], [30, 75], [15, 90]],
  };
  for (const mode of modes) {
    const rng = seeded(7);
    const fuses = Array.from({ length: 200 }, () => makeFuse(rng, mode));
    for (const fuse of fuses)
      fuse.forEach((ticks, i) => assert(Number.isInteger(ticks) && ticks >= bounds[mode][i][0] && ticks <= bounds[mode][i][1], mode + i + ":" + ticks));
    for (let i = 0; i < 4; i++) assert(new Set(fuses.map((f) => f[i])).size > 20, mode + i);
    assert.deepEqual(makeFuse(seeded(7), mode), fuses[0]);
  }
  const fuse: Fuse = [3, 4, 5, 6];
  assert.deepEqual([0, 2, 3, 6, 7, 11, 12, 17].map((n) => heatAt(fuse, n)), [0, 0, 1, 1, 2, 2, 3, 3]);
  assert.deepEqual([17, 18].map((n) => isOver(fuse, n)), [false, true]);
});

// --- 2. Zero-Leak --------------------------------------------------------------------------------

test("Zero-Leak: nur bekannte Felder, Aufgabe und Ziele nur beim Besitzer", (t) => {
  freeze(t);
  const { game, view, pass, join, hand, act, hit } = table(t, 3, { mode: "ko", fuse: [10, 10, 10, 60] });
  const known = ["id", "step", "mode", "phase", "paused", "auto", "elapsed", "heat", "holder", "flight", "seats", "guests", "out", "doing", "me"];
  const seen = new Set<PotatoPhase>();
  const look = () => {
    seen.add(game.phase);
    for (const seat of [0, 1, 2, 3, 4]) {
      const v = view(seat);
      assert.deepEqual(Object.keys(v).filter((key) => !known.includes(key)), []);
      for (const s of v.seats) assert.deepEqual(Object.keys(s), ["seat", "name", "character", "online", "throws"]);
      const mine = seat > 0 && seat === v.holder;
      assert.equal(!!v.me, seat > 0 && seat < 4 && game.phase !== "setup", "me " + seat);
      assert.equal(!!v.me?.task, mine && v.phase === "solve");
      assert.equal(!!v.me?.targets, mine && v.phase === "aim");
      assert.equal(!!v.doing, v.phase === "solve");
      if (v.me?.task?.kind === "math") assert(!("correct" in v.me.task));
    }
  };
  look();
  act(0, { type: "begin" });
  join(4); // zu spät, schaut zu
  assert.equal(view().guests, 1);
  look();
  pass(countdownMs);
  look();
  while (game.phase === "solve") hit();
  look();
  act(view().holder!, { type: "throw", to: view(view().holder!).me!.targets![0] });
  look();
  pass(landMs);
  hand();
  while ((game.phase as PotatoPhase) !== "finished") {
    pass(100);
    look();
  }
  assert.deepEqual([...seen].sort(), ["aim", "boom", "countdown", "finished", "flight", "setup", "solve"]);
});

test("Zero-Leak: Gleiche Partie mit anderer Restzeit sieht bis zur Explosion für alle gleich aus", (t) => {
  freeze(t);
  // Bei `short` läuft die Zündzeit im Flug ab, `longer` brennt weiter.
  const lit = (fuse: Fuse) => table(t, 3, { seed: 5, fuse });
  const strip = ({ id, ...rest }: PotatoView) => rest;
  const short = lit(endsInFlight(t, 3, 5));
  const longer = lit([1, 1, 1, 9_000]);
  const both = [short, longer];
  const same = () => {
    for (const seat of [0, 1, 2, 3, 4]) assert.deepEqual(strip(short.view(seat)), strip(longer.view(seat)), "Platz " + seat);
    assert.equal(short.notes(), longer.notes());
  };
  for (const g of both) {
    g.join(4);
    g.on.delete(4);
    g.act(0, { type: "begin" });
  }
  same();
  // Beide teilen sich eine Uhr; jede Eingabe geht an beide.
  const step = () => {
    t.mock.timers.tick(100);
    same();
  };
  for (let ms = 0; ms < countdownMs; ms += 100) step();
  while (longer.game.phase !== "flight") {
    const seat = longer.holder();
    const { me, doing } = longer.view(seat);
    if (me!.targets) for (const g of both) g.act(seat, { type: "throw", to: me!.targets[0] });
    else {
      const input = solve(me!.task!, doing!.done);
      if (input.type === "stop") while (!inZone(me!.task!, longer.view().elapsed)) step();
      for (const g of both) g.act(seat, input.type === "stop" ? { type: "stop", t: g.view().elapsed } : input);
    }
    same();
  }
  const { to } = longer.view().flight!;
  for (let ms = 100; ms < landMs; ms += 100) step();
  t.mock.timers.tick(100);
  assert.deepEqual([short.game.phase, short.holder()], ["finished", to]);
  assert.deepEqual([longer.game.phase, longer.holder()], ["solve", to]);
});

// --- 3. Aufgaben ---------------------------------------------------------------------------------

test("Aufgaben: genau eine richtige Antwort, keine Doppelten, keine verwechselbaren Farben", () => {
  for (const kind of taskKinds)
    for (let seed = 1; seed <= 4; seed++) {
      const task = makeTask(seeded(seed), kind);
      const label = kind + seed;
      assert.deepEqual(makeTask(seeded(seed), kind), task, label);
      const shown = projectTask(task);
      const total = totalOf(task);
      if (task.kind === "math") {
        assert(!("correct" in shown), label);
        assert.equal(new Set(task.options).size, 4, label);
        assert(task.options.every((n) => n >= 0), label);
        assert.equal(total, 3);
      } else if (task.kind === "color" || task.kind === "item") {
        assert.equal(new Set(task.tiles).size, task.tiles.length, label);
        assert((task.kind === "color" ? [4, 5, 6] : [6, 9]).includes(task.tiles.length), label);
        if (task.kind === "color") for (const pair of rivals) assert(!pair.every((id) => task.tiles.includes(id)), label);
      } else if (task.kind === "order") {
        assert.equal(new Set(task.keys).size, 6, label);
        assert.equal(new Set(task.want).size, total, label);
        assert(total === 3 || total === 4, label);
      } else if (task.kind === "swipe") assert(total <= 2 && task.want[0] !== task.want[1], label);
      if (task.kind === "bar") continue;
      for (let done = 0; done < total; done++) {
        const right = solve(shown, done);
        assert.equal(check(task, done, right, 1_000), "hit", label);
        const size: number = task.kind === "math" ? 4 : task.kind === "order" ? 6 : task.kind === "swipe" ? 0 : task.tiles.length;
        const picks: string[] = Array.from({ length: size }, (_, pick) => check(task, done, { type: "tap", at: done, pick }, 1_000));
        if (size) assert.deepEqual([picks.filter((v) => v === "hit").length, picks.filter((v) => v === "miss").length], [1, size - 1], label);
        for (const pick of [-1, size, 0.5, NaN, "0", null]) assert.equal(check(task, done, { type: "tap", at: done, pick }, 1_000), "void", label);
      }
    }
  // Nie zweimal derselbe Typ nacheinander.
  const rng = seeded(3);
  let last = nextKind(rng);
  for (let i = 0; i < 40; i++) {
    const kind = nextKind(rng, last);
    assert.notEqual(kind, last);
    last = kind;
  }
});

test("Wischen und Balken: Winkel, Mindestweg und Zeitfenster", () => {
  assert.deepEqual([swipeDir(48, 0), swipeDir(0, -48), swipeDir(-100, 50), swipeDir(20, 100)], ["right", "up", "left", "down"]);
  assert.deepEqual([swipeDir(47, 0), swipeDir(100, 60), swipeDir(70, 70), swipeDir(0, 0)], [undefined, undefined, undefined, undefined]);
  const swiping = { kind: "swipe", want: ["left"] } as const;
  const wipe = (dx: unknown, dy: unknown) => check({ ...swiping, want: ["left"] }, 0, { type: "swipe", dx, dy }, 0);
  assert.deepEqual([wipe(-90, 0), wipe(90, 0), wipe(10, 0), wipe(NaN, 0), wipe(-Infinity, 0), wipe("-90", 0)], ["hit", "miss", "void", "void", "void", "void"]);

  const task = makeTask(seeded(2), "bar");
  assert(task.kind === "bar");
  assert(Math.abs(task.to - task.from - bar.width) < 1e-9);
  const middle = ((task.from + task.to) / 2) * bar.sweep;
  const stop = (t: unknown, now: number) => check(task, 0, { type: "stop", t }, now);
  assert.equal(stop(middle, middle + 200), "hit"); // zählt, was auf dem Handy zu sehen war
  assert.equal(stop(middle, middle + bar.late + bar.sweep * 0.9), "miss"); // zu alt, wird geklemmt
  assert.equal(stop(0, 0), "miss");
  assert.deepEqual([stop(NaN, middle), stop("x", middle), stop(undefined, middle)], ["void", "void", "void"]);
});

test("Fehler: 400 ms Sperre, Folgen von vorn, Rechnen behält den Fortschritt, doppelte Tipps zählen nicht", (t) => {
  freeze(t);
  const met = new Set<string>();
  for (let seed = 1; met.size < 2 && seed < 60; seed++) {
    const { view, begin, act, hit, pass, holder } = table(t, 3, { seed });
    begin();
    const seat = holder();
    const { task } = view(seat).me!;
    if ((task!.kind !== "order" && task!.kind !== "math") || met.has(task!.kind)) continue;
    met.add(task!.kind);
    const right = solve(task!, 0) as Extract<PotatoAction, { type: "tap" }>;
    hit();
    act(seat, right); // derselbe Tipp noch einmal, für den alten Schritt
    assert.deepEqual([view().doing!.done, view().doing!.misses], [1, 0]);
    const next = solve(view(seat).me!.task!, 1) as typeof right;
    act(seat, { ...next, pick: (next.pick + 1) % 4 });
    const after = task!.kind === "math" ? 1 : 0;
    assert.deepEqual([view().doing!.done, view().doing!.misses], [after, 1]);
    hit();
    assert.equal(view().doing!.done, after, "gesperrt");
    pass(lockMs);
    hit();
    assert.equal(view().doing!.done, after + 1);
  }
  assert.equal(met.size, 2);
});

// --- 4. Weitergabe -------------------------------------------------------------------------------

test("Weitergabe: nur gültige Ziele, nur der Besitzer, nur der aktuelle Schritt", (t) => {
  freeze(t);
  const { game, view, act, begin, hit, holder, pass, on, join } = table(t, 1);
  act(0, { type: "begin" });
  assert.equal(game.phase, "setup", "allein geht es nicht los");
  join(2);
  join(3);
  act(1, { type: "begin" });
  assert.equal(game.phase, "setup", "nur der Host startet");
  act(0, { type: "setup", mode: "quatsch" as PotatoMode });
  assert.equal(view().mode, "single");
  begin();
  const from = holder();
  const others = [1, 2, 3].filter((seat) => seat !== from);
  const { step } = game;
  act(others[0], solve(view(from).me!.task!, 0));
  assert.equal(view().doing!.done, 0, "fremde Eingabe");
  while (view().phase === "solve") hit();
  assert.deepEqual(view(from).me!.targets, others);
  for (const to of [from, 0, 4, 1.5, "2", null, undefined]) act(from, { type: "throw", to } as PotatoAction);
  act(others[0], { type: "throw", to: others[1] });
  act(from, { type: "throw", to: others[0] }, step);
  for (const junk of [null, 7, "x", {}]) game.act(from, game.step, junk);
  assert.equal(game.phase, "aim");
  on.delete(others[1]); // Getrennte bleiben ein Ziel
  act(from, { type: "throw", to: others[1] });
  assert.deepEqual(view().flight, { from, to: others[1] });
  assert.equal(view().seats.find((s) => s.seat === from)!.throws, 1);
  pass(landMs);
  assert.deepEqual([game.phase, holder()], ["solve", others[1]]);
});

test("Explosion: beim Lösen, beim Zielen und erst bei der Landung, eine Runde führt direkt in den Endstand", (t) => {
  freeze(t);
  const solving = table(t, 3, { fuse: [5, 5, 5, 5] });
  solving.begin();
  const first = solving.holder();
  solving.pass(1_900);
  assert.equal(solving.game.phase, "solve");
  solving.pass(100);
  assert.deepEqual([solving.game.phase, solving.holder(), solving.view().out], ["finished", first, [first]]);

  const aiming = table(t, 3, { fuse: [20, 20, 20, 40] });
  aiming.begin();
  const owner = aiming.holder();
  while (aiming.game.phase === "solve") aiming.hit();
  assert.equal(aiming.game.phase, "aim");
  aiming.pass(10_000);
  assert.deepEqual([aiming.game.phase, aiming.holder()], ["finished", owner]);

  // Zu zweit fliegt sie ohne Zielwahl. Die Zündzeit endet im Flug, es trifft den Empfänger.
  const pair = table(t, 2, { seed: 4, fuse: endsInFlight(t, 2, 4) });
  pair.begin();
  const from = pair.hand();
  pair.pass(flightMs);
  assert.equal(pair.game.phase, "flight");
  pair.pass(100);
  assert.deepEqual([pair.game.phase, pair.holder()], ["finished", 3 - from]);
});

test("K.O.: läuft bis zu einer Person, Ausgeschiedene sind kein Ziel mehr", (t) => {
  freeze(t);
  const { game, view, begin, pass, holder, hand } = table(t, 4, { mode: "ko", fuse: [40, 40, 40, 80] });
  begin();
  for (let round = 1; round <= 3; round++) {
    while (game.phase === "solve" && view().heat < 2) {
      hand();
      pass(landMs);
    }
    while (game.phase !== "boom" && (game.phase as PotatoPhase) !== "finished") pass(100);
    const { out } = view();
    assert.equal(out.length, round);
    assert.equal(out.at(-1), holder());
    assert.equal(new Set(out).size, round);
    if (round === 3) break;
    pass(boomMs);
    assert.deepEqual([game.phase, view().heat], ["countdown", 0]);
    pass(countdownMs);
    assert(!out.includes(holder()));
    if (round === 1) {
      const from = holder();
      while ((game.phase as PotatoPhase) === "solve") {
        const { me, doing, elapsed } = view(from);
        const input = solve(me!.task!, doing!.done);
        if (input.type === "stop" && !inZone(me!.task!, elapsed)) pass(100);
        else game.act(from, game.step, input.type === "stop" ? { type: "stop", t: elapsed } : input);
      }
      assert.deepEqual(view(from).me!.targets, [1, 2, 3, 4].filter((seat) => seat !== from && !out.includes(seat)));
    }
  }
  assert.equal(game.phase, "finished");
});

// --- 5. Ausfälle ---------------------------------------------------------------------------------

test("Pausen: Ohne Fernseher oder ohne Mitspieler steht auch die Zündzeit", (t) => {
  freeze(t);
  const { game, view, begin, pass, on, act, holder } = table(t, 3, { fuse: [5, 5, 5, 25] });
  begin();
  pass(1_000);
  for (const [off, reason] of [[[0], "tv"], [[1, 2, 3], "players"]] as const) {
    for (const seat of off) on.delete(seat);
    const { elapsed } = view();
    pass(60_000);
    assert.deepEqual([view().paused, view().elapsed, game.phase], [reason, elapsed, "solve"]);
    const seat = holder();
    act(seat, solve(view(seat).me!.task!, 0));
    assert.equal(view().doing!.done, 0);
    for (const seat of off) on.add(seat);
    assert.equal(view().paused, undefined);
  }
  pass(2_900);
  assert.equal(game.phase, "solve");
  pass(100);
  assert.equal(game.phase, "finished");
});

test("Autopilot: nach 3 s getrennt übernimmt er, wirft nach 4 s zu Verbundenen und endet bei der Rückkehr", (t) => {
  freeze(t);
  const { game, view, begin, pass, on, holder, hit } = table(t, 4);
  begin();
  const from = holder();
  const [ghost, ...rest] = [1, 2, 3, 4].filter((seat) => seat !== from);
  on.delete(ghost);
  const { task } = view(from).me!;
  on.delete(from);
  pass(graceMs - 100);
  assert.equal(view().auto, undefined);
  pass(100);
  assert.equal(view().auto, true);

  // Zurück mitten im Autopiloten: gleiche Aufgabe, und die Frist beginnt von vorn.
  pass(autoMs - 200);
  on.add(from);
  assert.equal(view().auto, undefined);
  assert.deepEqual(view(from).me!.task, task);
  pass(1_000);
  assert.equal(game.phase, "solve");
  on.delete(from);
  pass(graceMs);
  pass(autoMs - 200);
  assert.equal(game.phase, "solve");
  pass(200);
  assert.equal(game.phase, "flight");
  assert(rest.includes(view().flight!.to), "nicht zur getrennten Person");

  // Wer schon lange weg ist, fängt mit laufendem Autopiloten.
  pass(landMs);
  while (game.phase === "solve") hit();
  game.act(holder(), game.step, { type: "throw", to: ghost });
  pass(landMs);
  assert.deepEqual([holder(), view().auto], [ghost, true]);
  pass(autoMs + 100);
  assert.equal(game.phase, "flight");
});

test("Im Endstand und nach dispose() läuft kein Takt mehr", (t) => {
  freeze(t);
  const ended = table(t, 2, { fuse: [1, 1, 1, 1] });
  ended.begin();
  ended.pass(400);
  assert.equal(ended.game.phase, "finished");
  const stopped = table(t, 3);
  stopped.begin();
  stopped.game.dispose();
  const before = [ended.notes(), stopped.notes(), stopped.view().elapsed];
  ended.pass(5_000);
  assert.deepEqual([ended.notes(), stopped.notes(), stopped.view().elapsed], before);
});

test("Lobby: Start, Wiederverbinden, getrennter Fernseher und Spiel beenden", { timeout: 25_000 }, async (t) => {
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
    return { socket, token: reply.token, code: reply.view.code, potato: () => (seen.view ?? reply.view).potato as PotatoView };
  }
  const until = (check: () => void) => t.waitFor(check, { timeout: 6000 });

  let tv = await enter({ type: "create" });
  const { code } = tv;
  const ada = await enter({ type: "join", code, name: "Ada" });
  const ben = await enter({ type: "join", code, name: "Ben" });
  tv.socket.emit("start", null, "potato");
  await until(() => assert.equal(tv.potato()?.phase, "setup"));
  const { id } = tv.potato();
  tv.socket.emit("potato", id, tv.potato().step, { type: "setup", mode: "ko" });
  await until(() => assert.equal(ben.potato()?.mode, "ko"));
  tv.socket.emit("potato", id, tv.potato().step, { type: "begin" });
  await until(() => assert.equal(tv.potato().phase, "solve"));

  // Neu geladenes Handy: gleiche Aufgabe, und die späte Trennung der alten Verbindung schadet nicht.
  const seat = tv.potato().holder!;
  const own = seat === 1 ? ada : ben;
  await until(() => assert(own.potato().me?.task));
  const { task } = own.potato().me!;
  const back = await enter({ type: "resume", token: own.token });
  assert.deepEqual(back.potato().me!.task, task);
  own.socket.disconnect();
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(tv.potato().seats.find((s) => s.seat === seat)!.online, true);

  // Ohne Fernseher Pause, nach der Rückkehr dieselbe Partie.
  tv.socket.disconnect();
  await until(() => assert.equal(back.potato().paused, "tv"));
  tv = await enter({ type: "resume", token: tv.token });
  await until(() => assert.deepEqual([tv.potato().id, tv.potato().paused], [id, undefined]));

  back.socket.emit("leave", id); // Handys dürfen das nicht
  tv.socket.emit("leave", id);
  await until(() => assert.equal(tv.potato(), undefined));
});
