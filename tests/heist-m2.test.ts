// Meilenstein 2: Laser, Kameras, Wachen, Köder und Störsender (Spec 1.4–1.6, 2.6).
import test from "node:test";
import assert from "node:assert/strict";
import {
  angleDiff,
  camera,
  clearLine,
  gadgets,
  guardCount,
  guardRules,
  inCone,
  laserCrossed,
  laserLive,
  laserMid,
  laserRules,
  opaque,
  grid,
  roomOf,
  spot,
  sprintPingEvery,
  tps,
  type HeistPublic,
  type HeistThief,
  type Ping,
} from "../src/shared/heist.ts";
import { Heist } from "../src/server/heist.ts";

const players = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: "S" + (i + 1), character: i }));

function game(n = 2) {
  let frames = 0;
  const h = new Heist(players(n), () => frames++, () => true, { thief: 1, manual: true });
  return { h, frames: () => frames };
}
function begin(h: Heist, entry = 0) {
  h.command(0, h.id, 1, { type: "begin" });
  h.command(1, h.id, 1, { type: "entry", entry });
  for (let i = 0; i < 12 * tps; i++) h.step();
  assert.equal(h.phase, "heist");
}
const thief = (h: Heist) => h.view(1) as HeistThief;
const pub = (h: Heist, seat = 0) => h.view(seat) as HeistPublic;
function run(h: Heist, ticks: number) {
  for (let i = 0; i < ticks && h.phase === "heist"; i++) h.step();
}
// Kameras abschalten, wenn ein Test sie nicht prüft.
function blind(h: Heist) {
  for (const c of h.cams) c.down = 1e6;
}
function walkTo(h: Heist, col: number, row: number, max = 800) {
  h.command(1, h.id, 1, { type: "route", to: [[col, row]] });
  for (let i = 0; i < max && h.phase === "heist"; i++) {
    h.step();
    const s = thief(h).self!;
    if (Math.hypot(s.x - col - 0.5, s.z - row - 0.5) < 1e-6) return;
  }
  assert.fail("Dieb erreicht " + col + "," + row + " nicht");
}
const sec = (h: Heist, cmd: object, seat = 2) => h.command(seat, h.id, 1, cmd);
const doorCell = (h: Heist, i: number) => h.g.doors[i];

// Laser ----------------------------------------------------------------------------
test("Laserkante: Überquerung inkl. Diagonale, Spanne und Kantenmitte", () => {
  const g = grid("galerie");
  const [l1, l2, l3, l4] = g.def.lasers;
  // L3: Linie z = 6, x von 16 bis 23.
  assert.equal(laserCrossed(l3, 18.5, 5.5, 18.5, 6.5), true);
  assert.equal(laserCrossed(l3, 18.5, 6.5, 18.5, 5.5), true, "in beide Richtungen");
  assert.equal(laserCrossed(l3, 17.5, 5.5, 18.5, 6.5), true, "Diagonale");
  assert.equal(laserCrossed(l3, 18.5, 4.5, 18.5, 5.5), false, "dieselbe Seite");
  assert.equal(laserCrossed(l3, 14.5, 5.5, 14.5, 6.5), false, "außerhalb der Spanne");
  // Genau auf der Linie zählt zur größeren Seite: ein Wechsel wird genau einmal gezählt.
  const steps = [5.5, 6.0, 6.5].map((z) => [18.5, z]);
  const hits = steps.slice(1).filter(([x, z], i) => laserCrossed(l3, steps[i][0], steps[i][1], x, z));
  assert.equal(hits.length, 1);
  // L2: senkrecht, Linie x = 19, z von 8 bis 15.
  assert.equal(laserCrossed(l2, 18.5, 11.5, 19.5, 11.5), true);
  assert.equal(laserCrossed(l2, 18.5, 11.5, 19.5, 12.5), true, "Diagonale");
  assert.equal(laserCrossed(l2, 18.5, 6.5, 19.5, 6.5), false);
  // Kantenmitte: auf Kachel gerundet, verrät nicht, wo entlang des Strahls.
  assert.deepEqual(laserMid(l1), { col: 4, row: 5 });
  assert.deepEqual(laserMid(l2), { col: 18, row: 11 });
  assert.deepEqual(laserMid(l3), { col: 19, row: 5 });
  assert.deepEqual(laserMid(l4), { col: 4, row: 11 });
  assert.equal(roomOf(g, 4, 5), "Kronsaal");
});

