// Lampionjagd: Zero-Leak-Grundtest (Spec Kapitel 4, M1 und M2): Beweis 1 (Sichtbarkeit) und Beweis 5 (Schema), dazu die
// Frequenzregel, die Nichtinterferenz der Handys und die Felder aus Meilenstein 2 (Stern, Ruf, Zonen-Hinweise, Zeitlupe,
// Klänge). Der vollständige Beweis folgt mit Meilenstein 4.
import test from "node:test";
import assert from "node:assert/strict";
import { cues, mood } from "../src/client/hunt/cues.ts";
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
  type HuntWatchView,
} from "../src/shared/hunt.ts";
import { Hunt } from "../src/server/hunt.ts";
import { seeded } from "../src/server/tavern/rng.ts";

// Whitelists: Ein neues Feld muss hier bewusst eingetragen werden. Zahl der Ebenen und Namen sind Teil des Beweises.
const base = {
  id: 1, arena: 1, phase: 1, round: 1, rounds: 1, tick: 1, seconds: 1, paused: 1, waited: 1, outcome: 1, caught: 1, next: { round: 1, runner: 1, cast: 1, watchers: 1 }, role: 1,
  members: { seat: 1, name: 1, character: 1, runner: 1, points: 1 },
  star: { state: 1, left: 1 },
};
const open = {
  ...base,
  chasers: { seat: 1, slot: 1, x: 1, z: 1, yaw: 1, speed: 1, pose: 1, zone: 1, online: 1 },
  events: { id: 1, tick: 1, kind: 1, seat: 1, zone: 1 },
  banner: { text: 1, ticks: 1 },
  watchers: 1,
  setup: { runner: 1, random: 1, seconds: 1, manual: 1, rotation: 1, hints: 1 },
  board: { seat: 1, points: 1, round: 1 },
  ready: 1,
  reveal: { x: 1, z: 1 },
};
const schema = {
  host: {
    ...open,
    runner: { x: 1, z: 1, yaw: 1, speed: 1, pose: 1, by: 1 },
    meters: { seat: 1, m: 1 },
    replay: { runner: 1, chasers: { seat: 1, at: 1 } },
  },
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

type Run = {
  f: number;
  team: number;
  prey: number;
  still?: boolean;
  hints?: boolean;
  star?: boolean; // Läufer steuert ab der Halbzeit zur Mitte
};
// Eine Runde mit zufälligen Wegen; jeder Takt wird über `look` geprüft. Sitz 1 läuft, 2..f+1 jagen, der letzte schaut zu.
function simulate({ f, team, prey, still, hints, star }: Run, look: (s: { game: Hunt; offline: Set<number>; frames: number }) => void) {
  const seats = Array.from({ length: f }, (_, i) => i + 2);
  const people = Array.from({ length: f + 2 }, (_, i) => ({ seat: i + 1, name: "S" + (i + 1), character: i % 8 }));
  const offline = new Set<number>();
  const count = { frames: 0 };
  const game = new Hunt(people.slice(0, f + 1), () => count.frames++, (s) => !offline.has(s), {
    runner: 1, timer: false, rng: seeded(prey), seconds: 120, manual: true, hints,
    rotation: false, // Einzelrunde: Die Serien-Vorschau prüft hunt-m3.test.ts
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
      if (hunt.int(90) === 0) game.command(seat, game.id, 1, { type: "here" });
      if (!still && hunt.int(600) === 0) offline.has(seat) ? offline.delete(seat) : offline.add(seat);
    }
    if (flee.int(16) === 0) {
      const a = flee.int(628) / 100;
      aims.set(1, [Math.cos(a), Math.sin(a)]);
    }
    const a = aims.get(1);
    if (a) game.stick(1, game.id, 1, a[0], a[1]);
    if (star && game.star.state === "on") {
      const me = (game.view(1) as HuntRunnerView).self!;
      const d = Math.hypot(16 - me.x, 11 - me.z);
      game.stick(1, game.id, 1, (16 - me.x) / d, (11 - me.z) / d);
    }
    game.stick(1, game.id, 1, 5, 5); // Ungültiges bleibt folgenlos
    game.command(1, game.id, 1, { type: "leap" });
    game.command(1, game.id, 1, { type: "here" });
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
    let taken = false;
    simulate({ f: 2, team: 3, prey, still: true, hints: false }, ({ game }) => {
      // Ab einer Stern-Aufnahme dürfen sich die Läufe unterscheiden: Sie ist bewusst öffentlich (Spec 1.7).
      taken ||= game.star.state === "held";
      if (taken || (game.phase !== "chase" && game.phase !== "brief")) return;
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

const plainHost = (g: HuntHostView) => {
  const { runner, meters: m, ...rest } = wire(g);
  return rest;
};

test("Host: Stern, Ruf und Ansagen sind ohne Sicht, Kontakt und Aufnahme bytegleich bei verschiedenen Läuferwegen", () => {
  const record = (prey: number) => {
    const out: { open: string; seen: boolean; stars: string }[] = [];
    let free = true;
    simulate({ f: 2, team: 9, prey, still: true, hints: false }, ({ game }) => {
      const g = game.view(0) as HuntHostView;
      if (g.star.state === "held" || g.phase === "result") free = false;
      if (free) out.push({ open: JSON.stringify(plainHost(g)).replaceAll(g.id, "ID"), seen: !!g.runner, stars: g.star.state });
    });
    return out;
  };
  let compared = 0,
    starred = 0,
    called = 0;
  for (const [x, y] of [[1, 2], [3, 4], [5, 6], [7, 8]]) {
    const a = record(x),
      b = record(y);
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      assert.equal(a[i].open, b[i].open, "Takt " + i);
      compared++;
      if (a[i].stars === "soon" || a[i].stars === "on") starred++;
      if (a[i].open.includes('"hier"')) called++;
    }
  }
  assert(compared > 1000 && starred > 50 && called > 100, [compared, starred, called].join());
});

test("M2-Felder: Zone nur im Zonen-Hinweis, Ruf nennt die eigene Zone, Zeitlupe erst nach dem Fang und nur am Host", () => {
  const count = { zone: 0, hier: 0, abprall: 0, held: 0, replay: 0 };
  for (const f of [1, 2, 3])
    for (const prey of [2, 11, 17, 23, 29, 31, 37, 41]) {
      let last = 0;
      const game = simulate({ f, team: prey * 3, prey, star: true }, ({ game }) => {
        const host = wire(game.view(0)) as HuntHostView;
        const chaserPads = host.chasers.map((c) => wire(game.view(c.seat)) as HuntChaserView);
        // Fänger-Handys erfahren weder Ereignisse noch Ansagen.
        for (const p of chaserPads) assert(!("events" in p) && !("banner" in p) && !("replay" in p) && !("runner" in p));
        if (host.phase === "brief" || host.phase === "chase")
          for (let seat = 0; seat <= f + 2; seat++) assert(!/"(replay|reveal)"/.test(JSON.stringify(game.view(seat))), "zu früh");
        if (host.star.state === "held") count.held++;
        for (const e of host.events) {
          if (e.id <= last) continue;
          last = e.id;
          for (const key of Object.keys(e)) assert(["id", "tick", "kind", "seat", "zone"].includes(key));
          assert.notEqual(e.seat, 1, "Ereignisse nennen nie den Läufer");
          if (e.kind === "zone") {
            count.zone++;
            assert.equal(e.seat, undefined);
          } else if (e.kind === "hier") {
            count.hier++;
            assert.equal(e.zone, host.chasers.find((c) => c.seat === e.seat)!.zone);
          } else assert.equal(e.zone, undefined, e.kind);
          if (e.kind === "abprall") count.abprall++;
        }
      });
      if (game.outcome !== "gefangen") continue;
      const host = wire(game.view(0)) as HuntHostView;
      count.replay++;
      conforms(host, schema.host, "host");
      assert(host.replay!.runner.length <= 24 * 3 && host.replay!.runner.length % 3 === 0);
      for (let seat = 1; seat <= f + 2; seat++) assert(!("replay" in wire(game.view(seat))), "Zeitlupe nur am Host");
    }
  assert(Object.values(count).every((n) => n > 0), JSON.stringify(count));
});

test("Klänge: Schritte des Läufers nur bei gesendeter Position, alles andere unabhängig vom verborgenen Läufer", () => {
  let hidden = 0,
    steps = 0,
    total = 0;
  for (const prey of [1, 4, 6, 8]) {
    let prev: HuntHostView | undefined;
    simulate({ f: 2, team: prey, prey, star: true }, ({ game }) => {
      const g = wire(game.view(0)) as HuntHostView;
      const list = cues(prev, g);
      total += list.length;
      const step = list.some((c) => c.kind === "laeuferschritt");
      if (step) steps++;
      if (!g.runner) {
        hidden++;
        assert(!step, "Schritte eines unsichtbaren Läufers");
      }
      // Ohne die Läuferposition ändert sich nur sein eigener Schritt, nie ein anderer Klang oder die Musik.
      const blind = { ...g };
      delete blind.runner;
      assert.deepEqual(cues(prev, blind), list.filter((c) => c.kind !== "laeuferschritt"));
      assert.deepEqual(mood(blind), mood(g));
      prev = g;
    });
  }
  assert(hidden > 300 && steps > 20 && total > 500, [hidden, steps, total].join());
});

test("Zuschauer sehen Stern und Ansagen, aber weder Läufer noch Meter", () => {
  let stars = 0;
  simulate({ f: 2, team: 5, prey: 4, star: true }, ({ game }) => {
    const w = wire(game.view(4)) as HuntWatchView;
    assert.equal(w.role, "watch");
    assert(!("runner" in w) && !("meters" in w) && !("self" in w) && !("replay" in w));
    if (w.star.state !== "none") stars++;
  });
  assert(stars > 0);
});
