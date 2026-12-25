// Look Away (Spec docs/look-away-spec.md, 7.3): Wertung, beide Modi, Eskalation, Übergänge, Geheimhaltung, Eingaben, Ausfälle.
import test from "node:test";
import assert from "node:assert/strict";
import { LookAway, type LookCarry } from "../src/server/lookaway.ts";
import { seeded, type Rng } from "../src/server/tavern/rng.ts";
import {
  chooseMs,
  dirs,
  lagMs,
  leadOf,
  maxTakts,
  openCount,
  revealMs,
  roundEndMs,
  type LookDir,
  type LookPhase,
} from "../src/shared/lookaway.ts";

function table({ count = 3, seed = 1, mode = "caller", rounds = 1 }: { count?: number; seed?: number } & Partial<LookCarry> = {}) {
  const people = Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: "P" + (i + 1), character: i }));
  const off = new Set<number>();
  const state = { now: 10_000, notified: 0, next: undefined as number | undefined };
  const phases: LookPhase[] = [];
  const dice = seeded(seed);
  // `next` legt genau den nächsten Wurf fest. Zwischen Auftakt und „3!“ würfelt niemand, dort ist es die Richtung des Ansagers.
  const rng: Rng = {
    int(max) {
      const value = state.next ?? dice.int(max);
      state.next = undefined;
      return value;
    },
  };
  let step = -1;
  const game: LookAway = new LookAway(
    () => people,
    () => {
      state.notified++;
      if (game.step !== step) phases.push(game.phase);
      step = game.step;
    },
    (seat) => !off.has(seat),
    { mode, rounds },
    { rng, now: () => state.now, timer: false },
  );
  const view = (seat = 0) => game.view(seat);
  const act = (seat: number, action: unknown, at: unknown = game.step) => game.act(seat, at, action);
  const look = (seat: number, dir: unknown) => act(seat, { type: "look", dir });
  const skip = (ms: number) => {
    for (let left = ms; left > 0; left -= 50) {
      state.now += Math.min(50, left);
      game.tick();
    }
  };
  const until = (done: () => boolean) => {
    for (let ms = 0; !done(); ms += 50) {
      assert(ms < 20_000, `hängt in ${game.phase}`);
      skip(50);
    }
  };
  const open = () => dirs.filter((d) => !view().blocked.includes(d));
  // Bis zum nächsten Takt und dort über den Auftakt hinweg.
  const pick = () => {
    until(() => game.phase === "choose");
    skip(leadOf(view().takt) - view().elapsed);
  };
  // Ein ganzer Takt bis „3!“. `caller` gilt nur gegen den Ansager.
  const takt = (looks: Record<number, LookDir>, caller?: LookDir) => {
    pick();
    for (const [seat, dir] of Object.entries(looks)) look(Number(seat), dir);
    if (caller) state.next = open().indexOf(caller);
    until(() => game.phase === "reveal");
    return view().look!;
  };
  // Ein Takt ohne Treffer: Ansager oder Fänger schaut in eine andere offene Richtung als alle übrigen.
  const miss = () => {
    pick();
    const { catcher, seats } = view();
    const [a, b] = open();
    return takt(Object.fromEntries(seats.filter((s) => s.alive).map((s) => [s.seat, s.seat === catcher ? b : a])), catcher ? undefined : b);
  };
  const begin = () => act(0, { type: "begin" });
  const seat = (n: number) => view().seats.find((s) => s.seat === n)!;
  const alive = () => view().seats.filter((s) => s.alive).map((s) => s.seat);
  return { game, state, phases, off, view, act, look, skip, until, open, pick, takt, miss, begin, seat, alive };
}
const caughtIn = (look: { seats: { seat: number; caught: boolean }[] }) => look.seats.filter((l) => l.caught).map((l) => l.seat);
const standing = (tab: ReturnType<typeof table>) => tab.view().seats.map((s) => [s.place, s.points]);

