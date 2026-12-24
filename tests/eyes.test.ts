// Augen auf! (Spec: docs/eyes-open-spec.md): Bauplan und Aufgaben, Wertung, Zero-Leak, Ablauf und Ausfälle.
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { holds } from "../src/server/eyes/ask.ts";
import { Eyes, type EyesCarry, type Person } from "../src/server/eyes/eyes.ts";
import { isCompare, makeRound, nextTask } from "../src/server/eyes/scene.ts";
import { attachLobby } from "../src/server/lobby.ts";
import { seeded } from "../src/server/tavern/rng.ts";
import {
  answerMs,
  cutMs,
  graceMs,
  introMs,
  lateMs,
  levels,
  pointsFor,
  pools,
  quiet,
  readyMs,
  revealMs,
  roundOptions,
  settleMs,
  stageOf,
  type EyesAction,
  type EyesPhase,
  type EyesPlan,
  type EyesSet,
  type EyesStage,
  type EyesTask,
  type EyesView,
} from "../src/shared/eyes.ts";
import type { Action, ClientEvents, ServerEvents, View } from "../src/shared/protocol.ts";

const kulissen: EyesSet[] = ["party", "markt", "park"];
const flow: EyesPhase[] = ["intro", "watch", "answer", "reveal"];

// Partie mit `count` Personen auf den Plätzen 1…n. `on` sind die verbundenen Plätze, 0 ist der Fernseher.
function table(t: TestContext, count: number, { seed = 1, carry }: { seed?: number; carry?: EyesCarry } = {}) {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const people: Person[] = [];
  const on = new Set([0]);
  const join = (seat: number) => {
    people.push({ seat, name: "P" + seat, character: seat - 1 });
    on.add(seat);
  };
  for (let seat = 1; seat <= count; seat++) join(seat);
  let notes = 0;
  const game = new Eyes(() => people, () => notes++, (seat) => on.has(seat), carry, seeded(seed));
  t.after(() => game.dispose());
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 100) t.mock.timers.tick(100);
  };
  const act = (seat: number, action: EyesAction, step = game.step) => game.act(seat, step, action);
  const lock = (seat: number, choice: number) => act(seat, { type: "lock", choice });
  // Lässt die Zeit laufen, bis `phase` (neu) beginnt. Der Fernseher meldet seine Szene dabei sofort als fertig.
  const until = (phase: EyesPhase) => {
    for (let i = 0; i < 1000; i++) {
      if (game.phase === "intro") act(0, { type: "ready" });
      const { step } = game;
      pass(100);
      if (game.step !== step && game.phase === phase) return;
    }
    assert.fail(phase + " nicht erreicht");
  };
  return { game, on, join, pass, act, lock, until, view: (seat = 0) => game.view(seat), notes: () => notes };
}

// --- 1. Bauplan und Aufgaben ---------------------------------------------------------------------

