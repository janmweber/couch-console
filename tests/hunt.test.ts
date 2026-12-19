// Lampionjagd: Regeln aus Meilenstein 1 (Spec 1.2, 1.5, 1.6, 1.8, 1.9, 2.3–2.5, 2.9).
import test from "node:test";
import assert from "node:assert/strict";
import {
  briefTicks,
  chaserRules,
  chaserStarts,
  heat,
  inView,
  layout,
  leap,
  meters,
  opaque,
  grid,
  resultTicks,
  scale,
  sees,
  zoneOf,
  type HuntChaserView,
  type HuntHostView,
  type HuntRunnerView,
} from "../src/shared/hunt.ts";
import { closest, drive, Hunt, type HuntOptions } from "../src/server/hunt.ts";
import type { Secret } from "../src/server/huntView.ts";
import { seeded } from "../src/server/tavern/rng.ts";

const people = (n: number) => Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: "S" + (i + 1), character: i }));
const deg = (a: number) => (a * Math.PI) / 180;

// Läufer ist Sitz 1. Sein Zustand ist geheim; Tests stellen ihn über einen Haken in der eigenen Projektion um.
function setup(n = 3, options: HuntOptions = {}, extra = 0) {
  const offline = new Set<number>();
  let frames = 0;
  const all = people(n + extra);
  const game = new Hunt(
    all.slice(0, n),
    () => frames++,
    (s) => !offline.has(s),
    { runner: 1, timer: false, rng: seeded(1), ...options },
    all.slice(n).map((p) => p.seat),
    () => all,
  );
  const host = (cmd: unknown) => game.command(0, game.id, 1, cmd);
  return {
    game,
    offline,
    host,
    frames: () => frames,
    run: (ticks: number) => {
      for (let i = 0; i < ticks; i++) game.step();
    },
    toChase() {
      host({ type: "begin" });
      for (let i = 0; i < briefTicks; i++) game.step();
      assert.equal(game.phase, "chase");
    },
    tv: () => game.view(0) as HuntHostView,
    me: () => (game.view(1) as HuntRunnerView).self!,
    pad: (seat: number) => game.view(seat) as HuntChaserView,
    chaser: (seat: number) => game.chasers.find((c) => c.seat === seat)!,
    stick: (seat: number, x: number, y: number) => game.stick(seat, game.id, 1, x, y),
    jump: (seat: number) => game.command(seat, game.id, 1, { type: "leap" }),
  };
}
type Game = ReturnType<typeof setup>;

// Der Läufer startet auf (2,5 | 2,5) bzw. einem anderen L. Statt ihn zu versetzen, stellen die Tests die Fänger zu ihm.
function beside(s: Game, seat: number, dx: number, dz: number, yaw = Math.atan2(-dz, -dx)) {
  const me = s.me();
  Object.assign(s.chaser(seat), { x: me.x + dx, z: me.z + dz, yaw });
}
// Richtung vom Startplatz zur Mitte: dort ist sicher Platz.
const inward = (s: Game) => ({ x: Math.sign(16 - s.me().x), z: Math.sign(11 - s.me().z) });

