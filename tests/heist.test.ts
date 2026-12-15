import test from "node:test";
import assert from "node:assert/strict";
import {
  bundles,
  chargesFor,
  clearLine,
  crackTicks,
  depth,
  grid,
  inCone,
  lockTicks,
  opaque,
  tile,
  tps,
  width,
  type HeistPublic,
  type HeistThief,
} from "../src/shared/heist.ts";
import { maps } from "../src/shared/heistMaps.ts";
import { findPath, reachable } from "../src/server/heistPath.ts";
import { Heist } from "../src/server/heist.ts";

const players = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    seat: i + 1,
    name: "S" + (i + 1),
    character: i,
  }));

function game(n = 3, online = () => true) {
  let frames = 0;
  const h = new Heist(players(n), () => frames++, online, {
    thief: 1,
    manual: true,
  });
  return { h, frames: () => frames };
}
function begin(h: Heist, entry = 0) {
  h.command(0, h.id, 1, { type: "begin" });
  h.command(1, h.id, 1, { type: "entry", entry });
  for (let i = 0; i < 12 * tps; i++) h.step();
  assert.equal(h.phase, "heist");
}
const thief = (h: Heist) => h.view(1) as HeistThief;
function run(h: Heist, ticks: number) {
  for (let i = 0; i < ticks && h.phase === "heist"; i++) h.step();
}

test("Grundriss: Maße, Vitrinen, Schächte und Erreichbarkeit", () => {
  for (const key of Object.keys(maps) as (keyof typeof maps)[]) {
    const g = grid(key);
    assert.equal(g.def.rows.length, depth);
    for (const row of g.def.rows) assert.equal(row.length, width);
    assert.equal(g.vitrines.length, 5);
    assert.equal(g.def.exhibits.length, 5);
    assert(g.exits.length >= 2);
    assert(g.entries.length >= 2 && g.entries.length <= 3);
    const walk = (c: number, r: number) => !"#v".includes(tile(g, c, r));
    for (const e of g.entries) {
      const seen = reachable(e, walk);
      for (const x of g.exits) assert(seen[x.row * width + x.col]);
      for (const v of g.vitrines)
        assert(
          [
            [0, 1],
            [0, -1],
            [1, 0],
            [-1, 0],
          ].some(([dc, dr]) => seen[(v.row + dr) * width + v.col + dc]),
        );
    }
  }
});

test("A* ist deterministisch und schneidet keine Wandecken", () => {
  const g = grid("galerie");
  const walk = (c: number, r: number) => !"#v".includes(tile(g, c, r));
  const a = findPath({ col: 16, row: 1 }, { col: 3, row: 13 }, walk)!;
  const b = findPath({ col: 16, row: 1 }, { col: 3, row: 13 }, walk)!;
  assert.deepEqual(a, b);
  let prev = { col: 16, row: 1 };
  for (const c of a) {
    const dc = c.col - prev.col,
      dr = c.row - prev.row;
    assert(Math.abs(dc) <= 1 && Math.abs(dr) <= 1);
    if (dc && dr) assert(walk(prev.col + dc, prev.row) && walk(prev.col, prev.row + dr));
    assert(walk(c.col, c.row));
    prev = c;
  }
  assert.equal(findPath({ col: 1, row: 1 }, { col: 0, row: 0 }, walk), undefined);
  assert.deepEqual(findPath({ col: 1, row: 1 }, { col: 1, row: 1 }, walk), []);
});

test("Sichtlinien: Wand blockiert, Glas nicht, geschlossene Tür blockiert, Ecken konservativ", () => {
  const g = grid("galerie");
  let closed = false;
  const solid = opaque(g, () => closed);
  // Durch die Westwand der Rotunde: blockiert.
  assert.equal(clearLine(5.5, 5.5, 10.5, 5.5, solid), false);
  // Durch die offene Tür (8,3).
  assert.equal(clearLine(5.5, 3.5, 10.5, 3.5, solid), true);
  closed = true;
  assert.equal(clearLine(5.5, 3.5, 10.5, 3.5, solid), false);
  // Vitrine (11,2) ist aus Glas.
  assert.equal(clearLine(10.5, 2.5, 13.5, 2.5, solid), true);
  // Exakt durch eine Ecke neben einer Wand: blockiert, symmetrisch.
  assert.equal(clearLine(2.5, 6.5, 4.5, 8.5, solid), false);
  assert.equal(clearLine(4.5, 8.5, 2.5, 6.5, solid), false);
  const light = { x: 1.2, z: 7.5, angle: -Math.PI / 2 };
  assert.equal(inCone(light, 1.5, 3.5, solid), true);
  assert.equal(inCone(light, 6.5, 3.5, solid), false); // außerhalb des Winkels
  assert.equal(inCone(light, 1.5, 12.5, solid), false); // hinter dem Licht
});