test("Gleicher Seed, gleiche Runde: vier Antworten, genau eine stimmt, das Ziel zeigt auf die Lösung", () => {
  for (const stage of [1, 2, 3] as EyesStage[])
    for (const task of new Set(pools[stage]))
      for (const set of kulissen)
        for (let seed = 1; seed <= 4; seed++) {
          const label = [task, set, stage, seed].join("/");
          const round = makeRound(seeded(seed), set, stage, task);
          assert.deepEqual(makeRound(seeded(seed), set, stage, task), round, label);
          const { a, b, sight } = round;
          const { options, claims, correct, target } = round.ask;
          assert.equal(round.ask.task, task, label);
          assert.equal(a.set, set);
          assert.equal(new Set(options.map((o) => o.text)).size, 4, label);
          assert.equal(options.length, 4, label);
          assert.deepEqual(claims.flatMap((claim, i) => (holds(claim, a, b) ? [i] : [])), [correct], label);

          const right = options[correct];
          const item = (plan: EyesPlan, id?: number) => plan.items.find((i) => i.id === id);
          if (task === "count") assert(target.type === "items" && right.text === String(target.ids.length), label);
          else if (target.type === "act") assert.equal(a.acts[target.index].who, right.character, label);
          else if (target.type === "actor") assert.equal(target.who, right.character, label);
          else if (target.type === "pass") assert(a.passes[target.index] && (!right.color || a.passes[target.index].color === right.color), label);
          else if (target.type === "items") assert(target.ids.length === 1 && item(a, target.ids[0])?.color === right.color, label);

          // Direkt nach und vor dem Vorhang passiert nichts.
          for (const { t, ms } of [...a.acts, ...a.passes]) assert(t >= quiet.before && t + ms <= sight.a - quiet.after, label);
          assert.equal(!!b, isCompare(task), label);
          if (!b) {
            assert.deepEqual([a.acts.length, a.passes.length, sight.a], [levels[stage].acts, levels[stage].passes, levels[stage].sight], label);
            continue;
          }
          // Vergleich: B steht still und weicht in genau einem Eintrag ab, dem Ziel der Auflösung.
          assert.deepEqual([sight.a, sight.b], [...levels[stage].compare], label);
          assert.deepEqual([b.acts, b.passes], [[], []], label);
          const same = (x: unknown, list: unknown[]) => list.some((y) => JSON.stringify(x) === JSON.stringify(y));
          const changed = [...a.items.filter((x) => !same(x, b.items)), ...a.actors.filter((x) => !same(x, b.actors))];
          assert.equal(changed.length, 1, label);
          assert(target.type === "change", label);
          const [entry] = changed;
          if ("who" in entry) assert.deepEqual([target.who, right.character], [entry.who, entry.who], label);
          else assert.equal(target.a, entry.id, label);
          assert.equal(b.items.length, a.items.length - (task === "missing" ? 1 : 0), label);
          if (task === "missing") assert.equal(item(b, target.a), undefined, label);
        }
});

test("Aufgabenfolge: Stufen steigen bis zum Finale, Ereignis und Vergleich kommen in jeder Partie vor", () => {
  assert.deepEqual(
    roundOptions.map((rounds) => Array.from({ length: rounds }, (_, i) => stageOf(i + 1, rounds))),
    [[1, 2, 3], [1, 1, 2, 2, 3], [1, 1, 2, 2, 3, 3, 3]],
  );
  for (const rounds of roundOptions)
    for (let seed = 1; seed <= 20; seed++) {
      const rng = seeded(seed);
      const played: EyesTask[] = [];
      while (played.length < rounds) played.push(nextTask(rng, rounds, played));
      const label = played.join();
      assert(played.includes("event") && played.some(isCompare), label);
      assert(played.every((task, i) => task !== played[i - 1] && pools[stageOf(i + 1, rounds)].includes(task)), label);
    }
});

// --- 2. Wertung ----------------------------------------------------------------------------------

test("Wertung: 600 plus bis zu 400 für Tempo, im Finale doppelt, sonst 0", (t) => {
  assert.deepEqual([answerMs, answerMs / 2, 0, -200].map((left) => pointsFor(left, false)), [1000, 800, 600, 600]);
  assert.deepEqual([answerMs, answerMs / 2, 0].map((left) => pointsFor(left, true)), [2000, 1600, 1200]);

  // Vier Personen tippen je Runde A bis D, die fünfte nie: Genau eine liegt richtig.
  const { game, act, lock, until, pass, view } = table(t, 5);
  act(0, { type: "setup", rounds: 3 });
  act(0, { type: "begin" });
  const total = new Map<number, number>();
  for (let round = 1; round <= 3; round++) {
    until("answer");
    pass(3000);
    for (let seat = 1; seat <= 4; seat++) lock(seat, seat - 1);
    until("reveal");
    assert(view().seats.every((s) => s.points === (total.get(s.seat) ?? 0)), "Punkte schon vor der Auflösung");
    pass(settleMs);
    const { correct, answers } = view().reveal!;
    const won = pointsFor(answerMs - 3000, round === 3);
    assert.equal(won, round === 3 ? 1800 : 900);
    assert.deepEqual(
      answers,
      [1, 2, 3, 4, 5].map((seat) => ({ seat, choice: seat === 5 ? undefined : seat - 1, points: seat - 1 === correct ? won : 0 })),
    );
    total.set(correct + 1, (total.get(correct + 1) ?? 0) + won);
    assert(view().seats.every((s) => s.points === (total.get(s.seat) ?? 0)));
  }
  until("finished");
  const top = Math.max(...total.values());
  assert.deepEqual(view().champions, game.players.filter((p) => p.points === top).map((p) => p.seat));
});