// --- Alle vs. Ansager ----------------------------------------------------------------------------
test("Ansager: Treffer, Überleben, Plätze und Punkte", () => {
  const tab = table({ count: 4 });
  tab.begin();
  assert.deepEqual(caughtIn(tab.takt({ 1: "up", 2: "down", 3: "down", 4: "left" }, "up")), [1]);
  assert.deepEqual(tab.alive(), [2, 3, 4]);
  assert.deepEqual([tab.seat(1).place, tab.seat(1).points], [4, 0]);

  const look = tab.takt({ 2: "left", 3: "left", 4: "right" }, "left");
  assert.equal(look.caller, "left");
  assert.deepEqual(look.seats.map((l) => l.seat), [2, 3, 4], "Ausgeschiedene spielen nicht mehr mit");
  tab.until(() => tab.game.phase === "finished");
  // Wer gemeinsam fliegt, teilt sich den Platz. Punkte zählen, wer in einem früheren Takt ausgeschieden ist.
  assert.deepEqual(standing(tab), [[4, 0], [2, 1], [2, 1], [1, 3]]);
  assert.deepEqual(tab.view().winners, [4]);
});

test("Ansager: Stechen, wenn es alle erwischt", () => {
  const tab = table({ count: 2 });
  tab.begin();
  const look = tab.takt({ 1: "up", 2: "up" }, "up");
  assert.deepEqual([look.spared, caughtIn(look)], [true, [1, 2]]);
  assert.deepEqual(tab.alive(), [1, 2]);
  tab.skip(revealMs);
  assert.deepEqual([tab.game.phase, tab.view().takt], ["choose", 2]);
  assert.deepEqual(standing(tab), [[undefined, 0], [undefined, 0]]);
});

test("Ansager: Notbremse nach Takt 12 mit geteiltem Gesamtsieg", () => {
  const tab = table({ count: 3 });
  tab.begin();
  tab.takt({ 1: "up", 2: "down", 3: "down" }, "up");
  for (let takt = 2; takt <= maxTakts; takt++) {
    assert.deepEqual(caughtIn(tab.miss()), []);
    assert.equal(tab.view().takt, takt);
  }
  tab.until(() => tab.game.phase !== "reveal");
  assert.equal(tab.game.phase, "finished");
  assert.deepEqual(standing(tab), [[3, 0], [1, 1], [1, 1]]);
  assert.deepEqual(tab.view().winners, [2, 3]);
});

// --- 1 vs. Alle ----------------------------------------------------------------------------------
// Reihenfolge der Fänger bei diesem Zufall, ohne Treffer beobachtet.
function orderOf(count: number, seed: number) {
  const tab = table({ count, seed, mode: "catcher" });
  tab.begin();
  return Array.from({ length: count }, () => {
    tab.miss();
    return tab.view().catcher!;
  });
}

test("Fänger: wechselt je Takt durch alle Überlebenden, Ausgeschiedene fallen heraus", () => {
  const firsts = new Set<number>();
  for (let seed = 1; seed <= 20; seed++) {
    const order = orderOf(4, seed);
    firsts.add(order[0]);
    assert.deepEqual([...order].sort(), [1, 2, 3, 4]);
  }
  assert.equal(firsts.size, 4, "Jeder Platz kann beginnen");

  const [a, b, c, d] = orderOf(4, 7);
  const tab = table({ count: 4, seed: 7, mode: "catcher" });
  tab.begin();
  assert.equal(tab.view().catcher, a);
  assert.deepEqual(caughtIn(tab.takt({ [a]: "up", [b]: "up", [c]: "down", [d]: "left" })), [b]);
  for (const next of [c, d, a, c]) {
    tab.pick();
    assert.equal(tab.view().catcher, next);
    assert.deepEqual(caughtIn(tab.miss()), []);
  }
});