test("Laser-Takt: nie A und B zugleich, Vorwarnung 0,8 s, Takt 2,5 s", () => {
  const { h } = game(2);
  begin(h, 0);
  blind(h);
  const log: string[] = [];
  for (let t = 0; t < 400; t++) {
    h.step();
    const v = pub(h).lasers;
    log.push(v.live);
    // Zu jedem Zeitpunkt höchstens eine Gruppe gefährlich.
    const dangerous = ["A", "B"].filter((g) =>
      h.g.def.lasers.some((l, i) => l.group === g && laserLive(l, i, v)),
    );
    assert(dangerous.length <= 1);
    assert.equal(v.live === "warm", v.next !== undefined);
  }
  const runs = log.join("").match(/(A+|B+|warm)/g)!;
  // Läufe zwischen den Vorwarnungen: 25 Ticks scharf, 8 Ticks Warnung.
  const warm = log.filter((x) => x === "warm").length;
  assert(warm > 0);
  let i = 0;
  const segments: [string, number][] = [];
  while (i < log.length) {
    let j = i;
    while (j < log.length && log[j] === log[i]) j++;
    segments.push([log[i], j - i]);
    i = j;
  }
  for (const [live, len] of segments.slice(1, -1)) {
    if (live === "warm") assert.equal(len, laserRules.warm);
    else assert.equal(len, laserRules.takt);
  }
  // Auf jede scharfe Gruppe folgt Vorwarnung der anderen Gruppe.
  for (let k = 1; k < segments.length - 1; k++)
    if (segments[k][0] === "warm") assert.notEqual(segments[k - 1][0], segments[k + 1][0]);
  assert(runs.length > 4);
});

test("Lasermuster: Abklingzeit, Eigentümer, Vorwarnung und feste Muster", () => {
  const { h } = game(4); // Sicherheit 2,3,4: S1 S2 | K L | T W
  begin(h, 0);
  blind(h);
  // Seat 2 besitzt keine Laser-Station.
  sec(h, { type: "laser", pattern: "B" }, 2);
  assert.equal(pub(h).lasers.pattern, "Takt");
  // Seat 3 besitzt L.
  sec(h, { type: "laser", pattern: "B" }, 3);
  assert.equal(pub(h).lasers.pattern, "B");
  assert.equal(pub(h).lasers.cool, laserRules.cool);
  run(h, 1);
  assert.equal(pub(h).lasers.live, "warm", "neue Gruppe flackert zuerst");
  assert.equal(pub(h).lasers.next, "B");
  // Während der Abklingzeit ignoriert.
  sec(h, { type: "laser", pattern: "A" }, 3);
  assert.equal(pub(h).lasers.pattern, "B");
  run(h, laserRules.warm);
  assert.equal(pub(h).lasers.live, "B");
  assert.equal(pub(h).lasers.next, undefined);
  run(h, 100); // B bleibt dauerhaft scharf
  assert.equal(pub(h).lasers.live, "B");
  assert.equal(pub(h).lasers.cool, 0);
  sec(h, { type: "laser", pattern: "A" }, 3);
  run(h, 1);
  assert.equal(pub(h).lasers.live, "warm");
  assert.equal(pub(h).lasers.next, "A");
  run(h, laserRules.warm + 1);
  assert.equal(pub(h).lasers.live, "A");
  // Ungültige Muster still verworfen.
  run(h, laserRules.cool);
  sec(h, { type: "laser", pattern: "C" }, 3);
  sec(h, { type: "laser", pattern: 7 }, 3);
  assert.equal(pub(h).lasers.pattern, "A");
});

test("Laser-Auslösung: Ping auf Kantenmitte, Alarm 5 s, Ticker, Scheinwerfer 1,5× schneller", () => {
  const { h } = game(2);
  begin(h, 0); // (16,1) in der Gemäldegalerie
  blind(h);
  sec(h, { type: "laser", pattern: "B" });
  run(h, 20);
  assert.equal(pub(h).lasers.live, "B");
  walkTo(h, 18, 4);
  assert(!pub(h).pings.some((p) => p.kind === "laser"));
  assert.equal(pub(h).alarm, undefined);
  // Scheinwerfer nach Osten drehen lassen, damit die Drehrate messbar ist.
  sec(h, { type: "aim", light: "S1", angle: 0 });
  const before = pub(h).lights[0].angle;
  run(h, 1);
  const calm = Math.abs(angleDiff(pub(h).lights[0].angle, before));
  assert(Math.abs(calm - spot.rate) < 1e-3);
  h.command(1, h.id, 1, { type: "route", to: [[18, 6]] });
  let ping: Ping | undefined;
  for (let i = 0; i < 20 && !ping; i++) {
    run(h, 1);
    ping = pub(h).pings.find((p) => p.kind === "laser");
  }
  assert(ping, "Laser löst aus");
  assert.deepEqual([ping.col, ping.row, ping.room], [19, 5, "Gemäldegalerie"]);
  const v = pub(h);
  assert.equal(v.alarm?.text, "LASER AUSGELÖST – GEMÄLDEGALERIE!");
  assert.equal(v.ticker?.text, "LASER AUSGELÖST – GEMÄLDEGALERIE!");
  assert(v.alarm!.ticks >= laserRules.alarm - 1);
  assert.equal(h.charges, 2, "Laser kostet keine Tarnladung");
  // Im Alarm drehen Scheinwerfer 1,5× schneller.
  const a = pub(h).lights[0].angle;
  run(h, 1);
  const fast = Math.abs(angleDiff(pub(h).lights[0].angle, a));
  assert(Math.abs(fast - spot.rate * 1.5) < 1e-3, "Alarm-Drehrate");
  // Genau einmal gepingt, Alarm endet nach 5 s.
  assert.equal(pub(h).pings.filter((p) => p.kind === "laser").length, 1);
  run(h, laserRules.alarm + 2);
  assert.equal(pub(h).alarm, undefined);
});