// --- 3. Zero-Leak --------------------------------------------------------------------------------

const keysOf = (value: object) => Object.entries(value).flatMap(([key, v]) => (v === undefined ? [] : [key])).sort();
const open = ["finale", "id", "phase", "round", "rounds", "seats", "step"]; // darf immer jeder sehen
const seatKeys = ["character", "locked", "name", "online", "points", "seat"];

test("Zero-Leak: Bauplan nur am Fernseher, Frage erst in answer, Lösung und Antworten erst in reveal", (t) => {
  const { game, act, join, lock, until, pass, view } = table(t, 2, { seed: 5 });
  act(0, { type: "begin" });
  join(3); // schaut zu
  const kinds = new Set<string>();
  for (let round = 1; round <= 5; round++) {
    // Die Ansicht des Fernsehers besteht in intro und watch aus genau diesen Feldern, bei jeder Aufgabe gleich.
    const tv = (beat: string) => {
      const v = view();
      assert.deepEqual(keysOf(v), [...open, "stage"].sort());
      assert.deepEqual(keysOf(v.stage!), ["beat", "elapsed", "plan"]);
      assert.deepEqual(keysOf(v.stage!.plan), ["actors", "acts", "items", "passes", "set"]);
      assert.equal(v.stage!.beat, beat);
      return v.stage!.plan;
    };
    const phones = () => {
      assert.deepEqual(keysOf(view(1)), [...open, "me"].sort());
      assert.deepEqual(keysOf(view(3)), open);
    };
    assert.equal(game.phase, "intro");
    const a = tv("a");
    phones();
    until("watch");
    let b: EyesPlan | undefined;
    while (view().phase === "watch") {
      const { beat } = view().stage!;
      phones();
      if (beat === "a") {
        assert.equal(b, undefined);
        assert.deepEqual(tv("a"), a); // Szene B bleibt am Server, bis der Vorhang zu ist
      } else b = tv(beat);
      pass(100);
    }

    // answer: alle sehen dasselbe, dazu nur, ob man selbst eingeloggt ist. Die Uhr stellt für alle dieselbe Frist dar.
    assert.equal(game.phase, "answer");
    const check = () => {
      for (const seat of [0, 1, 2, 3]) {
        const v = view(seat);
        assert.deepEqual(keysOf(v), [...open, "ask", "clock", ...(seat === 1 || seat === 2 ? ["me"] : [])].sort());
        assert.deepEqual(keysOf(v.ask!), ["options", "text"]);
        assert(v.ask!.options.every((o) => keysOf(o).every((key) => ["text", "color", "character"].includes(key))));
        if (v.me) assert.deepEqual(keysOf(v.me), ["locked"]);
        assert(v.seats.every((s) => keysOf(s).join() === seatKeys.join() && s.points === game.players.find((p) => p.seat === s.seat)!.points));
      }
    };
    check();
    lock(1, 2);
    check();
    assert.deepEqual([view(1).me, view(2).me], [{ locked: true }, { locked: false }]);
    lock(2, 0);

    // reveal: der Fernseher bekommt alles, die Handys erst mit den Punkten und nie einen Plan.
    assert.equal(game.phase, "reveal");
    const { scene, answers } = view().reveal!;
    assert.deepEqual([scene!.a, scene!.b], [a, b]);
    assert.deepEqual(answers.map((x) => x.choice), [2, 0]);
    kinds.add(b ? "vergleich" : scene!.target.type === "act" ? "ereignis" : "sonst");
    for (const seat of [1, 3]) assert.equal(view(seat).reveal, undefined);
    pass(settleMs);
    for (const seat of [1, 3]) assert.deepEqual(keysOf(view(seat).reveal!), ["answers", "correct", "settled"]);
    if (round < 5) until("intro");
  }
  assert.deepEqual([...kinds].sort(), ["ereignis", "sonst", "vergleich"]);
});