test("Phasen: Setup, 8 s Vorsprung, Jagd, Auflösung und Endstand; Revanche-Regeln der Lobby", () => {
  const s = setup();
  assert.equal(s.tv().phase, "setup");
  assert.equal(s.tv().seconds, 150);
  assert.equal(s.game.leavable(), true);
  s.host({ type: "seconds", seconds: 120 });
  assert.deepEqual([s.tv().setup.seconds, s.tv().setup.manual], [120, true]);
  for (const bad of [{ type: "seconds", seconds: 90 }, { type: "arena", arena: "hafen" }, { type: "runner", seat: 9 }, null, 5, {}])
    s.host(bad);
  assert.equal(s.tv().setup.seconds, 120);
  assert.equal(s.tv().arena, "garten");
  s.game.command(1, s.game.id, 1, { type: "begin" });
  assert.equal(s.game.phase, "setup", "Spieler starten nichts");
  s.host({ type: "begin" });
  assert.equal(s.tv().phase, "brief");
  assert.equal(s.tv().seconds, 8);
  assert.equal(s.game.leavable(), false);
  // Vorsprung: Nur der Läufer bewegt sich, die Fänger stehen hinter geschlossenen Gattern.
  const start = s.me();
  const to = inward(s);
  for (let i = 0; i < briefTicks - 1; i++) {
    s.stick(1, to.x, 0);
    s.stick(2, 0, -1);
    s.jump(2);
    s.game.step();
  }
  assert(Math.abs(s.me().x - start.x) > 5);
  assert.deepEqual([s.chaser(2).x, s.chaser(2).z], [chaserStarts[0].x, chaserStarts[0].z]);
  assert.equal(s.tv().runner, undefined);
  assert.equal(s.tv().meters, undefined);
  s.game.step();
  assert.equal(s.tv().phase, "chase");
  assert.equal(s.tv().seconds, 120);
  assert(s.tv().events.some((e) => e.kind === "los"));
  assert.equal(s.tv().meters?.length, 2);
  // Niemand bewegt sich: Nach genau 120 s ist der Läufer entkommen.
  s.run(120 * 20 - 1);
  assert.equal(s.tv().phase, "chase");
  s.run(1);
  assert.equal(s.tv().phase, "result");
  assert.equal(s.tv().outcome, "entkommen");
  assert.equal(s.tv().members[0].points, 120 / 20 + 3);
  assert.deepEqual(s.tv().members.slice(1).map((m) => m.points), [0, 0]);
  assert(s.tv().reveal!.length >= (120 + 8) * 2);
  // Die Auflösung ändert sich nicht und wird deshalb nicht ständig gesendet.
  const sent = s.frames();
  s.run(resultTicks - 1);
  assert.equal(s.frames(), sent);
  s.run(1);
  assert.equal(s.tv().phase, "finished");
  assert.equal(s.frames(), sent + 1);
  assert.equal(s.game.leavable(), true);
});

test("Setup: Zufall lost genau einen Läufer aus, Besetzung bei mehr als fünf, Nachrücker, alle müssen online sein", () => {
  const s = setup(5, {}, 2);
  assert.deepEqual(s.tv().watchers, [6, 7]);
  s.host({ type: "watch", seat: 6, on: false });
  assert.equal(s.tv().members.length, 5, "voll besetzt");
  s.host({ type: "watch", seat: 1, on: true });
  assert.equal(s.tv().members.length, 5, "der Läufer bleibt");
  s.host({ type: "watch", seat: 3, on: true });
  s.host({ type: "watch", seat: 6, on: false });
  assert.deepEqual(s.tv().members.map((m) => m.seat), [1, 2, 4, 5, 6]);
  assert.deepEqual(s.tv().chasers.map((c) => [c.seat, c.slot]), [[2, 0], [4, 1], [5, 2], [6, 3]]);
  s.host({ type: "random" });
  assert.equal(s.tv().setup.runner, undefined);
  assert.equal(s.tv().chasers.length, 0);
  assert(s.tv().members.every((m) => !m.runner));
  for (const seat of [1, 2, 3]) assert.equal(s.game.view(seat).role, "watch");
  s.offline.add(4);
  s.host({ type: "begin" });
  assert.equal(s.tv().phase, "setup");
  s.offline.clear();
  s.host({ type: "begin" });
  assert.equal(s.tv().phase, "brief");
  assert.equal(s.tv().members.filter((m) => m.runner).length, 1);
  assert.equal(s.tv().chasers.length, 4);
  assert.equal(s.game.view(3).role, "watch");
  // Nachrücker im Setup füllen freie Plätze.
  const all = people(2);
  const small = new Hunt(all, () => {}, () => true, { timer: false }, [], () => all);
  all.push({ seat: 3, name: "Neu", character: 2 });
  small.sync();
  assert.equal(small.members.length, 3);
});

