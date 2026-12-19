// Lampionjagd: Zero-Leak-Grundtest (Spec Kapitel 4, M1): Beweis 1 (Sichtbarkeit) und Beweis 5 (Schema), dazu die
// Frequenzregel und die Nichtinterferenz der Handys. Der vollständige Beweis folgt mit Meilenstein 4.
import test from "node:test";
import assert from "node:assert/strict";
import {
  briefTicks,
  distEvery,
  grid,
  meters,
  opaque,
  sees,
  type HuntChaserView,
  type HuntHostView,
  type HuntRunnerView,
} from "../src/shared/hunt.ts";
import { Hunt } from "../src/server/hunt.ts";
import { seeded } from "../src/server/tavern/rng.ts";

// Whitelists: Ein neues Feld muss hier bewusst eingetragen werden. Zahl der Ebenen und Namen sind Teil des Beweises.
const base = {
  id: 1, arena: 1, phase: 1, round: 1, rounds: 1, tick: 1, seconds: 1, paused: 1, waited: 1, outcome: 1, caught: 1, next: 1, role: 1,
  members: { seat: 1, name: 1, character: 1, runner: 1, points: 1 },
  star: { state: 1, left: 1 },
};
const open = {
  ...base,
  chasers: { seat: 1, slot: 1, x: 1, z: 1, yaw: 1, speed: 1, pose: 1, zone: 1, online: 1 },
  events: { id: 1, tick: 1, kind: 1, seat: 1 },
  watchers: 1,
  setup: { runner: 1, random: 1, seconds: 1, manual: 1, rotation: 1, hints: 1 },
  board: { seat: 1, points: 1, round: 1 },
  ready: 1,
  reveal: { x: 1, z: 1 },
};
const schema = {
  host: { ...open, runner: { x: 1, z: 1, yaw: 1, speed: 1, pose: 1, by: 1 }, meters: { seat: 1, m: 1 } },
  watch: open,
  runner: { ...open, self: { x: 1, z: 1, yaw: 1 } },
  chaser: {
    ...base,
    self: { seat: 1, slot: 1, zone: 1, pose: 1, left: 1, hereCool: 1, online: 1, meters: 1 },
  },
};
type Shape = { [key: string]: Shape | number };
function conforms(value: unknown, shape: Shape | number | undefined, path: string) {
  if (Array.isArray(value)) return value.forEach((v) => conforms(v, shape, path + "[]"));
  if (!value || typeof value !== "object") return assert.equal(shape, 1, path + ": Wert statt Objekt erlaubt?");
  assert(typeof shape === "object", "unerwartetes Objekt " + path);
  for (const [key, child] of Object.entries(value)) {
    assert(key in shape, "Feld nicht erlaubt: " + path + "." + key);
    if (child !== undefined) conforms(child, shape[key], path + "." + key);
  }
}
const wire = (v: unknown) => JSON.parse(JSON.stringify(v));

type Run = { f: number; team: number; prey: number; still?: boolean };
// Eine Runde mit zufälligen Wegen; jeder Takt wird über `look` geprüft. Sitz 1 läuft, 2..f+1 jagen, der letzte schaut zu.
function simulate({ f, team, prey, still }: Run, look: (s: { game: Hunt; offline: Set<number>; frames: number }) => void) {
  const seats = Array.from({ length: f }, (_, i) => i + 2);
  const people = Array.from({ length: f + 2 }, (_, i) => ({ seat: i + 1, name: "S" + (i + 1), character: i % 8 }));
  const offline = new Set<number>();
  const count = { frames: 0 };
  const game = new Hunt(people.slice(0, f + 1), () => count.frames++, (s) => !offline.has(s), {
    runner: 1, timer: false, rng: seeded(prey), seconds: 120, manual: true,
  }, [f + 2], () => people);
  game.command(0, game.id, 1, { type: "begin" });
  const hunt = seeded(team),
    flee = seeded(prey + 1000);
  const aims = new Map<number, [number, number]>();
  for (let i = 0; i < briefTicks + 120 * 20 && (game.phase === "brief" || game.phase === "chase"); i++) {
    const before = count.frames;
    for (const seat of seats) {
      if (hunt.int(14) === 0) aims.set(seat, [(hunt.int(160) - 80) / 100, -hunt.int(60) / 100]);
      const a = aims.get(seat);
      if (a) game.stick(seat, game.id, 1, a[0], a[1]);
      if (hunt.int(50) === 0) game.command(seat, game.id, 1, { type: "leap" });
      if (!still && hunt.int(600) === 0) offline.has(seat) ? offline.delete(seat) : offline.add(seat);
    }
    if (flee.int(16) === 0) {
      const a = flee.int(628) / 100;
      aims.set(1, [Math.cos(a), Math.sin(a)]);
    }
    const a = aims.get(1);
    if (a) game.stick(1, game.id, 1, a[0], a[1]);
    game.stick(1, game.id, 1, 5, 5); // Ungültiges bleibt folgenlos
    game.command(1, game.id, 1, { type: "leap" });
    assert.equal(count.frames, before, "Eingaben erzeugen keinen Frame");
    game.step();
    assert.equal(count.frames, before + 1, "genau ein Frame je Takt");
    look({ game, offline, frames: count.frames });
  }
  return game;
}