test("Laser: Diagonale zählt einmal, falsche Gruppe und gestörter Laser lösen nicht aus", () => {
  // Diagonale über L3 (Gruppe B scharf).
  {
    const { h } = game(2);
    begin(h, 0);
    blind(h);
    sec(h, { type: "laser", pattern: "B" });
    run(h, 20);
    walkTo(h, 17, 5);
    walkTo(h, 18, 6);
    const lasers = pub(h).pings.filter((p) => p.kind === "laser");
    assert.equal(lasers.length, 1);
  }
  // Gruppe A scharf: L3 (B) ist harmlos.
  {
    const { h } = game(2);
    begin(h, 0);
    blind(h);
    sec(h, { type: "laser", pattern: "A" });
    run(h, 20);
    assert.equal(pub(h).lasers.live, "A");
    walkTo(h, 18, 4);
    walkTo(h, 18, 6);
    assert(!pub(h).pings.some((p) => p.kind === "laser"));
    assert.equal(pub(h).alarm, undefined);
  }
  // Gestörter Laser: B scharf, aber L3 per Störsender aus.
  {
    const { h } = game(2);
    begin(h, 0);
    blind(h);
    sec(h, { type: "laser", pattern: "B" });
    run(h, 20);
    walkTo(h, 18, 4);
    h.command(1, h.id, 1, { type: "jam", target: "L3" });
    h.command(1, h.id, 1, { type: "route", to: [[18, 6]] });
    run(h, 15);
    assert.deepEqual(pub(h).lasers.jammed, [2]);
    assert.equal(pub(h).ticker?.text, "LASER 3 GESTÖRT");
    assert(!pub(h).pings.some((p) => p.kind === "laser"));
    // Nach 6 s ist der Laser wieder scharf.
    run(h, gadgets.jamTicks);
    assert.deepEqual(pub(h).lasers.jammed, []);
    walkTo(h, 18, 4);
    assert(pub(h).pings.some((p) => p.kind === "laser"));
  }
});

// Kameras --------------------------------------------------------------------------
test("Kamera: Schwenk ±45°, Drehrate hart begrenzt, Fokus geklemmt, 6 s Halt, 10 s Abklingzeit", () => {
  const { h } = game(2);
  begin(h, 0);
  const base = h.cams[0].base;
  let lo = Infinity,
    hi = -Infinity,
    prev = h.cams[0].angle;
  for (let t = 0; t < 2 * camera.sweepTicks + 4; t++) {
    h.step();
    const a = h.cams[0].angle;
    lo = Math.min(lo, angleDiff(a, base));
    hi = Math.max(hi, angleDiff(a, base));
    assert(Math.abs(angleDiff(a, prev)) <= camera.rate + 1e-9);
    prev = a;
  }
  assert(Math.abs(hi - camera.sweep) < 0.02 && Math.abs(lo + camera.sweep) < 0.02, "±45°");
  // Fokus weit außerhalb wird auf ±60° geklemmt.
  sec(h, { type: "focus", camera: "K1", angle: base + (170 * Math.PI) / 180 });
  assert(Math.abs(angleDiff(pub(h).cams[0].target, base) - camera.focusReach) < 2e-3);
  assert.equal(pub(h).cams[0].focus, camera.focusTicks);
  for (let t = 0; t < 60; t++) {
    const a = h.cams[0].angle;
    h.step();
    assert(Math.abs(angleDiff(h.cams[0].angle, a)) <= camera.rate + 1e-9, "Drehrate im Fokus");
  }
  assert(Math.abs(angleDiff(h.cams[0].angle, base + camera.focusReach)) < 1e-6, "Ziel erreicht");
  assert.equal(pub(h).cams[0].focus, 0);
  assert.equal(pub(h).cams[0].cool, camera.focusCool);
  // Während der Abklingzeit ignoriert; danach wieder möglich.
  sec(h, { type: "focus", camera: "K1", angle: base });
  assert.equal(pub(h).cams[0].focus, 0);
  run(h, camera.focusCool);
  sec(h, { type: "focus", camera: "K1", angle: base });
  assert.equal(pub(h).cams[0].focus, camera.focusTicks);
  // Unbekannte Kamera, ungültiger Winkel: still verworfen. Fremde Stationen dürfen nicht.
  sec(h, { type: "focus", camera: "K9", angle: 0 });
  sec(h, { type: "focus", camera: "K2", angle: NaN });
  assert.equal(pub(h).cams[1].focus, 0);
});

