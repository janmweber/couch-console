import test from "node:test";
import assert from "node:assert/strict";
import {
  bundles,
  chargesFor,
  clearLine,
  depth,
  fan,
  grid,
  guardCount,
  inCone,
  laserCrossed,
  laserLive,
  laserMid,
  mapKeys,
  maxPlayers,
  opaque,
  roomOf,
  tile,
  tps,
  width,
  camera as camRules,
  type HeistPublic,
  type HeistThief,
  type Station,
} from "../src/shared/heist.ts";
import { maps } from "../src/shared/heistMaps.ts";
import { findPath, reachable } from "../src/server/heistPath.ts";
import { planRound } from "../src/server/heistRotation.ts";
import { Heist } from "../src/server/heist.ts";

type Person = { seat: number; name: string; character: number };
const people = (n: number, from = 1): Person[] =>
  Array.from({ length: n }, (_, i) => ({ seat: from + i, name: "S" + (from + i), character: i % 8 }));

type Options = {
  n?: number;
  watchers?: number[];
  map?: "galerie" | "tresor";
  rotation?: boolean;
  thief?: number;
  offline?: Set<number>;
  extra?: () => Person[];
};
function make({ n = 3, watchers = [], map, rotation, thief = 1, offline = new Set(), extra }: Options = {}) {
  let frames = 0;
  const cast = people(n);
  const everyone = () => [...cast, ...watchers.map((s) => ({ seat: s, name: "S" + s, character: s % 8 })), ...(extra?.() ?? [])];
  const h = new Heist(
    cast,
    () => frames++,
    (seat) => !offline.has(seat),
    { thief, manual: true, map, rotation },
    watchers,
    everyone,
  );
  return { h, frames: () => frames, offline };
}
const cmd = (h: Heist, seat: number, c: Record<string, unknown>) => h.command(seat, h.id, h.round, c);
function begin(h: Heist, entry = 0) {
  cmd(h, 0, { type: "begin" });
  assert.equal(h.phase, "brief");
  cmd(h, h.thief, { type: "entry", entry });
  for (let i = 0; i < 12 * tps; i++) h.step();
  assert.equal(h.phase, "heist");
}
function run(h: Heist, ticks: number) {
  for (let i = 0; i < ticks && h.phase === "heist"; i++) h.step();
}
const pub = (h: Heist, seat: number) => h.view(seat) as HeistPublic;
const thiefView = (h: Heist) => h.view(h.thief) as HeistThief;
const secretKeys = ['"self"', '"route"', '"waypoints"', '"entry"', '"entries"', '"ownDecoys"', '"decoys"', '"jams"'];
const scrub = (v: unknown, id: string) => JSON.stringify(v).replaceAll(id, "ID");

// --- Stations-Verteilung -------------------------------------------------------------------------

test("Stationen: 2 bis 6 Teilnehmer bekommen genau die Spec-Bündel, jede Station genau einmal", () => {
  const expected: Station[][][] = [
    [["S1", "S2", "K", "T", "L", "W"]],
    [["S1", "S2", "K"], ["T", "L", "W"]],
    [["S1", "S2"], ["K", "L"], ["T", "W"]],
    [["S1"], ["S2", "K"], ["T", "L"], ["W"]],
    [["S1"], ["S2"], ["K"], ["T", "L"], ["W"]],
  ];
  for (let n = 2; n <= 6; n++) {
    for (const map of mapKeys) {
      const { h } = make({ n, map });
      begin(h);
      const team = h.members.filter((m) => m.seat !== h.thief);
      assert.equal(team.length, n - 1);
      assert.deepEqual(
        team.map((m) => h.assignment.get(m.seat)),
        expected[n - 2],
        n + " Spieler auf " + map,
      );
      assert.deepEqual(h.assignment.get(h.thief), undefined, "Der Dieb hat keine Station");
      assert.deepEqual([...[...h.assignment.values()].flat()].sort(), ["K", "L", "S1", "S2", "T", "W"]);
      assert.equal(h.charges, chargesFor(n));
      assert.equal(h.guards.length, guardCount(n));
      // Die öffentliche Sicht nennt die Stationen jedes Sicherheitsspielers (für Handy und TV).
      const v = pub(h, 0);
      assert.deepEqual(
        v.members.filter((m) => !m.thief).map((m) => m.stations),
        expected[n - 2],
      );
    }
  }
  assert.deepEqual(bundles(5).map((b) => b.length), [1, 1, 1, 2, 1]);
});

test("Wachen: eine bei bis zu 3 Sicherheitsspielern, zwei ab 4; Eigentümer steuert alle", () => {
  for (const map of mapKeys) {
    for (let n = 2; n <= 6; n++) {
      const { h } = make({ n, map });
      begin(h);
      assert.equal(h.guards.length, n - 1 >= 4 ? 2 : 1, n + " Spieler");
      const owner = h.members.find((m) => h.assignment.get(m.seat)?.includes("W"))!;
      assert.notEqual(owner.seat, h.thief);
      // Nur der Wachen-Besitzer darf eine Wache schicken, auch wenn es zwei sind.
      const other = h.members.find((m) => m.seat !== h.thief && m.seat !== owner.seat);
      const goal = h.guards[0].cell.col === 3 ? [4, 2] : [3, 2];
      if (other) {
        cmd(h, other.seat, { type: "send", guard: 0, to: goal });
        assert.equal(h.guards[0].mode, "patrol", "fremde Station wird still ignoriert");
      }
      cmd(h, owner.seat, { type: "send", guard: h.guards.length - 1, to: goal });
      assert.equal(h.guards.at(-1)!.mode, "go");
    }
  }
});

