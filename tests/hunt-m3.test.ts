// Lampionjagd, Meilenstein 3: Kachelwirkung (Wasser, Turbo, Rutschen), Kartenwahl und Rotation mit Zuschauern.
import test from "node:test";
import assert from "node:assert/strict";
import {
  briefTicks,
  ground,
  mapKeys,
  maxPlayers,
  resultTicks,
  scale,
  type HuntChaserView,
  type HuntHostView,
  type HuntRunnerView,
  type HuntView,
} from "../src/shared/hunt.ts";
import { Hunt, type HuntOptions } from "../src/server/hunt.ts";
import { seeded } from "../src/server/tavern/rng.ts";

const people = (n: number) => Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: "S" + (i + 1), character: i % 8 }));

// Sitz 1 läuft, 2..n jagen, alle weiteren schauen zu. Der Takt läuft nur, wenn der Test ihn aufruft.
function setup(n = 2, options: HuntOptions = {}, extra = 0) {
  const offline = new Set<number>();
  const all = people(n + extra);
  const game = new Hunt(
    all.slice(0, n),
    () => {},
    (s) => !offline.has(s),
    { runner: 1, timer: false, rng: seeded(1), ...options },
    all.slice(n).map((p) => p.seat),
    () => all,
  );
  const host = (cmd: unknown) => game.command(0, game.id, game.round, cmd);
  return {
    game,
    offline,
    host,
    run: (ticks: number) => {
      for (let i = 0; i < ticks; i++) game.step();
    },
    tv: () => game.view(0) as HuntHostView,
    me: () => (game.view(game.runner) as HuntRunnerView).self!,
    pad: (seat: number) => game.view(seat) as HuntChaserView,
    chaser: (seat: number) => game.chasers.find((c) => c.seat === seat)!,
    stick: (seat: number, x: number, y: number) => game.stick(seat, game.id, game.round, x, y),
  };
}
type Game = ReturnType<typeof setup>;

// Fährt den Läufer mit absolutem Stick zu einem Punkt (in der Vorphase bewegt sich nur er).
function walkTo(s: Game, x: number, z: number, limit = 400) {
  for (let i = 0; i < limit; i++) {
    const me = s.me();
    const d = Math.hypot(x - me.x, z - me.z);
    if (d < 0.12) return;
    s.stick(s.game.runner, (x - me.x) / d, (z - me.z) / d);
    s.game.step();
  }
  assert.fail(`(${x} | ${z}) nicht erreicht`);
}
// Sucht einen Startwert, bei dem der Läufer auf dem gewünschten L beginnt.
function startAt(arena: "moor" | "hafen" | "garten", col: number, row: number, n = 2): Game {
  for (let seed = 1; seed < 200; seed++) {
    const s = setup(n, { arena, rng: seeded(seed) });
    s.host({ type: "begin" });
    const me = s.me();
    if (Math.floor(me.x) === col && Math.floor(me.z) === row) return s;
  }
  throw Error("kein Startwert");
}
const speedOf = (s: Game, ticks = 1) => {
  const a = s.me();
  s.run(ticks);
  const b = s.me();
  return (Math.hypot(b.x - a.x, b.z - a.z) * 20) / ticks;
};

test("Kartenwahl: jede Arena ist im Setup wählbar, danach nicht mehr", () => {
  const s = setup(3);
  assert.deepEqual(mapKeys, ["garten", "moor", "hafen"]);
  for (const arena of ["moor", "hafen", "garten"] as const) {
    s.host({ type: "arena", arena });
    assert.equal(s.tv().arena, arena);
    assert.equal(s.game.grid.key, arena);
  }
  s.host({ type: "arena", arena: "moor" });
  for (const bad of ["wald", 3, null, undefined]) s.host({ type: "arena", arena: bad });
  assert.equal(s.tv().arena, "moor");
  s.host({ type: "begin" });
  s.host({ type: "arena", arena: "hafen" });
  assert.equal(s.tv().arena, "moor", "mitten in der Runde bleibt die Karte");
  // Der Läufer startet auf einem L der gewählten Karte.
  const me = s.me();
  assert(s.game.grid.starts.some((c) => c.col === Math.floor(me.x) && c.row === Math.floor(me.z)));
});