test("Kamera: Dieb im Kegel bleibt live sichtbar, ohne Lock; Wand und Tür blockieren die Sicht", () => {
  const { h } = game(2);
  begin(h, 0);
  h.cams[1].down = 1e6;
  // Dieb in die Rotunde (13,3); Kamera K1 (12|1,2) auf ihn richten.
  const at = { x: 13.5, z: 3.5 };
  sec(h, { type: "focus", camera: "K1", angle: Math.atan2(at.z - 1.2, at.x - 12) });
  walkTo(h, 13, 3);
  run(h, 4);
  for (let t = 0; t < 30; t++) {
    h.step();
    const v = pub(h);
    assert(v.exposed, "live sichtbar, solange der Kegel ihn hält");
    assert.equal(v.lock, 0, "Kameras bauen keinen Lock auf");
    assert.equal(v.charges, h.maxCharges);
    assert.equal(h.view(3).exposed?.x, v.exposed!.x);
  }
  assert.equal(pub(h).pings.filter((p) => p.kind === "sicht").length, 1, "ein Ping beim Übergang");
  // Dieb verlässt den Kegel (Rotunde Südwest, außerhalb der Fokus-Richtung nach 6 s).
  run(h, 40);
  assert.equal(pub(h).cams[0].focus, 0);
  h.command(1, h.id, 1, { type: "route", to: [[10, 6]] });
  run(h, 10);
  assert.equal(h.cams.some((c) => c.down === 0 && inCone(c, thief(h).self!.x, thief(h).self!.z, h.solid(), camera.range, camera.half)), !!pub(h).exposed);

  // Wand: Kamera zielt durch die Westwand auf den Dieb im Kronsaal – kein Treffer.
  const w = game(2);
  begin(w.h, 0);
  w.h.cams[1].down = 1e6;
  walkTo(w.h, 6, 3);
  const me = thief(w.h).self!;
  sec(w.h, { type: "focus", camera: "K1", angle: Math.atan2(me.z - 1.2, me.x - 12) });
  run(w.h, 30);
  const cam = w.h.cams[0];
  assert(Math.abs(angleDiff(cam.angle, Math.atan2(me.z - 1.2, me.x - 12))) < camera.half, "Dieb liegt im Winkel");
  assert(Math.hypot(me.x - cam.x, me.z - cam.z) <= camera.range, "und in der Reichweite");
  assert.equal(inCone(cam, me.x, me.z, () => false, camera.range, camera.half), true, "ohne Wand wäre er sichtbar");
  assert.equal(pub(w.h).exposed, undefined, "Wand blockiert");

  // Tür: gleiche Strahlrichtung durch (8,3); offen frei, geschlossen blockiert.
  const d = game(2);
  begin(d.h, 0);
  const beam = { x: 11.5, z: 3.5, angle: Math.PI };
  assert.equal(inCone(beam, 6.5, 3.5, d.h.solid(), camera.range, camera.half), true);
  d.h.doors[0] = { state: "locked", ticks: 50 };
  assert.equal(inCone(beam, 6.5, 3.5, d.h.solid(), camera.range, camera.half), false);
  assert.equal(
    clearLine(11.5, 3.5, 6.5, 3.5, opaque(grid("galerie"), (i) => i === 0)),
    false,
  );
});

// Wachen ---------------------------------------------------------------------------
test("Wachenzahl, Eigentümer und Tempo", () => {
  assert.deepEqual([2, 3, 4, 5, 6].map(guardCount), [1, 1, 1, 2, 2]);
  assert.equal(game(3).h.guards.length, 1);
  assert.equal(game(5).h.guards.length, 2);
  assert.equal(pub(game(6).h).guards.length, 2);
  const { h } = game(4); // 2 S1 S2 | 3 K L | 4 T W
  begin(h, 0);
  blind(h);
  const start = { ...pub(h).guards[0] };
  sec(h, { type: "send", guard: 0, to: [13, 12] }, 3);
  run(h, 1);
  sec(h, { type: "send", guard: 0, to: [13, 12] }, 4);
  assert.deepEqual(pub(h).guards[0].goal, { col: 13, row: 12 });
  const origin = { x: pub(h).guards[0].x, z: pub(h).guards[0].z };
  run(h, 10);
  const g = pub(h).guards[0];
  const moved = Math.hypot(g.x - origin.x, g.z - origin.z);
  assert(moved <= guardRules.speed + 1e-6 && moved > guardRules.speed - 0.6, "2,2 Kacheln/s, nie schneller");
  let arrived = false;
  for (let t = 0; t < 8 * tps; t++) {
    h.step();
    const c = pub(h).guards[0];
    if (c.col === 13 && c.row === 12) arrived = true;
  }
  assert(arrived, "Wache erreicht das Ziel");
  assert.notDeepEqual([start.col, start.row], [13, 12]);
  // Ungültige Ziele werden still verworfen.
  sec(h, { type: "send", guard: 5, to: [13, 12] }, 4);
  sec(h, { type: "send", guard: 0, to: [99, 1] }, 4);
  sec(h, { type: "send", guard: 0, to: [1.5, 1] }, 4);
  sec(h, { type: "send", guard: 0, to: "x" }, 4);
  assert.equal(pub(h).guards[0].goal, undefined, "Ziel ist erreicht, keine Änderung durch ungültige Befehle");
  assert(Math.abs(pub(h).guards[0].col - 13) <= 1 && Math.abs(pub(h).guards[0].row - 12) <= 1);
});

