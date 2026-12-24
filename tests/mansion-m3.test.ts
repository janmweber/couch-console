// Spukvilla, Meilenstein 3: zweiter Grundriss (Spiegel-Bibliothek), Spiegelgleiten, Licht-Flackern, Runden-Rotation
// mit Zuschauern und die Skalierung für 2–6 Spieler. Feste Seeds, Takt von Hand (`timer: false`).
import test from "node:test";
import assert from "node:assert/strict";
import {
  briefTicks,
  cone,
  defaultSeconds,
  flickerRules,
  ghostRules,
  grid,
  lit,
  mirrorGlide,
  mirrorRules,
  opaque,
  packSpawnMin,
  resultTicks,
  scale,
  solidFor,
  tps,
  type MansionGhostView,
  type MansionHunterView,
  type MansionPublic,
} from "../src/shared/mansion.ts";
import { Mansion, type MansionOptions } from "../src/server/mansion.ts";
import { seeded } from "../src/server/tavern/rng.ts";

const players = (n: number) => Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: "S" + (i + 1), character: i }));
const directory = (n: number) => () => players(n);

// Serie mit Rotation; der Standard ist eine einzelne Runde (tests/mansion.test.ts).
function setup(n = 3, options: MansionOptions = {}, spectators = 0) {
  const offline = new Set<number>();
  const cast = players(Math.min(n, 6));
  const m = new Mansion(
    cast,
    () => undefined,
    (s) => !offline.has(s),
    { ghost: 1, timer: false, rng: seeded(11), map: "bibliothek", rotation: true, ...options },
    players(n).slice(6).map((p) => p.seat),
    spectators || n > 6 ? directory(n + spectators) : undefined,
  );
  return { m, offline };
}
const run = (m: Mansion, n: number) => {
  for (let i = 0; i < n; i++) m.step();
};
function begin(m: Mansion, corner = 0) {
  m.command(0, m.id, m.round, { type: "begin" });
  m.command(m.ghost, m.id, m.round, { type: "corner", corner });
  run(m, briefTicks);
  assert.equal(m.phase, "hunt");
}
const host = (m: Mansion) => m.view(0) as MansionPublic;
const ghostView = (m: Mansion) => m.view(m.ghost) as MansionGhostView;
const unit = (m: Mansion, seat: number) => m.hunters.find((h) => h.seat === seat)!;
const place = (m: Mansion, seat: number, x: number, z: number, yaw = 0) => Object.assign(unit(m, seat), { x, z, yaw });
const stick = (m: Mansion, x: number, y: number) => m.stick(m.ghost, m.id, m.round, x, y);
// Der Geist läuft zuerst in z, dann in x zum Ziel (die Wege in diesen Tests sind frei).
function walk(m: Mansion, x: number, z: number) {
  for (let i = 0; i < 400; i++) {
    const g = ghostView(m).self!;
    const dx = x - g.x,
      dz = z - g.z;
    if (Math.hypot(dx, dz) < 0.04) break;
    const useZ = Math.abs(dz) > 0.06;
    const d = useZ ? dz : dx;
    const mag = Math.abs(d) > 0.5 ? 1 : 0.13 + Math.abs(d) * 0.6;
    stick(m, useZ ? 0 : Math.sign(dx) * mag, useZ ? Math.sign(dz) * mag : 0);
    m.step();
  }
  stick(m, 0, 0);
  m.step();
}
const abort = (m: Mansion) => {
  m.command(0, m.id, m.round, { type: "abort" });
  assert.equal(m.phase, "result");
};
// Auflösung abwarten, bis der Host entscheiden darf.
const settle = (m: Mansion) => {
  run(m, resultTicks);
  assert.equal(m.ready, true);
};

// --- Zweiter Grundriss: Geometrie, Licht, Startecken, Packs ------------------------------------------------------
test("Spiegel-Bibliothek: sechs Spiegel, Möbel nur in der Villa, Räume benannt", () => {
  const g = grid("bibliothek");
  assert.equal(g.mirrors.length, 6);
  assert.deepEqual(g.mirrors, [
    { col: 6, row: 2 },
    { col: 17, row: 2 },
    { col: 7, row: 6 },
    { col: 16, row: 6 },
    { col: 6, row: 13 },
    { col: 17, row: 13 },
  ]);
  assert.equal(grid("villa").mirrors.length, 0);
  assert.equal(g.def.theme, "bibliothek");
  assert.equal(g.def.rooms.length, 9);
  assert(!g.tiles.includes("t"), "keine Möbelkacheln in der Bibliothek");
  assert.equal(g.tiles.filter((c) => c === "o").length, 8, "acht Büsten");
});

