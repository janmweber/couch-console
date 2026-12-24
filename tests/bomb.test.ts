import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { Bomb } from "../src/server/bomb.ts";
import type { BombMove, Module } from "../src/shared/bomb.ts";

const names = ["Ada", "Ben", "Cem", "Dana", "Eli", "Finn", "Gül", "Hans"];
function setup(t: TestContext, hard = false, n = 3) {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let now = 1000;
  t.mock.method(performance, "now", () => now);
  const offline = new Set<number>();
  let updates = 0;
  const bomb = new Bomb(
    () => names.slice(0, n).map((name, i) => ({ seat: i + 1, name })),
    () => updates++,
    (seat) => !offline.has(seat),
    hard,
    1234,
  );
  bomb.begin();
  function wait(ms: number) {
    for (let i = 0; i < ms; i += 100) {
      now += 100;
      t.mock.timers.tick(100);
    }
  }
  return { bomb, wait, offline, updates: () => updates };
}

test("Vorphase: Nur der Fernseher wählt die Regeln und startet, mit mindestens zwei verbundenen Handys", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const roster = [1, 2].map((seat) => ({ seat, name: names[seat - 1] }));
  const offline = new Set([2]);
  let sent = 0;
  const bomb = new Bomb(() => roster, () => sent++, (seat) => !offline.has(seat));
  const { id } = bomb;
  const setup = (hard: unknown) => ({ type: "setup", hard });
  assert.deepEqual([bomb.view(0).phase, bomb.view(1).team, bomb.view(1).module], ["setup", [], undefined]);
  bomb.command(1, id, setup(true)); // Handy
  bomb.command(0, "falsch", setup(true));
  for (const action of [setup("ja"), setup(undefined), null, "begin", {}]) bomb.command(0, id, action);
  bomb.command(0, id, { type: "begin" }); // nur eine Person verbunden
  bomb.move(1, id, 1, { kind: "cut", wire: 0 });
  t.mock.timers.tick(20_000);
  assert.deepEqual([bomb.view(0).phase, bomb.hard, sent], ["setup", false, 0]);
  bomb.command(0, id, setup(true));
  assert.deepEqual([bomb.view(1).hard, sent], [true, 1]);
  roster.push({ seat: 3, name: "Cem" }); // kommt noch dazu, Platz 2 bleibt getrennt
  bomb.command(1, id, { type: "begin" });
  assert.equal(bomb.phase, "setup");
  bomb.command(0, id, { type: "begin" });
  assert.deepEqual([bomb.phase, bomb.view(0).team.map((m) => m.seat)], ["intro", [1, 3]]);
  assert(bomb.view(3).module && !bomb.view(2).module);
  bomb.command(0, id, setup(false));
  assert.equal(bomb.hard, true, "Nach dem Start bleiben die Regeln");
  bomb.dispose();
});
function wrong(move: BombMove, module: Module): BombMove {
  if (move.kind === "cut" && module.kind === "wires")
    return { kind: "cut", wire: (move.wire + 1) % module.wires.length };
  if (move.kind === "switches")
    return { kind: "switches", up: move.up.map((u, i) => (i ? u : !u)) };
  if (move.kind === "code")
    return {
      kind: "code",
      digits: move.digits.map((d, i) => (i ? d : (d % 9) + 1)),
    };
  if (move.kind === "keys")
    return {
      kind: "keys",
      order: move.order.length > 1 ? [...move.order].reverse() : [(move.order[0] + 1) % 4],
    };
  throw Error("unerwartet");
}