test("Sieben und mehr Spieler: sechs spielen, der Rest schaut zu – mit rein öffentlicher Projektion", () => {
  for (const total of [7, 8]) {
    const watchers = Array.from({ length: total - 6 }, (_, i) => 7 + i);
    const { h } = make({ n: 6, watchers, rotation: true });
    assert.equal(h.members.length, maxPlayers);
    assert.deepEqual(h.watchers, watchers);
    begin(h, 1);
    for (let t = 0; t < 40; t++) {
      cmd(h, h.thief, { type: "route", to: [[3 + (t % 9), 3 + (t % 5)]] });
      cmd(h, h.thief, { type: "sprint", on: t % 2 === 0 });
      h.step();
      const host = pub(h, 0);
      for (const seat of watchers) {
        const spec = pub(h, seat);
        assert.equal(spec.role, "spectator");
        const json = JSON.stringify(spec);
        for (const key of secretKeys) assert(!json.includes(key), "Zuschauer erhielt " + key);
        // Zuschauer sehen exakt die Host-Projektion, nur mit ihrer Rolle.
        assert.equal(scrub(spec, h.id), scrub({ ...host, role: "spectator" }, h.id));
      }
      const sec = h.members.find((m) => m.seat !== h.thief)!;
      assert.equal(scrub({ ...pub(h, sec.seat), role: "x" }, h.id), scrub({ ...host, role: "x" }, h.id));
      assert.deepEqual(host.watchers, watchers);
    }
    // Zuschauer haben nie Rechte: Befehle werden still verworfen.
    const before = scrub(pub(h, 0), h.id);
    for (const seat of watchers) {
      cmd(h, seat, { type: "lock", door: 0 });
      cmd(h, seat, { type: "aim", light: "S1", angle: 0.3 });
      cmd(h, seat, { type: "route", to: [[3, 3]] });
    }
    assert.equal(scrub(pub(h, 0), h.id), before);
  }
});

test("Zuschauer-Ansicht im Setup, Brief und Ergebnis enthält nie geheime Felder oder die Dieb-Position", () => {
  const { h } = make({ n: 6, watchers: [7], rotation: true });
  const frames: string[] = [];
  const grab = () => frames.push(JSON.stringify(pub(h, 7)));
  grab();
  begin(h, 0);
  for (let i = 0; i < 8 * tps; i++) {
    cmd(h, h.thief, { type: "route", to: [[19, 2]] });
    h.step();
    grab();
    if (h.phase !== "heist") break;
  }
  cmd(h, 0, { type: "abort" });
  grab();
  for (const json of frames) for (const key of secretKeys) assert(!json.includes(key), key);
  // Erst im Ergebnis gibt es die Spur; vorher nicht.
  assert(frames.slice(0, -1).every((f) => !f.includes('"reveal":[')));
});

test("Besetzung im Setup: Host setzt Spieler auf die Bank und holt sie zurück, Dieb bleibt gesetzt", () => {
  const { h } = make({ n: 6, watchers: [7], thief: 2 });
  cmd(h, 3, { type: "watch", seat: 4, on: true });
  assert.equal(h.members.length, 6, "Spieler dürfen die Besetzung nicht ändern");
  cmd(h, 0, { type: "watch", seat: 2, on: true });
  assert.equal(h.members.length, 6, "der Dieb kann nicht aussetzen");
  cmd(h, 0, { type: "watch", seat: 6, on: false });
  assert.equal(h.members.length, 6, "die Besetzung ist voll");
  cmd(h, 0, { type: "watch", seat: 5, on: true });
  assert.deepEqual(h.members.map((m) => m.seat), [1, 2, 3, 4, 6]);
  assert.deepEqual(h.watchers, [5, 7]);
  assert.equal(h.guards.length, 2);
  cmd(h, 0, { type: "watch", seat: 7, on: false });
  assert.deepEqual(h.members.map((m) => m.seat), [1, 2, 3, 4, 6, 7]);
  cmd(h, 0, { type: "watch", seat: 99, on: true });
  cmd(h, 0, { type: "watch", seat: 1.5, on: true });
  cmd(h, 0, { type: "watch", seat: 1, on: "ja" });
  assert.equal(h.members.length, 6);
  // Nach dem Start sind die Plätze fest.
  begin(h, 0);
  cmd(h, 0, { type: "watch", seat: 4, on: true });
  assert.equal(h.members.length, 6);
});

test("Spätbeitritt: Im Setup rückt er in die Besetzung nach, später schaut er zu und rotiert ein", () => {
  const extra: Person[] = [];
  const { h } = make({ n: 3, rotation: true, extra: () => extra });
  extra.push({ seat: 4, name: "Neu", character: 2 });
  h.sync();
  assert.deepEqual(h.members.map((m) => m.seat), [1, 2, 3, 4]);
  begin(h, 0);
  extra.push({ seat: 5, name: "Spät", character: 3 });
  h.sync();
  assert.deepEqual(h.members.map((m) => m.seat), [1, 2, 3, 4]);
  assert.deepEqual(h.watchers, [5]);
  assert.equal(pub(h, 5).role, "spectator");
  assert.equal(pub(h, 5).board.find((b) => b.seat === 5)?.role, "watch");
});

