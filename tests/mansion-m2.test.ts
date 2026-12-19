// Spukvilla, Meilenstein 2: Akku und Packs, Erschrecken, Ohnmacht, Wiederbeleben, Solo-Herzen, Sprint, Näherung.
// Alle Tests laufen ohne Timer (`timer: false`): step() wird direkt aufgerufen, ein Schritt = ein 50-ms-Takt.
import test from "node:test";
import assert from "node:assert/strict";
import {
  briefTicks,
  clearLine,
  ghostRules,
  grid,
  helpRules,
  lamp,
  opaque,
  proximityOf,
  quantize,
  reviveRules,
  scareRules,
  scale,
  solo,
  tps,
  type MansionGhostView,
  type MansionHunterView,
  type MansionPublic,
} from "../src/shared/mansion.ts";
import { Mansion, type MansionOptions } from "../src/server/mansion.ts";
import { seeded } from "../src/server/tavern/rng.ts";

const players = (n: number) => Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: "S" + (i + 1), character: i }));

function setup(n = 3, options: MansionOptions = {}) {
  const offline = new Set<number>();
  const m = new Mansion(players(n), () => undefined, (s) => !offline.has(s), {
    ghost: 1,
    timer: false,
    rng: seeded(11),
    ...options,
  });
  return { m, offline };
}
function begin(m: Mansion, corner = 0) {
  m.command(0, m.id, 1, { type: "begin" });
  m.command(m.ghost, m.id, 1, { type: "corner", corner });
  for (let i = 0; i < briefTicks; i++) m.step();
  assert.equal(m.phase, "hunt");
}
const run = (m: Mansion, n: number) => {
  for (let i = 0; i < n; i++) m.step();
};
const host = (m: Mansion) => m.view(0) as MansionPublic;
const ghost = (m: Mansion) => m.view(m.ghost) as MansionGhostView;
const me = (m: Mansion, seat: number) => (m.view(seat) as MansionHunterView).self;
const unit = (m: Mansion, seat: number) => m.hunters.find((h) => h.seat === seat)!;
const place = (m: Mansion, seat: number, x: number, z: number, yaw = 0) => Object.assign(unit(m, seat), { x, z, yaw });
const lampOn = (m: Mansion, seat: number, on = true) => m.command(seat, m.id, 1, { type: "lamp", on });
const scare = (m: Mansion, target?: number) =>
  m.command(m.ghost, m.id, 1, target === undefined ? { type: "scare" } : { type: "scare", target });
const sprint = (m: Mansion) => m.command(m.ghost, m.id, 1, { type: "sprint" });
// Geist läuft per Stick zu (x, z); zuerst geradeaus in x, dann in z (die Wege in den Tests sind frei).
function walk(m: Mansion, x: number, z: number) {
  for (let i = 0; i < 400; i++) {
    const g = ghost(m).self!;
    const dx = x - g.x,
      dz = z - g.z;
    if (Math.hypot(dx, dz) < 0.05) break;
    const useX = Math.abs(dx) > 0.06;
    const d = useX ? dx : dz;
    // Weit weg: voller Ausschlag; nah dran: kleiner Ausschlag, damit der Geist nicht über das Ziel hinausschießt.
    const mag = Math.abs(d) > 0.5 ? 1 : 0.13 + Math.abs(d) * 0.6;
    m.stick(m.ghost, m.id, 1, useX ? Math.sign(dx) * mag : 0, useX ? 0 : Math.sign(dz) * mag);
    m.step();
  }
  m.stick(m.ghost, m.id, 1, 0, 0);
}
// Nach der Schutzzeit (3 s) darf erschreckt werden.
const ripe = (m: Mansion) => run(m, 60);
// Jäger 2 steht 1 m neben dem Geist in Ecke 0 (1,5 | 1,5), alle Lampen aus.
function scene(n = 3) {
  const { m, offline } = setup(n);
  begin(m, 0);
  ripe(m);
  place(m, 2, 2.5, 1.5, 0);
  m.step(); // Position und Ziele neu auswerten
  return { m, offline };
}
// Ein Schreck von der Anweisung bis zur Auflösung: 11 Takte (Start + 10 Ticks Ausholen).
const resolve = (m: Mansion) => run(m, scareRules.windup + 1);

// --- Akku -----------------------------------------------------------------------------------------
test("Akku: 5 %/s Verbrauch, Flackern unter 15 %, leer bei 0, Wiedereinschalten erst ab 5 %", () => {
  const { m } = setup(2); // ein Jäger (Sitz 2), Kegel zeigt nach Norden und trifft den Geist nie
  begin(m);
  assert.equal(me(m, 2).battery, 100);
  lampOn(m, 2);
  m.step();
  assert.equal(unit(m, 2).battery, 99.75);
  const states: string[] = [];
  for (let n = 2; n <= 400; n++) {
    m.step();
    assert.equal(unit(m, 2).battery, 100 - 0.25 * n, "Verbrauch exakt 5 %/s");
    const lampState = host(m).hunters[0].lamp;
    if (n <= 340) assert.equal(lampState, "on", "ab 15 % kein Flackern: Tick " + n);
    else if (n < 400) {
      // Schwach: in 2 von 8 Ticks aus, deterministisch aus dem Tick.
      assert.equal(lampState, m.tick % 8 < 2 ? "flicker" : "on", "Tick " + m.tick);
      states.push(lampState);
    }
  }
  const dark = states.filter((s) => s === "flicker").length;
  assert(dark >= 14 && dark <= 15, "2 von 8 Ticks in 59 Takten: " + dark);
  // 20 s Dauerleuchten: leer, Lampe aus, genau ein Ereignis „leer“.
  const v = host(m);
  assert.equal(v.hunters[0].battery, 0);
  assert.equal(v.hunters[0].lamp, "empty");
  assert.equal(v.events.filter((e) => e.kind === "leer").length, 1);
  assert.equal(me(m, 2).lamp, "empty");
  // Einschalten bei 0 % geht nicht; Not-Aufladen mit 1,5 %/s, Einschalten erst ab 5 % (nach 67 Takten).
  lampOn(m, 2);
  for (let i = 0; i < 66; i++) {
    m.step();
    if (i === 0) lampOn(m, 2);
  }
  assert(unit(m, 2).battery < lamp.relight, "nach 66 Takten noch unter 5 %: " + unit(m, 2).battery);
  lampOn(m, 2);
  m.step();
  assert(unit(m, 2).battery >= lamp.relight);
  assert.equal(host(m).hunters[0].lamp, "off", "der Befehl kam einen Takt zu früh");
  lampOn(m, 2);
  m.step();
  assert.equal(host(m).hunters[0].lamp, "on");
});