test("Fänger: ist in seinem Takt sicher und gewinnt, wenn er alle erwischt", () => {
  const tab = table({ count: 4, mode: "catcher" });
  tab.begin();
  const catcher = tab.view().catcher!;
  const look = tab.takt({ 1: "left", 2: "left", 3: "left", 4: "left" });
  assert.equal(look.caller, "left");
  assert.equal(look.spared, undefined, "Kein Stechen, der Fänger bleibt übrig");
  assert(!look.seats.some((l) => l.seat === catcher));
  assert.equal(caughtIn(look).length, 3);
  tab.until(() => tab.game.phase === "finished");
  assert.deepEqual(tab.view().winners, [catcher]);
  assert.equal(tab.seat(catcher).points, 3);
  assert.equal(tab.view().catcher, undefined);
});

test("Fänger: zu zweit wechseln sich beide ab, wer trifft, gewinnt", () => {
  const tab = table({ count: 2, mode: "catcher" });
  tab.begin();
  const first = tab.view().catcher!;
  tab.miss();
  tab.pick();
  const second = tab.view().catcher!;
  assert.equal(first + second, 3);
  tab.miss();
  tab.pick();
  assert.equal(tab.view().catcher, first);
  tab.takt({ 1: "down", 2: "down" });
  tab.until(() => tab.game.phase === "finished");
  assert.deepEqual(tab.view().winners, [first]);
});

// --- Eskalation ----------------------------------------------------------------------------------
test("Eskalation: ab Takt 5 sind zwei Richtungen gesperrt, niemand wählt oder zieht sie", () => {
  const drawn = new Set<string>();
  for (const mode of ["caller", "catcher"] as const)
    for (let seed = 1; seed <= 15; seed++) {
      const tab = table({ count: 3, seed, mode });
      tab.begin();
      for (let takt = 1; takt < maxTakts; takt++) {
        tab.until(() => tab.game.phase === "choose");
        const { blocked, elapsed } = tab.view();
        assert.equal(elapsed, 0, "Die Sperren stehen ab Beginn des Auftakts fest");
        assert.equal(blocked.length, takt < 5 ? 0 : 2);
        assert.equal(tab.open().length, openCount(takt));
        assert.equal(new Set(blocked).size, blocked.length);
        if (blocked.length) drawn.add([...blocked].sort().join());
        tab.pick();
        for (const dir of blocked) tab.look(1, dir);
        assert.equal(tab.seat(1).locked, false);
        tab.miss();
      }
      // Ohne Wahl zieht der Server, auch er nur unter den offenen Richtungen.
      const look = tab.takt({});
      for (const dir of [look.caller, ...look.seats.map((l) => l.dir)]) assert(tab.open().includes(dir));
    }
  assert.equal(drawn.size, 6, "Jedes Paar kommt vor");
});

// --- Übergänge -----------------------------------------------------------------------------------
test("Übergänge: eine Runde endet direkt, bei drei Runden folgt zweimal der Zwischenstand", () => {
  const short = table({ count: 2 });
  short.begin();
  short.takt({ 1: "up", 2: "down" }, "up");
  short.until(() => short.game.phase === "finished");
  assert.deepEqual(short.phases, ["choose", "reveal", "finished"]);
  const { step } = short.game;
  short.skip(10_000);
  assert.equal(short.game.step, step);

  const long = table({ count: 2, rounds: 3, mode: "catcher" });
  long.begin();
  const winners: number[] = [];
  for (let round = 1; round <= 3; round++) {
    long.pick();
    assert.deepEqual([long.view().round, long.view().takt, long.alive()], [round, 1, [1, 2]]);
    winners.push(long.view().catcher!);
    long.takt({ 1: "up", 2: "up" });
    long.until(() => long.game.phase !== "reveal");
    if (round === 3) break;
    assert.deepEqual(long.view().winners, [winners.at(-1)]);
    long.skip(roundEndMs - 50);
    assert.equal(long.game.phase, "roundEnd");
  }
  assert.deepEqual(long.phases, ["choose", "reveal", "roundEnd", "choose", "reveal", "roundEnd", "choose", "reveal", "finished"]);
  const wins = (seat: number) => winners.filter((w) => w === seat).length;
  assert.deepEqual(long.view().seats.map((s) => s.points), [wins(1), wins(2)]);
  assert.deepEqual(long.view().winners, [wins(1) > wins(2) ? 1 : 2]);

  const again = table({ count: 2, ...long.game.carry() });
  assert.deepEqual([again.view().mode, again.view().rounds, again.game.phase], ["catcher", 3, "setup"]);
  assert.notEqual(again.game.id, long.game.id);
  assert.deepEqual(again.view().seats.map((s) => s.points), [0, 0]);
});