test("Drei Zünder und Finale: Entschärfung ohne Fehler", (t) => {
  const { bomb, wait } = setup(t);
  const id = bomb.id;
  assert.equal(bomb.view(0).phase, "intro");
  bomb.move(1, id, 1, bomb.solution(1));
  assert.equal(bomb.view(0).team[0].solved, false, "Im Intro gesperrt");
  for (const stage of [1, 2, 3]) {
    wait(3000);
    const host = bomb.view(0);
    assert.equal(host.phase, "armed");
    assert.equal(host.stage, stage);
    assert.equal(host.seconds, [45, 35, 30][stage - 1]);
    assert.equal(host.rules?.length, 3);
    assert.equal(host.module, undefined);
    const ada = bomb.view(1);
    assert(ada.module && ada.badge && !ada.rules);
    for (const seat of [1, 2, 3]) bomb.move(seat, id, stage, bomb.solution(seat));
    if (stage < 3) {
      assert.equal(bomb.view(0).phase, "cleared");
      wait(2500);
      assert.equal(bomb.view(0).phase, "intro");
    }
  }
  assert.equal(bomb.view(0).phase, "finale");
  bomb.move(1, id, 3, { kind: "hold", down: true });
  bomb.move(2, id, 3, { kind: "hold", down: true });
  wait(3000);
  assert.equal(bomb.view(0).phase, "finale", "Alle müssen halten");
  bomb.move(3, id, 3, { kind: "hold", down: true });
  wait(1000);
  assert(bomb.view(0).hold >= 0.4);
  bomb.move(1, id, 3, { kind: "hold", down: false });
  wait(100);
  assert.equal(bomb.view(0).hold, 0, "Loslassen setzt zurück");
  bomb.move(1, id, 3, { kind: "hold", down: true });
  wait(2100);
  const end = bomb.view(0);
  assert.equal(end.phase, "finished");
  assert.equal(end.outcome, "defused");
  assert.equal(end.strikes, 0);
  assert(end.seconds > 0);
  assert.equal(end.solutions, undefined);
});

test("Fehler kosten fünf Sekunden, Sperre gegen Doppeltipps, drei Fehler zünden", (t) => {
  const { bomb, wait } = setup(t);
  const id = bomb.id;
  wait(3000);
  const tasks = [1, 2, 3].map((seat) => ({
    seat,
    bad: wrong(bomb.solution(seat)!, bomb.view(seat).module!),
  }));
  bomb.move(1, id, 1, tasks[0].bad);
  let host = bomb.view(0);
  assert.equal(host.strikes, 1);
  assert.equal(host.seconds, 40);
  assert.deepEqual(host.flash, {
    kind: "strike",
    seat: 1,
    n: 1,
    move: tasks[0].bad.kind,
  });
  bomb.move(1, id, 1, bomb.solution(1));
  assert.equal(bomb.view(0).team[0].solved, false, "600 ms gesperrt");
  wait(600);
  bomb.move(2, id, 1, tasks[1].bad);
  assert.equal(bomb.view(0).strikes, 2);
  bomb.move(3, id, 1, tasks[2].bad);
  host = bomb.view(0);
  assert.equal(host.phase, "finished");
  assert.equal(host.outcome, "exploded");
  assert.deepEqual(
    host.solutions?.map((s) => s.seat),
    [1, 2, 3],
  );
  assert.deepEqual(host.solutions?.[1].move, bomb.solution(2));
  assert.equal(bomb.view(1).solutions, undefined, "Lösungen nur am TV");
  bomb.move(1, id, 1, bomb.solution(1));
  assert.equal(bomb.view(0).team[0].solved, false);
});

test("Ablauf der Zeit zündet die Bombe", (t) => {
  const { bomb, wait } = setup(t);
  wait(3000 + 44900);
  assert.equal(bomb.view(0).phase, "armed");
  assert.equal(bomb.view(0).seconds, 1);
  wait(100);
  assert.equal(bomb.view(0).outcome, "exploded");
  assert.equal(bomb.view(0).seconds, 0);
});