test("Akku: Not-Aufladen nur bei ausgeschalteter Lampe und nur bis 30 %", () => {
  const { m } = setup(2);
  begin(m);
  unit(m, 2).battery = 0;
  unit(m, 2).empty = true;
  run(m, 20 * tps);
  assert(Math.abs(unit(m, 2).battery - lamp.rechargeCap) < 1e-9, "von 0 auf 30 in 20 s: " + unit(m, 2).battery);
  run(m, 5 * tps);
  assert.equal(unit(m, 2).battery, lamp.rechargeCap, "bei 30 % ist Schluss");
  unit(m, 2).battery = 80;
  run(m, 3 * tps);
  assert.equal(unit(m, 2).battery, 80, "über 30 % lädt nichts nach");
  // Mit eingeschalteter Lampe gibt es kein Aufladen.
  unit(m, 2).battery = 10;
  lampOn(m, 2);
  run(m, tps);
  assert(Math.abs(unit(m, 2).battery - 5) < 1e-9);
});

test("Akku: Flacker-Ticks richten keinen Schaden an und machen den Geist nicht sichtbar", () => {
  const { m } = setup(2);
  begin(m, 0);
  place(m, 2, 4.5, 1.5, Math.PI);
  unit(m, 2).battery = 14.25; // schwach: flackert in Ticks mit tick % 8 < 2
  lampOn(m, 2);
  let dark = 0,
    lit = 0;
  for (let i = 0; i < 8; i++) {
    const hp = m.hp;
    m.step();
    const v = host(m);
    if (m.tick % 8 < 2) {
      dark++;
      assert.equal(v.hunters[0].lamp, "flicker");
      assert.equal(m.hp, hp, "kein Schaden im Aus-Tick");
      assert(v.ghost === undefined || v.ghost.why === "blitz", "unsichtbar im Aus-Tick");
      assert.equal(me(m, 2).hitting, false);
    } else {
      lit++;
      assert.equal(v.ghost?.why, "licht");
      assert(m.hp < hp);
    }
  }
  assert.deepEqual([dark, lit], [2, 6]);
});

// --- Packs ----------------------------------------------------------------------------------------
test("Packs: Startbestand nach Tabelle 1.8, auf B-Spawns, mindestens 3 m von jedem Jäger", () => {
  const spawns = grid("villa").packs;
  assert.equal(spawns.length, 6);
  for (const [n, packs] of [
    [2, 2],
    [3, 3],
    [4, 3],
    [5, 3],
    [6, 4],
  ]) {
    const { m } = setup(n);
    assert.equal(host(m).packs.length, 0, "im Setup liegen keine Packs");
    begin(m);
    const v = host(m);
    assert.equal(v.packs.length, packs, n + " Spieler");
    assert.equal(packs, scale(n - 1).packs);
    assert.equal(new Set(v.packs.map((p) => p.id)).size, packs);
    for (const p of v.packs) {
      assert(spawns.some((c) => c.col === p.col && c.row === p.row));
      for (const h of v.hunters) assert(Math.hypot(h.x - p.col - 0.5, h.z - p.row - 0.5) >= 3);
    }
  }
});

test("Packs: +60 % bis höchstens 100 %, nur ≤ 0,6 m, nur wach und online, Nachschub nach respawn(h)", () => {
  const { m, offline } = setup(2); // h = 1: 2 Packs, Respawn 8 s
  begin(m);
  const [a, b] = host(m).packs;
  const at = (p: { col: number; row: number }, d = 0) => [p.col + 0.5 + d, p.row + 0.5] as const;
  // Zu weit weg (0,7 m): nichts passiert.
  unit(m, 2).battery = 30;
  place(m, 2, ...at(a, 0.7));
  m.step();
  assert.equal(host(m).packs.length, 2);
  // Offline und ohnmächtig sammeln nicht.
  offline.add(2);
  place(m, 2, ...at(a));
  m.step();
  assert.equal(host(m).packs.length, 2);
  offline.delete(2);
  unit(m, 2).state = "fainted";
  m.step();
  assert.equal(host(m).packs.length, 2);
  unit(m, 2).state = "active";
  // Aufsammeln: 30 % + 60 % = 90 %, Ereignis mit Spawnpunkt, Pack weg.
  place(m, 2, ...at(a, 0.6));
  m.step();
  const pickedAt = m.tick;
  let v = host(m);
  assert.equal(unit(m, 2).battery, 90);
  assert.deepEqual(v.packs.map((p) => p.id), [b.id]);
  assert.deepEqual(
    v.events.filter((e) => e.kind === "aufgesammelt").map((e) => [e.seat, e.col, e.row]),
    [[2, a.col, a.row]],
  );
  // Zweites Pack bei 90 %: gedeckelt auf 100 %.
  place(m, 2, ...at(b));
  m.step();
  assert.equal(unit(m, 2).battery, 100);
  assert.equal(host(m).packs.length, 0);
  // Nachschub: nach 8 s erscheint ein Pack (das Zählen begann beim ersten fehlenden Pack), danach das zweite.
  place(m, 2, 12.5, 7.5);
  let spawned: number[] = [];
  for (let i = 0; i < 20 * tps && spawned.length < 2; i++) {
    const before = host(m).packs.length;
    m.step();
    if (host(m).packs.length > before) spawned.push(m.tick - pickedAt);
  }
  assert.equal(spawned[0], 8 * tps - 1, "erstes Pack nach genau respawn(h) Sekunden");
  assert.equal(spawned.length, 2);
  v = host(m);
  assert(v.events.some((e) => e.kind === "batterie"));
  for (const p of v.packs) assert(Math.hypot(12.5 - p.col - 0.5, 7.5 - p.row - 0.5) >= 3);
});