// --- Geheimhaltung -------------------------------------------------------------------------------
test("Zero-Leak: Bis „3!“ steht nirgends eine Richtung, und die Wahl verändert keine Ansicht", () => {
  for (const mode of ["caller", "catcher"] as const) {
    // Zwei Partien mit gleichem Zufall und gleichen Zeiten, aber anderen Wahlen.
    const run = (choices: readonly number[]) => {
      const tab = table({ count: 3, seed: 5, mode });
      const seen: string[] = [];
      const record = () => {
        // Host, Spieler und ein Zuschauer auf Platz 9
        for (const seat of [0, 1, 2, 3, 9]) {
          const { id: _, ...view } = tab.view(seat);
          assert(!("look" in view) || view.look === undefined);
          const text = JSON.stringify({ ...view, blocked: undefined });
          for (const dir of dirs) assert(!text.includes(`"${dir}"`), `${dir} für Platz ${seat}`);
          seen.push(JSON.stringify(view));
        }
      };
      tab.begin();
      for (let takt = 1; takt < 5; takt++) tab.miss();
      tab.until(() => tab.game.phase === "choose"); // Takt 5, mit Sperren
      assert.equal(tab.view().blocked.length, 2);
      record();
      tab.pick();
      choices.forEach((n, i) => {
        tab.skip(300);
        tab.look(i + 1, tab.open()[n]);
        assert.equal(tab.seat(i + 1).locked, true);
        record();
      });
      while (tab.game.phase === "choose") {
        record();
        tab.skip(50);
      }
      assert.equal(tab.game.phase, "reveal");
      assert.deepEqual(tab.view(0), tab.view(9), "Eine Ansicht für alle");
      return { seen, look: tab.view().look! };
    };
    const one = run([0, 1, 0]),
      two = run([1, 0, 1]);
    assert.deepEqual(one.seen, two.seen);
    assert.notDeepEqual(one.look, two.look);
  }
});

// --- Eingaben ------------------------------------------------------------------------------------
test("Eingaben: Setup nur vom Host und nur mit gültigen Werten", () => {
  const tab = table({ count: 3 });
  const { act, view, game } = tab;
  const options = () => [view().mode, view().rounds];
  act(1, { type: "setup", mode: "catcher" });
  act(1, { type: "begin" });
  for (const junk of [{ mode: "x" }, { rounds: 2 }, { rounds: "3" }, { mode: null }]) act(0, { type: "setup", ...junk });
  act(0, { type: "setup", rounds: 3 }, game.step + 1);
  for (const junk of [null, undefined, 7, "begin", {}, []]) act(0, junk);
  assert.deepEqual([...options(), game.phase], ["caller", 1, "setup"]);
  act(0, { type: "setup", mode: "catcher" });
  act(0, { type: "setup", rounds: 5 });
  assert.deepEqual(options(), ["catcher", 5]);

  tab.off.add(2).add(3);
  tab.begin();
  assert.equal(game.phase, "setup", "Eine Person genügt nicht");
  tab.off.delete(2);
  tab.begin();
  tab.off.delete(3);
  assert.deepEqual(view().seats.map((s) => s.seat), [1, 2], "Wer beim Start getrennt war, schaut zu");
  act(0, { type: "setup", rounds: 1 });
  assert.equal(view().rounds, 5);
});

