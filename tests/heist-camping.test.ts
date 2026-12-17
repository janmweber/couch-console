// Anti-Camping-Eigenschaftstest (Spec 1.7): zufällige, aber durch den Seed reproduzierbare Kommandofolgen
// über viele tausend Ticks. Nach jedem Tick müssen alle Invarianten gelten.
import test from "node:test";
import assert from "node:assert/strict";
import {
  camera,
  door as doorRules,
  guardRules,
  laserRules,
  spot,
  alarmTurn,
  sprintSpeed,
  tile,
  tps,
  width,
  depth,
  angleDiff,
  type HeistMap,
  type HeistPublic,
  type HeistThief,
} from "../src/shared/heist.ts";
import { mapKeys } from "../src/shared/heistMaps.ts";
import { Heist } from "../src/server/heist.ts";

// mulberry32: kleiner, deterministischer Zufall nur für die Testeingaben.
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const players = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: "S" + (i + 1), character: i }));

const junk: unknown[] = [
  null,
  undefined,
  0,
  "lock",
  [],
  {},
  { type: 7 },
  { type: "lock", door: -1 },
  { type: "lock", door: 1.5 },
  { type: "lock", door: "0" },
  { type: "aim", light: "S9", angle: 1 },
  { type: "aim", light: "S1", angle: Infinity },
  { type: "focus", camera: "K1", angle: NaN },
  { type: "laser", pattern: "AB" },
  { type: "send", guard: -1, to: [1, 1] },
  { type: "send", guard: 0, to: [999, 1] },
  { type: "route", to: [[1.5, 2]] },
  { type: "route", to: [[1, 2], [1, 2], [1, 2], [1, 2], [1, 2]] },
  { type: "route", to: "überall" },
  { type: "entry", entry: 99 },
  { type: "decoy", room: "Keller" },
  { type: "jam", target: "K9" },
  { type: "watch", seat: 1, on: true },
  { type: "map", map: "__proto__" },
  { type: "thief", seat: 99 },
];

// Eigene Breitensuche: begehbar ist alles außer Wand, Vitrine und gesperrter Tür.
// (Diagonalen ändern die Erreichbarkeit nicht, weil beide Orthogonalnachbarn frei sein müssen.)
function components(h: Heist) {
  const component = new Int32Array(width * depth).fill(-1);
  let count = 0;
  for (let start = 0; start < width * depth; start++) {
    if (component[start] >= 0 || !h.walk(start % width, Math.floor(start / width))) continue;
    const queue = [start];
    component[start] = count;
    while (queue.length) {
      const i = queue.pop()!;
      const col = i % width,
        row = Math.floor(i / width);
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = (row + dr) * width + col + dc;
        if (component[j] >= 0 || !h.walk(col + dc, row + dr)) continue;
        component[j] = count;
        queue.push(j);
      }
    }
    count++;
  }
  return { component, count };
}

function checkReachable(h: Heist, where: string) {
  const { component, count } = components(h);
  for (let c = 0; c < count; c++) {
    assert(
      h.g.exits.some((e) => component[e.row * width + e.col] === c),
      where + ": Bereich ohne Fluchtschacht",
    );
    h.g.vitrines.forEach((v, i) => {
      if (h.loot[i]) return;
      assert(
        [[1, 0], [-1, 0], [0, 1], [0, -1]].some(
          ([dc, dr]) => component[(v.row + dr) * width + v.col + dc] === c,
        ),
        where + ": Vitrine " + i + " abgeschnitten",
      );
    });
  }
}

const stats = {
  ticks: 0,
  locks: 0,
  rejected: new Set<string>(),
  resets: 0,
  guardsBlocked: 0,
  focus: 0,
  patterns: 0,
  alarms: 0,
  jams: 0,
  outcomes: new Set<string>(),
};