test("Sichtbarkeit: Läuferposition genau dann am Host, wenn eine verbundene Fängerfigur ihn sieht, mit exaktem by", () => {
  const g = grid("garten");
  const light = opaque(g, true);
  for (const f of [1, 2, 3, 4]) {
    let shown = 0,
      hidden = 0,
      partial = 0;
    for (const seed of [1, 2, 3, 4, 5, 6])
      simulate({ f, team: seed, prey: seed * 13 }, ({ game, offline }) => {
        const raw = game.view(0) as HuntHostView;
        const host = wire(raw) as HuntHostView;
        if (game.phase === "brief") {
          assert(!("runner" in host) && !("meters" in host), "Vorphase verrät nichts");
          return;
        }
        if (game.phase !== "chase") return;
        const self = (game.view(1) as HuntRunnerView).self!;
        const expected = host.chasers
          .filter((c) => !offline.has(c.seat) && sees(c, self, f, light))
          .map((c) => c.seat);
        if (expected.length) {
          shown++;
          if (expected.length < f) partial++;
          assert.deepEqual(host.runner!.by, expected);
          assert.deepEqual([host.runner!.x, host.runner!.z], [self.x, self.z]);
        } else {
          hidden++;
          assert(!("runner" in host), "Läufer im Payload, obwohl ihn niemand sieht");
        }
      });
    assert(shown > 150 && hidden > 150, `f=${f}: sichtbar ${shown}, verborgen ${hidden}`);
    if (f > 1) assert(partial > 100, "Fälle, in denen nur ein Teil der Fänger ihn sieht: " + partial);
  }
});

test("Schema: Whitelist je Rolle, Meter nur beim Host und beim Eigentümer, Ereignisse ohne Koordinaten", () => {
  let events = 0;
  for (const f of [1, 4]) {
    const last = new Map<number, number | undefined>();
    const game = simulate({ f, team: 21, prey: 5 }, ({ game, offline }) => {
      for (let seat = 0; seat <= f + 2; seat++) {
        const v = wire(game.view(seat));
        assert.equal(v.role, seat === 0 ? "host" : seat === 1 ? "runner" : seat === f + 2 ? "watch" : "chaser");
        conforms(v, schema[v.role as keyof typeof schema], v.role);
      }
      if (game.phase !== "chase") return;
      const host = game.view(0) as HuntHostView;
      events += host.events.length;
      const self = (game.view(1) as HuntRunnerView).self!;
      assert(!("reveal" in wire(host)));
      for (const c of host.chasers) {
        const own = (game.view(c.seat) as HuntChaserView).self;
        const m = host.meters!.find((x) => x.seat === c.seat)?.m;
        assert.equal(own.meters, m);
        if (offline.has(c.seat)) assert.equal(m, undefined);
        else if (game.elapsed % distEvery === 0) assert.equal(m, meters(Math.hypot(c.x - self.x, c.z - self.z)));
        else if (last.get(c.seat) !== undefined && m !== undefined) assert.equal(m, last.get(c.seat), "Meter nur alle 5 Takte");
        last.set(c.seat, m);
      }
    });
    // Ab der Auflösung ist die Route für Host, Läufer und Zuschauer öffentlich, nie für die Fänger-Handys.
    while (game.phase !== "finished") game.step();
    for (const seat of [0, 1, f + 2]) assert(wire(game.view(seat)).reveal.length > 1);
    assert(!("reveal" in wire(game.view(2))));
    conforms(wire(game.view(0)), schema.host, "host");
    conforms(wire(game.view(2)), schema.chaser, "chaser");
  }
  assert(events > 100);
});

test("Handys hängen nicht vom Läufer ab: andere Wege, bytegleiche Fänger- (ohne Meter) und Zuschauer-Payloads", () => {
  const record = (prey: number) => {
    const out: { chasers: string; watch: string; m: string; seen: boolean }[] = [];
    simulate({ f: 2, team: 3, prey, still: true }, ({ game }) => {
      if (game.phase !== "chase" && game.phase !== "brief") return;
      const pads = [2, 3].map((s) => wire(game.view(s)) as HuntChaserView);
      const m = pads.map((p) => p.self.meters).join();
      for (const p of pads) delete p.self.meters;
      const plain = (v: unknown) => JSON.stringify(v).replaceAll(game.id, "ID");
      out.push({ chasers: plain(pads), watch: plain(game.view(4)), m, seen: !!(game.view(0) as HuntHostView).runner });
    });
    return out;
  };
  const a = record(1),
    b = record(2);
  const n = Math.min(a.length, b.length);
  assert(n > briefTicks + 200, "Takte bis zum ersten Fang: " + n);
  let differs = 0,
    seen = 0;
  for (let i = 0; i < n; i++) {
    assert.equal(a[i].chasers, b[i].chasers, "Takt " + i);
    assert.equal(a[i].watch, b[i].watch, "Takt " + i);
    if (a[i].m !== b[i].m) differs++;
    if (a[i].seen !== b[i].seen) seen++;
  }
  assert(differs > 50 && seen > 0, `die Läufe unterscheiden sich wirklich: ${differs} Takte, ${seen} mit anderer Sicht`);
});