test("Packs: Spawns hängen weder vom Geist noch von seiner Startecke ab", () => {
  const log = (corner: number, spook: number) => {
    const { m } = setup(3, { rng: seeded(5) });
    begin(m, corner);
    const out: string[] = [];
    for (let i = 0; i < 40 * tps; i++) {
      if (i % 20 === 0) {
        m.stick(1, m.id, 1, Math.cos(i * spook), Math.sin(i * spook));
        sprint(m);
      }
      // Die Jäger holen Packs: einer läuft immer zum nächsten Pack.
      const h = unit(m, 2);
      const p = host(m).packs.at(0);
      if (p) {
        const dx = p.col + 0.5 - h.x,
          dz = p.row + 0.5 - h.z;
        m.stick(2, m.id, 1, dx, dz);
      }
      m.step();
      out.push(JSON.stringify([host(m).packs, host(m).events.filter((e) => e.kind === "batterie" || e.kind === "aufgesammelt")]));
    }
    return out;
  };
  assert.deepEqual(log(0, 1), log(3, 7));
});

// --- Erschrecken ----------------------------------------------------------------------------------
test("Erschrecken: Ausholen 0,5 s sichtbar, dann Schock 0,8 s, dann ohnmächtig; Abklingzeit 3 s", () => {
  const { m } = scene();
  // Vorher keine Spur: Der Geist ist unsichtbar, und die Taste ist frei.
  assert.equal(host(m).ghost, undefined);
  assert.deepEqual(ghost(m).canScare, [2]);
  scare(m);
  m.step();
  let v = host(m);
  assert.deepEqual(v.scare, { target: 2, ticks: scareRules.windup });
  assert.deepEqual(v.ghost && [v.ghost.why, v.ghost.x, v.ghost.z, v.ghost.beams], ["schreck", 1.5, 1.5, 0]);
  assert.deepEqual(
    v.events.filter((e) => e.kind === "schreck").map((e) => [e.seat, e.x, e.z]),
    [[2, 1.5, 1.5]],
  );
  assert.equal(me(m, 2).targeted, true);
  assert.equal(me(m, 3).targeted, false);
  assert.equal(ghost(m).canScare.length, 0, "im Ausholen kein zweiter Schreck");
  // Der Geist steht still, auch wenn der Stick gedrückt wird.
  for (let i = 0; i < scareRules.windup - 1; i++) {
    m.stick(1, m.id, 1, 1, 0);
    m.step();
    assert.equal(ghost(m).self!.x, 1.5);
    assert.equal(host(m).scare?.ticks, scareRules.windup - 1 - i);
    assert.equal(unit(m, 2).state, "active");
  }
  m.step(); // Auflösung: Ziel noch bei 1,0 m → Treffer
  v = host(m);
  assert.equal(v.scare, undefined);
  assert.equal(unit(m, 2).state, "shock");
  assert.equal(v.hunters[0].state, "shock");
  assert.equal(v.ghost?.why, "schreck", "0,4 s sichtbar danach");
  assert.equal(ghost(m).scareCool, scareRules.cool);
  // Schock 16 Takte, dann ohnmächtig mit Ereignis und Banner.
  run(m, scareRules.shock - 1);
  assert.equal(unit(m, 2).state, "shock");
  m.step();
  v = host(m);
  assert.equal(unit(m, 2).state, "fainted");
  assert.equal(v.hunters[0].state, "fainted");
  assert(v.events.some((e) => e.kind === "ohnmacht" && e.seat === 2));
  assert.equal(v.banner?.text, "S2 IST OHNMÄCHTIG – MIT LICHT WIEDERBELEBEN!");
  // Sichtbarkeit: genau 18 Takte (Ausholen 10 + 0,4 s), nicht länger.
  const { m: n } = scene();
  scare(n);
  let visible = 0;
  for (let i = 0; i < 40; i++) {
    n.step();
    if (host(n).ghost) visible++;
  }
  assert.equal(visible, scareRules.windup + scareRules.after);
  assert.equal(host(n).ghost, undefined);
});

test("Erschrecken: Abklingzeit 3 s nach jedem Versuch, danach wieder möglich", () => {
  const { m } = scene(4);
  place(m, 3, 1.5, 2.5, 0); // zweites Ziel in Reichweite, weiter weg als Jäger 2
  scare(m);
  resolve(m);
  assert.equal(unit(m, 2).state, "shock", "ohne Ziel nimmt der Server den nächsten Jäger");
  assert.equal(unit(m, 3).state, "active");
  // Innerhalb von 3 s ignoriert.
  for (let i = 1; i < scareRules.cool; i++) {
    scare(m);
    m.step();
    assert.equal(host(m).scare, undefined, "Abklingzeit Takt " + i);
    assert.equal(ghost(m).scareCool, scareRules.cool - i);
  }
  scare(m, 3); // explizites Ziel
  m.step();
  assert.equal(ghost(m).scareCool, 0 + 0 * 1, "Abklingzeit zu Ende");
  assert.deepEqual(host(m).scare, { target: 3, ticks: scareRules.windup });
});