test("Spiegel: blockieren Licht und Geist, Jäger und Geist teilen die feste Kachel", () => {
  const g = grid("bibliothek");
  assert.equal(solidFor(g, "hunter")(6, 2), true);
  assert.equal(solidFor(g, "ghost")(6, 2), true);
  assert.equal(opaque(g)(6, 2), true);
  // Leseecke West (5,2) → Nordgalerie (7,2) liegt hinter dem Spiegel: Kegel von West nach Ost endet am Spiegel.
  const west = { x: 4.5, z: 2.5, yaw: 0 };
  assert.equal(lit(west, 5.5, 2.5, opaque(g)), true);
  assert.equal(lit(west, 7.5, 2.5, opaque(g)), false, "kein Licht durch den Spiegel");
  // Die mittleren Strahlen enden an der Spiegelfläche (x = 6); nur die schrägen Randstrahlen laufen durch die Tür in Zeile 3.
  const mid = cone(west, opaque(g)).filter((p) => Math.abs(p.z - 2.5) < 0.15);
  assert(mid.length > 0 && Math.max(...mid.map((p) => p.x)) < 6.05, "Kegelpolygon endet an der Spiegelfläche");
  // Durch die Tür in Zeile 3 (offen) kommt das Licht hindurch.
  assert.equal(lit({ x: 4.5, z: 3.5, yaw: 0 }, 8.5, 3.5, opaque(g)), true);
  // Regale (#) und Säulen/Büsten (o) blockieren ebenfalls.
  assert.equal(lit({ x: 2.5, z: 7.5, yaw: 0 }, 7.5, 7.5, opaque(g)), false, "Wand zwischen Westflügel und Rotunde");
  assert.equal(lit({ x: 8.5, z: 6.5, yaw: 0 }, 11.5, 6.5, opaque(g)), false, "Büste bei (10,6) wirft Schatten");
});

test("Spiegelgleiten (Geometrie): Winkel ≤ 35°, Berührung, Zielkachel", () => {
  const g = grid("bibliothek");
  // Vor dem Spiegel (6,2) von Westen: Mitte 5,5 | 2,5, Fläche bei x = 6.
  const ok = mirrorGlide(g, 5.62, 2.5, 0);
  assert.deepEqual(ok, { mirror: { col: 6, row: 2 }, target: { col: 7, row: 2 } });
  assert.deepEqual(mirrorGlide(g, 5.62, 2.5, (34 * Math.PI) / 180)?.target, { col: 7, row: 2 });
  assert.equal(mirrorGlide(g, 5.62, 2.5, (36 * Math.PI) / 180), undefined, "36° zur Normalen: nichts");
  assert.equal(mirrorGlide(g, 5.62, 2.5, Math.PI), undefined, "vom Spiegel weg");
  assert.equal(mirrorGlide(g, 4.5, 2.5, 0), undefined, "zu weit vom Spiegel entfernt (1,5 m)");
  // Von Osten durch denselben Spiegel zurück (Mitte 7,38: Fläche bei x = 7, Abstand 0,38 m).
  assert.deepEqual(mirrorGlide(g, 7.38, 2.5, Math.PI)?.target, { col: 5, row: 2 });
  // Spiegel (7,6) wird von Westen (Westflügel) und Osten (Rotunde) erreicht, das Ziel liegt jeweils auf Boden.
  assert.deepEqual(mirrorGlide(g, 6.62, 6.5, 0)?.target, { col: 8, row: 6 });
  assert.deepEqual(mirrorGlide(g, 8.38, 6.5, Math.PI)?.target, { col: 6, row: 6 });
  assert.equal(mirrorGlide(grid("villa"), 5.62, 2.5, 0), undefined, "Villa hat keine Spiegel");
  // Alle sechs Spiegel haben auf beiden Seiten freie Zielkacheln.
  for (const mi of g.mirrors) {
    const horizontal = !"#".includes(g.tiles[mi.row * 24 + mi.col - 1]) && !"#".includes(g.tiles[mi.row * 24 + mi.col + 1]);
    assert(horizontal, `Spiegel (${mi.col},${mi.row}) liegt in einer senkrechten Wand`);
  }
});

