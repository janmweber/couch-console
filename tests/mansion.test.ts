// Spukvilla, Meilenstein 1: Regeln mit festem Seed, gemocktem Takt und gemocktem performance.now.
import test from "node:test";
import assert from "node:assert/strict";
import {
  briefTicks,
  dps,
  ghostRules,
  hunterRules,
  resultTicks,
  scale,
  storm,
  tps,
  type MansionGhostView,
  type MansionHunterView,
  type MansionPublic,
} from "../src/shared/mansion.ts";
import { Mansion, type MansionOptions } from "../src/server/mansion.ts";
import { seeded } from "../src/server/tavern/rng.ts";

const players = (n: number) => Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: "S" + (i + 1), character: i }));

function setup(n = 3, options: MansionOptions = {}) {
  let frames = 0;
  const offline = new Set<number>();
  const m = new Mansion(players(n), () => frames++, (s) => !offline.has(s), {
    ghost: 1,
    timer: false,
    rng: seeded(11),
    ...options,
  });
  return { m, frames: () => frames, offline };
}
// Begin, Ecke wählen und die 8-s-Vorphase durchlaufen.
function begin(m: Mansion, corner = 0) {
  m.command(0, m.id, 1, { type: "begin" });
  assert.equal(m.phase, "brief");
  m.command(m.ghost, m.id, 1, { type: "corner", corner });
  for (let i = 0; i < briefTicks; i++) m.step();
  assert.equal(m.phase, "hunt");
}
const host = (m: Mansion) => m.view(0) as MansionPublic;
const ghost = (m: Mansion) => m.view(m.ghost) as MansionGhostView;
const hunterView = (m: Mansion, seat: number) => m.view(seat) as MansionHunterView;
function place(m: Mansion, seat: number, x: number, z: number, yaw: number) {
  const h = m.hunters.find((p) => p.seat === seat)!;
  Object.assign(h, { x, z, yaw });
}
// Jäger rund um Ecke 0 (Geist bei 1,5/1,5), alle mit freier Sicht auf den Geist.
const aim: [number, number][] = [
  [4.5, 1.5],
  [1.5, 4.5],
  [4.5, 3.5],
  [3.5, 4.5],
];
function surround(m: Mansion) {
  m.hunters.forEach((h, i) => {
    const [x, z] = aim[i];
    place(m, h.seat, x, z, Math.atan2(1.5 - z, 1.5 - x));
  });
}

test("Ablauf: setup → brief → hunt, Rollen und Startplätze", () => {
  const { m, frames } = setup(4);
  assert.equal(m.phase, "setup");
  assert.equal(host(m).setup.ghost, 1);
  // Spieler dürfen nichts einstellen, falsche ID/Runde wird verworfen.
  m.command(2, m.id, 1, { type: "begin" });
  m.command(0, "falsch", 1, { type: "begin" });
  m.command(0, m.id, 2, { type: "begin" });
  assert.equal(m.phase, "setup");
  m.command(0, m.id, 1, { type: "ghost", seat: 3 });
  assert.equal(m.ghost, 3);
  m.command(0, m.id, 1, { type: "ghost", seat: 9 });
  assert.equal(m.ghost, 3);
  const before = frames();
  m.command(0, m.id, 1, { type: "begin" });
  assert.equal(frames(), before + 1);
  assert.equal(m.phase, "brief");
  assert.equal(m.view(3).role, "ghost");
  assert.equal(m.view(1).role, "hunter");
  assert.equal(host(m).hunters.length, 3);
  // Startplätze nach Sitzreihenfolge auf den H-Kacheln.
  assert.deepEqual(
    host(m).hunters.map((h) => [h.seat, h.x, h.z]),
    [
      [1, 9.5, 7.5],
      [2, 11.5, 7.5],
      [4, 12.5, 7.5],
    ],
  );
  // Der Geist kennt in der Vorphase die vier Ecken, aber noch keine Position.
  const g = ghost(m);
  assert.equal(g.corners?.length, 4);
  assert.equal(g.self, undefined);
  m.command(3, m.id, 1, { type: "corner", corner: 3 });
  m.command(3, m.id, 1, { type: "corner", corner: 7 }); // ungültig: still verworfen
  for (let i = 0; i < briefTicks; i++) m.step();
  assert.equal(m.phase, "hunt");
  assert.deepEqual([ghost(m).self?.x, ghost(m).self?.z], [22.5, 14.5]);
  assert.equal(ghost(m).corners, undefined);
  assert.equal(host(m).seconds, 150);
});