// --- Zweiter Grundriss ------------------------------------------------------------------------------

const walkable = (g: ReturnType<typeof grid>) => (c: number, r: number) => !"#v".includes(tile(g, c, r));

test("Juwelen-Tresor: Maße, 5 Vitrinen, Schächte, Türen und Zugänge", () => {
  const g = grid("tresor");
  assert.equal(g.def.rows.length, depth);
  for (const row of g.def.rows) assert.equal(row.length, width);
  assert.equal(g.vitrines.length, 5);
  assert.equal(g.def.exhibits.length, 5);
  assert.equal(g.exits.length, 3, "drei Fluchtschächte");
  assert(g.entries.length >= 2 && g.entries.length <= 3);
  assert.equal(g.doors.length, 6);
  assert(g.def.lasers.length > maps.galerie.lasers.length, "mehr Laser als die Galerie");
  assert(g.def.cameras.length < maps.galerie.cameras.length, "weniger Kameras als die Galerie");
  const walk = walkable(g);
  // Rand ist Wand, jede Vitrine hat einen begehbaren Nachbarn.
  for (let c = 0; c < width; c++) assert.equal(tile(g, c, 0) + tile(g, c, depth - 1), "##");
  for (let r = 0; r < depth; r++) assert.equal(tile(g, 0, r) + tile(g, width - 1, r), "##");
  for (const v of g.vitrines)
    assert([[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dc, dr]) => walk(v.col + dc, v.row + dr)));
  // Eine Vitrine pro Exponat-Art, alle fünf verschieden.
  assert.equal(new Set(g.def.exhibits).size, 5);
  // Jede Tür steckt in einer Wand (links/rechts oder oben/unten Wand).
  for (const d of g.doors) {
    const ew = tile(g, d.col - 1, d.row) === "#" && tile(g, d.col + 1, d.row) === "#";
    const ns = tile(g, d.col, d.row - 1) === "#" && tile(g, d.col, d.row + 1) === "#";
    assert(ew !== ns, "Tür " + d.col + "," + d.row);
  }
  // Licht, Kameras, Wachen stehen auf Boden; Lichter nicht auf Schächten.
  for (const s of g.def.spotlights) assert(walk(Math.floor(s.x), Math.floor(s.z)) && ".".includes(tile(g, Math.floor(s.x), Math.floor(s.z))));
  for (const c of g.def.cameras) assert.equal(tile(g, Math.floor(c.x), Math.floor(c.z)), ".");
  for (const c of g.def.guards) assert.equal(tile(g, c.col, c.row), ".");
});

test("Beide Karten: jeder Raum hat mindestens zwei Zugänge, alle Räume sind benannt und überlappungsfrei", () => {
  for (const key of mapKeys) {
    const g = grid(key);
    const walk = walkable(g);
    const rooms = g.def.rooms;
    assert.equal(new Set(rooms.map((r) => r.name)).size, rooms.length);
    for (const r of rooms) {
      const inside = (c: number, rw: number) => c >= r.c0 && c <= r.c1 && rw >= r.r0 && rw <= r.r1;
      let gates = 0;
      for (let rw = r.r0; rw <= r.r1; rw++)
        for (let c = r.c0; c <= r.c1; c++) {
          if (!walk(c, rw)) continue;
          for (const [dc, dr] of [[0, 1], [0, -1], [1, 0], [-1, 0]])
            if (!inside(c + dc, rw + dr) && walk(c + dc, rw + dr)) gates++;
        }
      assert(gates >= 2, key + ": " + r.name + " hat " + gates + " Zugänge");
    }
    for (const [i, a] of rooms.entries())
      for (const b of rooms.slice(i + 1))
        assert(a.c1 < b.c0 || b.c1 < a.c0 || a.r1 < b.r0 || b.r1 < a.r0, a.name + " überlappt " + b.name);
    // Jede begehbare Kachel gehört zu einem benannten Raum (kein "Durchgang" außer Türen und Bögen).
    for (let rw = 0; rw < depth; rw++)
      for (let c = 0; c < width; c++)
        if (walk(c, rw) && !"DA".includes(tile(g, c, rw))) assert.notEqual(roomOf(g, c, rw), "Durchgang", key + " " + c + "," + rw);
  }
});