test("Ladungen und Stationen skalieren mit der Spielerzahl", () => {
  assert.deepEqual([2, 3, 4, 5, 6].map(chargesFor), [2, 3, 3, 4, 4]);
  assert.deepEqual(bundles(1), [["S1", "S2", "K", "T", "L", "W"]]);
  assert.deepEqual(bundles(2), [["S1", "S2", "K"], ["T", "L", "W"]]);
  assert.deepEqual(bundles(3), [["S1", "S2"], ["K", "L"], ["T", "W"]]);
  assert.deepEqual(bundles(4), [["S1"], ["S2", "K"], ["T", "L"], ["W"]]);
  assert.deepEqual(bundles(5), [["S1"], ["S2"], ["K"], ["T", "L"], ["W"]]);
  for (let n = 1; n <= 5; n++) {
    const b = bundles(n);
    assert.equal(b.length, n);
    assert.deepEqual([...b.flat()].sort(), ["K", "L", "S1", "S2", "T", "W"]);
  }
});

test("Setup: nur der Host stellt ein, Dieb-Ladungen nach Teilnehmerzahl", () => {
  const { h } = game(2);
  h.command(1, h.id, 1, { type: "seconds", seconds: 240 });
  assert.equal(h.setup.seconds, 180);
  h.command(0, h.id, 1, { type: "seconds", seconds: 999 });
  h.command(0, h.id, 1, { type: "target", target: 4 });
  h.command(0, h.id, 1, { type: "thief", seat: 2 });
  h.command(0, h.id, 1, { type: "thief", seat: 9 });
  assert.equal(h.setup.seconds, 180);
  assert.equal(h.setup.target, 4);
  assert.equal(h.thief, 2);
  h.command(0, h.id, 1, { type: "begin" });
  assert.equal(h.phase, "brief");
  assert.equal(h.charges, 2);
  assert.deepEqual(h.assignment.get(2), undefined);
  assert.deepEqual(h.assignment.get(1), ["S1", "S2", "K", "T", "L", "W"]);
});

test("Dieb schleicht mit fester Geschwindigkeit, knackt Vitrinen und flieht", () => {
  const { h } = game(3);
  h.command(0, h.id, 1, { type: "target", target: 2 });
  begin(h, 0); // Einstieg (16,1) in der Gemäldegalerie
  // Scheinwerfer weg vom Dieb drehen.
  h.command(2, h.id, 1, { type: "aim", light: "S1", angle: Math.PI / 2 });
  h.command(2, h.id, 1, { type: "aim", light: "S2", angle: Math.PI / 2 });
  const start = thief(h).self!;
  h.command(1, h.id, 1, { type: "route", to: [[19, 1]] });
  h.step();
  assert.ok(Math.abs(thief(h).self!.x - start.x - 0.2) < 1e-6, "2 Kacheln/s");
  // Gemälde (20,3) knacken, Zugang (19,3) oder (20,2).
  h.command(1, h.id, 1, { type: "route", to: [[20, 3]] });
  run(h, 30);
  assert.equal(h.loot.filter(Boolean).length, 0);
  run(h, crackTicks + 5);
  assert.equal(h.loot[2], true);
  assert.equal(h.view(0).pings.at(-1)?.kind, "glas");
  // Diamant (11,2) über Tür (15,3).
  h.command(1, h.id, 1, { type: "route", to: [[11, 2]] });
  run(h, 12 * tps);
  assert.equal(h.loot[0], true);
  assert.equal(h.exitOpen, true);
  h.command(1, h.id, 1, { type: "route", to: [[22, 1]] });
  run(h, 15 * tps);
  assert.equal(h.outcome, "escaped");
  const host = h.view(0) as HeistPublic;
  assert.equal(host.phase, "result");
  assert(host.reveal && host.reveal.length > 10);
  assert.equal(host.members.find((m) => m.seat === 1)!.points, 5);
});