test("Wasser bremst um 35 %, Turbo beschleunigt um 35 % – für Fänger", () => {
  const s = setup(3, { arena: "moor" });
  s.host({ type: "begin" });
  s.run(briefTicks);
  const f = s.game.chasers.length;
  const h = s.chaser(2);
  const probe = (x: number, z: number, yaw: number) => {
    Object.assign(h, { x, z, yaw, pose: "run", left: 0 });
    s.stick(2, 0, -1);
    s.run(1);
    return h.speed;
  };
  const floor = probe(9.5, 12.5, 0);
  assert(Math.abs(floor - scale(f, "moor").chaser) < 1e-6, "Boden: volles Tempo " + floor);
  assert(Math.abs(probe(4.5, 6.5, Math.PI / 2) - scale(f, "moor").chaser * ground.water) < 1e-6, "Wasser");
  assert(Math.abs(probe(11.5, 2.5, 0) - scale(f, "moor").chaser * ground.turbo) < 1e-6, "Turbo");
});

test("Wasser und Turbo gelten auch für den Läufer", () => {
  const s = startAt("moor", 2, 2);
  const f = 1;
  // Zum Wasser bei (4 | 6): erst nach Süden, dann nach Osten.
  walkTo(s, 2.5, 6.5);
  s.stick(1, 1, 0);
  s.run(2); // von der Kante her anlaufen
  walkTo(s, 3.6, 6.5);
  let slow = 0;
  for (let i = 0; i < 8; i++) {
    s.stick(1, 1, 0);
    const v = speedOf(s);
    if (s.me().x > 4.1 && s.me().x < 5.7) slow = v;
  }
  assert(Math.abs(slow - scale(f).runner * ground.water) < 0.03, "Wasser " + slow); // gesendet wird auf 3 Stellen gerundet
  // Turbo bei (11 | 2): zurück an den Anfang, entlang der Nordkante.
  walkTo(s, 10.2, 2.5);
  let fast = 0;
  for (let i = 0; i < 8; i++) {
    s.stick(1, 1, 0);
    const v = speedOf(s);
    if (s.me().x > 11.1 && s.me().x < 12.4) fast = v;
  }
  assert(Math.abs(fast - scale(f).runner * ground.turbo) < 0.03, "Turbo " + fast);
});

test("Hafen-Rutsche: trägt den Läufer mit 6,5 m/s, der Stick wirkt nicht, danach geht es normal weiter", () => {
  const s = startAt("hafen", 2, 2);
  walkTo(s, 2.5, 5.5);
  walkTo(s, 8.4, 5.5);
  const xs: number[] = [],
    zs: number[] = [];
  for (let i = 0; i < 40; i++) {
    // Bis zum Eintritt geradeaus, danach wild herumlenken: wirkungslos.
    if (s.me().x < 9.1) s.stick(1, 1, 0);
    else s.stick(1, i % 2 ? 0 : -1, i % 2 ? -1 : 0);
    s.run(1);
    xs.push(s.me().x);
    zs.push(s.me().z);
  }
  const first = xs.findIndex((x) => x >= 9.1);
  assert(first >= 0, "Rutsche betreten");
  let slid = 0;
  for (let i = first + 1; i < xs.length && xs[i - 1] < 11.4; i++) {
    assert(Math.abs(xs[i] - xs[i - 1] - ground.slide / 20) < 1e-6, "Tempo auf der Rutsche");
    assert(Math.abs(zs[i] - 5.5) < 1e-6, "mittig auf der Rutsche");
    slid++;
  }
  assert(slid >= 4, "mehrere Takte auf der Rutsche " + slid);
  assert(Math.max(...xs) > 12.3, "am Ausgang angekommen: " + Math.max(...xs));
  // Wieder frei: Der Stick lenkt, jetzt nach Süden.
  const z0 = s.me().z;
  s.stick(1, 0, 1);
  s.run(3);
  assert(s.me().z > z0 + 0.2);
});