test("Wache patrouilliert auf den vier Nachbarkacheln ihres Ziels", () => {
  const { h } = game(2);
  begin(h, 0);
  blind(h);
  sec(h, { type: "send", guard: 0, to: [12, 11] }); // Vitrine (11,11) steht daneben
  const seen = new Set<string>();
  let there = false;
  for (let t = 0; t < 400; t++) {
    h.step();
    const g = pub(h).guards[0];
    if (g.col === 12 && g.row === 11) there = true;
    if (there) seen.add(g.col + "," + g.row);
  }
  const allowed = new Set(["12,11", "12,10", "13,11", "12,12"]);
  for (const c of seen) assert(allowed.has(c), c);
  assert(seen.size >= 4, [...seen].join(" "));
});

test("Wach-Pathfinding respektiert gesperrte Türen", () => {
  // Tür 4 (8|11) zu: Weg in die Eingangshalle muss außen herum führen.
  {
    const { h } = game(2);
    begin(h, 0);
    blind(h);
    sec(h, { type: "lock", door: 4 });
    assert.equal(h.doors[4].state, "closing");
    sec(h, { type: "send", guard: 0, to: [4, 10] });
    const d = doorCell(h, 4);
    let passedArch = false;
    for (let t = 0; t < 85; t++) {
      h.step();
      const g = pub(h).guards[0];
      if (g.row <= 7) passedArch = true;
      assert(!(g.col === d.col && g.row === d.row), "Wache steht nicht in der gesperrten Tür");
    }
    assert(passedArch, "läuft über Rotunde und Kronsaal außen herum");
  }
  // Kontrolle ohne Sperre: Weg durch die Tür.
  {
    const { h } = game(2);
    begin(h, 0);
    blind(h);
    sec(h, { type: "send", guard: 0, to: [4, 10] });
    let through = false;
    for (let t = 0; t < 60; t++) {
      h.step();
      const g = pub(h).guards[0];
      if (g.col === 8 && g.row === 11) through = true;
    }
    assert(through);
  }
  // Tür schließt während des Marsches: nie in einer geschlossenen Tür stehen.
  for (const lockAt of [8, 12, 16, 20, 24]) {
    const { h } = game(2);
    begin(h, 0);
    blind(h);
    sec(h, { type: "send", guard: 0, to: [4, 10] });
    for (let t = 0; t < 110; t++) {
      if (t === lockAt) sec(h, { type: "lock", door: 4 });
      h.step();
      const g = pub(h).guards[0];
      const closed = h.doors[4].state === "closing" || h.doors[4].state === "locked";
      assert(!(closed && g.col === 8 && g.row === 11), "t=" + t + " lockAt=" + lockAt);
    }
  }
});

test("Wache und Dieb: Kontakt ohne Erfassung kostet Ladung, Ping, Betäubung; dritter Kontakt fängt", () => {
  const { h } = game(2);
  begin(h, 1); // (7,14)
  blind(h);
  walkTo(h, 6, 12);
  // Die Wache nähert sich von Osten entlang Zeile 11; der Dieb steht seitlich zu ihrer Blickrichtung.
  sec(h, { type: "send", guard: 0, to: [6, 11] });
  let first = false;
  for (let t = 0; t < 120 && !first; t++) {
    h.step();
    first = pub(h).pings.some((p) => p.kind === "kontakt");
  }
  assert(first, "Kontakt");
  const v = pub(h);
  const ping = v.pings.find((p) => p.kind === "kontakt")!;
  assert.deepEqual([ping.col, ping.row], [6, 12]);
  assert.equal(v.charges, 1);
  assert.equal(v.guards[0].stunned, true);
  assert.match(v.ticker!.text, /WACHE HAT KONTAKT/);
  assert.equal(h.phase, "heist");
  // Betäubt: steht still, Laterne aus.
  const pos = { x: v.guards[0].x, z: v.guards[0].z };
  run(h, 10);
  assert.deepEqual({ x: pub(h).guards[0].x, z: pub(h).guards[0].z }, pos);
  // Nach 3 s wieder aktiv; der Dieb steht noch daneben: zweiter Kontakt, dann Festnahme.
  while (h.phase === "heist" && h.charges === 1) h.step();
  assert.equal(h.charges, 0);
  assert.equal(h.phase, "heist");
  run(h, 4 * tps);
  assert.equal(h.outcome, "caught");
  assert.equal(h.members.find((m) => m.seat === 2)!.points, 2);
});