test("Tresor: von jedem Einstieg sind alle Vitrinen und Ausgänge per A* erreichbar, deterministisch und ohne Eckenschneiden", () => {
  const g = grid("tresor");
  const walk = walkable(g);
  const goals = [...g.exits, ...g.vitrines.flatMap((v) => [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dc, dr]) => ({ col: v.col + dc, row: v.row + dr })).filter((c) => walk(c.col, c.row)))];
  for (const e of g.entries) {
    const seen = reachable(e, walk);
    for (const v of g.vitrines) assert([[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dc, dr]) => seen[(v.row + dr) * width + v.col + dc]));
    for (const x of g.exits) assert(seen[x.row * width + x.col]);
    for (const goal of goals) {
      const a = findPath(e, goal, walk);
      assert(a, "kein Weg von " + e.col + "," + e.row + " nach " + goal.col + "," + goal.row);
      assert.deepEqual(findPath(e, goal, walk), a);
      let prev = e;
      for (const c of a) {
        const dc = c.col - prev.col,
          dr = c.row - prev.row;
        assert(Math.abs(dc) <= 1 && Math.abs(dr) <= 1 && walk(c.col, c.row));
        if (dc && dr) assert(walk(prev.col + dc, prev.row) && walk(prev.col, prev.row + dr));
        prev = c;
      }
    }
  }
});

test("Tresor: Sichtlinien durch Wand, Glas und Tür; Kegel enden an Wänden", () => {
  const g = grid("tresor");
  let closed = false;
  const solid = opaque(g, () => closed);
  // Nordgang (offen) ist frei, die Tresorwand blockiert.
  assert.equal(clearLine(2.5, 2.5, 10.5, 2.5, solid), true);
  assert.equal(clearLine(5.5, 2.5, 5.5, 5.5, solid), false);
  // Tür (11,3): offen frei, geschlossen blockiert (Zugang zum Tresorraum).
  assert.equal(clearLine(11.5, 2.5, 11.5, 5.5, solid), true);
  closed = true;
  assert.equal(clearLine(11.5, 2.5, 11.5, 5.5, solid), false);
  closed = false;
  // Vitrine (10,5) ist aus Glas.
  assert.equal(clearLine(9.5, 5.5, 11.5, 5.5, solid), true);
  // Scheinwerfer S1 (NW-Ecke) leuchtet den Nordgang aus, S2 steht in der Statuenkammer.
  const [s1, s2] = g.def.spotlights;
  assert.equal(inCone({ x: s1.x, z: s1.z, angle: s1.angle }, 9.5, 1.5, solid), true);
  assert.equal(inCone({ x: s1.x, z: s1.z, angle: s1.angle }, 12.5, 1.5, solid), false, "außer Reichweite");
  assert.equal(inCone({ x: s1.x, z: s1.z, angle: 0 }, 5.5, 5.5, solid), false, "hinter der Wand");
  assert.equal(inCone({ x: s2.x, z: s2.z, angle: s2.angle }, 19.5, 5.5, solid), true);
  assert.equal(inCone({ x: s2.x, z: s2.z, angle: s2.angle }, 12.5, 5.5, solid), false);
  // Kamera K1 deckt den Tresorraum diagonal ab (Reichweite 6, ±22°).
  const k = g.def.cameras[0];
  assert.equal(inCone({ x: k.x, z: k.z, angle: k.base }, 10.5, 8.5, solid, camRules.range, camRules.half), true);
  assert.equal(inCone({ x: k.x, z: k.z, angle: k.base }, 14.5, 10.5, solid, camRules.range, camRules.half), false);
  // Der Fächer überschreitet nirgends eine Wand: Endpunkte liegen in begehbaren Kacheln.
  for (const light of [{ x: s1.x, z: s1.z, angle: Math.PI / 2 }, { x: s2.x, z: s2.z, angle: Math.PI }, { x: k.x, z: k.z, angle: k.base }]) {
    for (const p of fan(light, solid, 24)) {
      const c = Math.floor(p.x - Math.cos(Math.atan2(p.z - light.z, p.x - light.x)) * 0.01),
        r = Math.floor(p.z - Math.sin(Math.atan2(p.z - light.z, p.x - light.x)) * 0.01);
      assert.notEqual(tile(g, c, r), "#");
    }
  }
});

test("Tresor: Laser-Kanten liegen quer zu einem begehbaren Gang, Ping-Kachel ist begehbar", () => {
  const g = grid("tresor");
  const walk = walkable(g);
  assert.deepEqual([...new Set(g.def.lasers.map((l) => l.group))].sort(), ["A", "B"]);
  assert(g.def.lasers.filter((l) => l.group === "A").length >= 2 && g.def.lasers.filter((l) => l.group === "B").length >= 2);
  assert.equal(new Set(g.def.lasers.map((l) => l.id)).size, g.def.lasers.length);
  for (const l of g.def.lasers) {
    const mid = laserMid(l);
    assert(walk(mid.col, mid.row), l.id + " Ping-Kachel " + mid.col + "," + mid.row);
    assert.notEqual(roomOf(g, mid.col, mid.row), "Durchgang");
    // Beide Seiten der Kante an der Mitte sind begehbar (sonst wäre es ein Laser in der Wand).
    const [dc, dr] = l.axis === "h" ? [0, 1] : [1, 0];
    assert(walk(mid.col + dc, mid.row + dr), l.id + " Gegenseite");
    // Die Kante spannt den Gang voll: an beiden Enden folgt Wand oder Spannweite endet an Wänden.
    const ends = l.axis === "h"
      ? [tile(g, l.from - 1, l.at - 1), tile(g, l.to, l.at - 1)]
      : [tile(g, l.at - 1, l.from - 1), tile(g, l.at - 1, l.to)];
    assert(ends.every((t) => t === "#" || t === "D"), l.id + " Enden " + ends.join(""));
    // Überquerung beider Richtungen zählt genau einmal.
    const [x0, z0, x1, z1] = l.axis === "h" ? [mid.col + 0.5, l.at - 0.5, mid.col + 0.5, l.at + 0.5] : [l.at - 0.5, mid.row + 0.5, l.at + 0.5, mid.row + 0.5];
    assert.equal(laserCrossed(l, x0, z0, x1, z1), true);
    assert.equal(laserCrossed(l, x1, z1, x0, z0), true);
  }
  // Nie A und B zugleich scharf – auf dem Tresor über viele Takte.
  const { h } = make({ n: 3, map: "tresor" });
  begin(h);
  for (let t = 0; t < 400; t++) {
    h.step();
    if (h.phase !== "heist") break;
    const live = g.def.lasers.filter((l, i) => laserLive(l, i, h.laser)).map((l) => l.group);
    assert(new Set(live).size <= 1, "A und B gleichzeitig");
  }
});