function play(map: HeistMap, seed: number) {
  const rnd = random(seed);
  const pick = (n: number) => Math.floor(rnd() * n);
  const size = 2 + pick(5);
  const off = new Set<number>();
  const h = new Heist(players(size), () => {}, (seat) => !off.has(seat), {
    thief: 1,
    manual: true,
    map,
    seconds: 240,
    target: 4,
  });
  const send = (seat: number, cmd: unknown) => h.command(seat, h.id, 1, cmd);
  send(0, { type: "begin" });
  send(1, { type: "entry", entry: pick(h.g.entries.length) });
  while (h.phase === "brief") h.step();
  assert.equal(h.phase, "heist");

  const guards = h.guards.length;
  const since = h.doors.map(() => ({ state: "open" as string, tick: h.tick }));
  const focusEnd = h.cams.map(() => -Infinity);
  let patternAt = -Infinity;
  let warmAt = -Infinity;
  const thief = () => (h.view(1) as HeistThief).self!;

  for (let n = 0; n < 900 && h.phase === "heist"; n++) {
    const where = map + " seed " + seed + " tick " + n;
    // --- Eingaben ---------------------------------------------------------------------------
    if (rnd() < 0.004) {
      const seat = pick(size + 1);
      if (off.has(seat)) off.delete(seat);
      else off.add(seat);
    }
    // Abwesende kommen meist schnell zurück, sonst steht die Partie nur still.
    for (const seat of [...off]) if (rnd() < 0.03) off.delete(seat);

    const before = thief();
    const guardsBefore = h.guards.map((w) => ({ x: w.x, z: w.z }));

    if (rnd() < 0.15) send(pick(size + 3), junk[pick(junk.length)]);
    if (rnd() < 0.12) send(1, { type: "route", to: [[pick(width), pick(depth)]], append: rnd() < 0.2 });
    // Gezielt zu Türen laufen, damit das Zurücksetzen aus der Tür wirklich vorkommt.
    if (rnd() < 0.05) {
      const d = h.g.doors[pick(h.g.doors.length)];
      send(1, { type: "route", to: [[d.col, d.row]] });
    }
    if (rnd() < 0.03) send(1, { type: "sprint", on: rnd() < 0.5 });
    if (rnd() < 0.005) send(1, { type: "stop" });
    if (rnd() < 0.004) send(1, { type: "decoy", room: h.g.def.rooms[pick(h.g.def.rooms.length)].name });
    if (rnd() < 0.004) {
      const ids = [...h.g.def.cameras, ...h.g.def.lasers].map((x) => x.id);
      const jams = (h.view(1) as HeistThief).jams;
      send(1, { type: "jam", target: ids[pick(ids.length)] });
      if ((h.view(1) as HeistThief).jams < jams) stats.jams++;
    }

    for (const m of h.security()) {
      const owned = h.assignment.get(m.seat) ?? [];
      if (owned.includes("T") && rnd() < 0.2) {
        const standing = h.g.doors.findIndex(
          (d) => d.col === Math.floor(before.x) && d.row === Math.floor(before.z),
        );
        const target = standing >= 0 && rnd() < 0.7 ? standing : pick(h.g.doors.length);
        const reason = h.canLock(target);
        const state = h.doors[target].state;
        send(m.seat, { type: "lock", door: target });
        if (!h.paused && reason) {
          stats.rejected.add(reason);
          assert.equal(h.doors[target].state, state, where + ": abgelehnte Tür ändert sich");
        } else if (!h.paused) stats.locks++;
      }
      // Scheinwerfer meist weit weg vom Dieb, damit die Runden lang genug werden.
      if (owned.includes("S1") && rnd() < 0.05) send(m.seat, { type: "aim", light: "S1", angle: rnd() * 6.3 });
      if (owned.includes("S2") && rnd() < 0.05) send(m.seat, { type: "aim", light: "S2", angle: rnd() * 6.3 });
      if (owned.includes("K") && rnd() < 0.08) {
        const cam = pick(h.cams.length);
        const was = h.cams[cam].focus;
        send(m.seat, { type: "focus", camera: h.cams[cam].id, angle: rnd() * 6.3 - 3.15 });
        if (was === 0 && h.cams[cam].focus > 0) {
          stats.focus++;
          assert(
            h.tick - focusEnd[cam] >= camera.focusCool,
            where + ": Kamera-Fokus vor Ende der Abklingzeit (" + (h.tick - focusEnd[cam]) + " Ticks)",
          );
        }
      }
      if (owned.includes("L") && rnd() < 0.08) {
        const pattern = h.laser.pattern;
        const live = h.laser.live;
        const next = h.laser.next;
        send(m.seat, { type: "laser", pattern: ["A", "B", "Takt"][pick(3)] });
        if (h.laser.pattern !== pattern) {
          stats.patterns++;
          assert(h.tick - patternAt >= laserRules.cool, where + ": Musterwechsel ohne Abklingzeit");
          patternAt = h.tick;
          // Ein festes Muster gegen die scharfe Gruppe beginnt immer mit der Vorwarnung.
          if (h.laser.live === "warm" && (live !== "warm" || h.laser.next !== next)) warmAt = h.tick;
          assert(live === h.laser.live || h.laser.live === "warm", where + ": Laser ohne Vorwarnung scharf");
        }
      }
      if (owned.includes("W") && rnd() < 0.06)
        send(m.seat, { type: "send", guard: pick(guards), to: [pick(width), pick(depth)] });
    }

    // --- Takt ---------------------------------------------------------------------------------
    const lights = h.lights.map((l) => l.angle);
    const cams = h.cams.map((c) => ({ angle: c.angle, focus: c.focus }));
    const live = h.laser.live;
    const alarm = h.alarm;
    const tick = h.tick;
    const doorsBefore = h.doors.map((d) => d.state);
    h.step();
    if (h.paused) {
      assert.equal(h.tick, tick, where + ": Zeit läuft in der Pause");
      continue;
    }
    stats.ticks++;

    // 1.7.1 Höchstens zwei Türen.
    const shut = h.doors.filter((d) => d.state === "closing" || d.state === "locked").length;
    assert(shut <= doorRules.max, where + ": " + shut + " Türen zu");
    // 1.7.2 Feste Reihenfolge und Dauer der Türzustände.
    const lasting = { closing: doorRules.closing, locked: doorRules.locked, cooldown: doorRules.cooldown };
    h.doors.forEach((d, i) => {
      if (doorsBefore[i] !== since[i].state) {
        // Nur ein Befehl wechselt zwischen zwei Takten, und zwar von offen nach schließend.
        assert.equal(since[i].state, "open", where);
        assert.equal(doorsBefore[i], "closing", where);
        since[i] = { state: "closing", tick };
      }
      if (d.state === since[i].state) return;
      const order = { closing: "locked", locked: "cooldown", cooldown: "open" } as const;
      assert.equal(d.state, order[since[i].state as keyof typeof order], where + ": Türfolge");
      assert.equal(h.tick - since[i].tick, lasting[since[i].state as keyof typeof lasting], where + ": Türdauer " + since[i].state);
      since[i] = { state: d.state, tick: h.tick };
    });
    // 1.7.3 Fluchtschächte bleiben immer begehbar.
    for (const e of h.g.exits) assert(h.walk(e.col, e.row), where);
    // 1.7.4 Erreichbarkeit.
    checkReachable(h, where);
    // 1.7.5 Niemand steht in Wand, Vitrine oder gesperrter Tür; kein Teleport.
    const self = thief();
    assert(h.walk(Math.floor(self.x), Math.floor(self.z)), where + ": Dieb steht im Hindernis");
    const moved = Math.hypot(self.x - before.x, self.z - before.z);
    if (moved > sprintSpeed / tps + 0.002) {
      stats.resets++;
      const hit = h.g.doors.some(
        (d, i) => d.col === Math.floor(before.x) && d.row === Math.floor(before.z) && h.doors[i].state !== "open",
      );
      assert(hit, where + ": Dieb springt ohne schließende Tür");
      // Höchstens auf die Vorgängerkachel zurück, plus der Schritt desselben Takts.
      assert(moved <= 1.5 + sprintSpeed / tps, where + ": Rücksetzung zu weit " + moved);
    }
    h.guards.forEach((w, i) => {
      assert(h.walk(w.cell.col, w.cell.row), where + ": Wache steht im Hindernis");
      assert(tile(h.g, w.cell.col, w.cell.row) !== "#", where);
      const dist = Math.hypot(w.x - guardsBefore[i].x, w.z - guardsBefore[i].z);
      if (dist > guardRules.speed / tps + 1e-9) {
        stats.guardsBlocked++;
        assert(dist <= 1.5 + guardRules.speed / tps, where + ": Wache springt " + dist);
      }
    });
    // 1.7.6 Laser: nie direkt von A nach B, Vorwarnung mindestens 0,8 s.
    if (h.laser.live !== live) {
      if (h.laser.live === "warm") warmAt = h.tick;
      else {
        assert.equal(live, "warm", where + ": Gruppenwechsel ohne Vorwarnung");
        assert(h.tick - warmAt >= laserRules.warm, where + ": Vorwarnung zu kurz");
      }
    }
    if (h.alarm > alarm) stats.alarms++;
    // 1.7.7 Scheinwerfer: harte Drehratenbegrenzung.
    h.lights.forEach((l, i) => {
      const max = spot.rate * (h.alarm > 0 || alarm > 1 ? alarmTurn : 1);
      assert(Math.abs(angleDiff(l.angle, lights[i])) <= max + 1e-9, where + ": Scheinwerfer zu schnell");
    });
    // 1.7.8 Kameras: Drehrate und Ende des Fokus.
    h.cams.forEach((c, i) => {
      assert(Math.abs(angleDiff(c.angle, cams[i].angle)) <= camera.rate + 1e-9, where + ": Kamera zu schnell");
      if (cams[i].focus > 0 && c.focus === 0) focusEnd[i] = h.tick;
    });
  }
  if (h.outcome) stats.outcomes.add(h.outcome);
}