test("Wache im Blickfeld: Kontakt bei Erfassung ist sofort eine Festnahme", () => {
  const { h } = game(2);
  begin(h, 1);
  blind(h);
  walkTo(h, 6, 11);
  sec(h, { type: "send", guard: 0, to: [6, 11] });
  run(h, 10 * tps);
  assert.equal(h.outcome, "caught");
  assert.equal(h.charges, 2, "Festnahme ohne Ladungsverlust");
});

test("Wach-Laterne macht sichtbar, löst aber keinen Lock aus; betäubte Wache sieht nichts", () => {
  const { h } = game(2);
  begin(h, 0); // Dieb steht auf (16,1)
  blind(h);
  const w = h.guards[0];
  const place = (col: number, row: number, yaw: number) =>
    Object.assign(w, {
      x: col + 0.5,
      z: row + 0.5,
      cell: { col, row },
      prev: { col, row },
      yaw,
      path: [],
      mode: "go" as const,
      goal: { col, row },
      patrol: [],
      dwell: 0,
      stun: 0,
    });
  place(18, 1, Math.PI); // 2 Kacheln östlich, Blick nach Westen auf den Dieb
  run(h, 1);
  let v = pub(h);
  assert(v.exposed, "Laterne erfasst den Dieb");
  assert.equal(v.lock, 0, "Laterne baut keinen Lock auf");
  assert.equal(v.charges, h.maxCharges);
  assert(v.pings.some((p) => p.kind === "sicht"));
  // Betäubt: Laterne aus.
  place(18, 1, Math.PI);
  w.stun = 5;
  run(h, 1);
  assert.equal(pub(h).exposed, undefined);
  // Zu weit weg (4 Kacheln, Reichweite 3) und schräg: nicht erfasst.
  place(20, 1, Math.PI);
  w.dwell = 1e6;
  run(h, 1);
  assert.equal(pub(h).exposed, undefined);
  place(18, 3, Math.PI);
  w.dwell = 1e6;
  run(h, 1);
  assert.equal(pub(h).exposed, undefined, "außerhalb des Laternenwinkels");
});

// Köder und Störsender ---------------------------------------------------------------
const keys = (p: Ping) => Object.keys(p).sort();
function sprintPings(h: Heist) {
  const out: Ping[] = [];
  h.command(1, h.id, 1, { type: "sprint", on: true });
  h.command(1, h.id, 1, { type: "route", to: [[4, 1]] });
  for (let t = 0; t < 160 && h.phase === "heist"; t++) {
    h.step();
    for (const p of pub(h).pings) if (p.kind === "schritt" && !out.some((o) => o.id === p.id)) out.push({ ...p });
  }
  return out;
}

test("Köder: drei Schritt-Pings im Sprint-Takt, Schema identisch zu echten Sprint-Schritten", () => {
  const real = game(2);
  begin(real.h, 0);
  blind(real.h);
  const steps = sprintPings(real.h);
  assert(steps.length >= 3);

  const { h, frames } = game(2);
  begin(h, 0);
  blind(h);
  const f0 = frames();
  h.command(1, h.id, 1, { type: "decoy", room: "Antikensaal" });
  assert.equal(frames(), f0, "Köder-Befehl erzeugt keinen Frame");
  assert.equal(thief(h).decoys, gadgets.decoys - 1);
  const seen: Ping[] = [];
  for (let t = 0; t < 60; t++) {
    h.step();
    for (const p of pub(h).pings) if (!seen.some((o) => o.id === p.id)) seen.push({ ...p });
  }
  assert.equal(seen.length, gadgets.decoyPings);
  for (const p of seen) {
    assert.equal(p.kind, "schritt");
    assert.equal(p.room, "Antikensaal");
    assert.deepEqual(keys(p), keys(steps[0]), "gleiche Schlüssel");
    for (const k of Object.keys(p) as (keyof Ping)[]) assert.equal(typeof p[k], typeof steps[0][k]);
    assert(Number.isInteger(p.col) && Number.isInteger(p.row));
    assert.equal(roomOf(h.g, p.col, p.row), "Antikensaal");
  }
  // Takt wie echte Sprint-Schritte: 9 oder 10 Ticks Abstand, jeder Ping höchstens 3 Kacheln weiter.
  const gaps = (list: Ping[]) => list.slice(1).map((p, i) => p.tick - list[i].tick);
  for (const gap of [...gaps(seen), ...gaps(steps)]) assert(gap === 9 || gap === 10, "Abstand " + gap);
  seen.slice(1).forEach((p, i) => {
    const d = Math.max(Math.abs(p.col - seen[i].col), Math.abs(p.row - seen[i].row));
    assert(d <= sprintPingEvery);
  });
  // IDs fortlaufend aus demselben Zähler, nur der Dieb kennt seine Köder.
  assert.deepEqual(seen.map((p) => p.id), [seen[0].id, seen[0].id + 1, seen[0].id + 2]);
  assert.deepEqual(thief(h).ownDecoys, seen.map((p) => p.id));
  for (const seat of [0, 2, 9]) assert(!JSON.stringify(h.view(seat)).includes("ownDecoys"));
  // Zwei Köder pro Runde, der dritte wird ignoriert; ungültige Räume verbrauchen nichts.
  h.command(1, h.id, 1, { type: "decoy", room: "Durchgang" });
  h.command(1, h.id, 1, { type: "decoy", room: 7 });
  assert.equal(thief(h).decoys, 1);
  h.command(1, h.id, 1, { type: "decoy", room: "Skulpturenhof" });
  h.command(1, h.id, 1, { type: "decoy", room: "Kronsaal" });
  assert.equal(thief(h).decoys, 0);
  run(h, 60);
  assert.equal(thief(h).ownDecoys.length, 6);
  assert(!pub(h).pings.some((p) => p.room === "Kronsaal"));
});