test("Eingaben: Nur die erste gültige Wahl zählt, alles andere bleibt wirkungslos", () => {
  const tab = table({ count: 4 });
  const { act, look, view, state } = tab;
  tab.begin();
  tab.takt({ 1: "up", 2: "down", 3: "down", 4: "down" }, "up"); // Platz 1 ist raus
  tab.until(() => tab.game.phase === "choose");
  const { step } = tab.game;
  const start = state.now;
  const quiet = (what: string, run: () => void) => {
    const { notified } = state;
    run();
    assert.equal(state.notified, notified, what);
  };
  state.now = start + leadOf(2) - 1;
  quiet("im Auftakt", () => look(2, "up"));
  state.now = start + leadOf(2);
  quiet("ausgeschieden, Zuschauer, Host", () => [1, 9, 0].forEach((seat) => look(seat, "up")));
  quiet("falscher Schritt", () => [step - 1, step + 1, String(step), undefined, null].forEach((at) => act(2, { type: "look", dir: "up" }, at ?? "")));
  quiet("Unsinn", () => {
    for (const dir of ["oben", "", null, 0, {}, ["up"], "__proto__"]) look(2, dir);
    for (const junk of [null, 7, "look", {}, { type: "begin" }, { type: "setup", rounds: 5 }]) act(2, junk);
  });
  look(2, "left");
  assert.equal(tab.seat(2).locked, true);
  quiet("zweiter Tipp", () => look(2, "right"));

  // Der Nachlauf gleicht das WLAN aus, danach ist Schluss.
  state.now = start + leadOf(2) + chooseMs + lagMs - 1;
  look(3, "right");
  assert.equal(tab.seat(3).locked, true);
  state.now++;
  quiet("nach dem Nachlauf", () => look(4, "right"));
  state.next = dirs.indexOf("up");
  tab.game.tick();
  assert.equal(tab.game.phase, "reveal");
  const seen = view().look!.seats.map((l) => [l.seat, l.auto ? "auto" : l.dir]);
  assert.deepEqual(seen, [[2, "left"], [3, "right"], [4, "auto"]]);
  quiet("in der Auflösung", () => look(4, "up"));
});

// --- Ausfälle ------------------------------------------------------------------------------------
test("Handy weg: Eine abgegebene Wahl zählt, sonst zieht der Server", () => {
  const tab = table({ count: 3 });
  tab.begin();
  tab.pick();
  tab.look(1, "left");
  tab.off.add(1).add(2);
  assert.equal(tab.view().paused, undefined);
  const { seats } = tab.takt({ 3: "right" }, "up");
  assert.deepEqual([seats[0].dir, seats[0].auto, seats[1].auto, seats[2].auto], ["left", undefined, true, undefined]);
  assert.equal(tab.seat(1).online, false);
});

test("Fernseher oder alle Handys weg: Der Takt beginnt neu, Fänger und Sperren bleiben", () => {
  for (const gone of [[0], [1, 2, 3]]) {
    const tab = table({ count: 3, seed: 3, mode: "catcher" });
    tab.begin();
    for (let takt = 1; takt < 5; takt++) tab.miss();
    tab.pick();
    tab.look(1, tab.open()[0]);
    tab.skip(1_000);
    const { step, takt, catcher, blocked } = tab.view();
    gone.forEach((s) => tab.off.add(s));
    assert.equal(tab.view().paused, gone[0] ? "players" : "tv");
    tab.look(2, tab.open()[0]);
    assert.equal(tab.seat(2).locked, false, "In der Pause wählt niemand");
    tab.skip(60_000);
    const now = tab.view();
    assert.deepEqual([now.phase, now.takt, now.catcher, now.blocked], ["choose", takt, catcher, blocked]);
    assert.equal(now.step, step + 1, "genau ein Neustart, egal wie lange die Pause dauert");
    assert.deepEqual(now.seats.map((s) => s.locked), [false, false, false]);
    gone.forEach((s) => tab.off.delete(s));
    tab.look(1, tab.open()[0]);
    assert.equal(tab.seat(1).locked, false, "Der Auftakt läuft noch einmal ganz");
    tab.skip(leadOf(takt) + chooseMs);
    assert.equal(tab.game.phase, "choose");
    tab.skip(lagMs + 50);
    assert.equal(tab.game.phase, "reveal");
  }
});