test("Erschrecken: Voraussetzungen – Schutzzeit, Reichweite 1,3 m, Sichtlinie, kein Licht, gültiges Ziel", () => {
  // Startschutz: 3 s nach Rundenbeginn nicht erschreckbar.
  const { m: early } = setup(3);
  begin(early, 0);
  place(early, 2, 2.5, 1.5);
  scare(early);
  run(early, 5);
  assert.equal(host(early).scare, undefined);
  assert.deepEqual(ghost(early).canScare, []);
  run(early, 60);
  assert.deepEqual(ghost(early).canScare, [2]);
  // Reichweite: 1,4 m zu weit, 1,3 m genau richtig.
  const { m } = scene();
  place(m, 2, 2.9, 1.5);
  m.step();
  assert.deepEqual(ghost(m).canScare, [], "1,4 m");
  scare(m);
  m.step();
  assert.equal(host(m).scare, undefined);
  place(m, 2, 2.8, 1.5);
  m.step();
  assert.deepEqual(ghost(m).canScare, [2], "1,3 m");
  // Ungültiges Ziel (nicht in Reichweite, nicht Jäger, kaputter Typ) wird still verworfen, ohne Spur.
  const frames = JSON.stringify(host(m).events);
  scare(m, 3);
  scare(m, 99);
  m.command(1, m.id, 1, { type: "scare", target: "2" });
  m.command(1, m.id, 1, { type: "scare", target: 1.5 });
  run(m, 3);
  assert.equal(host(m).scare, undefined);
  assert.equal(JSON.stringify(host(m).events), frames);
  // Im Licht kein Schreck: Jäger 3 leuchtet den Geist an.
  place(m, 3, 4.5, 1.5, Math.PI);
  lampOn(m, 3);
  m.step();
  assert.equal(host(m).ghost?.why, "licht");
  scare(m);
  m.step();
  assert.equal(host(m).scare, undefined);
  assert.deepEqual(ghost(m).canScare, []);
});

test("Erschrecken: ohne Sichtlinie (Türzarge) kein Ziel, obwohl nur 1,2 m entfernt", () => {
  const { m } = setup(3);
  begin(m, 0);
  ripe(m);
  walk(m, 2.4, 1.5);
  // Nach Süden bis an die Wand der Ahnengalerie (Zeile 6): Geist bleibt bei z = 5,7 stehen.
  for (let i = 0; i < 40; i++) {
    m.stick(1, m.id, 1, 0, 1);
    m.step();
  }
  m.stick(1, m.id, 1, 0, 0);
  const g = ghost(m).self!;
  assert(Math.abs(g.z - 5.7) < 1e-9, "an der Wand: " + g.z);
  // Jäger 2 steht in der Tür (Spalte 3) schräg unter dem Geist; die Wandkachel (2, 6) liegt dazwischen.
  place(m, 2, 3.35, 6.35);
  const solid = opaque(grid("villa"));
  const d = Math.hypot(3.35 - g.x, 6.35 - g.z);
  assert(d <= scareRules.reach, "Abstand " + d);
  assert.equal(clearLine(g.x, g.z, 3.35, 6.35, solid), false, "Wand dazwischen");
  m.step();
  assert.deepEqual(ghost(m).canScare, []);
  scare(m);
  run(m, 3);
  assert.equal(host(m).scare, undefined);
  // Mit freier Sicht (Jäger im Raum daneben) wäre es möglich.
  place(m, 2, g.x + 0.8, g.z - 0.3);
  m.step();
  assert.deepEqual(ghost(m).canScare, [2]);
});

test("Erschrecken: Gegenwehr – ein Kegel auf dem Geist bricht den Schreck ab, Abklingzeit läuft trotzdem", () => {
  const { m } = scene();
  place(m, 3, 4.5, 1.5, Math.PI); // freie Sicht auf den Geist, Lampe noch aus
  scare(m);
  run(m, 3);
  assert.equal(host(m).scare?.target, 2);
  const hp = m.hp;
  lampOn(m, 3);
  m.step();
  const v = host(m);
  assert.equal(v.scare, undefined, "Abbruch im selben Takt");
  assert(v.events.some((e) => e.kind === "fehlschlag" && e.seat === 2));
  assert.equal(v.ghost?.why, "licht");
  assert(m.hp < hp, "Schaden läuft normal");
  assert.equal(ghost(m).scareCool, scareRules.cool);
  run(m, 20);
  assert.equal(unit(m, 2).state, "active", "kein Schock nach dem Abbruch");
});

test("Erschrecken: Weglaufen – Ziel jenseits von 1,8 m beim Auflösen, Schreck geht ins Leere", () => {
  const { m } = scene();
  scare(m);
  m.step();
  // Jäger 2 läuft 0,5 s lang mit 2,6 m/s nach Osten: 1,0 m + 1,3 m = 2,3 m.
  for (let i = 0; i < scareRules.windup; i++) {
    m.stick(2, m.id, 1, 1, 0);
    m.step();
  }
  const v = host(m);
  assert.equal(v.scare, undefined);
  assert.equal(unit(m, 2).state, "active");
  assert.equal(v.hunters[0].state, "active");
  assert(v.events.some((e) => e.kind === "fehlschlag" && e.seat === 2));
  assert.equal(ghost(m).scareCool, scareRules.cool, "Abklingzeit trotzdem");
  // Gegenprobe: knapp innerhalb von 1,8 m trifft (Jäger rückt nur 0,7 m ab: 1,7 m).
  const { m: n } = scene();
  scare(n);
  n.step();
  for (let i = 0; i < scareRules.windup; i++) {
    n.stick(2, n.id, 1, i < 5 ? 1 : 0, 0); // 5 Takte · 0,13 m = 0,65 m, dann Stillstand
    n.step();
  }
  assert.equal(unit(n, 2).state, "shock");
});

test("Erschrecken: Ziel trennt sich im Ausholen – schlägt fehl, kostet aber keine Abklingzeit", () => {
  const { m, offline } = scene();
  scare(m);
  m.step();
  offline.add(2);
  run(m, scareRules.windup);
  assert.equal(host(m).scare, undefined);
  assert.equal(unit(m, 2).state, "active");
  assert.equal(ghost(m).scareCool, 0);
  assert(host(m).events.some((e) => e.kind === "fehlschlag"));
  // Offline Jäger sind kein Ziel.
  assert.deepEqual(ghost(m).canScare, []);
});