test("Rutsche ist eine Einbahnstraße: Von vorn und von der Seite kommt niemand hinein", () => {
  const s = setup(3, { arena: "hafen" });
  s.host({ type: "begin" });
  s.run(briefTicks);
  const h = s.chaser(2);
  // Vom Ausgang (12 | 5) gegen die Fahrtrichtung.
  Object.assign(h, { x: 13.5, z: 5.5, yaw: Math.PI, pose: "run", left: 0 });
  for (let i = 0; i < 40; i++) {
    s.stick(2, 0, -1);
    s.run(1);
  }
  assert(h.x > 12.3, "geblockt am Ende der Rutsche, nicht darin: " + h.x);
  assert.equal(h.pose, "run");
  // Von oben (Seitenwand) geht es ebenso nicht.
  Object.assign(h, { x: 10.5, z: 3.5, yaw: Math.PI / 2, pose: "run", left: 0 });
  for (let i = 0; i < 20; i++) {
    s.stick(2, 0, -1);
    s.run(1);
  }
  assert(h.z < 3.8 + 0.5 && h.pose === "run");
});

test("Rutsche: Fänger gleiten mit Pose slide, springen nicht, und fangen den Läufer auch dort", () => {
  const s = setup(3, { arena: "hafen" });
  s.host({ type: "begin" });
  s.run(briefTicks);
  const h = s.chaser(2);
  Object.assign(h, { x: 8.6, z: 5.5, yaw: 0, pose: "run", left: 0 });
  s.stick(2, 0, -1);
  const poses: string[] = [];
  const xs: number[] = [];
  for (let i = 0; i < 14; i++) {
    if (i === 4) s.game.command(2, s.game.id, 1, { type: "leap" }); // wirkungslos auf der Rutsche
    s.run(1);
    poses.push(h.pose);
    xs.push(h.x);
  }
  assert(poses.includes("slide"));
  assert(!poses.includes("leap"), "kein Absprung auf der Rutsche");
  assert.equal(h.pose, "run", "am Ende wieder zu Fuß");
  assert(h.x > 12, "am Ausgang " + h.x);
  assert(s.pad(2).self.pose === "run");
});

test("Rutschende Fänger gleiten durch Mitspieler, niemand bleibt stecken", () => {
  const s = setup(4, { arena: "hafen" });
  s.host({ type: "begin" });
  s.run(briefTicks);
  const a = s.chaser(2),
    b = s.chaser(3);
  Object.assign(a, { x: 8.6, z: 5.5, yaw: 0, pose: "run", left: 0 });
  Object.assign(b, { x: 11.5, z: 5.5, yaw: 0, pose: "run", left: 0 });
  s.stick(2, 0, -1);
  for (let i = 0; i < 30; i++) s.run(1);
  assert(a.x > 12 && !a.slide, "a ist angekommen");
});

test("Rotation: sechs Spieler, jeder ist genau einmal Läufer, der Zuschauer rückt ein", () => {
  assert.equal(setup(5, {}, 1).tv().setup.rotation, false, "auch mit Zuschauer standardmäßig aus");
  const s = setup(5, { rotation: true }, 1);
  assert.equal(s.tv().setup.seconds, 120, "Rotation: 2:00");
  assert.deepEqual(s.tv().watchers, [6]);
  s.host({ type: "begin" });
  const runners: number[] = [];
  const casts: number[][] = [];
  for (let round = 1; round <= 6; round++) {
    assert.equal(s.game.round, round);
    assert.equal(s.tv().rounds, 6);
    runners.push(s.game.runner);
    casts.push(s.game.members.map((m) => m.seat));
    s.host({ type: "abort" }); // Abbruch zählt als Läufer-Runde
    s.run(resultTicks + 2);
    assert.equal(s.game.ready, true);
    if (round < 6) {
      const next = s.tv().next!;
      assert.equal(next.round, round + 1);
      assert(!runners.includes(next.runner), "noch nicht dran gewesen");
      assert.equal(next.cast.length, maxPlayers);
      assert(next.cast.includes(next.runner));
      assert.equal(s.game.phase, "result", "wartet auf den Host");
      s.host({ type: "next" });
      assert.equal(s.game.phase, "brief");
    }
  }
  assert.deepEqual([...runners].sort(), [1, 2, 3, 4, 5, 6]);
  assert(casts.some((c) => c.includes(6)), "der Zuschauer spielt mit");
  assert(casts.every((c) => c.length === 5));
  // Alle waren dran: Die Serie ist zu Ende, kein Vorschlag mehr.
  assert.equal(s.game.phase, "finished");
  assert.equal(s.tv().next, undefined);
});