test("Fernseher weg in Auflösung und Zwischenstand: Die Uhr steht, das Ergebnis bleibt", () => {
  const tab = table({ count: 2, rounds: 3 });
  tab.begin();
  const look = tab.takt({ 1: "up", 2: "down" }, "up");
  for (const [phase, length] of [["reveal", revealMs], ["roundEnd", roundEndMs]] as const) {
    tab.until(() => tab.game.phase === phase);
    tab.skip(1_000);
    const before = tab.view();
    tab.off.add(0);
    tab.skip(30_000);
    const during = tab.view();
    assert.equal(during.paused, "tv");
    tab.off.delete(0);
    tab.skip(50);
    const after = tab.view();
    assert.deepEqual([after.phase, after.step, after.paused], [phase, before.step, undefined]);
    assert(Math.abs(after.elapsed - before.elapsed) <= 100, `${after.elapsed} statt ${before.elapsed}`);
    if (phase === "reveal") assert.deepEqual(after.look, look);
    else assert.deepEqual(after.winners, [2]);
    tab.skip(length - after.elapsed - 100);
    assert.equal(tab.game.phase, phase);
  }
});

test("Fänger weg: vor dem Takt übersprungen, im Takt bleibt es bei ihm", () => {
  const [a, b, c, d] = orderOf(4, 7);
  const tab = table({ count: 4, seed: 7, mode: "catcher" });
  tab.begin();
  tab.miss();
  tab.off.add(b);
  tab.pick();
  assert.equal(tab.view().catcher, c);
  // Getrennt während der Wahl: kein Wechsel, der Server zieht für ihn.
  tab.off.add(c);
  tab.skip(500);
  assert.equal(tab.view().catcher, c);
  tab.off.delete(b);
  tab.until(() => tab.game.phase === "reveal");
  assert(dirs.includes(tab.view().look!.caller));

  // Zurück: Wer übersprungen wurde, ist als Nächster dran.
  const next = table({ count: 4, seed: 7, mode: "catcher" });
  next.begin();
  next.miss();
  next.off.add(b);
  next.miss();
  next.off.delete(b);
  for (const seat of [b, d, a, c]) {
    next.pick();
    assert.equal(next.view().catcher, seat);
    next.miss();
  }

  // Nur ein Ausgeschiedener ist noch verbunden: Es geht weiter, und der Vorderste bleibt dran.
  const rest = table({ count: 4, seed: 7, mode: "catcher" });
  rest.begin();
  rest.takt({ [a]: "up", [b]: "up", [c]: "down", [d]: "down" });
  for (const seat of [a, c, d]) rest.off.add(seat);
  assert.equal(rest.view().paused, undefined);
  rest.pick();
  assert.equal(rest.view().catcher, c);
  rest.until(() => rest.game.phase === "reveal");
  assert(rest.view().look!.seats.every((l) => l.auto));
});

test("dispose: kein Takt bleibt übrig, auch nicht nach dem Endstand", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let now = 0,
    notified = 0;
  const people = [1, 2].map((seat) => ({ seat, name: "P" + seat, character: 0 }));
  const make = () => new LookAway(() => people, () => notified++, () => true, undefined, { rng: seeded(2), now: () => now });
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 50) {
      now += 50;
      t.mock.timers.tick(50);
    }
  };
  const game = make();
  game.act(0, game.step, { type: "begin" });
  pass(leadOf(1) + chooseMs + lagMs);
  assert.equal(game.phase, "reveal", "Der eigene Takt läuft");
  game.dispose();
  const before = notified;
  pass(60_000);
  assert.deepEqual([game.phase, notified], ["reveal", before]);

  const whole = make();
  whole.act(0, whole.step, { type: "begin" });
  pass(120_000);
  assert.equal(whole.phase, "finished");
  const done = notified;
  pass(10_000);
  assert.equal(notified, done);
});
