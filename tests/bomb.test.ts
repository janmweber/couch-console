import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { Bomb } from "../src/server/bomb.ts";
import type { BombMove, Module } from "../src/shared/bomb.ts";

function setup(t: TestContext, hard = false) {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let now = 1000;
  t.mock.method(performance, "now", () => now);
  const offline = new Set<number>();
  let updates = 0;
  const bomb = new Bomb(
    [
      { seat: 1, name: "Ada" },
      { seat: 2, name: "Ben" },
      { seat: 3, name: "Cem" },
    ],
    () => updates++,
    (seat) => !offline.has(seat),
    hard,
    1234,
  );
  function wait(ms: number) {
    for (let i = 0; i < ms; i += 100) {
      now += 100;
      t.mock.timers.tick(100);
    }
  }
  return { bomb, wait, offline, updates: () => updates };
}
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
  assert.deepEqual(host.flash, { kind: "strike", seat: 1, n: 1 });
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
  assert.equal(paused.paused, true);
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