test("Rundendauer: 2:30 mit Rotation, 3:30 ohne, manuelle Wahl bleibt fest", () => {
  const { m } = setup(3);
  assert.deepEqual(host(m).setup, { ghost: 1, random: false, rotation: true, seconds: 150, manual: false });
  m.command(0, m.id, 1, { type: "rotation", on: false });
  assert.equal(host(m).setup.seconds, 210);
  m.command(0, m.id, 1, { type: "rotation", on: true });
  assert.equal(host(m).setup.seconds, 150);
  m.command(0, m.id, 1, { type: "seconds", seconds: 99 });
  assert.equal(host(m).setup.manual, false);
  m.command(0, m.id, 1, { type: "seconds", seconds: 120 });
  assert.deepEqual([host(m).setup.seconds, host(m).setup.manual], [120, true]);
  m.command(0, m.id, 1, { type: "rotation", on: false });
  assert.equal(host(m).setup.seconds, 120);
  // Revanche: Die Lobby übergibt die Einstellungen; manuell bleibt fest, sonst folgt die Dauer der Rotation.
  assert.equal(setup(3, { seconds: 120, manual: true, rotation: true }).m.setup.seconds, 120);
  assert.equal(setup(3, { seconds: 120, manual: false, rotation: false }).m.setup.seconds, 210);
  assert.equal(setup(3, { rotation: false }).m.setup.seconds, 210);
  // Die Jagd dauert genau die eingestellte Zeit.
  begin(m);
  assert.equal(m.left, 120 * tps);
});

test("Schaden: Teamwork-Formel für 1 bis 4 Kegel, Gutschrift je Jäger, Sichtbarkeit licht", () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(dps), [10, 25, 45, 70, 100]);
  for (let k = 1; k <= 4; k++) {
    const { m } = setup(5); // 4 Jäger → Geisterkraft nach Tabelle 1.8
    begin(m, 0);
    assert.equal(m.maxHp, scale(4).hp);
    surround(m);
    const lamps = m.hunters.slice(0, k);
    for (const h of lamps) m.command(h.seat, m.id, 1, { type: "lamp", on: true });
    for (let i = 0; i < 10; i++) m.step();
    const v = host(m);
    assert(Math.abs(v.hp - (scale(4).hp - (10 * dps(k)) / tps)) < 1e-6, `k=${k}: ${v.hp}`);
    assert.deepEqual(v.ghost && [v.ghost.why, v.ghost.beams, v.ghost.x, v.ghost.z], ["licht", k, 1.5, 1.5]);
    for (const h of m.hunters) {
      const own = hunterView(m, h.seat).self;
      assert.equal(own.hitting, lamps.includes(h));
      assert(Math.abs(h.damage - (lamps.includes(h) ? (10 * dps(k)) / tps / k : 0)) < 1e-9);
      assert.equal(own.lamp, lamps.includes(h) ? "on" : "off");
    }
    // Genau ein Treffer-Ereignis beim Übergang 0 → k, mit der Position dieses Ticks.
    const hits = v.events.filter((e) => e.kind === "treffer");
    assert.equal(hits.length, 1);
    assert.deepEqual([hits[0].x, hits[0].z], [1.5, 1.5]);
    assert.equal(ghost(m).self?.slow, k === 1 ? ghostRules.lit1 : ghostRules.lit2);
    // Lampen aus: der Geist verschwindet (außer bei Blitz).
    for (const h of lamps) m.command(h.seat, m.id, 1, { type: "lamp", on: false });
    m.step();
    assert(host(m).ghost === undefined || host(m).ghost?.why === "blitz");
  }
});

test("Bewegung: Zielen ohne Laufen, Drehrate, Tempo mit Lampe, Stick-Normierung und Staleness", () => {
  const { m } = setup(2);
  begin(m);
  const h = m.hunters[0];
  const start = { x: h.x, z: h.z };
  // Kleine Auslenkung: nur drehen, höchstens 360°/s.
  m.stick(h.seat, m.id, 1, 0.3, 0);
  m.step();
  assert.deepEqual({ x: h.x, z: h.z }, start);
  assert(Math.abs(h.yaw - (-Math.PI / 2 + hunterRules.turn)) < 1e-9);
  for (let i = 0; i < 4; i++) m.step();
  assert(Math.abs(h.yaw) < 1e-9);
  // Volle Auslenkung (3,4) wird auf Länge 1 normiert: 2,6 m/s in Richtung (0,6 | 0,8).
  place(m, h.seat, 9.5, 7.5, 0);
  m.stick(h.seat, m.id, 1, 3, 4);
  m.step();
  assert(Math.abs(h.x - (9.5 + (0.6 * hunterRules.walk) / tps)) < 1e-9);
  assert(Math.abs(h.z - (7.5 + (0.8 * hunterRules.walk) / tps)) < 1e-9);
  // Mit eingeschalteter Lampe 2,3 m/s.
  place(m, h.seat, 6.5, 7.5, 0);
  m.command(h.seat, m.id, 1, { type: "lamp", on: true });
  m.stick(h.seat, m.id, 1, 1, 0);
  m.step();
  assert(Math.abs(h.x - (6.5 + hunterRules.walkLit / tps)) < 1e-9);
  // Ungültige Sticks werden verworfen; ohne Update > 8 Ticks steht die Figur.
  m.stick(h.seat, m.id, 1, NaN, 0);
  m.stick(h.seat, m.id, 1, "1" as unknown as number, 0);
  for (let i = 0; i < 7; i++) m.step();
  const x = h.x;
  m.step();
  assert.equal(h.x, x);
});