test("Tresor: Laser-Überquerung löst Ping auf der Kantenmitte und Alarm im richtigen Raum aus", () => {
  const { h } = make({ n: 2, map: "tresor" });
  begin(h, 1); // Einstieg (1,11), Westgang
  cmd(h, 2, { type: "laser", pattern: "B" });
  run(h, 12);
  assert.equal(h.laser.live, "B");
  cmd(h, 1, { type: "route", to: [[1, 6]] });
  run(h, 5 * tps);
  const ping = pub(h, 0).pings.find((p) => p.kind === "laser");
  assert(ping, "Laser-Ping");
  assert.deepEqual([ping.col, ping.row, ping.room], [2, 7, "Westgang"]);
  assert.match(pub(h, 0).alarm?.text ?? "", /WESTGANG/);
  // Gruppe A (L1 im Nordgang) ist aus: Dort bleibt es still.
  const lastLaser = Math.max(...pub(h, 0).pings.filter((p) => p.kind === "laser").map((p) => p.id));
  cmd(h, 1, { type: "route", to: [[1, 1]] });
  run(h, 5 * tps);
  assert(pub(h, 0).pings.filter((p) => p.kind === "laser").every((p) => p.id <= lastLaser), "kein neuer Laser-Ping");
});

test("Tresor: Türen halten die Anti-Camping-Invarianten", () => {
  const { h } = make({ n: 2, map: "tresor" });
  begin(h, 1);
  // Türen: 0 (11,3) Nord · 1 (3,6) West · 2 (8,7) West/Tresor · 3 (15,8) Tresor/Ost · 4 (20,9) Ost · 5 (12,12) Süd
  assert.deepEqual(h.g.doors.map((d) => [d.col, d.row]), [[11, 3], [3, 6], [8, 7], [15, 8], [20, 9], [12, 12]]);
  for (let i = 0; i < 6; i++) assert.equal(h.canLock(i), undefined, "einzeln ist jede Tür erlaubt: " + i);
  cmd(h, 2, { type: "lock", door: 1 });
  assert.equal(h.doors[1].state, "closing");
  // (3,6) + (8,7) würde das Gemäldekabinett abschneiden: abgelehnt, mit denselben Gründen für alle.
  assert.equal(h.canLock(2), "Würde Weg abschneiden");
  cmd(h, 2, { type: "lock", door: 2 });
  assert.equal(h.doors[2].state, "open");
  assert.equal(h.canLock(0), undefined);
  cmd(h, 2, { type: "lock", door: 0 });
  assert.equal(h.canLock(5), "Max. 2 Türen");
  run(h, 10 * tps);
  assert.equal(h.doors[1].state, "cooldown");
  assert.equal(h.canLock(1), "Abkühlen");
  run(h, 12 * tps);
  // Tresor nur über die Seitentüren abriegeln: Nord- und Südtür zu ist erlaubt (Seiten bleiben offen).
  cmd(h, 2, { type: "lock", door: 0 });
  cmd(h, 2, { type: "lock", door: 5 });
  assert.equal(h.doors[5].state, "closing");
  // Fluchtschächte und Vitrinen bleiben von jedem Punkt erreichbar.
  const walk = h.walk;
  for (const e of h.g.entries) {
    const seen = reachable(e, walk);
    for (const x of h.g.exits) assert(seen[x.row * width + x.col]);
  }
});

test("Tresor: Wachen finden per A* einen Umweg um gesperrte Türen", () => {
  const { h } = make({ n: 5, map: "tresor" });
  begin(h, 1);
  const w = h.guards[1]; // Start (12,9) im Tresorraum
  assert.deepEqual([w.cell.col, w.cell.row], [12, 9]);
  cmd(h, 2, { type: "lock", door: 0 });
  // Welcher Sicherheitsspieler Türen hat, entscheidet die Tabelle – nimm den richtigen.
  const doorOwner = h.members.find((m) => h.assignment.get(m.seat)?.includes("T"))!;
  const guardOwner = h.members.find((m) => h.assignment.get(m.seat)?.includes("W"))!;
  cmd(h, doorOwner.seat, { type: "lock", door: 5 });
  cmd(h, guardOwner.seat, { type: "send", guard: 1, to: [12, 2] }); // Nordgang
  assert.equal(w.mode, "go");
  const door = (i: number) => h.g.doors[i];
  let arrived = false;
  for (let t = 0; t < 400 && h.phase === "heist"; t++) {
    h.step();
    for (const i of [0, 5]) if (h.doors[i].state === "closing" || h.doors[i].state === "locked") assert(!(w.cell.col === door(i).col && w.cell.row === door(i).row), "Wache steht in geschlossener Tür");
    if ((w.mode as string) === "patrol" && w.cell.row <= 2) {
      arrived = true;
      break;
    }
  }
  assert(arrived, "die Wache erreicht den Nordgang über Seitentüren");
});