test("Zero-Leak: Wer was getippt hat und ob es stimmt, ändert bis zur Auflösung keine Ansicht", (t) => {
  const seen = [0, 1, 2, 3].map((choice) => {
    const { act, lock, until, view } = table(t, 3, { seed: 7 });
    act(0, { type: "begin" });
    until("answer");
    lock(1, choice);
    t.mock.timers.reset();
    return [0, 1, 2, 3].map((seat) => ({ ...view(seat), id: "" }));
  });
  for (const views of seen) assert.deepEqual(views, seen[0]);
});

// --- 4. Ablauf, Ausfälle, Aufräumen ----------------------------------------------------------------

test("Partie von setup bis finished, danach Revanche mit denselben Einstellungen", (t) => {
  const { game, join, pass, act, lock, view, notes } = table(t, 1);
  assert(view().problem);
  act(0, { type: "begin" });
  assert.equal(game.phase, "setup"); // allein geht es nicht los
  join(2);
  assert.equal(view().problem, undefined);
  // Fremdes und Kaputtes läuft ins Leere.
  act(1, { type: "begin" });
  act(0, { type: "begin" }, game.step + 1);
  for (const junk of [null, 7, "begin", {}, { type: "setup", rounds: 4 }]) game.act(0, game.step, junk);
  assert.deepEqual([game.phase, game.rounds], ["setup", 5]);
  act(0, { type: "setup", rounds: 3 });
  act(0, { type: "begin" });
  join(3);

  // Ohne Meldung des Fernsehers wartet intro höchstens 8 s, sonst dauert es 2 s.
  pass(readyMs - 100);
  assert.equal(game.phase, "intro");
  pass(100);
  assert.equal(game.phase, "watch");

  const sets: EyesSet[] = [];
  for (let round = 1; round <= 3; round++) {
    if (round > 1) {
      act(0, { type: "ready" });
      pass(introMs);
    }
    assert.deepEqual([game.phase, game.round, view().finale], ["watch", round, round === 3]);
    sets.push(view().stage!.plan.set);
    lock(1, 0); // zu früh
    const { compare, sight } = levels[stageOf(round, 3)];
    const stage = game.step;
    let ms = 0;
    for (; game.step === stage; ms += 100) pass(100);
    assert([sight, compare[0] + cutMs + compare[1]].includes(ms), ms + " ms Sichtzeit");
    assert.equal(game.phase, "answer");

    for (const choice of [-1, 4, 1.5, "0", undefined]) game.act(1, game.step, { type: "lock", choice });
    lock(3, 0); // Zuschauer
    lock(0, 0); // Fernseher
    act(1, { type: "lock", choice: 0 }, game.step - 1); // von gestern
    assert(view().seats.every((s) => !s.locked));
    lock(1, 1);
    const before = notes();
    lock(1, 2); // die erste Antwort gilt
    assert.equal(notes(), before);
    if (round === 1) {
      // Einer fehlt: Die Uhr läuft ab, danach bleibt noch der Nachlauf.
      pass(answerMs);
      assert.deepEqual([game.phase, view().clock!.left], ["answer", 0]);
      pass(lateMs);
    } else lock(2, 3); // alle da: sofort weiter
    assert.equal(game.phase, "reveal");
    assert.deepEqual(view().reveal!.answers.map((x) => x.choice), [1, round === 1 ? undefined : 3]);
    pass(revealMs);
  }
  assert.equal(game.phase, "finished");
  assert.deepEqual([...sets].sort(), [...kulissen].sort()); // jede Kulisse einmal
  assert(view().champions!.length >= 1);

  const { rounds, set } = game.carry();
  assert.deepEqual([rounds, set], [3, sets[2]]);
  t.mock.timers.reset();
  const again = table(t, 3, { carry: game.carry() });
  again.act(0, { type: "begin" });
  assert.notEqual(again.game.id, game.id);
  assert.deepEqual([again.game.rounds, again.game.round], [3, 1]);
  assert.deepEqual(again.view().seats.map((s) => s.points), [0, 0, 0]);
  assert.notEqual(again.view().stage!.plan.set, set);
});