test("Startecken und Jäger-Plätze der Bibliothek: Ecken liegen in Räumen, Starts in der Rotunde", () => {
  const g = grid("bibliothek");
  assert.deepEqual(
    g.corners,
    [
      { col: 1, row: 1 },
      { col: 22, row: 1 },
      { col: 1, row: 14 },
      { col: 22, row: 14 },
    ],
  );
  for (let corner = 0; corner < 4; corner++) {
    const { m } = setup(3);
    begin(m, corner);
    const s = ghostView(m).self!;
    assert.deepEqual([s.x, s.z], [g.corners[corner].col + 0.5, g.corners[corner].row + 0.5]);
    for (const h of m.hunters) assert(Math.hypot(h.x - s.x, h.z - s.z) >= 8, "Ecke weit vom Start");
  }
  const { m } = setup(6);
  m.command(0, m.id, 1, { type: "begin" });
  assert.deepEqual(
    m.hunters.map((h) => [h.x - 0.5, h.z - 0.5]),
    g.hunters.slice(0, 5).map((c) => [c.col, c.row]),
  );
});

test("Batterie-Packs auf der Bibliothek: Spawnpunkte der Karte, mindestens 3 m von jedem Jäger, Nachwuchs nach Tabelle", () => {
  const g = grid("bibliothek");
  const { m } = setup(4);
  begin(m);
  assert.equal(host(m).packs.length, scale(3).packs);
  for (const p of host(m).packs) {
    assert(g.packs.some((c) => c.col === p.col && c.row === p.row), "Spawnpunkt B");
    for (const h of m.hunters) assert(Math.hypot(h.x - p.col - 0.5, h.z - p.row - 0.5) >= packSpawnMin);
  }
  // Ein Jäger sammelt ein Pack ein; nach respawn(h) Sekunden erscheint ein neues auf einem freien Spawnpunkt.
  const p = host(m).packs[0];
  place(m, 2, p.col + 0.5, p.row + 0.5);
  m.step();
  assert.equal(host(m).packs.length, scale(3).packs - 1);
  place(m, 2, 12, 8);
  run(m, scale(3).respawn * tps - 2);
  assert.equal(host(m).packs.length, scale(3).packs - 1);
  run(m, 4);
  assert.equal(host(m).packs.length, scale(3).packs);
  for (const q of host(m).packs) assert(g.packs.some((c) => c.col === q.col && c.row === q.row));
});

test("Geist-Wege der Bibliothek: alle vier Ecken sind mit Stick bis in die Rotunde und zurück passierbar (keine Sackgasse)", () => {
  for (let corner = 0; corner < 4; corner++) {
    const { m } = setup(3);
    begin(m, corner);
    // Zu jeder Ecke führt über die Türen Zeile 3/12 bzw. Spalte 2/21 ein Weg zum Nordtor der Rotunde (11,4).
    const gv = grid("bibliothek").corners[corner];
    const row = gv.row < 8 ? 3.5 : 12.5;
    walk(m, gv.col + 0.5, row);
    walk(m, 11.5, row);
    const s = ghostView(m).self!;
    assert(Math.abs(s.x - 11.5) < 0.1 && Math.abs(s.z - row) < 0.1, `Ecke ${corner}: (${s.x}, ${s.z})`);
    walk(m, 11.5, gv.row < 8 ? 7.5 : 8.5);
    assert(ghostView(m).self!.z > 7, "durch das Tor in die Rotunde");
  }
});