test("Spot-Lock kostet Ladungen und führt bei 0 zur Festnahme", () => {
  const { h } = game(2);
  begin(h, 1); // Einstieg (7,14) Eingangshalle
  // Licht S1 (1.2, 7.5) nach Süden auf die Eingangshalle.
  h.command(1, h.id, 1, { type: "route", to: [[1, 12]] });
  run(h, 6 * tps);
  h.command(2, h.id, 1, { type: "aim", light: "S1", angle: Math.atan2(12.5 - 7.5, 1.5 - 1.2) });
  run(h, 45);
  const v = h.view(0);
  assert(v.exposed, "im Kegel live sichtbar");
  assert(v.pings.some((p) => p.kind === "sicht"));
  run(h, lockTicks * 3 + 2 * 20);
  assert.equal(h.charges, 0);
  run(h, lockTicks + 25);
  assert.equal(h.outcome, "caught");
  assert.equal(h.members.find((m) => m.seat === 2)!.points, 2);
});

test("Türen: max. 2, Auto-Öffnen, Abklingzeit, Erreichbarkeit und Zurücksetzen in der Tür", () => {
  const { h } = game(2);
  begin(h, 1);
  const lock = (door: number) => h.command(2, h.id, 1, { type: "lock", door });
  // Türen: 0 (8,3) 1 (15,3) 2 (4,7) 3 (19,7) 4 (8,11) 5 (15,11)
  assert.equal(h.canLock(0), undefined);
  lock(0);
  // (8,3) + (8,11) würde den Westflügel abtrennen.
  assert.equal(h.canLock(4), "Würde Weg abschneiden");
  lock(4);
  assert.equal(h.doors[4].state, "open");
  lock(1);
  assert.equal(h.canLock(5), "Max. 2 Türen");
  lock(5);
  assert.equal(h.doors[5].state, "open");
  run(h, 10 * tps);
  assert.equal(h.doors[0].state, "cooldown");
  assert.equal(h.canLock(0), "Abkühlen");
  run(h, 12 * tps);
  assert.equal(h.doors[0].state, "open");
  // Dieb in Tür (8,11) – wird zurückgesetzt.
  h.command(1, h.id, 1, { type: "route", to: [[8, 11]] });
  run(h, 5 * tps);
  assert.deepEqual(
    [Math.floor(thief(h).self!.x), Math.floor(thief(h).self!.z)],
    [8, 11],
  );
  const before = h.view(0);
  lock(4);
  assert.equal(h.doors[4].state, "closing");
  const self = thief(h).self!;
  assert.notEqual(Math.floor(self.x), 8);
  h.step();
  // Für Host und Sicherheit sieht das Schließen aus wie jedes andere.
  assert.equal(h.view(0).exposed, before.exposed);
});

test("Dieb offline pausiert, Host kann abbrechen; Sicherheit wird nach 8 s umverteilt", () => {
  const on = new Set([0, 1, 2, 3]);
  const { h } = game(3, () => true);
  const online = (seat: number) => on.has(seat);
  (h as unknown as { online: typeof online }).online = online;
  begin(h, 0);
  assert.deepEqual(h.assignment.get(2), ["S1", "S2", "K"]);
  on.delete(3);
  run(h, 7 * tps);
  assert.deepEqual(h.assignment.get(3), ["T", "L", "W"]);
  run(h, 2 * tps);
  assert.deepEqual(h.assignment.get(2), ["S1", "S2", "K", "T", "L", "W"]);
  on.add(3);
  h.step();
  assert.deepEqual(h.assignment.get(3), ["T", "L", "W"]);
  const left = h.left;
  on.delete(1);
  h.step();
  h.step();
  assert.equal(h.view(0).paused, "dieb");
  assert.equal(h.left, left, "Timer steht während der Pause");
  h.command(0, h.id, 1, { type: "abort" });
  assert.equal(h.outcome, "aborted");
  assert(h.members.every((m) => m.points === 0));
});