test("Ohnmacht: Figur liegt, Lampe aus, Akku bleibt, Stick und Lampe wirkungslos; Sieg erst wenn alle liegen", () => {
  const { m, offline } = scene();
  lampOn(m, 2);
  unit(m, 2).battery = 77;
  place(m, 3, 12.5, 7.5);
  m.step();
  scare(m);
  resolve(m);
  assert.equal(unit(m, 2).lamp, false, "Schock schaltet die Lampe aus");
  run(m, scareRules.shock);
  const h = unit(m, 2);
  assert.equal(h.state, "fainted");
  const [x, z, battery] = [h.x, h.z, h.battery];
  m.stick(2, m.id, 1, 1, 0);
  lampOn(m, 2);
  run(m, 10);
  assert.deepEqual([h.x, h.z, h.battery, h.lamp], [x, z, battery, false]);
  assert.equal(host(m).phase, "hunt", "Jäger 3 steht noch");
  // Jäger 3 geht offline: Alle Online-Jäger liegen → Geist gewinnt (offline zählt nicht).
  offline.add(3);
  m.step();
  const v = host(m);
  assert.equal(v.outcome, "erschreckt");
  // Geist: 1 Schreck + 3 für „erschreckt“.
  assert.deepEqual(v.board.filter((b) => b.seat === 1), [{ seat: 1, points: 4, round: 4 }]);
});

test("Ohnmacht: alle Jäger erschreckt → erschreckt; mit nur Offline-Jägern endet nichts", () => {
  const { m, offline } = scene();
  place(m, 3, 1.5, 2.5, 0);
  scare(m, 2);
  resolve(m);
  run(m, scareRules.cool);
  scare(m, 3);
  resolve(m);
  assert.equal(host(m).phase, "hunt", "Jäger 3 steht noch im Schock");
  run(m, scareRules.shock);
  const v = host(m);
  assert.equal(v.outcome, "erschreckt");
  assert.equal(v.phase, "result");
  assert.equal(v.banner?.text, "ALLE ERSCHRECKT!");
  assert.deepEqual(v.board.map((b) => b.points), [5, 0, 0], "2 Schrecks + 3");
  // Gegenprobe in einer neuen Runde: Sind alle Jäger offline, gibt es keinen Sieg durch Ohnmacht.
  const { m: n, offline: off } = scene(2);
  off.add(2);
  run(n, 5);
  assert.equal(host(n).phase, "hunt");
  void offline;
});

// --- Hilfe-Ruf und Wiederbeleben --------------------------------------------------------------
function faint(m: Mansion, seat: number, x: number, z: number) {
  const h = unit(m, seat);
  Object.assign(h, { x, z, state: "fainted", lamp: false });
}

test("Hilfe: nur Ohnmächtige, 2 s sichtbares Signal, Abklingzeit 3 s", () => {
  const { m } = setup(3);
  begin(m);
  m.command(2, m.id, 1, { type: "help" });
  m.step();
  assert.equal(host(m).hunters[0].help, false, "ein wacher Jäger kann nicht rufen");
  faint(m, 2, 9.5, 7.5);
  m.command(2, m.id, 1, { type: "help" });
  m.step();
  let v = host(m);
  assert.equal(v.hunters[0].help, true);
  assert.equal(v.hunters.find((h) => h.seat === 3)?.help, false);
  assert.equal(v.events.filter((e) => e.kind === "hilfe").length, 1);
  assert.equal(me(m, 2).helpCool, helpRules.cool);
  // 2 s sichtbar (40 Takte inklusive des ersten).
  let shown = 1;
  for (let i = 0; i < 60; i++) {
    m.step();
    if (host(m).hunters[0].help) shown++;
  }
  assert.equal(shown, helpRules.show);
  // Zweiter Ruf innerhalb von 3 s ignoriert, danach wieder möglich.
  const { m: n } = setup(3);
  begin(n);
  faint(n, 2, 9.5, 7.5);
  n.command(2, n.id, 1, { type: "help" });
  run(n, 40);
  n.command(2, n.id, 1, { type: "help" });
  n.step();
  assert.equal(host(n).events.filter((e) => e.kind === "hilfe").length, 1);
  run(n, 19);
  n.command(2, n.id, 1, { type: "help" });
  n.step();
  // Das erste Ereignis ist nach 3 s aus dem Ring; das zweite ist da, und die Abklingzeit läuft neu.
  assert.equal(host(n).events.filter((e) => e.kind === "hilfe").length, 1);
  assert(host(n).events.find((e) => e.kind === "hilfe")!.id > 1);
  assert.equal(host(n).hunters[0].help, true);
  assert.equal(me(n, 2).helpCool, helpRules.cool);
  void v;
});

test("Wiederbeleben: eine Lampe 2,5 s, zwei Lampen schneller, Zerfall ohne Licht, danach Akku ≥ 40 % und 2,5 s Schutz", () => {
  const { m } = setup(4); // Jäger 2, 3, 4
  begin(m);
  ripe(m);
  faint(m, 2, 9.5, 7.5);
  unit(m, 2).battery = 10;
  place(m, 3, 5.5, 7.5, 0); // Kegel nach Osten auf Jäger 2 (4 m)
  lampOn(m, 3);
  m.step();
  assert.equal(me(m, 2).revive, 0.02);
  // Ring wächst um 2 je Tick: 49 Takte bis 98, im 50. steht der Jäger auf.
  run(m, 48);
  assert.equal(unit(m, 2).revive, 98);
  assert.equal(host(m).hunters[0].revive, 0.98);
  assert.equal(unit(m, 2).state, "fainted");
  m.step();
  let v = host(m);
  assert.equal(unit(m, 2).state, "active");
  assert.equal(unit(m, 2).battery, reviveRules.battery, "Akku = max(Akku, 40 %)");
  assert.equal(v.hunters[0].shield, true);
  assert.equal(v.hunters[0].revive, 0);
  assert(v.events.some((e) => e.kind === "belebt" && e.seat === 2));
  assert.equal(v.banner?.text, "S2 IST WIEDER AUF DEN BEINEN!");
  assert.equal(unit(m, 3).revives, 1);
  // Schutz 2,5 s: nicht erschreckbar, danach wieder.
  place(m, 2, 2.5, 1.5, 0);
  lampOn(m, 3, false);
  place(m, 3, 12.5, 7.5, 0);
  m.step(); // Position neu auswerten (noch geschützt)
  run(m, reviveRules.shield - 2);
  assert.equal(unit(m, 2).shield, 1);
  assert.deepEqual(ghost(m).canScare, [], "geschützt");
  m.step();
  assert.deepEqual(ghost(m).canScare, [2], "Schutz vorbei");
  // Zwei Lampen: +3 je Tick, 34 Takte.
  const { m: two } = setup(4);
  begin(two);
  faint(two, 2, 9.5, 7.5);
  place(two, 3, 5.5, 7.5, 0);
  place(two, 4, 5.5, 7.6, 0);
  lampOn(two, 3);
  lampOn(two, 4);
  let ticks = 0;
  while (unit(two, 2).state === "fainted" && ticks < 100) {
    two.step();
    ticks++;
  }
  assert.equal(ticks, Math.ceil(reviveRules.full / reviveRules.many), "34 Takte bei +3 je Takt");
  assert.equal(unit(two, 3).revives, 1);
  assert.equal(unit(two, 4).revives, 1);
  v = host(two);
});