test("Anti-Camping: die Invarianten 1.7 gelten nach jedem Tick bei zufälligen Eingaben", () => {
  for (const map of mapKeys) for (let seed = 1; seed <= 40; seed++) play(map, seed * 7919);
  // Der Zufall muss die kritischen Fälle wirklich getroffen haben.
  assert(stats.ticks > 8000, "nur " + stats.ticks + " Ticks");
  assert(stats.locks > 100 && stats.resets > 0, "Türen " + stats.locks + ", Rücksetzungen " + stats.resets);
  for (const reason of ["Abkühlen", "Schon zu", "Max. 2 Türen", "Würde Weg abschneiden"])
    assert(stats.rejected.has(reason), "nie abgelehnt: " + reason);
  assert(stats.focus > 20 && stats.patterns > 50 && stats.alarms > 0 && stats.jams > 0, JSON.stringify(stats));
});

test("Kamera-Fokus: auch ein Störsender umgeht die Abklingzeit nicht", () => {
  const h = new Heist(players(2), () => {}, () => true, { thief: 1, manual: true });
  h.command(0, h.id, 1, { type: "begin" });
  while (h.phase === "brief") h.step();
  h.command(2, h.id, 1, { type: "focus", camera: "K1", angle: 3 });
  assert(h.cams[0].focus > 0);
  h.step();
  h.command(1, h.id, 1, { type: "jam", target: "K1" });
  assert.equal(h.cams[0].focus, 0);
  let ticks = 0;
  const view = () => h.view(0) as HeistPublic;
  while (ticks < 300) {
    h.command(2, h.id, 1, { type: "focus", camera: "K1", angle: 3 });
    if (view().cams[0].focus > 0) break;
    h.step();
    ticks++;
  }
  assert.equal(ticks, camera.focusCool);
});