test("Geist: Verlangsamung im Licht ab dem Folgetick, schwebt über Möbel", () => {
  const { m } = setup(2); // 1 Jäger → 2,7 m/s
  begin(m, 0);
  const h = m.hunters[0];
  place(m, h.seat, 1.5, 4.5, -Math.PI / 2);
  m.command(h.seat, m.id, 1, { type: "lamp", on: true });
  const speed = scale(1).speed / tps;
  const z = () => ghost(m).self!.z;
  let last = z();
  const deltas: number[] = [];
  for (let i = 0; i < 4; i++) {
    m.stick(1, m.id, 1, 0, 1);
    m.step();
    deltas.push(z() - last);
    last = z();
  }
  assert(Math.abs(deltas[0] - speed) < 1e-3, "erster Tick noch volle Geschwindigkeit");
  for (const d of deltas.slice(1)) assert(Math.abs(d - speed * ghostRules.lit1) < 1e-3, "im Licht ×0,8: " + d);
  // Über die Sofas (2–3, 2) nach Osten: Jäger stoßen an, der Geist nicht.
  const { m: n } = setup(2);
  begin(n, 0);
  for (let i = 0; i < 6; i++) {
    n.stick(1, n.id, 1, 0, 1);
    n.step();
  }
  for (let i = 0; i < 30; i++) {
    n.stick(1, n.id, 1, 1, 0);
    n.step();
  }
  const g = (n.view(1) as MansionGhostView).self!;
  assert(g.x > 4.5, "Geist bleibt an Möbeln hängen: " + g.x);
});

test("Sieg gebannt: Geisterkraft 0, Punkte für Treffer-Schaden und Bann", () => {
  const { m } = setup(2, { rotation: false });
  begin(m, 0);
  const h = m.hunters[0];
  place(m, h.seat, 4.5, 1.5, Math.PI);
  m.command(h.seat, m.id, 1, { type: "lamp", on: true });
  let ticks = 0;
  while (m.phase === "hunt" && ticks < 1000) {
    m.step();
    ticks++;
  }
  const hp = scale(1).hp;
  assert.equal(ticks, Math.ceil(((hp / dps(1)) * tps) - 1e-9)); // Geisterkraft nach Tabelle bei 10/s
  const v = host(m);
  assert.equal(v.outcome, "gebannt");
  assert.equal(v.phase, "result");
  assert.equal(v.hp, 0);
  assert.equal(v.ghost, undefined);
  // Eigener Schaden = 1 Punkt je 20 HP (abgerundet), +2 für den Bann. Der Geist bekommt nichts.
  const points = Math.floor(hp / 20) + 2;
  assert.deepEqual(v.board, [
    { seat: 1, points: 0, round: 0 },
    { seat: 2, points, round: points },
  ]);
  // Erst jetzt öffentlich: Weg der Runde inklusive Startecke.
  assert.deepEqual(v.reveal?.[0], { x: 1.5, z: 1.5 });
  for (let i = 0; i < resultTicks; i++) m.step();
  assert.equal(m.phase, "finished");
  assert.equal(host(m).ready, true);
  // Nach dem Ende ändert ein weiterer Takt nichts mehr.
  const tick = m.tick;
  m.step();
  assert.equal(m.tick, tick);
});

test("Sieg ueberstanden: Zeit abgelaufen, Geist +2, Banner bei 30 Sekunden", () => {
  const { m } = setup(3, { seconds: 120, manual: true });
  begin(m);
  let thirty = false;
  for (let i = 0; i < 120 * tps; i++) {
    m.step();
    if (host(m).banner?.text === "NOCH 30 SEKUNDEN") thirty = true;
  }
  assert(thirty);
  const v = host(m);
  assert.equal(v.outcome, "ueberstanden");
  assert.equal(v.timeLeft, 0);
  assert.deepEqual(
    v.board.map((b) => b.points),
    [2, 0, 0],
  );
});