test("Fernseher weg: Alles steht, danach geht es in answer und reveal an derselben Stelle weiter", (t) => {
  const { game, on, pass, act, lock, until, view } = table(t, 3);
  act(0, { type: "begin" });
  until("answer");
  pass(4000);
  lock(1, 0);
  const { step } = game;
  on.delete(0);
  assert.equal(view(1).paused, "tv"); // gilt sofort, nicht erst mit dem nächsten Takt
  pass(60_000);
  lock(2, 1);
  assert.deepEqual([game.step, view(1).clock!.left, view(2).me], [step, answerMs - 4000, { locked: false }]);
  on.add(0);
  assert.deepEqual([view(1).paused, view(1).me, view().clock!.left], [undefined, { locked: true }, answerMs - 4000]);
  pass(1000);
  assert.equal(view().clock!.left, answerMs - 5000);
  lock(2, 1);
  lock(3, 2);

  assert.equal(game.phase, "reveal");
  pass(settleMs - 100);
  on.delete(0);
  pass(60_000);
  assert.equal(game.settled, false);
  on.add(0);
  assert.equal(view().reveal!.scene!.elapsed, settleMs - 100);
  pass(100);
  assert.equal(game.settled, true);
  pass(revealMs - settleMs);
  assert.deepEqual([game.phase, game.round], ["intro", 2]);
});

test("Pause beim Hinschauen: dieselbe Runde beginnt mit neuer Szene, ganz gleich, wer fehlte", (t) => {
  const { game, on, pass, act, until, view } = table(t, 2);
  act(0, { type: "begin" });
  for (const [missing, paused] of [[[0], "tv"], [[1, 2], "players"]] as const) {
    until("watch");
    pass(3000);
    const { step, round } = game;
    const { plan } = view().stage!;
    for (const seat of missing) on.delete(seat);
    pass(30_000);
    assert.deepEqual([game.phase, game.round, game.step, view().paused], ["intro", round, step + 1, paused]);
    act(0, { type: "ready" }); // zählt in der Pause nicht
    for (const seat of missing) on.add(seat);
    assert.equal(view().paused, undefined);
    assert.equal(view().stage!.plan.set, plan.set);
    assert.notDeepEqual(view().stage!.plan, plan);
    pass(introMs);
    assert.equal(game.phase, "intro");
    act(0, { type: "ready" });
    pass(100);
    assert.equal(game.phase, "watch");
    pass(100);
    on.delete(1); // ein fehlendes Handy hält niemanden an
    pass(100);
    assert.deepEqual([game.phase, view().paused], ["watch", undefined]);
    on.add(1);
    // Auch eine Pause im intro fängt von vorn an: Nach dem Neuladen muss die Szene erst wieder stehen.
    until("answer");
    until("intro");
    const { step: intro, round: next } = game;
    act(0, { type: "ready" });
    on.delete(0);
    pass(100);
    on.add(0);
    assert.deepEqual([game.phase, game.round, game.step], ["intro", next, intro + 1]);
    pass(introMs);
    assert.equal(game.phase, "intro");
  }
});