// Anti-Cheat ---------------------------------------------------------------------
const secretKeys = ['"self"', '"route"', '"waypoints"', '"entry"', '"entries"', '"ownDecoys"', '"decoys"', '"jams"'];
function scrub(v: HeistPublic, id: string) {
  return JSON.stringify(v).replaceAll(id, "ID");
}

test("Nichtinterferenz: verschiedene verborgene Routen ergeben bytegleiche öffentliche Views", () => {
  const routes = [
    [[16, 5]],
    [[20, 1], [17, 2]],
  ] as [number, number][][];
  const runs = routes.map((to) => {
    const { h, frames } = game(4);
    begin(h, 0);
    // Gleiche öffentliche Eingaben in beiden Welten.
    h.command(2, h.id, 1, { type: "aim", light: "S1", angle: -Math.PI / 2 });
    h.command(2, h.id, 1, { type: "aim", light: "S2", angle: Math.PI / 2 });
    const f0 = frames();
    h.command(1, h.id, 1, { type: "route", to });
    h.command(1, h.id, 1, { type: "sprint", on: false });
    assert.equal(frames(), f0, "Dieb-Kommandos erzeugen keinen Frame");
    const log: string[][] = [];
    for (let t = 0; t < 8 * tps; t++) {
      if (t === 20) h.command(4, h.id, 1, { type: "lock", door: 3 });
      h.step();
      assert.equal(thief(h).exposed, undefined);
      assert.equal(thief(h).pings.length, 0);
      log.push([0, 2, 3, 4, 9].map((seat) => scrub(h.view(seat) as HeistPublic, h.id)));
    }
    assert.notDeepEqual(thief(h).self, undefined);
    return { log, frames: frames(), self: thief(h).self };
  });
  assert.notDeepEqual(runs[0].self, runs[1].self);
  assert.equal(runs[0].frames, runs[1].frames);
  assert.deepEqual(runs[0].log, runs[1].log);
});

test("Wertsuche: geheime Felder und Koordinaten erscheinen nie in öffentlichen Payloads", () => {
  const { h } = game(6);
  h.command(0, h.id, 1, { type: "random" });
  begin(h, 1);
  const thiefSeat = h.thief;
  const others = [0, ...h.members.map((m) => m.seat).filter((s) => s !== thiefSeat), 8];
  const plan: [number, number][][] = [[[3, 12]], [[11, 11]], [[3, 3]], [[20, 9]], [[16, 1]]];
  let exposedTicks = 0;
  for (let t = 0; t < 60 * tps && h.phase === "heist"; t++) {
    if (t % (12 * tps) === 0)
      h.command(thiefSeat, h.id, 1, { type: "route", to: plan[(t / (12 * tps)) % plan.length] });
    if (t % 37 === 0)
      h.command(thiefSeat, h.id, 1, { type: "sprint", on: t % 74 === 0 });
    if (t % 15 === 0) {
      for (const m of h.members)
        if (m.seat !== thiefSeat)
          for (const light of ["S1", "S2"] as const)
            h.command(m.seat, h.id, 1, { type: "aim", light, angle: (t / 50) % 6.28 });
      for (const m of h.members)
        if (m.seat !== thiefSeat) h.command(m.seat, h.id, 1, { type: "lock", door: (t / 15) % 6 });
    }
    h.step();
    const secret = (h.view(thiefSeat) as HeistThief).self!;
    const coords = [secret.x, secret.z].map(String).filter((s) => s.includes("."));
    for (const seat of others) {
      const v = h.view(seat) as HeistPublic;
      assert.notEqual(v.role, "thief");
      // Wachen laufen nur öffentlichen Befehlen nach (Nichtinterferenz-Test); ihre Kachelmitten
      // (x.5) würden zufällig mit Dieb-Koordinaten kollidieren.
      const json = JSON.stringify({ ...v, guards: undefined });
      for (const key of secretKeys) assert(!json.includes(key), seat + key);
      if (!v.exposed) {
        for (const c of coords)
          assert(!new RegExp("[:,\\[]" + c.replace(".", "\\.") + "[,}\\]]").test(json), "Koordinate " + c);
      } else exposedTicks++;
    }
  }
  assert(exposedTicks > 0, "Szenario enthält auch Erfassungen");
});