test("Köder vor dem Einbruch (Brief) und von Sicherheit werden ignoriert", () => {
  const { h } = game(3);
  h.command(0, h.id, 1, { type: "begin" });
  h.command(1, h.id, 1, { type: "decoy", room: "Antikensaal" });
  for (let i = 0; i < 12 * tps; i++) h.step();
  assert.equal(thief(h).decoys, gadgets.decoys);
  h.command(2, h.id, 1, { type: "decoy", room: "Antikensaal" });
  h.command(2, h.id, 1, { type: "jam", target: "K1" });
  run(h, 60);
  assert.equal(pub(h).pings.length, 0);
  assert.equal(h.cams[0].down, 0);
});

test("Störsender: eine Kamera fällt 6 s aus, einmal pro Runde, öffentlich ohne Positionshinweis", () => {
  const { h, frames } = game(2);
  begin(h, 0);
  h.cams[1].down = 1e6;
  walkTo(h, 13, 3);
  sec(h, { type: "focus", camera: "K1", angle: Math.atan2(3.5 - 1.2, 13.5 - 12) });
  run(h, 8);
  assert(pub(h).exposed, "Kamera erfasst den Dieb");
  const f0 = frames();
  h.command(1, h.id, 1, { type: "jam", target: "K1" });
  assert.equal(frames(), f0, "kein Frame durch den Dieb-Befehl");
  assert.equal(thief(h).jams, 0);
  run(h, 1);
  const v = pub(h);
  assert.equal(v.exposed, undefined, "gestörte Kamera sieht nichts");
  assert.equal(v.ticker?.text, "KAMERA 1 GESTÖRT");
  assert.equal(v.cams[0].down, gadgets.jamTicks - 1);
  assert.equal(v.cams[0].focus, 0);
  // Ein zweiter Störsender ist nicht vorhanden.
  h.command(1, h.id, 1, { type: "jam", target: "L1" });
  run(h, 1);
  assert.deepEqual(pub(h).lasers.jammed, []);
  // Gestörte Kamera steht still und lässt sich nicht fokussieren.
  const angle = h.cams[0].angle;
  sec(h, { type: "focus", camera: "K1", angle: 0 });
  run(h, 20);
  assert.equal(h.cams[0].angle, angle);
  assert.equal(pub(h).cams[0].focus, 0);
  // Nach 6 s ist sie zurück.
  run(h, gadgets.jamTicks);
  assert.equal(pub(h).cams[0].down, 0);
  // Der Ticker nennt kein Ziel des Diebs und keine Position.
  assert(!/\d+[.,]\d/.test(v.ticker!.text));
  // Unbekannte Ziele verbrauchen nichts.
  const other = game(2);
  begin(other.h, 0);
  other.h.command(1, other.h.id, 1, { type: "jam", target: "K9" });
  other.h.command(1, other.h.id, 1, { type: "jam", target: 3 });
  assert.equal(thief(other.h).jams, 1);
});

// Zero-Leak mit M2 ---------------------------------------------------------------------
const secretKeys = ['"self"', '"route"', '"waypoints"', '"entry"', '"entries"', '"ownDecoys"', '"decoys"', '"jams"'];

