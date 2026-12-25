// Lampionjagd: Regeln aus Meilenstein 1 und 2 (Spec 1.2, 1.3, 1.5–1.9, 2.3–2.5, 2.9, 3.7).
import test from "node:test";
import assert from "node:assert/strict";
import { bpmCalm, bpmFinal, cues, mood } from "../src/client/hunt/cues.ts";
import {
  briefTicks,
  chaserRules,
  chaserStarts,
  heat,
  here,
  hintSeconds,
  inView,
  layout,
  leap,
  meters,
  nearOf,
  opaque,
  grid,
  resultTicks,
  scale,
  sees,
  star,
  zoneOf,
  type HuntChaserView,
  type HuntHostView,
  type HuntRunnerView,
} from "../src/shared/hunt.ts";
import { aim, drive, guide, toward } from "../src/server/huntSteer.ts";
import { closest, Hunt, type HuntOptions } from "../src/server/hunt.ts";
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
    shout: (seat: number) => game.command(seat, game.id, 1, { type: "here" }),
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
  for (const bad of [{ type: "seconds", seconds: 90 }, { type: "arena", arena: "wald" }, { type: "runner", seat: 9 }, null, 5, {}])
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

test("Fängerstick: Tempo und Drehrate nach Stickrichtung, volles Tempo ab halber Auslenkung", () => {
  const at = (a: number, m = 1) => drive(Math.sin(deg(a)) * m, -Math.cos(deg(a)) * m);
  const near = (a: number, b: number) => assert(Math.abs(a - b) < 1e-9, a + " ≠ " + b);
  near(at(0).speed, 1);
  near(at(5).turn, 0); // Daumenwackeln lenkt nicht
  assert(at(20).turn > 0 && at(20).turn < at(40).turn);
  near(at(65).turn, chaserRules.turn);
  near(at(60).speed, 1);
  near(at(85).speed, 1 - 0.55 / 2);
  near(at(110).speed, 0.45);
  assert.equal(at(140).uturn, false);
  assert.equal(at(150).uturn, true);
  assert.equal(at(180, 0.2).uturn, false, "ein leichter Rutscher nach hinten dreht nicht um");
  assert.equal(at(0, 0.1).speed, 0);
  near(at(0, 0.5).speed, 1);
  near(at(0, 0.31).speed, 0.5);
  // Bots rechnen die Kurve heraus: dieselbe Drehrate wie bei gerader Kennlinie.
  for (const a of [12, -30, 60]) {
    const s = toward(deg(a));
    near(drive(s.x, s.y).turn, (chaserRules.turn * Math.abs(a)) / 60);
    assert.equal(Math.sign(drive(s.x, s.y).theta), Math.sign(a));
  }
  const s = setup(2);
  s.toChase();
  const h = s.chaser(2);
  // Hochlaufen: volles Fängertempo (f = 1) in Blickrichtung.
  Object.assign(h, { x: 12.5, z: 10.5, yaw: 0 });
  s.stick(2, 0, -1);
  s.game.step();
  near(h.x - 12.5, scale(1).chaser / 20);
  near(h.speed, scale(1).chaser);
});

test("Umdrehen: genau 180° mit fester Drehseite, danach geradeaus; kurz ziehen genügt", () => {
  const near = (a: number, b: number) => assert(Math.abs(a - b) < 1e-9, a + " ≠ " + b);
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
  // Wer weiter zieht, dreht nicht im Kreis, sondern läuft in die neue Richtung.
  const x = h.x;
  for (let i = 0; i < 5; i++) {
    s.stick(2, 0, 1);
    s.game.step();
    near(Math.abs(h.yaw), Math.PI);
  }
  near(x - h.x, (5 * scale(1).chaser) / 20);
  // Loslassen und kurz ziehen: Die Drehung läuft allein zu Ende.
  s.stick(2, 0, 0);
  s.game.step();
  s.stick(2, 0, 1);
  s.game.step();
  s.stick(2, 0, 0);
  s.run(11);
  assert(Math.abs(h.yaw) < 1e-9, "wieder nach vorn: " + h.yaw);
  const at = { x: h.x, z: h.z };
  s.run(5);
  assert.deepEqual({ x: h.x, z: h.z }, at, "danach steht die Figur");
  // Wer mitten in der Drehung nach vorn drückt, bricht sie ab.
  s.stick(2, 0, 1);
  s.game.step();
  s.stick(2, 0, -1);
  s.game.step();
  const yaw = h.yaw;
  s.run(3);
  near(h.yaw, yaw);
});