// --- Spiegelgleiten (Server) -----------------------------------------------------------------------------------
test("Spiegelgleiten: 0,6 s auf die Kachel hinter dem Spiegel, 10 s Abklingzeit, öffentlich nur Flimmern am Spiegel", () => {
  const { m } = setup(3);
  begin(m, 0);
  walk(m, 5.5, 2.5);
  const before = ghostView(m);
  assert.equal(before.mirrorCool, 0);
  assert.equal(before.self!.gliding, false);
  // Auf den Spiegel zu: Stick nach Osten mit 20° Abweichung.
  stick(m, Math.cos(0.35), Math.sin(0.35));
  m.step();
  m.step();
  const during = ghostView(m);
  assert.equal(during.self!.gliding, true);
  assert(during.mirrorCool > mirrorRules.cool - 3);
  const ev = host(m).events.find((e) => e.kind === "spiegel")!;
  assert.deepEqual({ col: ev.col, row: ev.row, x: ev.x, z: ev.z, seat: ev.seat }, { col: 6, row: 2, x: undefined, z: undefined, seat: undefined });
  assert.equal(host(m).ghost, undefined, "Gleiten macht den Geist nicht sichtbar");
  run(m, mirrorRules.ticks);
  const after = ghostView(m);
  assert.equal(after.self!.gliding, false);
  assert(Math.abs(after.self!.x - 7.5) < 0.2 && Math.abs(after.self!.z - 2.5) < 0.2, `Ziel (${after.self!.x}, ${after.self!.z})`);
  // Abklingzeit: sofort zurück gleitet nicht.
  stick(m, -1, 0);
  run(m, 20);
  assert(ghostView(m).self!.x > 6.4, "noch hinter dem Spiegel (Abklingzeit)");
  assert.equal(host(m).events.filter((e) => e.kind === "spiegel").length <= 1, true);
  // Nach 10 s geht es zurück.
  stick(m, 0, 0);
  run(m, mirrorRules.cool);
  stick(m, -1, 0);
  run(m, 40);
  assert(ghostView(m).self!.x < 6, "wieder in der Leseecke");
});

test("Spiegelgleiten: Kollision zählt nur ohne Gleiten; Sprint und Schreck sind währenddessen gesperrt", () => {
  const { m } = setup(3);
  begin(m, 0);
  run(m, 60); // Schutzzeit vorbei
  walk(m, 5.5, 2.5);
  place(m, 2, 7.0, 2.5, Math.PI); // Jäger direkt hinter dem Spiegel, Lampe aus
  stick(m, 1, 0);
  m.step();
  m.step();
  assert.equal(ghostView(m).self!.gliding, true);
  m.command(m.ghost, m.id, 1, { type: "sprint" });
  m.command(m.ghost, m.id, 1, { type: "scare" });
  m.step();
  m.step();
  assert.equal(ghostView(m).sprint.left, 0, "kein Sprint im Gleiten");
  assert.equal(host(m).scare, undefined, "kein Schreck im Gleiten");
  assert.deepEqual(ghostView(m).canScare, []);
  run(m, mirrorRules.ticks);
  assert.equal(ghostView(m).self!.gliding, false);
});

test("Spiegelgleiten: nur auf der Bibliothek, nicht quer zum Spiegel und nicht ohne Stick", () => {
  const villa = setup(3, { map: "villa" });
  begin(villa.m, 0);
  walk(villa.m, 5.5, 2.5);
  stick(villa.m, 1, 0);
  run(villa.m, 20);
  assert.equal(ghostView(villa.m).self!.gliding, false);
  assert.equal(ghostView(villa.m).mirrorCool, 0);
  const { m } = setup(3);
  begin(m, 0);
  walk(m, 5.5, 2.5);
  // 50° zur Normalen: kein Gleiten, der Geist schiebt sich am Spiegel entlang.
  stick(m, Math.cos(0.87), Math.sin(0.87));
  run(m, 10);
  assert.equal(ghostView(m).self!.gliding, false);
  assert.equal(ghostView(m).mirrorCool, 0);
  stick(m, 0, 0);
  run(m, 60);
  assert.equal(ghostView(m).self!.gliding, false, "ohne Stick passiert nichts");
  assert.equal(host(m).events.some((e) => e.kind === "spiegel"), false);
});

test("Spiegelgleiten: im Licht ist der Geist weiterhin sichtbar und nimmt Schaden", () => {
  const { m } = setup(3);
  begin(m, 0);
  walk(m, 5.5, 2.5);
  place(m, 2, 9.5, 2.5, Math.PI);
  m.command(2, m.id, 1, { type: "lamp", on: true });
  stick(m, 1, 0);
  m.step();
  m.step();
  assert.equal(ghostView(m).self!.gliding, true);
  run(m, mirrorRules.ticks + 2);
  // Hinter dem Spiegel steht der Geist im Kegel von Jäger 2 (Sichtlinie nicht durch den Spiegel).
  assert.equal(host(m).ghost?.why, "licht");
  assert(host(m).hp < host(m).maxHp);
});