test("Nichtinterferenz mit M2-Werkzeugen: Laser, Kameras, Wachen ignorieren den verborgenen Dieb", () => {
  const routes = [[[16, 5]], [[20, 1], [17, 2]]] as [number, number][][];
  const runs = routes.map((to) => {
    const { h, frames } = game(5); // 2 Wachen
    begin(h, 0);
    // Sicherheit: 2 S1 | 3 S2 | 4 K | 5 T L ... (Tabelle für 4 Sicherheitsspieler: S1 | S2 K | T L | W)
    sec(h, { type: "aim", light: "S1", angle: -Math.PI / 2 }, 2);
    h.command(1, h.id, 1, { type: "route", to });
    const f0 = frames();
    h.command(1, h.id, 1, { type: "sprint", on: false });
    assert.equal(frames(), f0);
    const log: string[] = [];
    for (let t = 0; t < 12 * tps; t++) {
      if (t === 5) sec(h, { type: "laser", pattern: "B" }, 4);
      if (t === 10) sec(h, { type: "focus", camera: "K1", angle: 1 }, 3);
      if (t === 12) sec(h, { type: "send", guard: 0, to: [12, 12] }, 5);
      if (t === 14) sec(h, { type: "send", guard: 1, to: [3, 3] }, 5);
      if (t === 40) sec(h, { type: "laser", pattern: "Takt" }, 4);
      h.step();
      assert.equal(thief(h).exposed, undefined);
      assert.equal(thief(h).pings.length, 0);
      log.push([0, 2, 3, 4, 5, 9].map((seat) => JSON.stringify(pub(h, seat)).replaceAll(h.id, "ID")).join("|"));
    }
    assert(log.length > 100);
    return { log, frames: frames(), self: thief(h).self };
  });
  assert.notDeepEqual(runs[0].self, runs[1].self);
  assert.equal(runs[0].frames, runs[1].frames);
  assert.deepEqual(runs[0].log, runs[1].log);
});

test("Wertsuche: Köder, Störsender und Werkzeuge verraten nie Position oder geheime Felder", () => {
  const { h } = game(6);
  begin(h, 1);
  const rooms = h.g.def.rooms.map((r) => r.name);
  const targets = ["K1", "K2", "L1", "L2", "L3", "L4"];
  const plan: [number, number][][] = [[[3, 12]], [[11, 11]], [[3, 3]], [[20, 9]], [[16, 1]], [[12, 3]]];
  const watchers = [0, 2, 3, 4, 5, 6, 9];
  let exposedTicks = 0,
    decoyTicks = 0;
  for (let t = 0; t < 120 * tps && h.phase === "heist"; t++) {
    if (t % 100 === 0) h.command(1, h.id, 1, { type: "route", to: plan[(t / 100) % plan.length] });
    if (t % 37 === 0) h.command(1, h.id, 1, { type: "sprint", on: t % 74 === 0 });
    if (t % 170 === 3) h.command(1, h.id, 1, { type: "decoy", room: rooms[Math.floor(t / 170) % rooms.length] });
    if (t === 400) h.command(1, h.id, 1, { type: "jam", target: targets[2] });
    if (t % 25 === 0) {
      for (const m of h.members) {
        if (m.seat === 1) continue;
        sec(h, { type: "laser", pattern: ["A", "B", "Takt"][(t / 25) % 3] }, m.seat);
        sec(h, { type: "focus", camera: "K" + (1 + ((t / 25) % 2)), angle: (t / 7) % 6.28 }, m.seat);
        sec(h, { type: "send", guard: (t / 25) % 2, to: [Math.floor(t / 5) % 22, 1 + (Math.floor(t / 9) % 13)] }, m.seat);
        sec(h, { type: "aim", light: "S1", angle: (t / 50) % 6.28 }, m.seat);
        sec(h, { type: "aim", light: "S2", angle: (t / 40) % 6.28 }, m.seat);
      }
    }
    h.step();
    const me = thief(h).self!;
    const own = thief(h).ownDecoys;
    const coords = [me.x, me.z].map(String).filter((s) => s.includes("."));
    for (const seat of watchers) {
      const v = pub(h, seat);
      assert.notEqual(v.role, "thief");
      const json = JSON.stringify(v);
      for (const key of secretKeys) assert(!json.includes(key), seat + key);
      // Guards laufen unabhängig vom Dieb (siehe Nichtinterferenz-Test); ihre Kachelmitten kollidieren zufällig mit x.5.
      const bare = JSON.stringify({ ...v, guards: undefined, cams: undefined });
      if (!v.exposed) {
        for (const c of coords)
          assert(!new RegExp("[:,\\[]" + c.replace(".", "\\.") + "[,}\\]]").test(bare), "Koordinate " + c);
      } else if (seat === 0) exposedTicks++;
      for (const p of v.pings) {
        assert.deepEqual(keys(p), ["col", "id", "kind", "room", "row", "tick"]);
        assert(Number.isInteger(p.col) && Number.isInteger(p.row));
      }
      if (seat === 0 && v.pings.some((p) => own.includes(p.id))) decoyTicks++;
    }
  }
  assert(exposedTicks > 0, "Szenario enthält Erfassungen");
  assert(decoyTicks > 0, "Szenario enthält Köder-Pings");
});