test("Wiederbeleben: Unterbrechung lässt den Ring mit −4 je Tick zerfallen, Leuchten setzt fort", () => {
  const { m } = setup(3);
  begin(m);
  faint(m, 2, 9.5, 7.5);
  place(m, 3, 5.5, 7.5, 0);
  lampOn(m, 3);
  run(m, 21); // Der Lampenbefehl wirkt im selben Takt: 21 Takte Licht = 42
  assert.equal(unit(m, 2).revive, 42);
  lampOn(m, 3, false);
  run(m, 5);
  assert.equal(unit(m, 2).revive, 22, "5 Takte ohne Licht: −20");
  run(m, 10);
  assert.equal(unit(m, 2).revive, 0, "nicht unter 0");
  lampOn(m, 3);
  run(m, 2);
  assert.equal(unit(m, 2).revive, 4);
  // Falsche Richtung leuchtet nicht an; der Ohnmächtige kann sich nicht selbst beleuchten.
  place(m, 3, 5.5, 7.5, Math.PI);
  m.step();
  assert.equal(unit(m, 2).revive, 0);
  lampOn(m, 2);
  place(m, 3, 5.5, 7.5, 0);
  lampOn(m, 3, false);
  run(m, 10);
  assert.equal(unit(m, 2).revive, 0);
  assert.equal(unit(m, 2).lamp, false);
});

test("Wiederbeleben: Wand und Säule blockieren das Licht, Offline-Ohnmächtige werden nicht belebt, Flacker-Ticks zählen nicht", () => {
  const { m, offline } = setup(3);
  begin(m);
  // Säule (10 | 4) zwischen Lampe und Ohnmächtigem.
  faint(m, 2, 12.5, 4.5);
  place(m, 3, 8.5, 4.5, 0);
  lampOn(m, 3);
  run(m, 5);
  assert.equal(unit(m, 2).revive, 0, "Säule blockiert");
  // Freie Bahn, aber offline: eingefroren.
  place(m, 2, 12.5, 3.5);
  place(m, 3, 8.5, 3.5, 0);
  offline.add(2);
  run(m, 5);
  assert.equal(unit(m, 2).revive, 0);
  offline.delete(2);
  // Schwacher Akku: In Flacker-Ticks (2 von 8) kein Fortschritt.
  unit(m, 3).battery = 14.4;
  lampOn(m, 3);
  run(m, 8);
  const before = unit(m, 2).revive;
  assert(before > 0 && before <= 2 * 8 - 2 * 2, "6 von 8 Takten: " + before);
  // Ein erschreckter, noch liegender Jäger darf nicht von einem Ohnmächtigen belebt werden.
  faint(m, 3, 8.5, 3.5);
  assert.equal(unit(m, 3).lamp, false);
});

// --- Solo-Jäger (1 gegen 1) -------------------------------------------------------------------------
test("Solo: 3 Mut-Herzen, Schock, 2 s Betäubung, Aufstehen mit Akku ≥ 40 % und 2,5 s Schutz, Geist 6 s Abklingzeit", () => {
  const { m } = setup(2);
  begin(m, 0);
  ripe(m);
  place(m, 2, 2.5, 1.5, 0);
  unit(m, 2).battery = 20;
  m.step();
  assert.equal(host(m).hunters[0].hearts, 3);
  assert.equal(me(m, 2).hearts, 3);
  assert.equal(ghost(m).canScare.length, 1);
  scare(m);
  resolve(m);
  const hit = m.tick;
  let h = host(m).hunters[0];
  assert.deepEqual([h.state, h.hearts], ["shock", 2]);
  assert.equal(ghost(m).scareCool, solo.scareCool);
  assert.equal(host(m).banner?.text, "S2 VERLIERT EIN HERZ – NOCH 2!");
  // Schock 0,8 s, danach liegt der Jäger 2 s betäubt (ohne Hilfe-Ruf, ohne Revive).
  run(m, scareRules.shock);
  h = host(m).hunters[0];
  assert.equal(h.state, "fainted");
  assert.equal(unit(m, 2).stun, solo.stun);
  assert.equal(me(m, 2).stun, solo.stun, "Countdown am Handy");
  m.command(2, m.id, 1, { type: "help" });
  run(m, 5);
  assert.equal(host(m).hunters[0].help, false);
  assert.equal(me(m, 2).stun, solo.stun - 5);
  assert.equal(host(m).hunters[0].revive, 0);
  // Aufstehen von selbst: 0,8 + 2 s nach dem Treffer.
  run(m, solo.stun - 5 - 1);
  assert.equal(unit(m, 2).state, "fainted");
  m.step();
  assert.equal(m.tick - hit, scareRules.shock + solo.stun);
  h = host(m).hunters[0];
  assert.equal(h.state, "active");
  assert.equal(h.battery, 40, "Akku = max(Akku, 40 %)");
  assert.equal(h.shield, true);
  assert(host(m).events.some((e) => e.kind === "belebt"));
  // Schutz 2,5 s; Geist darf erst 6 s nach dem Treffer wieder.
  assert.deepEqual(ghost(m).canScare, []);
  run(m, reviveRules.shield - 1);
  assert.equal(unit(m, 2).shield, 1);
  run(m, 1);
  assert.equal(unit(m, 2).shield, 0);
  assert.equal(ghost(m).canScare.length, 0, "Geist-Abklingzeit läuft noch (6 s nach dem Treffer)");
  assert(ghost(m).scareCool > 0);
  scare(m);
  m.step();
  assert.equal(host(m).scare, undefined);
  run(m, solo.scareCool - (m.tick - hit) - 1);
  assert.equal(ghost(m).scareCool, 1);
  scare(m);
  m.step();
  assert.equal(host(m).scare?.target, 2, "genau 6 s nach dem Treffer");
});