// --- Licht-Flackern -----------------------------------------------------------------------------------------------
test("Licht-Flackern: 1,5 s alle Lampen aus, 2 Ladungen, 35 s Abklingzeit, kein Schaden und kein Akkuverbrauch", () => {
  const { m } = setup(3);
  begin(m, 0);
  run(m, 20);
  place(m, 2, 4.5, 1.5, Math.PI);
  m.command(2, m.id, 1, { type: "lamp", on: true });
  m.step();
  assert.equal(host(m).ghost?.why, "licht");
  const hp0 = host(m).hp;
  const bat0 = unit(m, 2).battery;
  assert.equal(ghostView(m).flickers, 2);
  m.command(m.ghost, m.id, 1, { type: "flicker" });
  m.step();
  const v = host(m);
  assert.equal(v.flicker, flickerRules.ticks);
  assert.equal(v.ghost, undefined, "kein Licht, also nicht sichtbar");
  assert.equal(v.hunters.find((h) => h.seat === 2)!.lamp, "flicker");
  assert.equal(v.banner?.text, "DIE LICHTER FLACKERN!");
  const evt = v.events.find((e) => e.kind === "flackern")!;
  assert.deepEqual({ x: evt.x, z: evt.z, seat: evt.seat, col: evt.col }, { x: undefined, z: undefined, seat: undefined, col: undefined });
  assert.equal((m.view(2) as MansionHunterView).flicker, flickerRules.ticks);
  assert.equal(ghostView(m).flickers, 1);
  assert.equal(ghostView(m).flickerCool, flickerRules.cool);
  run(m, flickerRules.ticks - 1);
  assert.equal(host(m).hp, hp0, "kein Schaden während des Flackerns");
  assert.equal(unit(m, 2).battery, bat0, "kein Akkuverbrauch während des Flackerns");
  assert.equal(host(m).flicker, 1);
  m.step();
  assert.equal(host(m).flicker, 0);
  assert.equal(host(m).ghost?.why, "licht", "danach wieder Licht und Schaden");
  assert(host(m).hp < hp0);
  // Zweite Ladung erst nach der Abklingzeit; die dritte gibt es nicht. Lampe aus, damit der Geist die Wartezeit überlebt.
  m.command(2, m.id, 1, { type: "lamp", on: false });
  m.command(m.ghost, m.id, 1, { type: "flicker" });
  run(m, 2);
  assert.equal(host(m).flicker, 0, "Abklingzeit");
  run(m, flickerRules.cool);
  m.command(m.ghost, m.id, 1, { type: "flicker" });
  run(m, 2);
  assert(host(m).flicker > 0);
  assert.equal(ghostView(m).flickers, 0);
  run(m, flickerRules.ticks + flickerRules.cool + 5);
  m.command(m.ghost, m.id, 1, { type: "flicker" });
  run(m, 2);
  assert.equal(host(m).flicker, 0, "keine dritte Ladung");
});

test("Licht-Flackern: kein Wiederbeleben, nur der Geist darf es auslösen", () => {
  const { m } = setup(4);
  begin(m, 0);
  run(m, 60);
  Object.assign(unit(m, 3), { state: "fainted", revive: 20 });
  place(m, 2, 4.5, 7.5, Math.PI);
  place(m, 3, 3.0, 7.5, 0);
  m.command(2, m.id, 1, { type: "lamp", on: true });
  run(m, 5);
  assert(unit(m, 3).revive > 20, "Revive läuft mit Licht");
  m.command(m.ghost, m.id, 1, { type: "flicker" });
  m.step();
  const frozen = unit(m, 3).revive;
  run(m, 10);
  assert(unit(m, 3).revive < frozen, "ohne Licht zerfällt der Ring");
  // Ein Jäger oder der Host kann das Flackern nicht auslösen.
  const { m: n } = setup(3);
  begin(n, 0);
  n.command(2, n.id, 1, { type: "flicker" });
  n.command(0, n.id, 1, { type: "flicker" });
  run(n, 5);
  assert.equal(host(n).flicker, 0);
});