test("Lenkhilfe: um die Ecke, Neigung hat Vorrang, Gabelung entscheidet der Mensch, nie in eine Rutsche", () => {
  // Gang nach Osten, 2 breit, der nach Süden abknickt.
  const map = (...rows: string[]) => (col: number, row: number) => (rows[row]?.[col] ?? "#") === "#";
  const bend = map("########", "#......#", "#......#", "#####..#", "#####..#", "########");
  assert.equal(guide(2, 2, 0, 0, bend, bend), 0, "freie Bahn: keine Hilfe");
  const off = guide(6, 2, 0, 0, bend, bend);
  assert(off > deg(45) && off <= deg(100), "Knick nach rechts: " + off);
  const fork = map("#######", "####..#", "####..#", "#.....#", "#.....#", "####..#", "####..#", "#######");
  assert.equal(guide(5, 4, 0, 0, fork, fork), 0, "Gabelung ohne Neigung");
  assert(guide(5, 4, 0, 1, fork, fork) > deg(45));
  assert(guide(5, 4, 0, -1, fork, fork) < -deg(45));
  // Neigung zur geschlossenen Wand: an ihr entlang statt hinein.
  const hug = guide(3, 2.6, deg(20), 1, bend, bend);
  assert(hug < 0 && hug >= -deg(25), "zurück in den Gang: " + hug);
  // Rutsche: für die Sicht frei, für Füße gesperrt. Geradeaus hinein geht, von selbst abbiegen nicht.
  const closed = map("########", "#......#", "#......#", "########", "########", "########");
  assert.equal(guide(6, 2, deg(90), 0, closed, bend), 0);
  assert.equal(guide(6, 2, 0, 1, closed, bend), 0);
  // Im Spiel: Nur hochdrücken führt aus der Ecke des Gartens heraus, ohne hängen zu bleiben.
  const s = setup(2);
  s.toChase();
  const h = s.chaser(2);
  Object.assign(h, { x: 6.5, z: 1.5, yaw: 0 });
  for (let i = 0; i < 40; i++) {
    s.stick(2, 0, -1);
    s.game.step();
    assert(h.speed > 1, "läuft weiter in Takt " + i);
  }
});