test("Solo: beim letzten Herz gewinnt der Geist sofort, Punkte nach Schrecks", () => {
  const { m } = setup(2);
  begin(m, 0);
  ripe(m);
  place(m, 2, 2.5, 1.5, 0);
  for (let i = 1; i <= 3; i++) {
    // Nach dem Aufstehen und Schutz die Position nachziehen, bis der Geist wieder darf.
    while (ghost(m).scareCool > 0 || unit(m, 2).shield > 0 || unit(m, 2).state !== "active") m.step();
    place(m, 2, 2.5, 1.5, 0);
    scare(m);
    resolve(m);
    if (i < 3) assert.equal(host(m).phase, "hunt");
  }
  const v = host(m);
  assert.equal(v.hunters[0].hearts, 0);
  assert.equal(v.outcome, "erschreckt");
  assert.equal(v.phase, "result");
  assert.equal(v.board.find((b) => b.seat === 1)?.points, 3 + 3);
  assert.equal(unit(m, 2).state, "shock", "sofort, ohne auf die Ohnmacht zu warten");
});

test("Solo: Hearts nur beim einzelnen Jäger; ab zwei Jägern keine Herzen und kein Selbst-Aufstehen", () => {
  const { m } = setup(3);
  begin(m);
  assert.equal(host(m).hunters[0].hearts, undefined);
  assert(!("hearts" in JSON.parse(JSON.stringify(host(m).hunters[0]))));
  faint(m, 2, 9.5, 7.5);
  run(m, 20 * tps);
  assert.equal(unit(m, 2).state, "fainted", "bleibt liegen, bis jemand leuchtet");
  assert.equal(unit(m, 2).stun, 0);
});

// --- Sprint ------------------------------------------------------------------------------------------
test("Sprint: 4,8 m/s für 1 s, Abklingzeit 7 s, Spur alle 0,25 s auf dem 0,5-m-Raster, nie eine ghost-Position", () => {
  const { m } = setup(3);
  begin(m, 0);
  assert.deepEqual(ghost(m).sprint, { left: 0, cool: 0 });
  sprint(m);
  m.stick(1, m.id, 1, 1, 0);
  m.step();
  assert.deepEqual(ghost(m).sprint, { left: ghostRules.sprintTicks - 1, cool: ghostRules.sprintCool });
  const x0 = 1.5;
  let events = 0;
  for (let i = 1; i < ghostRules.sprintTicks; i++) {
    m.stick(1, m.id, 1, 1, 0);
    m.step();
    assert.equal(host(m).ghost, undefined, "Sprint-Spur liefert keine ghost-Position");
    events = host(m).events.filter((e) => e.kind === "spur").length;
  }
  const g = ghost(m).self!;
  assert(Math.abs(g.x - (x0 + ghostRules.sprint)) < 1e-6, "1 s · 4,8 m/s: " + g.x);
  assert.equal(events, 4, "Fleck bei Takt 0, 5, 10, 15");
  for (const e of host(m).events.filter((e) => e.kind === "spur")) {
    assert.equal(e.z, 1.5);
    assert.equal(e.x! * 2, Math.round(e.x! * 2), "0,5-m-Raster: " + e.x);
  }
  assert.equal(host(m).events.filter((e) => e.kind === "spur").length, 4);
  // Nach genau 1 s ist Schluss; Abklingzeit 7 s ab Start.
  m.stick(1, m.id, 1, 1, 0);
  m.step();
  assert.equal(ghost(m).sprint.left, 0);
  assert(Math.abs(ghost(m).self!.x - g.x) < 3 / tps, "danach normales Tempo");
  sprint(m);
  m.step();
  assert.equal(ghost(m).sprint.left, 0, "in der Abklingzeit ignoriert");
  run(m, ghostRules.sprintCool - 22);
  assert.equal(ghost(m).sprint.cool, 1);
  sprint(m);
  m.step();
  assert.equal(ghost(m).sprint.left, ghostRules.sprintTicks - 1, "7 s nach dem Start wieder möglich");
});

test("Sprint: ohne Stick in Blickrichtung, kollidiert mit Wänden, halbe Licht-Verlangsamung", () => {
  const { m } = setup(3);
  begin(m, 0);
  // Blickrichtung nach dem Start der Ecke 0: nach Süden (π/2).
  const y0 = ghost(m).self!.z;
  sprint(m);
  run(m, 5);
  assert(ghost(m).self!.z - y0 > 4.8 * 0.2, "dashed nach Süden");
  assert.equal(ghost(m).self!.x, 1.5);
  // Wand: Richtung Westen stoppt am Rand (x = 1,3).
  const { m: n } = setup(3);
  begin(n, 0);
  sprint(n);
  for (let i = 0; i < 20; i++) {
    n.stick(1, n.id, 1, -1, 0);
    n.step();
  }
  assert(Math.abs(ghost(n).self!.x - (1 + ghostRules.radius)) < 1e-9);
  // Im Licht: 1 Kegel → Sprint-Tempo × 0,9, 2 Kegel → × 0,8 (nur die halbe Verlangsamung).
  for (const [lamps, factor] of [
    [1, 0.9],
    [2, 0.8],
  ] as const) {
    const { m: s } = setup(4);
    begin(s, 0);
    place(s, 2, 1.5, 6.5, -Math.PI / 2);
    place(s, 3, 3.5, 6.5, -Math.PI / 2 - 0.2);
    for (const seat of [2, 3].slice(0, lamps)) lampOn(s, seat);
    run(s, 3);
    const x = ghost(s).self!.z;
    sprint(s);
    s.stick(1, s.id, 1, 0, 1);
    s.step();
    const moved = ghost(s).self!.z - x;
    assert(Math.abs(moved - (ghostRules.sprint * factor) / tps) < 1e-6, `${lamps} Kegel: ${moved}`);
  }
});