test("Gewitter: Blitze alle 12–18 s, je 0,5 s Sichtbarkeit blitz, Countdown nur beim Geist", () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const { m } = setup(3, { rng: seeded(seed), seconds: 210, manual: true });
    begin(m);
    const flashes: number[] = [];
    let seenTicks = 0;
    let seen = 0;
    for (let i = 1; m.phase === "hunt"; i++) {
      const expect = ghost(m).nextFlash;
      m.step();
      if (m.phase !== "hunt") break;
      const v = host(m);
      if (v.events.some((e) => e.kind === "blitz" && e.tick === m.tick)) {
        flashes.push(i);
        assert.equal(expect, 1, "Countdown endet genau beim Blitz");
        assert.equal(v.banner?.text, "GEWITTER!");
      }
      if (v.flash > 0) {
        seenTicks++;
        assert.equal(v.ghost?.why, "blitz");
      } else assert.equal(v.ghost, undefined);
      if (v.ghost) seen++;
      assert.equal("nextFlash" in v, false);
    }
    assert(flashes[0] >= storm.min && flashes[0] <= storm.max, "erster Blitz: " + flashes[0]);
    for (let i = 1; i < flashes.length; i++) {
      const gap = flashes[i] - flashes[i - 1];
      assert(gap >= storm.min && gap <= storm.max, "Abstand " + gap);
    }
    assert(flashes.length >= 11);
    // Jeder Blitz zeigt den Geist genau 10 Ticks lang (der letzte kann vom Rundenende abgeschnitten sein).
    assert(seenTicks <= flashes.length * storm.flash && seenTicks > (flashes.length - 1) * storm.flash);
    assert.equal(seen, seenTicks);
  }
});

test("Pause: Host offline friert alles ein, Geist offline pausiert mit Wartezeit, Abbruch durch den Host", () => {
  const { m, frames, offline } = setup(3);
  begin(m);
  const tick = m.tick,
    left = m.left;
  offline.add(0);
  let before = frames();
  for (let i = 0; i < 40; i++) m.step();
  assert.equal(host(m).paused, "host");
  assert.equal(m.tick, tick);
  assert.equal(m.left, left);
  assert.equal(frames(), before + 1, "in der Pause nur bei Zustandswechsel senden");
  offline.delete(0);
  m.step();
  assert.equal(host(m).paused, undefined);
  // Geist offline: Pause "geist", Jäger-Eingaben werden ignoriert, Wartezeit zählt sichtbar.
  offline.add(1);
  before = frames();
  for (let i = 0; i < 3 * tps; i++) m.step();
  assert.equal(host(m).paused, "geist");
  assert.equal(host(m).waited, 3);
  assert.equal(frames() - before, 4); // Wechsel in die Pause und je volle Sekunde Wartezeit
  m.command(2, m.id, 1, { type: "lamp", on: true });
  assert.equal(m.hunters[0].queue.length, 0);
  // Keine Abbruch-Automatik in M1: auch nach 90 s läuft nichts ab.
  for (let i = 0; i < 95 * tps; i++) m.step();
  assert.equal(m.phase, "hunt");
  m.command(0, m.id, 1, { type: "abort" });
  m.step();
  const v = host(m);
  assert.equal(v.outcome, "aborted");
  assert(v.board.every((b) => b.points === 0));
});

test("Takt: 50 ms mit Nachhol-Schleife über performance.now()", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let now = 1000;
  t.mock.method(performance, "now", () => now);
  let frames = 0;
  const m = new Mansion(players(2), () => frames++, () => true, { ghost: 1, rng: seeded(3) });
  m.command(0, m.id, 1, { type: "begin" });
  assert.equal(frames, 1);
  for (let i = 0; i < 10; i++) {
    now += 50;
    t.mock.timers.tick(50);
  }
  assert.equal(m.tick, 10);
  assert.equal(frames, 11);
  // Ein verspätetes Intervall holt den Rückstand nach (höchstens 5 Ticks).
  now += 150;
  t.mock.timers.tick(50);
  assert.equal(m.tick, 13);
  now += 1000;
  t.mock.timers.tick(50);
  assert.equal(m.tick, 18);
  now += 50;
  t.mock.timers.tick(50);
  assert.equal(m.tick, 19);
  m.dispose();
  now += 50;
  t.mock.timers.tick(50);
  assert.equal(m.tick, 19);
});