// --- Rotation ---------------------------------------------------------------------------------------------------
test("Rundendauer: 2:30 mit Rotation, 3:30 ohne, manuelle Wahl bleibt über Rotation und Runden hinweg fest", () => {
  assert.equal(defaultSeconds(true), 150);
  assert.equal(defaultSeconds(false), 210);
  const a = setup(3);
  assert.equal(host(a.m).setup.seconds, 150);
  a.m.command(0, a.m.id, 1, { type: "rotation", on: false });
  assert.equal(host(a.m).setup.seconds, 210);
  a.m.command(0, a.m.id, 1, { type: "rotation", on: true });
  assert.equal(host(a.m).setup.seconds, 150);
  a.m.command(0, a.m.id, 1, { type: "seconds", seconds: 120 });
  a.m.command(0, a.m.id, 1, { type: "rotation", on: false });
  assert.deepEqual([host(a.m).setup.seconds, host(a.m).setup.manual], [120, true]);
  a.m.command(0, a.m.id, 1, { type: "rotation", on: true });
  begin(a.m);
  assert.equal(host(a.m).seconds, 120);
  abort(a.m);
  settle(a.m);
  a.m.command(0, a.m.id, 1, { type: "next" });
  run(a.m, briefTicks);
  assert.equal(a.m.round, 2);
  assert.equal(host(a.m).seconds, 120, "Runde 2 behält die gewählte Dauer");
  // Mit Rotation dauern Runde 1 und Runde 2 je 2:30.
  const b = setup(3);
  begin(b.m);
  assert.equal(host(b.m).seconds, 150);
  abort(b.m);
  settle(b.m);
  b.m.command(0, b.m.id, 1, { type: "next" });
  run(b.m, briefTicks);
  assert.equal(host(b.m).seconds, 150);
});

test("Rotation: Bann in Runde 1 liefert sofort die öffentliche Vorschau auf Runde 2", () => {
  const { m } = setup(3);
  const id = m.id;
  assert.equal(host(m).rounds, 3);
  begin(m);
  // Jäger 2 und 3 bannen den Geist in Ecke 0.
  place(m, 2, 4.5, 1.5, Math.PI);
  place(m, 3, 3.5, 1.5, Math.PI);
  for (const s of [2, 3]) m.command(s, id, 1, { type: "lamp", on: true });
  let t = 0;
  while (m.phase === "hunt" && t++ < 400) m.step();
  assert.equal(host(m).outcome, "gebannt");
  assert.deepEqual(host(m).next, { round: 2, ghost: 2, cast: [1, 2, 3], watchers: [] });
  assert.equal(host(m).round, 1);
});

test("Rotation: Vorschau, „Nächste Runde“ nur vom Host nach der Auflösung, alte Kommandos verfallen", () => {
  const { m } = setup(3);
  const id = m.id;
  begin(m);
  abort(m);
  assert.deepEqual(host(m).next, { round: 2, ghost: 2, cast: [1, 2, 3], watchers: [] });
  // Vor Ablauf der Auflösung (ready = false) und von Nicht-Hosts passiert nichts.
  m.command(0, id, 1, { type: "next" });
  assert.equal(m.round, 1);
  settle(m);
  m.command(2, id, 1, { type: "next" });
  assert.equal(m.round, 1);
  assert.equal(m.phase, "result");
  assert.equal(host(m).ready, true);
  assert.deepEqual((m.view(2) as MansionHunterView).next, host(m).next, "alle sehen die gleiche Vorschau");
  m.command(0, id, 1, { type: "next" });
  assert.equal(m.id, id, "dieselbe Instanz");
  assert.equal(m.round, 2);
  assert.equal(m.phase, "brief");
  assert.equal(m.ghost, 2);
  assert.equal(host(m).setup.ghost, 2);
  assert.equal(host(m).members.find((x) => x.ghost)!.seat, 2);
  assert.equal(m.hunters.length, 2);
  assert.deepEqual(m.hunters.map((h) => h.seat), [1, 3]);
  assert.equal(host(m).outcome, undefined);
  assert.equal(host(m).reveal, undefined);
  // Das Kommando der alten Runde (round 1) wird ignoriert, die neue Runde akzeptiert es.
  m.command(2, id, 1, { type: "corner", corner: 3 });
  assert.equal((m.view(2) as MansionGhostView).corner, undefined);
  m.command(2, id, 2, { type: "corner", corner: 3 });
  assert.equal((m.view(2) as MansionGhostView).corner, 3);
  run(m, briefTicks);
  assert.equal(m.phase, "hunt");
  assert.equal(host(m).seconds, 150);
  abort(m);
  settle(m);
  assert.equal(host(m).next?.ghost, 3);
  m.command(0, id, 2, { type: "next" });
  assert.equal(m.round, 3);
  assert.equal(m.ghost, 3);
  run(m, briefTicks);
  abort(m);
  settle(m);
  // Alle drei waren Geist: Die Serie ist zu Ende.
  assert.equal(m.phase, "finished");
  assert.equal(host(m).next, undefined);
  assert.deepEqual(m.ghosts, [1, 2, 3]);
  assert.equal(host(m).rounds, 3);
  // Nach dem Ende ändert „Nächste Runde“ nichts mehr.
  m.command(0, id, 3, { type: "next" });
  assert.equal(m.phase, "finished");
});