test("Handy weg in answer: höchstens 3 s Schonfrist, wer zurückkommt, darf noch tippen", (t) => {
  const { game, on, pass, act, lock, until, view } = table(t, 3);
  act(0, { type: "begin" });
  until("answer");
  on.delete(3);
  lock(1, 0);
  lock(2, 1);
  pass(graceMs - 100);
  assert.equal(game.phase, "answer");
  pass(100);
  assert.equal(game.phase, "reveal");

  // Schon länger weg: Die nächste Runde wartet gar nicht erst.
  until("answer");
  lock(1, 0);
  lock(2, 1);
  assert.equal(game.phase, "reveal");

  // Nach Ablauf der Schonfrist zurück, solange noch jemand tippt.
  until("answer");
  lock(1, 0);
  pass(graceMs + 1000);
  on.add(3);
  assert.deepEqual([view(3).phase, view(3).me], ["answer", { locked: false }]);
  lock(3, 2);
  // Eingeloggt bleibt eingeloggt, auch wenn das Handy danach verschwindet.
  on.delete(3);
  pass(1000);
  on.add(3);
  assert.deepEqual(view(3).me, { locked: true });
  lock(3, 1);
  lock(2, 1);
  assert.equal(view().reveal!.answers.find((x) => x.seat === 3)!.choice, 2);
});

test("Nach dispose() läuft in keiner Phase noch ein Takt, im Endstand von selbst nicht", (t) => {
  for (const phase of ["setup", ...flow, "finished"] as const) {
    const { game, act, until, pass, notes } = table(t, 2, { carry: { rounds: 3 } });
    if (phase !== "setup") act(0, { type: "begin" });
    if (phase !== "setup" && phase !== "intro") until(phase);
    assert.equal(game.phase, phase);
    if (phase !== "finished") game.dispose();
    const before = [game.step, game.elapsed, notes()];
    pass(20_000);
    assert.deepEqual([game.step, game.elapsed, notes()], before, phase);
    t.mock.timers.reset();
  }
});