test("Fängerstick: Tempo und Drehrate nach Stickrichtung, Kehrtwende mit fester Drehseite", () => {
  const at = (a: number, m = 1) => drive(Math.sin(deg(a)) * m, -Math.cos(deg(a)) * m);
  const near = (a: number, b: number) => assert(Math.abs(a - b) < 1e-9, a + " ≠ " + b);
  near(at(0).speed, 1);
  near(at(0).turn, 0);
  near(at(45).speed, 1);
  near(at(30).turn, chaserRules.turn / 2);
  near(at(60).turn, chaserRules.turn);
  near(at(72.5).speed, 1 - 0.65 / 2);
  near(at(100).speed, 0.35);
  near(at(120).speed, 0.35);
  near(at(120).turn, chaserRules.turn);
  near(at(-170).turn, chaserRules.uturn);
  assert.equal(at(141).uturn, true);
  assert.equal(at(0, 0.1).speed, 0);
  near(at(0, 0.85).speed, 1);
  near(at(0, 0.485).speed, 0.5);
  const s = setup(2);
  s.toChase();
  const h = s.chaser(2);
  Object.assign(h, { x: 12.5, z: 7.5, yaw: 0 });
  // Stick flattert um ±180°: Die Drehseite bleibt, nach 0,6 s ist die Figur umgedreht.
  let total = 0;
  for (let i = 0; i < 12; i++) {
    const before = h.yaw;
    s.stick(2, i % 2 ? -0.05 : 0.05, 0.99);
    s.game.step();
    total += ((h.yaw - before + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
  }
  near(total, Math.PI);
  // Hochlaufen: volle 4,8 m/s in Blickrichtung.
  Object.assign(h, { x: 12.5, z: 10.5, yaw: 0 });
  s.stick(2, 0, -1);
  s.game.step();
  near(h.x - 12.5, 4.8 / 20);
  near(h.speed, 4.8);
});

test("Läufer: absoluter Stick, Tempo nach Auslenkung, Stillstand bei veralteter Eingabe, ungültige Werte verworfen", () => {
  const s = setup(3);
  s.host({ type: "begin" });
  const { x: sx } = inward(s);
  const step = (x: number, y: number) => {
    const before = s.me();
    s.stick(1, x, y);
    s.game.step();
    const now = s.me();
    return Math.round(Math.hypot(now.x - before.x, now.z - before.z) * 20 * 10) / 10;
  };
  assert.equal(step(sx, 0), 4.5);
  assert.equal(step(sx * 0.85, 0), 4.5);
  assert.equal(step(sx * 0.1, 0), 0);
  for (const bad of [[2, 0], [NaN, 0], ["1", 0], [Infinity, 0]] as [number, number][]) assert.equal(step(...bad), 0);
  s.game.stick(1, "falsch", 1, sx, 0);
  s.game.stick(1, s.game.id, 2, sx, 0);
  const still = s.me();
  s.game.step();
  assert.deepEqual(s.me(), still);
  step(sx, 0);
  s.run(8);
  const at = s.me();
  s.run(1);
  assert.deepEqual(s.me(), at, "nach 0,4 s ohne Eingabe steht der Läufer");
});

test("Gatter sind erst ab der Jagd offen, für Figuren und Sicht", () => {
  const g = grid("garten");
  assert.equal(sees({ x: 14.5, z: 10.5, yaw: Math.PI }, { x: 12, z: 10.5 }, 1, opaque(g, false)), false);
  assert.equal(sees({ x: 14.5, z: 10.5, yaw: Math.PI }, { x: 12, z: 10.5 }, 1, opaque(g, true)), true);
  const s = setup(2);
  s.toChase();
  for (let i = 0; i < 20; i++) {
    s.stick(2, 0, -1);
    s.game.step();
  }
  assert(Math.hypot(s.chaser(2).x - 14.5, s.chaser(2).z - 10.5) > 4);
});

test("Berührung fängt erst unter 0,60 m, dazu Punkte für Team und Fangenden", () => {
  const s = setup(3);
  s.toChase();
  const to = inward(s);
  beside(s, 2, to.x * 0.61, 0);
  s.game.step();
  assert.equal(s.tv().phase, "chase");
  beside(s, 2, to.x * 0.59, 0);
  s.game.step();
  const v = s.tv();
  assert.equal(v.outcome, "gefangen");
  assert.equal(v.caught, 2);
  assert.deepEqual(v.members.map((m) => m.points), [0, 5, 3]);
  assert.deepEqual(v.board.map((b) => b.round), [0, 5, 3]);
  assert.equal(v.runner, undefined);
  assert.equal(v.meters, undefined);
});

test("Gleichzeitiger Fang: geringster Abstand, bei Gleichstand der kleinere Sitz; Offline-Fänger gehen leer aus", () => {
  for (const [a, b, winner] of [[0.5, 0.4, 3], [0.45, 0.45, 2]]) {
    const s = setup(4);
    s.toChase();
    s.offline.add(4);
    const to = inward(s);
    beside(s, 2, to.x * a, 0);
    beside(s, 3, 0, to.z * b);
    // Die beiden stehen weiter als 0,7 m auseinander? Dann schiebt sie nichts.
    s.game.step();
    if (Math.hypot(a, b) >= 0.7) assert.equal(s.tv().caught, winner);
    else assert([2, 3].includes(s.tv().caught!));
    assert.equal(s.tv().members[3].points, 0);
  }
});

test("Hechtsprung: 7 Flugtakte mit 7,5 m/s, Fehlsprung, 18 Takte Erholung mit Viertel-Tempo, Eingabepuffer", () => {
  const s = setup(3);
  s.toChase();
  const h = s.chaser(2);
  Object.assign(h, { x: 11.5, z: 8.5, yaw: 0 });
  s.jump(2);
  for (let i = 1; i <= leap.ticks; i++) {
    s.stick(2, 1, 0); // Nachlenken im Flug wirkungslos
    s.game.step();
    assert(Math.abs(h.x - 11.5 - i * 0.375) < 1e-9);
    assert.equal(h.yaw, 0);
    if (i < leap.ticks) assert.equal(h.pose, "leap");
  }
  assert.equal(h.pose, "recover");
  assert.equal(s.pad(2).self.left, leap.recover);
  assert(s.tv().events.some((e) => e.kind === "fehlsprung" && e.seat === 2));
  const from = h.x;
  for (let i = 0; i < leap.recover; i++) {
    assert.equal(h.pose, "recover");
    s.stick(2, 0, -1);
    if (i === 5) s.jump(2); // zu früh, verfällt
    s.game.step();
  }
  assert.equal(h.pose, "run");
  assert(Math.abs(h.x - from - leap.recover * (scale(2).chaser / 20) * 0.25) < 1e-9);
  s.game.step();
  assert.equal(h.pose, "run", "früher Druck löst nichts aus");
  // Druck in den letzten 3 Takten der Erholung löst direkt danach aus.
  Object.assign(h, { x: 11.5, z: 8.5, yaw: 0 });
  s.jump(2);
  s.run(leap.ticks + leap.recover - 3);
  s.jump(2);
  s.run(3);
  assert.equal(h.pose, "run");
  s.run(1);
  assert.equal(h.pose, "leap");
});

test("Sprung fängt weiter als Berührung, Erholende fangen gar nicht", () => {
  const radius = scale(2).leap;
  const s = setup(3);
  s.toChase();
  const to = inward(s);
  // Parallel vorbei in 1,0 m Abstand: nur der Sprung reicht so weit.
  assert(radius > 1);
  beside(s, 2, 0, to.z, to.x > 0 ? 0 : Math.PI);
  s.game.step();
  assert.equal(s.tv().phase, "chase");
  s.jump(2);
  s.game.step();
  assert.equal(s.tv().outcome, "gefangen");
  const r = setup(3);
  r.toChase();
  Object.assign(r.chaser(2), { pose: "recover", left: 10 });
  beside(r, 2, inward(r).x * 0.3, 0);
  r.run(5);
  assert.equal(r.tv().phase, "chase");
});

test("Wandaufprall: Sprung endet, 0,4 m Rückprall, 18 Takte benommen und reglos", () => {
  const s = setup(3);
  s.toChase();
  const h = s.chaser(2);
  // Wand ab x = 20 in Zeile 1 und 2; Abstand der Figur zur Wandfläche 0,35 m.
  Object.assign(h, { x: 18.5, z: 2.5, yaw: 0 });
  s.jump(2);
  while (h.pose !== "stun") s.game.step();
  assert(Math.abs(h.x - (20 - 0.35 - 0.4)) < 1e-9, "x = " + h.x);
  assert(s.tv().events.some((e) => e.kind === "wand" && e.seat === 2));
  const at = h.x;
  for (let i = 0; i < leap.wall; i++) {
    assert.equal(h.pose, "stun");
    s.stick(2, 0, -1);
    s.jump(2);
    s.game.step();
    assert.equal(h.x, at);
  }
  assert.equal(h.pose, "run");
});

test("Boing: Springer und Mitspieler prallen 0,6 m zurück und trudeln 0,5 s; Laufende schieben sich nur auseinander", () => {
  const s = setup(3);
  s.toChase();
  const a = s.chaser(2),
    b = s.chaser(3);
  Object.assign(a, { x: 12.5, z: 8.5, yaw: 0 });
  Object.assign(b, { x: 13.4, z: 8.5, yaw: 0 });
  s.jump(2);
  s.game.step();
  assert.deepEqual([a.pose, b.pose], ["stun", "stun"]);
  assert(s.tv().events.some((e) => e.kind === "boing" && e.seat === 2));
  assert(Math.abs(b.x - a.x - (0.9 - 0.375 + 1.2)) < 1e-9);
  s.run(10);
  assert.deepEqual([a.pose, b.pose], ["run", "run"]);
  Object.assign(a, { x: 12.5, z: 8.5 });
  Object.assign(b, { x: 13, z: 8.5 });
  s.game.step();
  assert(Math.abs(b.x - a.x - 0.7) < 1e-9);
  assert.equal(a.pose, "run");
  // Getrennte Fänger sind durchlässig.
  s.offline.add(3);
  Object.assign(a, { x: 12.5, z: 8.5, yaw: 0 });
  Object.assign(b, { x: 13.4, z: 8.5 });
  s.jump(2);
  s.run(3);
  assert.equal(a.pose, "leap");
  assert.equal(b.x, 13.4);
});

test("Kein Fang durch eine Mauerecke und kein Durchtunneln", () => {
  const s = setup(2, { rng: seeded(1) });
  s.toChase();
  const me = s.me();
  // Den Läufer an die nächste Wand stellen: Garten hat bei (3..4, 3..4) einen Heckenblock.
  const east = me.x < 16,
    north = me.z < 11;
  const block = { x: east ? 3 : 29, z: north ? 3 : 19 }; // dem Start zugewandte Ecke des Blocks
  const sx = east ? 1 : -1,
    sz = north ? 1 : -1;
  // Läufer bis an die Seite des Blocks laufen lassen (x knapp vor dem Block, z auf Höhe des Blocks).
  const go = (tx: number, tz: number) => {
    for (let i = 0; i < 80 && Math.hypot(tx - s.me().x, tz - s.me().z) > 0.06; i++) {
      const p = s.me(),
        d = Math.hypot(tx - p.x, tz - p.z);
      const k = Math.min(1, 0.12 + (d / (4.1 / 20)) * 0.73);
      s.stick(1, ((tx - p.x) / d) * k, ((tz - p.z) / d) * k);
      s.game.step();
    }
  };
  go(block.x - sx * 0.36, block.z + sz * 0.1);
  const r = s.me();
  assert(Math.abs(r.x - (block.x - sx * 0.36)) < 0.1 && Math.abs(r.z - (block.z + sz * 0.1)) < 0.1);
  // Fänger diagonal hinter der Ecke: Abstand unter dem Fangradius, aber keine freie Linie.
  const h = s.chaser(2);
  Object.assign(h, { x: block.x + sx * 0.2, z: block.z - sz * 0.36, yaw: 0 });
  const d = Math.hypot(h.x - r.x, h.z - r.z);
  assert(d < scale(1).leap, "Abstand " + d);
  Object.assign(h, { pose: "leap", left: 5, dir: Math.atan2(0, sx) });
  s.game.step();
  assert.equal(s.tv().phase, "chase", "die Ecke schützt");
  // Reine Geometrie: Zwei Figuren, die innerhalb eines Takts aneinander vorbeischießen, treffen sich trotzdem.
  const track = (px: number, x: number, wall = false) => ({ px, pz: 0, x, z: 0, wall });
  assert.equal(closest(track(0, 0.5), track(0.5, 0)).d, 0);
  assert.equal(closest(track(0, 0.5, true), track(0.5, 0)).d, 0.5, "nach Wandkontakt zählt der Endpunkt");
});

test("Fang im letzten Takt zählt vor dem Zeitablauf", () => {
  const s = setup(2);
  s.toChase();
  s.run(150 * 20 - 1);
  assert.equal(s.tv().phase, "chase");
  beside(s, 2, inward(s).x * 0.4, 0);
  s.game.step();
  assert.equal(s.tv().outcome, "gefangen");
  assert.equal(s.tv().members[0].points, 7, "+1 je volle 20 s, keine +3");
});

test("Skalierung, Kachelwinkel, Meter, Stufen und Zonen", () => {
  assert.deepEqual([1, 2, 3, 4].map((f) => [scale(f).runner, scale(f).chaser, scale(f).leap]), [
    [4.1, 4.8, 1.15],
    [4.5, 4.2, 1.15],
    [4.8, 3.7, 0.95],
    [5.0, 3.5, 0.85],
  ]);
  const h = (f: number) => Math.round((layout(f).hfov * 1800) / Math.PI) / 10;
  assert.deepEqual([1, 2, 3, 4].map(h), [85.6, 65.7, 85.6, 85.6]);
  assert.deepEqual([0.2, 1, 1.01, 11.5].map(meters), [1, 1, 2, 12]);
  assert.deepEqual([40, 16, 15, 9, 8, 5, 4, 1].map(heat), [0, 0, 1, 1, 2, 2, 3, 3]);
  assert.deepEqual(
    [[2, 2], [29, 2], [2, 19], [29, 19], [16, 11], [11, 7], [20.9, 14.9], [10.9, 7], [11, 6.9]].map(([x, z]) => zoneOf(x, z)),
    ["rot", "gelb", "gruen", "blau", "mitte", "mitte", "mitte", "rot", "rot"],
  );
  // Der Keil der Kamera: 3,6 m hinter der Figur beginnt die Sicht, weit hinten nicht.
  assert.equal(inView({ x: 10, z: 10, yaw: 0 }, { x: 8, z: 10 }, 1), true);
  assert.equal(inView({ x: 10, z: 10, yaw: 0 }, { x: 6, z: 10 }, 1), false);
});

test("Meterzahl: ganze Meter, nur alle 5 Takte neu, keine für getrennte Fänger", () => {
  const s = setup(3);
  s.toChase();
  const m = () => s.tv().meters!.find((x) => x.seat === 2)?.m;
  const first = m()!;
  const changes: number[] = [];
  let last = first;
  for (let i = 1; i <= 60; i++) {
    s.stick(2, 0.3, -0.9);
    s.game.step();
    if (m() !== last) changes.push(i);
    last = m()!;
    assert.equal(s.pad(2).self.meters, last);
  }
  assert(changes.length > 2);
  assert(changes.every((i) => i % 5 === 0), changes.join());
  s.offline.add(2);
  assert.equal(m(), undefined);
  s.game.step();
  assert.equal(m(), undefined);
  assert.equal(s.pad(2).self.meters, undefined);
});

test("Pause: Host oder Läufer getrennt friert alles ein, Abbruch ohne Punkte; ein getrennter Fänger pausiert nichts", () => {
  const s = setup(3);
  s.toChase();
  s.offline.add(3);
  const left = s.game.left;
  s.run(20);
  assert.equal(s.game.left, left - 20);
  assert.equal(s.tv().chasers[1].online, false);
  // Rückkehrer fangen erst nach 1 s wieder.
  beside(s, 3, inward(s).x * 0.3, 0);
  s.run(1);
  s.offline.delete(3);
  s.run(20);
  assert.equal(s.tv().phase, "chase");
  s.run(1);
  assert.equal(s.tv().outcome, "gefangen");

  const p = setup(3);
  p.toChase();
  p.offline.add(1);
  const before = p.frames();
  const at = p.game.left;
  p.run(60);
  assert.equal(p.tv().paused, "laeufer");
  assert.equal(p.tv().waited, 3);
  assert.equal(p.game.left, at);
  assert.equal(p.frames() - before, 1 + 3, "nur der Wechsel und der Sekundenzähler");
  p.offline.delete(1);
  p.run(1);
  assert.equal(p.tv().paused, undefined);
  assert.equal(p.game.left, at - 1);
  p.offline.add(0);
  p.run(5);
  assert.equal(p.tv().paused, "host");
  p.offline.delete(0);
  p.offline.add(1);
  p.run(1);
  p.host({ type: "abort" });
  p.run(1);
  assert.equal(p.tv().outcome, "aborted");
  assert(p.tv().members.every((m) => m.points === 0));
  assert(p.tv().reveal);
});

test("Gleicher Seed und gleiche Eingaben ergeben dieselben Payloads", () => {
  const play = () => {
    const s = setup(4);
    const r = seeded(7);
    const out: string[] = [];
    s.host({ type: "begin" });
    for (let i = 0; i < 900; i++) {
      for (const seat of [1, 2, 3, 4]) {
        if (r.int(8) === 0) {
          const a = r.int(628) / 100;
          s.stick(seat, Math.cos(a), Math.sin(a));
        }
        if (r.int(40) === 0) s.jump(seat);
      }
      s.game.step();
      out.push([0, 1, 2].map((v) => JSON.stringify(s.game.view(v)).replaceAll(s.game.id, "ID")).join());
    }
    return out;
  };
  assert.deepEqual(play(), play());
});

// Nur als Typprüfung: Das Secret bleibt ein Implementierungsdetail der Projektion.
type _Secret = Secret["route"];