test("Ungültige, veraltete und fremde Eingaben ändern nichts", (t) => {
  const { bomb, wait } = setup(t);
  const id = bomb.id;
  wait(3000);
  const good = bomb.solution(1)!;
  for (const [seat, gid, stage, move] of [
    [1, "alt", 1, good],
    [1, id, 2, good],
    [9, id, 1, good],
    [0, id, 1, good],
    [1, id, 1, null],
    [1, id, 1, { kind: "cut", wire: 99 }],
    [1, id, 1, { kind: "cut", wire: 0.5 }],
    [1, id, 1, { kind: "code", digits: [0, 10] }],
    [1, id, 1, { kind: "switches", up: ["ja"] }],
    [1, id, 1, { kind: "hold", down: true }],
    [1, id, 1, { kind: "boom" }],
  ] as const)
    bomb.move(seat, gid, stage, move);
  const host = bomb.view(0);
  assert.equal(host.strikes, 0);
  assert(host.team.every((m) => !m.solved && !m.holding));
  bomb.move(1, id, 1, good);
  bomb.move(1, id, 1, good);
  assert.equal(bomb.view(0).strikes, 0, "Doppelte Bestätigung nach Lösung ignoriert");
  assert(bomb.view(0).team[0].solved);
});

test("Getrennte Spieler werden überbrückt, ohne Fernseher pausiert die Bombe", (t) => {
  const { bomb, wait, offline } = setup(t);
  const id = bomb.id;
  wait(3000);
  offline.add(2);
  wait(4900);
  assert.equal(bomb.view(0).team[1].bypassed, false);
  wait(200);
  const host = bomb.view(0);
  assert.equal(host.team[1].bypassed, true);
  assert.deepEqual(host.open, [{ seat: 2, badge: bomb.view(2).badge }]);
  offline.add(0);
  wait(100);
  const paused = bomb.view(1);
  assert.equal(paused.paused, "host");
  wait(20000);
  assert.equal(bomb.view(1).seconds, paused.seconds);
  bomb.move(1, id, 1, bomb.solution(1));
  assert.equal(bomb.view(0).team[0].solved, false, "Pause sperrt Eingaben");
  offline.delete(0);
  wait(100);
  assert.equal(bomb.view(1).paused, false);
  assert(paused.seconds - bomb.view(1).seconds <= 1);
  offline.delete(2);
  bomb.move(1, id, 1, bomb.solution(1));
  bomb.move(3, id, 1, bomb.solution(3));
  assert.equal(bomb.view(0).phase, "cleared");
});

// Löst den laufenden Zünder für alle Plätze und wartet bis zum nächsten.
function clear(bomb: Bomb, wait: (ms: number) => void, seats: number[]) {
  const stage = bomb.view(0).stage;
  for (const seat of seats) bomb.move(seat, bomb.id, stage, bomb.solution(seat));
  assert.equal(bomb.view(0).phase, "cleared");
  wait(2500 + 3000);
  assert.equal(bomb.view(0).phase, "armed");
}

test("Tastenfeld: Reihenfolge zählt, ungültige Folgen werden ignoriert", (t) => {
  const { bomb, wait } = setup(t, false, 4);
  const seats = [1, 2, 3, 4];
  wait(3000);
  clear(bomb, wait, seats);
  // Vier Plätze ab Zünder 2: jede Modulart genau einmal.
  const kinds = seats.map((s) => bomb.view(s).module!.kind).sort();
  assert.deepEqual(kinds, ["code", "keypad", "switches", "wires"]);
  const seat = seats.find((s) => bomb.view(s).module!.kind === "keypad")!;
  const module = bomb.view(seat).module!;
  assert(module.kind === "keypad" && module.keys.length === 4);
  assert.equal(new Set(module.keys).size, 4);
  const good = bomb.solution(seat)!;
  assert(good.kind === "keys" && good.order.length === 2);
  for (const order of [[], [0, 0], [4], [-1, 1], [0.5], [0, 1, 2, 3, 0], "01", null])
    bomb.move(seat, bomb.id, 2, { kind: "keys", order });
  let host = bomb.view(0);
  assert.equal(host.strikes, 0);
  assert.deepEqual(host.team.find((m) => m.seat === seat)!.shape, { size: 4 }, "Noch nichts bestätigt");
  const bad = wrong(good, module);
  bomb.move(seat, bomb.id, 2, bad);
  host = bomb.view(0);
  assert.equal(host.strikes, 1);
  assert.equal(host.flash?.move, "keys");
  assert.deepEqual(host.team.find((m) => m.seat === seat)!.shape, { size: 4, keys: (bad as { order: number[] }).order });
  wait(600);
  bomb.move(seat, bomb.id, 2, good);
  host = bomb.view(0);
  assert.equal(host.team.find((m) => m.seat === seat)!.solved, true);
  assert.deepEqual(host.flash, { kind: "solved", seat, n: 6, move: "keys" }, "4 Lösungen in Zünder 1, 1 Fehler, 1 Lösung");
});