test("Lobby: Wiederverbinden, verspätete Trennung, Fernseher-Pause, Revanche und leave in jeder Phase", { timeout: 30_000 }, async (t) => {
  // Nur der Takt der Partie steht still, die Verbindungen laufen in echter Zeit.
  t.mock.timers.enable({ apis: ["setInterval"] });
  const server = createServer();
  const running = attachLobby(server, "https://party.example");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const url = "http://127.0.0.1:" + address.port;
  const clients: Socket<ServerEvents, ClientEvents>[] = [];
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
    // Was die Sitzung gleich mit der Antwort bekommt, ohne auf die nächste Ansicht zu warten.
    return { socket, token: reply.token, first: reply.view, eyes: () => (seen.view ?? reply.view).eyes as EyesView };
  }
  type Client = Awaited<ReturnType<typeof enter>>;
  const wait = (check: () => void) => t.waitFor(check, { timeout: 5000, interval: 5 });
  let tv = await enter({ type: "create" });
  const code = tv.first.code;
  let ada = await enter({ type: "join", code, name: "Ada" });
  const ben = await enter({ type: "join", code, name: "Ben" });
  const send = (who: Client, action: EyesAction) => who.socket.emit("eyes", who.eyes().id, who.eyes().step, action);
  // Zeit, nach der die Phase sicher vorbei ist. Der Rest einer Phase läuft in der nächsten schon mit, mehr als eine
  // überspringt er nie.
  const longest: Partial<Record<EyesPhase, number>> = { intro: readyMs, watch: 8000, answer: answerMs + lateMs, reveal: revealMs };
  const until = async (phase: EyesPhase) => {
    while (tv.eyes().phase !== phase) {
      const { step } = tv.eyes();
      const ms = longest[tv.eyes().phase];
      assert(ms, phase + " kommt nicht mehr");
      t.mock.timers.tick(ms);
      await wait(() => assert.notEqual(tv.eyes().step, step));
    }
  };
  const start = async (previous: string | null) => {
    tv.socket.emit("start", previous, "eyes");
    await wait(() => assert(tv.eyes() && tv.eyes().id !== previous));
  };
  const begin = async () => {
    send(tv, { type: "setup", rounds: 3 });
    send(tv, { type: "begin" });
    await wait(() => assert.equal(ada.eyes()?.phase, "intro"));
  };

  await start(null);
  await begin();
  await until("answer");
  send(ada, { type: "lock", choice: 1 });
  await wait(() => assert.equal(ada.eyes().me?.locked, true));

  // Ada verbindet sich neu, während die alte Verbindung noch steht: Deren späte Trennung meldet sie nicht ab.
  const old = ada.socket;
  const gone = new Promise((resolve) => old.once("disconnect", resolve));
  ada = await enter({ type: "resume", token: ada.token });
  const { phase, round, me, ask, reveal } = ada.first.eyes!;
  assert.deepEqual([phase, round, me, reveal], ["answer", 1, { locked: true }, undefined]);
  assert(ask);
  await gone;
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.deepEqual(tv.eyes().seats.map((s) => [s.online, s.locked]), [[true, true], [true, false]]);

  // Wer später kommt, schaut zu, auch nach dem Neuladen.
  const guest = await enter({ type: "join", code, name: "Cem" });
  guest.socket.disconnect();
  const back = await enter({ type: "resume", token: guest.token });
  assert.deepEqual([back.first.eyes!.phase, back.first.eyes!.me, back.first.eyes!.seats.length], ["answer", undefined, 2]);

  // Der Fernseher fällt aus und kommt mit seiner alten Sitzung zurück.
  tv.socket.disconnect();
  await wait(() => assert.equal(ben.eyes().paused, "tv"));
  const { left } = ben.eyes().clock!;
  t.mock.timers.tick(60_000);
  tv = await enter({ type: "resume", token: tv.token });
  assert.deepEqual([tv.first.eyes!.phase, tv.first.eyes!.paused, tv.first.eyes!.clock!.left], ["answer", undefined, left]);
  await wait(() => assert.equal(ben.eyes().paused, undefined));
  send(ben, { type: "lock", choice: 2 });
  await wait(() => assert.deepEqual(tv.eyes().reveal?.answers.map((x) => x.choice), [1, 2]));

  // „Nochmal“: neue Partie ohne Setup, mit denselben Runden, Punkten auf null und jetzt auch dem Zuschauer.
  await until("finished");
  const first = tv.eyes().id;
  await start(first);
  assert.deepEqual([tv.eyes().phase, tv.eyes().round, tv.eyes().rounds], ["intro", 1, 3]);
  assert.deepEqual(tv.eyes().seats.map((s) => [s.name, s.points]), [["Ada", 0], ["Ben", 0], ["Cem", 0]]);

  // „Spiel beenden“ wirkt in jeder Phase sofort, und danach bewegt sich nichts mehr.
  tv.socket.emit("leave", tv.eyes().id);
  await wait(() => assert.equal(tv.eyes(), undefined));
  for (const stop of ["setup", ...flow, "finished"] as const) {
    await start(null);
    if (stop !== "setup") await begin();
    await until(stop);
    assert.equal(tv.eyes().phase, stop);
    ada.socket.emit("leave", tv.eyes().id); // Handys dürfen das nicht
    tv.socket.emit("leave", tv.eyes().id);
    await wait(() => assert(!tv.eyes() && !ada.eyes(), stop));
    let views = 0;
    const count = () => views++;
    tv.socket.on("view", count);
    t.mock.timers.tick(20_000);
    await new Promise((resolve) => setTimeout(resolve, 20));
    tv.socket.off("view", count);
    assert.equal(views, 0, stop);
  }
});