test("Rotation: Punkte der Serie bleiben über die Runden, Geist bekommt Serienpunkte", () => {
  const { m } = setup(2);
  const id = m.id;
  begin(m);
  place(m, 2, 4.5, 1.5, Math.PI);
  m.command(2, id, 1, { type: "lamp", on: true });
  let t = 0;
  while (m.phase === "hunt" && t++ < 500) m.step();
  assert.equal(host(m).outcome, "gebannt");
  // 52 HP = 5 Punkte Treffer-Schaden gerundet nach 20 HP: 2, dazu 2 für den Bann.
  const first = host(m).board.find((b) => b.seat === 2)!.points;
  assert(first >= 4, "Jäger: Treffer-Schaden plus Bann: " + first);
  settle(m);
  m.command(0, id, 1, { type: "next" });
  assert.equal(m.ghost, 2);
  assert.equal(host(m).board.find((b) => b.seat === 2)!.points, first, "Punkte bleiben");
  assert.equal(host(m).board.find((b) => b.seat === 2)!.round, 0, "Rundengewinn wird zurückgesetzt");
  // Runde 2: Jäger 1 hat nichts getan, der Geist (Sitz 2) übersteht die Nacht: +2.
  run(m, briefTicks);
  m.hunters[0].lamp = false;
  run(m, 150 * tps);
  assert.equal(host(m).outcome, "ueberstanden");
  assert.equal(host(m).board.find((b) => b.seat === 2)!.points, first + 2);
  settle(m);
  assert.equal(m.phase, "finished");
});

test("Rotation: „Serie beenden“ nach der Auflösung, ohne Rotation endet die Serie nach einer Runde", () => {
  const { m } = setup(3);
  begin(m);
  abort(m);
  settle(m);
  m.command(0, m.id, 1, { type: "end" });
  assert.equal(m.phase, "finished");
  assert.equal(m.round, 1);
  const solo = setup(3, { rotation: false });
  begin(solo.m);
  assert.equal(host(solo.m).rounds, 1);
  abort(solo.m);
  assert.equal(host(solo.m).next, undefined);
  settle(solo.m);
  assert.equal(solo.m.phase, "finished");
});

test("Rotation: Offline-Spieler werden übersprungen, die Serie endet mit weniger als zwei Online", () => {
  const { m, offline } = setup(3);
  begin(m);
  abort(m);
  offline.add(2);
  settle(m);
  assert.equal(host(m).next?.ghost, 3, "Sitz 2 ist offline, also kommt Sitz 3 dran");
  assert.deepEqual(host(m).next?.cast, [1, 3]);
  m.command(0, m.id, 1, { type: "next" });
  assert.equal(m.ghost, 3);
  assert.equal(m.hunters.length, 1, "Eins-gegen-eins (Mut-Herzen)");
  run(m, briefTicks);
  abort(m);
  offline.add(1);
  settle(m);
  assert.equal(m.phase, "finished", "nur noch ein Spieler online");
});