test("Tresor: vollständiger Durchlauf – zwei Vitrinen knacken und durch einen Schacht entkommen", () => {
  const { h } = make({ n: 3, map: "tresor" });
  cmd(h, 0, { type: "target", target: 2 });
  begin(h, 0); // Einstieg (22,4), Ostgang
  // Team: Seat 2 = S1 S2, Seat 3 = K L → Laser auf B, damit der Weg durch den Tresorraum (L5) frei ist.
  cmd(h, 3, { type: "laser", pattern: "B" });
  // Wache weit weg, Scheinwerfer von der Route abwenden.
  cmd(h, 2, { type: "aim", light: "S2", angle: 0 });
  // Die Wache (Seat 3: Türen, Laser, Wachen) weg vom Nordgang schicken, sonst läuft der Dieb in sie hinein.
  cmd(h, 3, { type: "send", guard: 0, to: [2, 13] });
  cmd(h, 1, { type: "route", to: [[10, 5], [13, 10]] });
  run(h, 75 * tps);
  assert.equal(h.loot[0], true, "Diamant (10,5)");
  assert.equal(h.loot[3], true, "Krone (13,10)");
  assert.equal(h.exitOpen, true);
  cmd(h, 1, { type: "route", to: [[22, 8]] });
  run(h, 40 * tps);
  assert.equal(h.outcome, "escaped");
  const v = pub(h, 0);
  assert.equal(v.map, "tresor");
  assert.equal(v.board.find((b) => b.seat === 1)?.gain, 5);
  assert(v.reveal && v.reveal.length > 20);
});

test("Kartenwahl: nur der Host im Setup, Zustand passt zur Karte, ungültige Werte werden verworfen", () => {
  const { h } = make({ n: 3 });
  assert.equal(pub(h, 0).map, "galerie");
  cmd(h, 2, { type: "map", map: "tresor" });
  assert.equal(h.map, "galerie");
  cmd(h, 0, { type: "map", map: "keller" });
  cmd(h, 0, { type: "map", map: 7 });
  assert.equal(h.map, "galerie");
  cmd(h, 0, { type: "map", map: "tresor" });
  assert.equal(h.map, "tresor");
  const v = pub(h, 0);
  assert.equal(v.map, "tresor");
  assert.equal(v.doors.length, 6);
  assert.equal(v.lights.length, 2);
  assert.equal(v.cams.length, 1);
  assert.equal(v.loot.length, 5);
  assert.equal(h.guards.length, 1);
  begin(h);
  cmd(h, 0, { type: "map", map: "galerie" });
  assert.equal(h.map, "tresor", "nach dem Start ist die Karte fest");
});

// --- Rotation ------------------------------------------------------------------------------------

test("planRound: jeder genau einmal Dieb, Zuschauer rotieren deterministisch ein", () => {
  for (const total of [2, 3, 4, 6, 7, 8]) {
    const pool = Array.from({ length: total }, (_, i) => i + 1);
    let cast = pool.slice(0, Math.min(6, total));
    const thieves: number[] = [1];
    const idle = new Map<number, number>(pool.map((s) => [s, cast.includes(s) ? 0 : 1]));
    const seen: string[] = [];
    for (let round = 2; round <= total; round++) {
      const plan = planRound({ pool, online: () => true, cast, thieves, idle: (s) => idle.get(s) ?? 0 });
      assert(plan, "Runde " + round);
      assert(!thieves.includes(plan.thief), "niemand zweimal Dieb");
      assert(plan.cast.includes(plan.thief));
      assert(plan.cast.length <= maxPlayers && plan.cast.length >= 2);
      assert.deepEqual([...plan.cast, ...plan.watchers].sort((a, b) => a - b), pool);
      // Deterministisch.
      assert.deepEqual(planRound({ pool, online: () => true, cast, thieves, idle: (s) => idle.get(s) ?? 0 }), plan);
      seen.push(plan.thief + ":" + plan.cast.join(""));
      thieves.push(plan.thief);
      for (const s of pool) idle.set(s, plan.cast.includes(s) ? 0 : (idle.get(s) ?? 0) + 1);
      cast = plan.cast;
    }
    assert.deepEqual([...thieves].sort((a, b) => a - b), pool, total + " Spieler");
    assert.equal(
      planRound({ pool, online: () => true, cast, thieves, idle: (s) => idle.get(s) ?? 0 }),
      undefined,
      "danach ist die Serie zu Ende",
    );
    if (total === 8) assert.deepEqual(seen, ["7:234567", "8:234568", "2:234568", "3:234568", "4:234568", "5:234568", "6:234568"]);
  }
});