test("TV-Zustand der Module zeigt Farben, aber keine Nummern oder Symbole", (t) => {
  const { bomb, wait } = setup(t, false, 4);
  wait(3000);
  clear(bomb, wait, [1, 2, 3, 4]);
  const host = bomb.view(0);
  for (const m of host.team) {
    const module = bomb.view(m.seat).module!;
    if (module.kind === "wires")
      assert.deepEqual(m.shape, { size: module.wires.length, tones: module.wires.map((w) => w.tone), cut: [] });
    if (module.kind === "switches")
      assert.deepEqual(m.shape, {
        size: module.switches.length,
        tones: module.switches.map((s) => s.tone),
        up: module.switches.map((s) => s.up),
      });
    if (module.kind === "code") assert.deepEqual(m.shape, { size: module.digits.length });
  }
  const json = JSON.stringify(host.team);
  for (const secret of ["tag", "symbol", "number", "digits", "badge"]) assert(!json.includes(secret), secret);
  // Ein Schnitt erscheint am TV.
  const cutter = host.team.find((m) => m.kind === "wires")!;
  const cut = bomb.solution(cutter.seat)!;
  bomb.move(cutter.seat, bomb.id, 2, cut);
  assert.deepEqual(bomb.view(0).team.find((m) => m.seat === cutter.seat)!.shape.cut, [
    (cut as { wire: number }).wire,
  ]);
});

test("Merkmal-Regeln haben 45, 35 und 25 Sekunden", (t) => {
  const { bomb, wait } = setup(t, true);
  for (const seconds of [45, 35, 25]) {
    wait(3000);
    assert.equal(bomb.view(0).seconds, seconds);
    if (seconds !== 25) {
      for (const seat of [1, 2, 3]) bomb.move(seat, bomb.id, bomb.stage, bomb.solution(seat));
      wait(2500);
    }
  }
});

test("Plakette Abwesender sofort am TV, ganzes Team offline pausiert", (t) => {
  const { bomb, wait, offline } = setup(t);
  wait(3000);
  offline.add(3);
  wait(100);
  let host = bomb.view(0);
  assert.deepEqual(host.open, [{ seat: 3, badge: bomb.view(3).badge }], "Ohne Gnadenfrist offen");
  assert.equal(host.team[2].online, false);
  assert.equal(host.team[2].bypassed, false);
  offline.delete(3);
  wait(100);
  host = bomb.view(0);
  assert.deepEqual(host.open, [], "Zurück: Plakette wieder nur am Handy");
  assert.equal(host.team[2].online, true);
  const before = host.seconds;
  offline.add(1).add(2).add(3);
  wait(100);
  assert.equal(bomb.view(0).paused, "team");
  wait(30000);
  host = bomb.view(0);
  assert.equal(host.paused, "team");
  assert(host.team.every((m) => !m.bypassed), "In der Pause wird niemand überbrückt");
  assert.equal(host.open?.length, 3);
  offline.delete(2);
  wait(100);
  host = bomb.view(0);
  assert.equal(host.paused, false);
  assert(before - host.seconds <= 1, "Pause kostet keine Zeit");
  wait(5000);
  host = bomb.view(0);
  assert.deepEqual(
    host.team.map((m) => m.bypassed),
    [true, false, true],
    "Nach der Pause läuft die Gnadenfrist neu",
  );
  bomb.move(2, bomb.id, 1, bomb.solution(2));
  assert.equal(bomb.view(0).phase, "cleared", "Ein Spieler allein schafft den Zünder");
});