test("Zuschauer-Rotation (8 Spieler): höchstens 6 spielen, alle werden genau einmal Geist, Wartende rücken zuerst ein", () => {
  const { m } = setup(8);
  assert.equal(host(m).members.length, 6);
  assert.deepEqual(host(m).watchers, [7, 8]);
  assert.equal(host(m).rounds, 8);
  begin(m);
  const ghosts: number[] = [m.ghost];
  for (let round = 1; round < 8; round++) {
    // Zuschauer sehen die öffentliche Spielansicht und kein Geistwissen.
    for (const s of host(m).watchers) {
      const v = m.view(s) as MansionPublic;
      assert.equal(v.role, "spectator");
      assert.equal(JSON.stringify(v).includes('"canScare"'), false);
    }
    assert.equal(m.hunters.length, 5);
    abort(m);
    settle(m);
    const next = host(m).next!;
    assert.equal(next.round, round + 1);
    assert(!ghosts.includes(next.ghost), "niemand zweimal Geist");
    assert(next.cast.length === 6 && next.cast.includes(next.ghost));
    assert.equal(next.watchers.length, 2);
    // Wer noch nicht Geist war, spielt mit, solange Platz ist (Heist-Rotation: Wartende zuerst, frühere Geister weichen).
    const pending = [1, 2, 3, 4, 5, 6, 7, 8].filter((x) => !ghosts.includes(x));
    assert.equal(pending.filter((x) => next.cast.includes(x)).length, Math.min(6, pending.length), "Runde " + (round + 1));
    m.command(0, m.id, round, { type: "next" });
    assert.equal(m.round, round + 1);
    assert.equal(m.hunters.length + 1, 6);
    ghosts.push(m.ghost);
    run(m, briefTicks);
  }
  abort(m);
  settle(m);
  assert.equal(m.phase, "finished");
  assert.deepEqual([...ghosts].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8], "jeder genau einmal");
});

test("Zuschauer rücken ein: Spät Beitretende schauen zu und werden in die Rotation aufgenommen", () => {
  const joined: { seat: number; name: string; character: number }[] = [...players(3)];
  const m = new Mansion(
    players(3),
    () => undefined,
    () => true,
    { ghost: 1, timer: false, rng: seeded(5), map: "bibliothek", rotation: true },
    [],
    () => joined,
  );
  begin(m);
  joined.push({ seat: 4, name: "Neu", character: 4 });
  m.sync();
  assert.deepEqual(host(m).watchers, [4]);
  assert.equal((m.view(4) as MansionPublic).role, "spectator");
  assert.equal(host(m).rounds, 4);
  abort(m);
  settle(m);
  // Der Nachzügler rückt auf den freien Platz ein (bis zu 6 spielen), der nächste Geist folgt der Sitzreihenfolge.
  const next = host(m).next!;
  assert.deepEqual(next, { round: 2, ghost: 2, cast: [1, 2, 3, 4], watchers: [] });
  m.command(0, m.id, 1, { type: "next" });
  assert.equal(m.ghost, 2);
  assert.equal(m.hunters.length, 3);
  assert.equal((m.view(4) as MansionHunterView).role, "hunter");
  for (const expected of [3, 4]) {
    run(m, briefTicks);
    abort(m);
    settle(m);
    m.command(0, m.id, m.round, { type: "next" });
    assert.equal(m.ghost, expected);
  }
  assert.equal((m.view(4) as MansionGhostView).role, "ghost");
});

// --- Skalierung 2–6 Spieler -------------------------------------------------------------------------------------
test("Skalierung: Geisterkraft, Packs und Geist-Tempo folgen Tabelle 1.8 für 2–6 Spieler auf beiden Karten", () => {
  for (const map of ["villa", "bibliothek"] as const)
    for (let n = 2; n <= 6; n++) {
      const spec = scale(n - 1);
      const { m } = setup(n, { map });
      begin(m, 0);
      assert.equal(host(m).maxHp, spec.hp, `${map} n=${n}`);
      assert.equal(host(m).hp, spec.hp);
      assert.equal(host(m).packs.length, spec.packs);
      // Geist-Tempo: Auslenkung 1 ergibt genau speed/tps je Takt (Startecke, freie Bahn nach Süden).
      const z0 = ghostView(m).self!.z;
      stick(m, 0, 1);
      m.step();
      const dz = ghostView(m).self!.z - z0;
      assert(Math.abs(dz - spec.speed / tps) < 1e-6, `${map} n=${n}: ${dz * tps} m/s`);
    }
  // Die Tabelle steigt monoton und wird bei h < 1 und h > 5 geklemmt.
  assert.deepEqual(scale(0), scale(1));
  assert.deepEqual(scale(7), scale(5));
});

test("Skalierung: Der Geist startet in jeder Runde mit der Kraft für die aktuelle Jägerzahl", () => {
  const { m } = setup(7);
  begin(m);
  assert.equal(host(m).maxHp, scale(5).hp);
  abort(m);
  settle(m);
  m.command(0, m.id, 1, { type: "next" });
  assert.equal(host(m).maxHp, scale(5).hp, "wieder 6 Teilnehmer, also 5 Jäger");
  assert.equal(ghostRules.sprint, 4.8);
});