test("Zielhilfe: Sprung geht mit Vorhalt auf den sichtbaren Läufer, sonst geradeaus", () => {
  const free = () => false;
  const me = { x: 5, z: 5, yaw: 0 };
  const still = { x: 7, z: 5.8, yaw: 0, speed: 0 };
  assert(Math.abs(aim(me, still, free) - Math.atan2(0.8, 2)) < 1e-9);
  assert(aim(me, { ...still, yaw: deg(90), speed: 4 }, free) > aim(me, still, free), "Vorhalt");
  assert.equal(aim(me, { ...still, x: 8 }, free), 0, "zu weit");
  assert.equal(aim(me, { ...still, x: 5.5, z: 6.5 }, free), 0, "zu weit seitlich");
  assert.equal(aim(me, still, (col) => col === 6), 0, "Mauer dazwischen");
  // Im Spiel zählt nur, was der Fernseher diesem Fänger gezeigt hat.
  for (const [by, held] of [[[2], false], [[3], false], [[2], true]] as const) {
    const s = setup(3);
    s.toChase();
    const h = s.chaser(2);
    Object.assign(h, { x: 11.5, z: 8.5, yaw: 0 });
    Object.assign(s.game, { seen: { x: 13.5, z: 9.3, yaw: 0, speed: 0, pose: "run", by: [...by] } });
    if (held) s.game.star = { state: "held", left: 50 };
    s.jump(2);
    s.game.step();
    assert.equal(h.pose, "leap");
    assert.equal(h.dir !== 0, by[0] === 2 && !held);
    s.game.dispose();
  }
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
    [4.3, 4.6, 1],
    [4.5, 4.6, 1.1],
    [4.6, 4.7, 0.95],
    [4.5, 4.5, 0.8],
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

// --- Meilenstein 2 ----------------------------------------------------------------------------------
// Läufer zur Mitte schicken: Vom Startplatz aus führt der Weg im Garten über die Randwege dorthin.
function walkToCentre(s: Game) {
  const g = grid("garten"),
    solid = opaque(g, true);
  const key = (c: number, r: number) => r * 32 + c;
  const next = new Map<number, [number, number]>([[key(16, 11), [16, 11]]]);
  for (const queue = [[16, 11]]; queue.length; ) {
    const [c, r] = queue.shift()!;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = [c + dc, r + dr];
      if (solid(n[0], n[1]) || next.has(key(n[0], n[1]))) continue;
      next.set(key(n[0], n[1]), [c, r]);
      queue.push(n);
    }
  }
  let [c, r] = [Math.floor(s.me().x), Math.floor(s.me().z)];
  for (let i = 0; i < 400; i++) {
    const p = s.me();
    let dx = c + 0.5 - p.x,
      dz = r + 0.5 - p.z;
    if (Math.hypot(dx, dz) < 0.25) {
      if (c === 16 && r === 11) break;
      [c, r] = next.get(key(c, r))!;
      dx = c + 0.5 - p.x;
      dz = r + 0.5 - p.z;
    }
    const d = Math.hypot(dx, dz);
    s.stick(1, dx / d, dz / d);
    s.game.step();
  }
  s.stick(1, 0, 0);
  assert(Math.hypot(star.x - s.me().x, star.z - s.me().z) < star.reach, "Läufer steht nicht in der Mitte");
}
// Wartet auf einen Zustand; eine beendete Runde darf den Test nicht endlos laufen lassen.
function until(s: Game, done: () => boolean) {
  for (let i = 0; i < 4000 && !done(); i++) s.game.step();
  assert(done(), "Zustand nicht erreicht, Phase " + s.game.phase + ", Stern " + s.game.star.state);
}
// Fänger aus dem Weg: in eine Ecke, in der sie den Läufer nicht berühren.
const park = (s: Game) => {
  const me = s.me();
  for (const h of s.game.chasers) Object.assign(h, { x: me.x < 16 ? 29.5 : 2.5, z: (me.z < 11 ? 17.5 : 1.5) + h.slot * 1.5, yaw: 0 });
};

test("Stern: Zeitplan hängt nur von der Uhr ab, Ansage 5 s vorher, verschwindet nach 25 s ungenutzt", () => {
  for (const seconds of [120, 150]) {
    const s = setup(3, { seconds, manual: true });
    s.toChase();
    const half = (seconds / 2) * 20;
    const seen: Record<string, number> = {};
    for (let i = 1; s.game.phase === "chase"; i++) {
      s.game.step();
      const v = s.tv();
      const label = v.star.state;
      seen[label] ??= i;
      if (label === "soon" || label === "none") assert.equal(v.star.left, v.phase === "chase" ? half - i : 0);
      if (i === half - star.soon) assert.equal(v.banner?.text, "Gleich erscheint der Stern!");
      if (i === half) {
        assert(v.events.some((e) => e.kind === "stern" && e.tick === v.tick));
        assert.equal(v.seconds, seconds / 2);
      }
      if (i === half + star.stay) assert(v.events.some((e) => e.kind === "sternende"));
    }
    assert.deepEqual(seen, { none: 1, soon: half - star.soon, on: half, gone: half + star.stay });
    assert.equal(s.tv().members[0].points, seconds / 20 + 3 - (seconds % 20 ? 0.5 : 0), "ohne Stern kein Extrapunkt");
  }
});

test("Stern: Aufnahme unter 1,1 m, Tempo × 1,25 für genau 6 s, danach vorbei; +1 Punkt", () => {
  const s = setup(3);
  s.toChase();
  park(s);
  walkToCentre(s);
  assert.equal(s.tv().star.state, "none", "vor der Halbzeit liegt dort nichts");
  until(s, () => s.game.star.state === "on" || s.game.star.state === "held");
  const v = s.tv();
  assert.deepEqual(v.star, { state: "held", left: star.ticks });
  assert(v.events.some((e) => e.kind === "sternfang" && e.seat === undefined && e.zone === undefined));
  assert.equal(v.banner?.text, "DER LÄUFER HAT DEN STERN! AUSWEICHEN!");
  // Auf dem freien Platz hin und her laufen und das Tempo messen.
  let fast = 0;
  for (let i = 0; i < 160; i++) {
    const before = s.me();
    s.stick(1, i % 20 < 10 ? 1 : -1, 0);
    s.game.step();
    const now = s.me();
    const speed = Math.hypot(now.x - before.x, now.z - before.z) * 20;
    if (Math.abs(speed - 4.5 * 1.25) < 0.05) fast++;
    else assert(Math.abs(speed - 4.5) < 0.05, "Tempo " + speed);
    if (i === star.ticks - 2) assert.equal(s.tv().star.state, "held");
    if (i === star.ticks - 1) {
      assert.equal(s.tv().star.state, "gone");
      assert.equal(s.tv().banner?.text, "STERN VORBEI!");
      assert(s.tv().events.some((e) => e.kind === "sternende"));
    }
  }
  assert.equal(fast, star.ticks);
  s.run(150 * 20);
  assert.equal(s.tv().outcome, "entkommen");
  assert.equal(s.tv().members[0].points, 7 + 1 + 3);
});

test("Stern: Unverwundbar, Fänger prallen 1,0 m ab und sind 1,0 s benommen, auch Springer; danach ist er wieder fangbar", () => {
  const s = setup(3);
  s.toChase();
  park(s);
  walkToCentre(s);
  until(s, () => s.game.star.state === "held");
  const me = s.me();
  Object.assign(s.chaser(2), { x: me.x + 0.5, z: me.z, yaw: Math.PI, pose: "run" });
  s.game.step();
  const h = s.chaser(2);
  assert.equal(s.tv().phase, "chase");
  assert(Math.abs(h.x - me.x - 1.5) < 0.01, "Rückprall " + (h.x - me.x));
  assert.deepEqual([h.pose, h.left], ["stun", star.stun]);
  assert(s.tv().events.some((e) => e.kind === "abprall" && e.seat === 2));
  assert.equal(s.pad(2).self.left, star.stun);
  for (let i = 0; i < star.stun; i++) {
    assert.equal(h.pose, "stun");
    s.stick(2, 0, -1);
    s.game.step();
  }
  assert.equal(h.pose, "run");
  // Auch im Sprung: kein Fang und kein Fehlsprung, sondern Abprall.
  Object.assign(s.chaser(3), { x: me.x, z: me.z + 1.4, yaw: -Math.PI / 2, pose: "run" });
  s.jump(3);
  until(s, () => s.chaser(3).pose === "stun");
  assert.equal(s.tv().phase, "chase");
  assert(!s.tv().events.some((e) => e.kind === "fehlsprung"));
  // Läuft die Wirkung ab, zählt Berührung wieder.
  Object.assign(s.chaser(2), { x: 2.5, z: 2.5 });
  Object.assign(s.chaser(3), { x: 2.5, z: 4.5 });
  until(s, () => s.game.star.state !== "held");
  Object.assign(s.chaser(2), { x: me.x + 0.5, z: me.z, yaw: Math.PI, pose: "run", left: 0 });
  s.game.step();
  assert.equal(s.tv().outcome, "gefangen");
  assert.equal(s.tv().star.state, "none");
});

test("„HIER!“: eigene Zone am TV, 4 s Abklingzeit, kein eigener Frame, ungültige Rufe bleiben folgenlos", () => {
  const s = setup(3);
  s.host({ type: "begin" });
  s.shout(2);
  s.run(briefTicks);
  const calls = () => s.tv().events.filter((e) => e.kind === "hier");
  assert.equal(calls().length, 0, "im Vorsprung ruft niemand");
  Object.assign(s.chaser(2), { x: 25.5, z: 5.5 });
  const frames = s.frames();
  s.shout(2);
  s.shout(2);
  s.shout(1);
  s.game.command(0, s.game.id, 1, { type: "here" });
  s.game.command(3, "falsch", 1, { type: "here" });
  assert.equal(s.frames(), frames);
  s.game.step();
  assert.deepEqual(calls().map((e) => [e.seat, e.zone]), [[2, "gelb"]]);
  assert.equal(s.pad(2).self.hereCool, here.cool);
  assert.equal(s.pad(3).self.hereCool, 0, "jeder hat seine eigene Abklingzeit");
  for (let i = 1; i < here.cool; i++) {
    s.shout(2);
    s.game.step();
  }
  assert.equal(s.pad(2).self.hereCool, 1);
  assert.equal(calls().length, 0, "alter Ruf ist aus der Liste, neuer war gesperrt");
  s.game.step();
  // Ruf und Sprung im selben Takt: höchstens eine Aktion je Takt, der Ruf folgt direkt danach.
  s.shout(2);
  s.jump(2);
  s.game.step();
  assert.equal(s.chaser(2).pose, "leap");
  assert.equal(calls().length, 0);
  s.game.step();
  assert.equal(calls().length, 1);
  // Getrennt gibt es keinen Ruf.
  s.shout(3);
  s.offline.add(3);
  s.run(2);
  assert.equal(calls().length, 1);
});

test("Zonen-Hinweise genau bei 30, 20 und 10 s, abschaltbar; Zonen-Glocke alle 15 s nur bei einem Fänger", () => {
  assert.deepEqual(hintSeconds(150, 2, true), [30, 20, 10]);
  assert.deepEqual(hintSeconds(120, 1, true), [105, 90, 75, 60, 45, 30, 20, 10]);
  assert.deepEqual(hintSeconds(150, 1, false), [135, 120, 105, 90, 75, 60, 45]);
  for (const [n, hints] of [[3, true], [3, false], [2, true], [2, false]] as const) {
    const s = setup(n, { seconds: 120, manual: true });
    if (!hints) s.host({ type: "hints", on: false });
    s.host({ type: "hints", on: "nein" });
    assert.equal(s.tv().setup.hints, hints);
    s.toChase();
    park(s);
    const at: number[] = [];
    let final = 0;
    while (s.game.phase === "chase") {
      s.game.step();
      const v = s.tv();
      for (const e of v.events) {
        if (e.tick !== v.tick) continue;
        if (e.kind === "endspurt") final = s.game.left;
        if (e.kind !== "zone") continue;
        assert.equal(s.game.left % 20, 0, "genau zur vollen Sekunde");
        at.push(s.game.left / 20);
        assert.equal(e.zone, zoneOf(s.me().x, s.me().z));
      }
    }
    assert.deepEqual(at, hintSeconds(120, n - 1, hints));
    assert.equal(final, 600, "Endspurt auch ohne Hinweise");
  }
});

test("Zeitlupe: die letzten 24 Takte aller Figuren, nur nach einem Fang", () => {
  const s = setup(3);
  s.toChase();
  const path: number[][] = [];
  for (let i = 0; i < 40; i++) {
    s.stick(1, inward(s).x, 0);
    s.game.step();
    const me = s.me();
    path.push([me.x, me.z, me.yaw]);
  }
  beside(s, 2, inward(s).x * 0.5, 0);
  s.game.step();
  const v = s.tv();
  const me = s.me();
  path.push([me.x, me.z, me.yaw]);
  assert.equal(v.outcome, "gefangen");
  assert.deepEqual(v.replay!.runner, path.slice(-24).flat());
  assert.deepEqual(v.replay!.chasers.map((c) => [c.seat, c.at.length]), [[2, 72], [3, 72]]);
  const r = setup(2);
  r.toChase();
  r.run(150 * 20);
  assert.equal(r.tv().outcome, "entkommen");
  assert.equal(r.tv().replay, undefined);
});

test("Pause hält Stern, Abklingzeit und Ansage an", () => {
  const s = setup(3);
  s.toChase();
  s.run(75 * 20 - 40);
  s.shout(2);
  s.run(1);
  const before = JSON.stringify([s.tv().star, s.tv().banner, s.pad(2).self.hereCool]);
  s.offline.add(1);
  s.run(50);
  s.offline.delete(1);
  assert.equal(JSON.stringify([s.tv().star, s.tv().banner, s.pad(2).self.hereCool]), before);
  s.run(1);
  assert.equal(s.tv().star.left, JSON.parse(before)[0].left - 1);
});

test("Nähe-Puls und Musik: Beginn bei 12 m, Endspurt mit 140 bpm, Trommeln nur nach der kleinsten Meterzahl", () => {
  assert.deepEqual([40, 13, 2, 1].map(nearOf), [0, 0, 1, 1]);
  assert(nearOf(12) > 0 && nearOf(12) < nearOf(8));
  const s = setup(3);
  s.toChase();
  const v = s.tv();
  assert.deepEqual(mood(v), { playing: true, star: false, bpm: bpmCalm, toms: 0 });
  assert.equal(mood({ ...v, seconds: 30 }).bpm, bpmFinal);
  assert.equal(mood({ ...v, seconds: 31 }).bpm, bpmCalm);
  assert.equal(mood({ ...v, meters: [{ seat: 2, m: 9 }, { seat: 3, m: 20 }] }).toms, 0);
  assert.equal(mood({ ...v, meters: [{ seat: 2, m: 1 }, { seat: 3, m: 20 }] }).toms, 1);
  assert.equal(mood({ ...v, paused: "laeufer" }).playing, false);
  assert.equal(mood({ ...v, phase: "result" }).playing, false);
  // Jedes Ereignis klingt genau einmal, die erste Ansicht holt nichts nach.
  s.shout(3);
  let prev = v;
  let calls = 0;
  for (let i = 0; i < 60; i++) {
    s.game.step();
    const now = s.tv();
    calls += cues(prev, now).filter((c) => c.kind === "hier" && c.slot === 1).length;
    assert.deepEqual(cues(undefined, now), []);
    prev = now;
  }
  assert.equal(calls, 1);
});

// Nur als Typprüfung: Das Secret bleibt ein Implementierungsdetail der Projektion.
type _Secret = Secret["route"];