test("planRound: Offline-Spieler fehlen in der Besetzung, die Serie endet ohne Online-Kandidaten", () => {
  const pool = [1, 2, 3, 4];
  const base = { pool, cast: pool, thieves: [1], idle: () => 0 };
  const plan = planRound({ ...base, online: (s) => s !== 2 })!;
  assert.equal(plan.thief, 3);
  assert.deepEqual(plan.cast, [1, 3, 4]);
  assert.equal(planRound({ ...base, online: (s) => s === 1 || s === 2, thieves: [1, 2] }), undefined);
  assert.equal(planRound({ ...base, online: (s) => s === 2 }), undefined, "allein kann niemand spielen");
});

function finishRound(h: Heist, how: "abort" | "timeout") {
  assert.equal(h.phase as string, "brief");
  if (how === "abort") cmd(h, 0, { type: "abort" });
  else {
    cmd(h, h.thief, { type: "entry", entry: 0 });
    for (let i = 0; i < 12 * tps; i++) h.step();
    // Scheinwerfer wegdrehen, damit der Dieb ungestört bis zum Zeitablauf wartet.
    const owner = h.members.find((m) => h.assignment.get(m.seat)?.includes("S1"))!;
    cmd(h, owner.seat, { type: "aim", light: "S1", angle: 0 });
    for (let i = 0; i < 200 * tps && h.phase === "heist"; i++) h.step();
  }
  assert.equal(h.phase, "result");
  for (let i = 0; i < 8 * tps && !h.ready; i++) h.step();
  assert.equal(h.ready, true);
}

test("Rotation: vier Spieler, jeder genau einmal Dieb, Punkte summieren sich, Ende nach der letzten Runde", () => {
  const { h } = make({ n: 4, rotation: true, thief: 1 });
  cmd(h, 0, { type: "begin" });
  const id = h.id;
  const order: number[] = [];
  const frames: string[] = [];
  for (let round = 1; round <= 4; round++) {
    assert.equal(h.round, round);
    assert.equal(h.id, id, "eine Spielinstanz für die ganze Serie");
    assert.equal(pub(h, 0).rounds, 4);
    order.push(h.thief);
    finishRound(h, round % 2 ? "timeout" : "abort");
    for (const seat of [0, 2, 3, 4]) frames.push(JSON.stringify(h.view(seat)));
    const v = pub(h, 0);
    assert.equal(v.phase, round < 4 ? "result" : "finished");
    assert.equal(v.ready, true);
    if (round < 4) {
      assert.deepEqual(v.next?.round, round + 1);
      assert.equal(v.next?.thief, round + 1, "nach Sitz");
      // Nur der Host darf weiter, und nur mit der richtigen Rundennummer.
      cmd(h, round === 1 ? 2 : h.thief, { type: "next" });
      assert.equal(h.round, round);
      h.command(0, h.id, round + 7, { type: "next" });
      assert.equal(h.round, round);
      cmd(h, 0, { type: "next" });
      assert.equal(h.phase, "brief");
      assert.equal(h.round, round + 1);
      assert.equal(h.thief, round + 1);
      // Frischer Zustand: nichts aus der Vorrunde bleibt hängen.
      const b = pub(h, 0);
      assert.deepEqual([b.loot.some(Boolean), b.exitOpen, b.pings.length, b.outcome, b.reveal, b.alarm, b.exposed, b.timeLeft], [false, false, 0, undefined, undefined, undefined, undefined, undefined]);
      assert.equal(b.charges, chargesFor(4));
      assert(b.doors.every((d) => d.state === "open"));
      assert.equal((h.view(h.thief) as HeistThief).route.length, 0);
      assert.equal(h.view(round).role, "security", "der frühere Dieb ist jetzt Sicherheit");
    } else {
      assert.equal(v.next, undefined);
      assert.equal(h.phase, "finished", "nach der letzten Runde endet die Serie");
    }
  }
  assert.deepEqual(order, [1, 2, 3, 4]);
  assert.deepEqual([...h.thieves].sort(), [1, 2, 3, 4]);
  // Runde 1 (Dieb 1) und 3 (Dieb 3) endeten mit Zeitablauf (+1 je Sicherheit), 2 und 4 mit Abbruch (keine Punkte).
  const pts = Object.fromEntries(pub(h, 0).board.map((b) => [b.seat, b.points]));
  assert.deepEqual(pts, { 1: 1, 2: 2, 3: 1, 4: 2 }, "Serienstand");
  assert(h.leavable());
  for (const f of frames) for (const key of secretKeys) if (!f.includes('"role":"thief"')) assert(!f.includes(key), key);
});

test("Rotation aus: nach einer Runde ist Schluss, 'next' wird ignoriert", () => {
  const { h } = make({ n: 3, rotation: false });
  cmd(h, 0, { type: "begin" });
  finishRound(h, "abort");
  assert.equal(h.phase, "finished");
  assert.equal(pub(h, 0).next, undefined);
  assert.equal(pub(h, 0).rounds, 1);
  cmd(h, 0, { type: "next" });
  assert.equal(h.round, 1);
});