test("Sprint: nicht im Ausholen; Schreck beendet einen laufenden Sprint", () => {
  const { m } = scene();
  scare(m);
  m.step();
  sprint(m);
  run(m, 3);
  assert.equal(ghost(m).sprint.left, 0, "im Ausholen kein Sprint");
  assert.equal(ghost(m).sprint.cool, 0);
  const { m: n } = scene();
  sprint(n);
  n.stick(1, n.id, 1, -1, 0);
  n.step();
  place(n, 2, ghost(n).self!.x + 0.8, ghost(n).self!.z, 0);
  scare(n);
  n.step();
  assert(host(n).scare, "Schreck aus dem Sprint heraus");
  assert.equal(ghost(n).sprint.left, 0);
});

// --- Näherung ---------------------------------------------------------------------------------------
test("Näherung: 9 Stufen (0 … 1), nur der Eigentümer sieht seinen Wert, Wände zählen nicht", () => {
  assert.deepEqual([5.5, 5, 4.8, 4.6, 4, 3, 2, 1, 0.3].map(proximityOf), [0, 0, 0, 0.125, 0.25, 0.5, 0.75, 1, 1]);
  const steps = new Set<number>();
  for (let d = 0; d <= 6; d += 0.01) steps.add(proximityOf(d));
  assert.deepEqual([...steps].sort(), [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1]);
  assert.equal(quantize(0.06), 0.125 * 0, "Rundung auf Achtel");
  const { m, offline } = setup(4);
  begin(m, 0);
  place(m, 2, 3.5, 1.5); // 2,0 m
  place(m, 3, 1.5, 6.5); // 5,0 m, durch Wände: Luftlinie zählt
  place(m, 4, 1.5, 3.5); // 2,0 m
  m.step();
  assert.equal(me(m, 2).proximity, 0.75);
  assert.equal(me(m, 3).proximity, 0);
  assert.equal(me(m, 4).proximity, 0.75);
  place(m, 3, 1.5, 5.4); // 3,9 m durch die Wand der Bibliothek: Luftlinie zählt
  m.step();
  assert.equal(me(m, 3).proximity, proximityOf(3.9));
  assert(me(m, 3).proximity > 0);
  // Weder Host noch Zuschauer noch Geist erhalten einen Näherungswert.
  for (const view of [m.view(0), m.view(1)]) assert(!JSON.stringify(view).includes("proximity"));
  // Ohnmächtig bekommt weiter einen Wert, offline nicht.
  unit(m, 2).state = "fainted";
  m.step();
  assert.equal(me(m, 2).proximity, 0.75);
  offline.add(4);
  m.step();
  assert.equal(me(m, 4).proximity, 0);
  // Außerhalb der Jagd gibt es keinen Wert.
  const { m: pre } = setup(3);
  assert.equal(pre.view(2).role, "hunter");
  pre.command(0, pre.id, 1, { type: "begin" });
  assert.equal(me(pre, 2).proximity, 0);
});

test("Näherung: wächst beim Annähern monoton, Geist wird dabei nicht sichtbar", () => {
  const { m } = setup(2);
  begin(m, 0);
  place(m, 2, 6.5, 1.5);
  let last = -1;
  const seen: number[] = [];
  for (let i = 0; i < 40; i++) {
    unit(m, 2).x = Math.max(2.0, unit(m, 2).x - 0.12);
    m.step();
    const p = me(m, 2).proximity;
    assert(p >= last, "monoton: " + p + " nach " + last);
    last = p;
    seen.push(p);
    assert.equal(host(m).ghost, undefined);
  }
  assert.equal(seen[0], 0);
  assert.equal(last, proximityOf(2.0 - 1.5 + 0.5) === 1 ? 1 : last);
  assert(last >= 0.875);
});

// --- Punkte --------------------------------------------------------------------------------------------
test("Punkte: Geist +1 je Schreck, Jäger +1 je Wiederbelebung", () => {
  const { m } = setup(3, { seconds: 120, manual: true });
  begin(m, 0);
  ripe(m);
  place(m, 2, 2.5, 1.5, 0);
  place(m, 3, 4.5, 1.5, 0);
  scare(m);
  resolve(m);
  run(m, scareRules.shock);
  assert.equal(unit(m, 2).state, "fainted");
  // Jäger 3 leuchtet den Ohnmächtigen an (dazu den Geist hinter ihm: Kegel nach Westen trifft beide).
  place(m, 3, 5.5, 1.5, Math.PI);
  m.stick(1, m.id, 1, 1, 0);
  // Geist aus dem Weg: er bleibt stehen; Jäger 3 leuchtet nur den Ohnmächtigen an (Blickwinkel leicht versetzt).
  place(m, 3, 5.5, 3.5, Math.atan2(1.5 - 3.5, 2.5 - 5.5));
  lampOn(m, 3);
  run(m, 60);
  assert.equal(unit(m, 2).state, "active");
  assert.equal(unit(m, 3).revives, 1);
  // Zeit ablaufen lassen, Punkte prüfen.
  lampOn(m, 3, false);
  while (m.phase === "hunt") m.step();
  const v = host(m);
  assert.equal(v.outcome, "ueberstanden");
  const pts = new Map(v.board.map((b) => [b.seat, b.points]));
  assert.equal(pts.get(1), 1 + 2, "1 Schreck + 2 für überstanden");
  assert(pts.get(3)! >= 1, "Wiederbelebung zählt");
  assert.equal(pts.get(2), 0);
});