test("Rotation: acht Spieler, drei Zuschauer, Wartezeit entscheidet, Punkte laufen über die Serie", () => {
  const s = setup(5, { rotation: true }, 3);
  assert.equal(s.tv().rounds, 8);
  s.host({ type: "begin" });
  const runners: number[] = [];
  const waited = new Map<number, number>();
  for (let round = 1; round <= 8; round++) {
    runners.push(s.game.runner);
    const cast = s.game.members.map((m) => m.seat);
    assert.equal(cast.length, 5);
    for (let seat = 1; seat <= 8; seat++) waited.set(seat, cast.includes(seat) ? 0 : (waited.get(seat) ?? 0) + 1);
    // Wartende Zuschauer rücken zuerst nach: Die Runden 2 bis 4 gehören den drei Zuschauern von Runde 1.
    if (round > 1 && round <= 4) assert([6, 7, 8].includes(s.game.runner), "Runde " + round + ": Läufer " + s.game.runner);
    if (round === 1) {
      // Eine ganze Runde: Läufer bleibt stehen und entkommt: 6 × 20 s + 3.
      s.run(briefTicks + 120 * 20 + 2);
      assert.equal(s.game.outcome, "entkommen");
      const board = s.tv().board;
      assert.equal(board.find((b) => b.seat === 1)!.points, 9);
    } else {
      s.host({ type: "abort" });
      s.run(2);
    }
    s.run(resultTicks + 2);
    if (round < 8) s.host({ type: "next" });
  }
  assert.deepEqual([...runners].sort(), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(s.game.phase, "finished");
  assert.equal(s.tv().board.find((b) => b.seat === 1)!.points, 9, "Serienpunkte bleiben stehen");
});

test("Rotation: Offline-Spieler werden übersprungen, der Host kann die Serie beenden", () => {
  const s = setup(5, { rotation: true }, 2);
  s.host({ type: "begin" });
  s.host({ type: "abort" });
  s.run(resultTicks + 2);
  s.host({ type: "next" }); // Läufer 2 (Sitz 6 oder 7 wartet länger, aber Sitz 2 war noch nicht dran)
  s.host({ type: "abort" });
  s.run(resultTicks + 2);
  s.offline.add(7);
  const next = s.tv().next!;
  assert(!next.cast.includes(7) && next.runner !== 7 && !next.watchers.includes(7));
  s.host({ type: "end" });
  assert.equal(s.game.phase, "finished");
  assert.equal(s.game.leavable(), true);
});

test("Rotation: ohne Rotation endet die Serie nach einer Runde, nächste Runde und Ende sind nur nach der Auflösung gültig", () => {
  const s = setup(3, { rotation: false });
  assert.equal(s.tv().setup.rotation, false);
  assert.equal(s.tv().setup.seconds, 150);
  s.host({ type: "rotation", on: true });
  assert.equal(s.tv().setup.seconds, 120, "die Vorgabe folgt der Rotation");
  s.host({ type: "seconds", seconds: 150 });
  s.host({ type: "rotation", on: false });
  assert.equal(s.tv().setup.seconds, 150, "eine manuelle Dauer bleibt");
  s.host({ type: "begin" });
  s.host({ type: "next" }); // zu früh, verfällt
  assert.equal(s.game.round, 1);
  s.host({ type: "abort" });
  s.run(resultTicks + 2);
  assert.equal(s.game.phase, "finished");
  s.host({ type: "next" });
  assert.equal(s.game.round, 1);
});

test("Rotation: Spielerzahlen 2 bis 5 wechseln mit der Besetzung die Skalierung", () => {
  for (const [n, f] of [[2, 1], [3, 2], [4, 3], [5, 4]]) {
    const s = setup(n, { rotation: true });
    s.host({ type: "begin" });
    assert.equal(s.game.chasers.length, f);
    s.run(briefTicks);
    assert.equal(s.tv().chasers.length, f);
  }
});

// Alle Rollen sehen dieselbe Rundenzahl und dieselbe Vorschau.
test("Rotation: Vorschau und Rundenzahl sind für alle Ansichten gleich, Zuschauer sehen sie ebenfalls", () => {
  const s = setup(5, { rotation: true }, 1);
  s.host({ type: "begin" });
  s.host({ type: "abort" });
  s.run(2);
  const views: HuntView[] = [s.game.view(0), s.game.view(1), s.game.view(2), s.game.view(6)];
  for (const v of views) {
    assert.equal(v.rounds, 6);
    assert.deepEqual(v.next, views[0].next);
  }
  assert.equal(views[3].role, "watch");
});