test("Rotation mit Zuschauern: Warteschlange rückt ein, Serienpunkte bleiben, alle genau einmal Dieb", () => {
  const { h } = make({ n: 6, watchers: [7, 8], rotation: true, thief: 1 });
  cmd(h, 0, { type: "begin" });
  assert.deepEqual(pub(h, 0).board.map((b) => b.role), ["thief", "security", "security", "security", "security", "security", "watch", "watch"]);
  assert.equal(pub(h, 0).rounds, 8);
  const casts: string[] = [];
  const gained: number[] = [];
  for (let round = 1; round <= 8; round++) {
    casts.push(h.thief + ":" + h.members.map((m) => m.seat).join(""));
    assert(h.members.length <= 6);
    assert.equal(pub(h, h.thief).role, "thief");
    // Wer nicht in der Besetzung ist, sieht die öffentliche Projektion.
    for (const seat of h.watchers) assert.equal(pub(h, seat).role, "spectator");
    finishRound(h, round % 2 ? "timeout" : "abort");
    // Punkte dieser Runde: Zeitablauf 1, Festnahme 2 je Sicherheit, Abbruch 0 (der Dieb stiehlt hier nichts).
    gained.push(h.outcome === "caught" ? 10 : h.outcome === "timeout" ? 5 : 0);
    if (round < 8) cmd(h, 0, { type: "next" });
  }
  assert.deepEqual(casts, ["1:123456", "7:234567", "8:234568", "2:234568", "3:234568", "4:234568", "5:234568", "6:234568"]);
  assert.deepEqual([...h.thieves].sort(), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(h.phase, "finished");
  const board = pub(h, 0).board;
  assert.equal(board.length, 8, "Zuschauer stehen im Endstand");
  // Seat 8 war in Runde 2 Zuschauer: sein Stand ist nicht verloren gegangen und kommt aus Runden 3, 5, 7.
  assert.equal(board.reduce((n, b) => n + b.points, 0), gained.reduce((a, b) => a + b, 0));
  assert(board.find((b) => b.seat === 8)!.points >= 0);
});

test("Rotation: Spätbeitritt rotiert ein; abwesender Wunsch-Dieb wird übersprungen", () => {
  const offline = new Set<number>();
  const extra: Person[] = [];
  const { h } = make({ n: 3, rotation: true, offline, extra: () => extra });
  cmd(h, 0, { type: "begin" });
  finishRound(h, "abort");
  extra.push({ seat: 4, name: "Spät", character: 5 });
  offline.add(2);
  h.sync();
  assert.equal(pub(h, 0).rounds, 3, "Seat 2 ist offline und zählt nicht mit, Seat 4 kommt dazu");
  assert.equal(pub(h, 4).role, "spectator");
  assert.equal(pub(h, 0).next?.thief, 3);
  cmd(h, 0, { type: "next" });
  assert.equal(h.thief, 3);
  assert.deepEqual(h.members.map((m) => m.seat), [1, 3, 4], "der Spätbeitritt spielt mit, der Offline-Spieler fehlt");
  assert.equal(pub(h, 4).role, "security");
  finishRound(h, "abort");
  // Seat 4 war noch nicht Dieb; Seat 2 ist offline.
  assert.equal(pub(h, 0).next?.thief, 4);
  cmd(h, 0, { type: "next" });
  finishRound(h, "abort");
  assert.equal(h.phase, "finished", "Seat 2 bleibt unberücksichtigt, solange er offline ist");
});

test("Host kann die Serie nach der Auflösung beenden; vorher nicht", () => {
  const { h } = make({ n: 3, rotation: true });
  cmd(h, 0, { type: "begin" });
  cmd(h, 0, { type: "end" });
  assert.equal(h.phase, "brief");
  cmd(h, 0, { type: "abort" });
  assert.equal(h.leavable(), false, "während der Auflösung noch nicht");
  cmd(h, 0, { type: "end" });
  assert.equal(h.phase, "result");
  for (let i = 0; i < 8 * tps; i++) h.step();
  assert.equal(h.leavable(), true);
  cmd(h, 0, { type: "end" });
  assert.equal(h.phase, "finished");
});

test("Rundenzusammenfassung: Restzeit und Ladungen bleiben für die Auflösung stehen", () => {
  const { h } = make({ n: 2, rotation: true });
  cmd(h, 0, { type: "seconds", seconds: 150 });
  begin(h);
  run(h, 20 * tps);
  cmd(h, 0, { type: "abort" });
  assert.equal(pub(h, 0).timeLeft, undefined, "bei Abbruch gibt es keine Wertung");
  const g = make({ n: 2, rotation: true });
  cmd(g.h, 0, { type: "seconds", seconds: 150 });
  begin(g.h);
  // Sicherheit dreht den Scheinwerfer auf den Dieb, bis er gefangen ist – Restzeit bleibt erhalten.
  cmd(g.h, g.h.thief + 1, { type: "aim", light: "S1", angle: 0 });
  for (let i = 0; i < 150 * tps && g.h.phase === "heist"; i++) g.h.step();
  const v = pub(g.h, 0);
  assert.equal(v.phase, "result");
  assert.equal(v.outcome, "timeout");
  assert.equal(v.timeLeft, 0);
  assert.equal(v.board.find((b) => b.seat === 2)?.gain, 1);
  assert.equal(v.board.find((b) => b.seat === 1)?.gain, 0);
});
