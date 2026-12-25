// Lampionjagd: Zero-Leak-Grundtest (Spec Kapitel 4, M1 und M2): Beweis 1 (Sichtbarkeit) und Beweis 5 (Schema), dazu die
// Frequenzregel, die Nichtinterferenz der Handys und die Felder aus Meilenstein 2 (Stern, Ruf, Zonen-Hinweise, Zeitlupe,
// Klänge). Meilenstein 4 ergänzt Determinismus, Wertsuche über alle Arenen mit Rotation und Zuschauern, die
// Nichtinterferenz je Arena und die Frequenzprüfung (ab „Meilenstein 4“ unten); Socket-Frames: tests/hunt-socket.test.ts.
import test from "node:test";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { cues, mood } from "../src/client/hunt/cues.ts";
import {
  angleDiff,
  briefTicks,
  distEvery,
  grid,
  leap,
  mapKeys,
  meters,
  opaque,
  sees,
  star,
  type HuntChaserView,
  type HuntHostView,
  type HuntArena,
  type HuntRunnerView,
  type HuntWatchView,
} from "../src/shared/hunt.ts";
import { Hunt } from "../src/server/hunt.ts";
import { seeded } from "../src/server/tavern/rng.ts";
import * as proof from "./hunt-proof.ts";

const wire = proof.wire,
  conforms = proof.conforms,
  schema = proof.schema;

type Run = {
  f: number;
  team: number;
  prey: number;
  still?: boolean;
  hints?: boolean;
  star?: boolean; // Läufer steuert ab der Halbzeit zur Mitte
  arena?: HuntArena;
};
// Eine Runde mit zufälligen Wegen; jeder Takt wird über `look` geprüft. Sitz 1 läuft, 2..f+1 jagen, der letzte schaut zu.
function simulate({ f, team, prey, still, hints, star, arena }: Run, look: (s: { game: Hunt; offline: Set<number>; frames: number }) => void) {
  const seats = Array.from({ length: f }, (_, i) => i + 2);
  const people = Array.from({ length: f + 2 }, (_, i) => ({ seat: i + 1, name: "S" + (i + 1), character: i % 8 }));
  const offline = new Set<number>();
  const count = { frames: 0 };
  const game = new Hunt(people.slice(0, f + 1), () => count.frames++, (s) => !offline.has(s), {
    runner: 1, timer: false, rng: seeded(prey), seconds: 120, manual: true, hints, arena,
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
      // Einzelne Fänger fallen aus und kehren zurück; sind alle weg, pausiert die Runde (Team-Pause: tests/hunt-m4.test.ts).
      if (!still && hunt.int(600) === 0) {
        if (offline.has(seat)) offline.delete(seat);
        else if (seats.some((o) => o !== seat && !offline.has(o))) offline.add(seat);
      }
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

// Zielhilfe (Spec 1.5): Springt ein Fänger ab, der den Läufer im Takt davor am Fernseher nah vor sich hatte, darf der
// Sprung von ihm abhängen. Gerechnet wird nur mit der öffentlichen Host-Ansicht. Ab da sind zwei Läufe nicht mehr
// vergleichbar; jede andere Abhängigkeit vom Läufer fällt weiter auf.
function aimWatch() {
  let last: HuntHostView | undefined;
  return (host: HuntHostView) => {
    const before = last;
    last = host;
    const p = before?.runner;
    if (!before || !p) return false;
    return host.chasers.some((c, i) => {
      const o = before.chasers[i];
      const dx = p.x - o.x,
        dz = p.z - o.z;
      const off = Math.abs(angleDiff(Math.atan2(dz, dx), o.yaw));
      const close = Math.hypot(dx, dz) <= leap.aim.reach + 0.01 && off <= leap.aim.cone + 0.01;
      return c.pose === "leap" && o.pose !== "leap" && p.by.includes(c.seat) && close;
    });
  };
}

test("Handys hängen nicht vom Läufer ab: andere Wege, bytegleiche Fänger- (ohne Meter) und Zuschauer-Payloads", () => {
  const record = (team: number, prey: number) => {
    const out: { chasers: string; watch: string; m: string; seen: boolean }[] = [];
    const aimed = aimWatch();
    let taken = false;
    simulate({ f: 2, team, prey, still: true, hints: false }, ({ game }) => {
      // Ab einer Stern-Aufnahme dürfen sich die Läufe unterscheiden: Sie ist bewusst öffentlich (Spec 1.7).
      const targeted = aimed(game.view(0) as HuntHostView);
      taken ||= game.star.state === "held" || targeted;
      if (taken || (game.phase !== "chase" && game.phase !== "brief")) return;
      const pads = [2, 3].map((s) => wire(game.view(s)) as HuntChaserView);
      const m = pads.map((p) => p.self.meters).join();
      for (const p of pads) delete p.self.meters;
      const plain = (v: unknown) => JSON.stringify(v).replaceAll(game.id, "ID");
      out.push({ chasers: plain(pads), watch: plain(game.view(4)), m, seen: !!(game.view(0) as HuntHostView).runner });
    });
    return out;
  };
  let differs = 0,
    seen = 0,
    chased = 0;
  for (const team of [3, 4, 5, 6]) {
    const a = record(team, 1),
      b = record(team, 2);
    const n = Math.min(a.length, b.length);
    chased += n - briefTicks;
    for (let i = 0; i < n; i++) {
      assert.equal(a[i].chasers, b[i].chasers, `Team ${team} Takt ${i}`);
      assert.equal(a[i].watch, b[i].watch, `Team ${team} Takt ${i}`);
      if (a[i].m !== b[i].m) differs++;
      if (a[i].seen !== b[i].seen) seen++;
    }
  }
  assert(chased > 800, "verglichene Takte der Jagd: " + chased);
  assert(differs > 50 && seen > 0, `die Läufe unterscheiden sich wirklich: ${differs} Takte, ${seen} mit anderer Sicht`);
});

const plainHost = (g: HuntHostView) => {
  const { runner, meters: m, ...rest } = wire(g);
  return rest;
};

test("Host: Stern, Ruf und Ansagen sind ohne Sicht, Kontakt und Aufnahme bytegleich bei verschiedenen Läuferwegen", () => {
  const record = (prey: number) => {
    const out: { open: string; seen: boolean; stars: string }[] = [];
    const aimed = aimWatch();
    let free = true;
    simulate({ f: 2, team: 9, prey, still: true, hints: false }, ({ game }) => {
      const g = game.view(0) as HuntHostView;
      if (aimed(g)) free = false;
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

// --- Meilenstein 4: Determinismus, vollständiger Zero-Leak-Beweis über alle Arenen, Nichtinterferenz, Frequenz -----------

// Alle Ansichten einer Runde (und der Auflösung bis zum Endstand) als Folge von Prüfsummen.
function transcript(run: Run) {
  const digests: string[] = [];
  const mark = (game: Hunt) => {
    const h = createHash("sha256");
    for (let seat = 0; seat <= run.f + 2; seat++) h.update(JSON.stringify(game.view(seat)).replaceAll(game.id, "ID") + "|");
    digests.push(h.digest("hex"));
  };
  const game = simulate(run, ({ game }) => mark(game));
  while (game.phase !== "finished") {
    game.step();
    mark(game);
  }
  return digests;
}

test("Determinismus: gleicher Seed und gleiche Eingaben ergeben über eine komplette Runde dieselbe Payload-Folge, auf jeder Arena", () => {
  let ticks = 0;
  for (const arena of mapKeys)
    for (const f of [1, 2, 4]) {
      const run = { f, team: 7 + f, prey: 3 * f, star: true, arena };
      const a = transcript(run),
        b = transcript(run);
      assert.deepEqual(a, b, `${arena} f=${f}`);
      assert(a.length > 200, "Die Runde ist mehr als der Vorsprung: " + a.length);
      ticks += a.length;
      // Ein anderer Läuferseed verändert die Folge: Der Test misst wirklich etwas.
      assert.notDeepEqual(transcript({ ...run, prey: run.prey + 1 }), a);
    }
  assert(ticks > 3000, "geprüfte Takte: " + ticks);
});

// Eine Serie mit Rotation, fünf Spielern und einem Zuschauer, dazu ein später Beitritt in Runde 1. Alle Rollen steuern
// zufällig; der Läufer holt den Stern, Fänger rufen „HIER!“, springen, fallen kurz aus. Jede Ansicht jedes Takts geht
// durch `proof.audit`.
function series(arena: HuntArena, seed: number, rounds: number, tally: proof.Seen & Record<string, number>) {
  const people = Array.from({ length: 6 }, (_, i) => ({ seat: i + 1, name: "S" + (i + 1), character: i % 8 }));
  const offline = new Set<number>();
  const game = new Hunt(people.slice(0, 5), () => {}, (s) => !offline.has(s), { runner: 1, timer: false, rng: seeded(seed), arena, rotation: true }, [6], () => people);
  const team = seeded(seed * 7),
    flee = seeded(seed * 11);
  const aims = new Map<number, [number, number]>();
  game.command(0, game.id, 1, { type: "begin" });
  for (let round = 1; round <= rounds; round++) {
    assert.equal(game.round, round);
    const runner = game.runner;
    const seats = people.map((p) => p.seat).filter((s) => game.members.some((m) => m.seat === s) && s !== runner);
    for (let i = 0; i < 4000 && (game.phase === "brief" || game.phase === "chase"); i++) {
      for (const seat of seats) {
        if (team.int(14) === 0) aims.set(seat, [(team.int(160) - 80) / 100, -team.int(60) / 100]);
        const a = aims.get(seat);
        if (a) game.stick(seat, game.id, round, a[0], a[1]);
        if (team.int(40) === 0) game.command(seat, game.id, round, { type: "leap" });
        if (team.int(70) === 0) game.command(seat, game.id, round, { type: "here" });
        if (team.int(500) === 0) {
          if (offline.has(seat)) offline.delete(seat);
          else if (seats.some((o) => o !== seat && !offline.has(o))) offline.add(seat);
        }
      }
      if (flee.int(16) === 0) {
        const a = flee.int(628) / 100;
        aims.set(runner, [Math.cos(a), Math.sin(a)]);
      }
      const me = (game.view(runner) as HuntRunnerView).self;
      if (me && game.star.state === "on") {
        const d = Math.hypot(star.x - me.x, star.z - me.z);
        game.stick(runner, game.id, round, (star.x - me.x) / d, (star.z - me.z) / d);
      } else if (aims.has(runner)) game.stick(runner, game.id, round, ...aims.get(runner)!);
      if (flee.int(900) === 0) offline.add(runner); // kurzer Ausfall des Läufers …
      else if (offline.has(runner) && flee.int(60) === 0) offline.delete(runner); // … und Rückkehr
      if (round === 1 && i === 400) {
        people.push({ seat: 7, name: "Spät", character: 3 }); // später Beitritt mitten in der Jagd
        game.sync();
      }
      game.step();
      const self = (game.view(runner) as HuntRunnerView).self;
      for (let seat = 0; seat <= people.length; seat++) {
        const v = proof.audit(game.view(seat), self, `${arena} Runde ${round} Takt ${game.tick} Sitz ${seat}`, tally);
        if (v.role === "host" && v.runner?.pose === "slide") tally.slides++;
        if (v.role === "host") {
          tally.paused += v.paused ? 1 : 0;
          for (const e of v.events) tally[e.kind] = Math.max(tally[e.kind] ?? 0, e.id);
          if (v.star.state === "held") tally.held++;
          for (const c of v.chasers) if (c.pose === "slide") tally.slides++;
        }
        if (v.role === "watch" && seat === 7) tally.late++;
      }
    }
    offline.clear();
    for (let i = 0; i < 400 && !game.ready; i++) game.step();
    for (let seat = 0; seat <= people.length; seat++) proof.audit(game.view(seat), undefined, `${arena} Auflösung ${round} Sitz ${seat}`, tally);
    assert(game.outcome, "Runde beendet");
    if (round < rounds) game.command(0, game.id, round, { type: "next" });
  }
  return game;
}

test("Zero-Leak: Whitelist und Wertsuche über alle drei Arenen mit Rotation, Stern, „HIER!“, Spezialfeldern und Zuschauern", () => {
  const total = { ...proof.tally(), slides: 0, paused: 0, held: 0, late: 0 } as proof.Seen & Record<string, number>;
  for (const arena of mapKeys)
    for (const seed of [2, 5]) {
      const part = { ...proof.tally(), slides: 0, paused: 0, held: 0, late: 0 } as proof.Seen & Record<string, number>;
      const game = series(arena, seed, 3, part);
      assert.equal(game.round, 3);
      // Jede Arena zeigt Sichtlinien-Takte und verborgene Takte; der Läufer wird nur im Host-Payload gesendet.
      assert(part.shown > 40 && part.hidden > 1000, `${arena}/${seed}: sichtbar ${part.shown}, verborgen ${part.hidden}`);
      for (const [key, n] of Object.entries(part)) total[key] = (total[key] ?? 0) + n;
    }
  const need = ["los", "hier", "zone", "stern", "sternfang", "sternende", "endspurt", "abprall", "boing"];
  for (const kind of need) assert(total[kind] > 0, "Ereignis nie vorgekommen: " + kind);
  assert(total.late > 100 && total.paused > 50 && total.held > 100 && total.slides > 0, JSON.stringify(total));
  assert(total.payloads > 100000, "geprüfte Payloads: " + total.payloads);
});

test("Nichtinterferenz auf allen Arenen: andere verdeckte Läuferwege, bytegleiche Host-, Fänger- und Zuschauer-Payloads", () => {
  type Row = { seen: boolean; plain: string; host: string; m: string; pads: string[]; padsM: string[]; padM: string; watch: string };
  const record = (arena: HuntArena, f: number, prey: number) => {
    const out: Row[] = [];
    const aimed = aimWatch();
    let free = true;
    simulate({ f, team: 9, prey, still: true, hints: false, arena }, ({ game }) => {
      const host = wire(game.view(0)) as HuntHostView;
      if (aimed(host)) free = false;
      // Ab Stern-Aufnahme und Fang dürfen sich die Läufe unterscheiden: Beides ist bewusst öffentlich oder Kontakt.
      if (host.star.state === "held" || host.phase === "result") free = false;
      if (!free) return;
      const id = (v: unknown) => (JSON.stringify(v) ?? "").replaceAll(game.id, "ID");
      const { runner, meters: m, ...plain } = host;
      const pads = host.chasers.map((c) => wire(game.view(c.seat)) as HuntChaserView);
      const padM = pads.map((p) => p.self.meters).join();
      for (const p of pads) delete p.self.meters;
      out.push({ seen: !!runner, plain: id(plain), host: id({ ...plain, runner }), m: id(m), pads: [], padsM: pads.map(id), padM, watch: id(game.view(f + 2)) });
    });
    return out;
  };
  const count = { unseen: 0, sameM: 0, differM: 0, seen: 0 };
  for (const arena of mapKeys)
    for (const f of [2, 3, 4])
      for (const [x, y] of [[1, 2], [5, 6]]) {
        const a = record(arena, f, x),
          b = record(arena, f, y);
        const n = Math.min(a.length, b.length);
        assert(n > briefTicks, `${arena} f=${f}: ${n} Takte`);
        for (let i = 0; i < n; i++) {
          const at = `${arena} f=${f} Takt ${i}`;
          assert.equal(a[i].plain, b[i].plain, at + ": Host ohne Läufer und Meter");
          assert.equal(a[i].watch, b[i].watch, at + ": Zuschauer");
          assert.deepEqual(a[i].padsM, b[i].padsM, at + ": Fänger ohne Meter");
          if (!a[i].seen && !b[i].seen) {
            // Niemand sieht ihn: Nur die Meterzahlen dürfen abweichen; sind sie gleich, ist der Host-Payload bytegleich.
            assert.equal(a[i].host, b[i].host, at + ": Host");
            count.unseen++;
            if (a[i].m === b[i].m) assert.equal(a[i].m + a[i].host, b[i].m + b[i].host);
          } else count.seen++;
          if (a[i].m === b[i].m) count.sameM++;
          else count.differM++;
          if (a[i].padM === b[i].padM) assert.deepEqual(a[i].padsM, b[i].padsM);
        }
      }
  assert(count.unseen > 3000 && count.seen > 100 && count.sameM > 1000 && count.differM > 500, JSON.stringify(count));
});

test("Frequenz: Kommandos und Sticks aller Rollen erzeugen nie einen Frame außerhalb des 20-Hz-Takts", () => {
  const people = Array.from({ length: 6 }, (_, i) => ({ seat: i + 1, name: "S" + (i + 1), character: i }));
  const offline = new Set<number>();
  let frames = 0;
  const game = new Hunt(people.slice(0, 5), () => frames++, (s) => !offline.has(s), { runner: 1, timer: false, rng: seeded(3), rotation: true }, [6], () => people);
  const commands: unknown[] = [
    { type: "leap" }, { type: "here" }, { type: "wait" }, { type: "runner", seat: 2 }, { type: "random" }, { type: "arena", arena: "hafen" },
    { type: "seconds", seconds: 150 }, { type: "rotation", on: false }, { type: "hints", on: false }, { type: "watch", seat: 5, on: true },
    { type: "begin" }, { type: "next" }, { type: "end" }, null, 5, [], {}, { type: "leap", extra: 1 }, { type: "abort-not" },
  ];
  const barrage = (round: number) => {
    for (let seat = 0; seat <= 8; seat++) {
      for (const c of commands) game.command(seat, game.id, round, c);
      game.command(seat, "falsche-id", round, { type: "leap" });
      game.command(seat, game.id, round + 7, { type: "here" });
      // Gültige Sticks nur ruhend oder vom Läufer: Die Fänger sollen die Runde nicht zufällig beenden.
      const valid = seat === game.runner ? [[0.6, -0.8], [1, 0]] : [[0, 0]];
      for (const [x, y] of [...valid, [5, 5], [NaN, 0], [Infinity, 0], [0, "1"], [undefined, undefined]] as [unknown, unknown][])
        game.stick(seat, game.id, round, x, y);
    }
  };
  game.command(0, game.id, 1, { type: "begin" });
  frames = 0;
  // Vorsprung und Jagd (mit Hinweisen, Stern, „HIER!“): je Takt genau ein Frame, egal wie viele Eingaben davor kommen.
  for (let i = 0; i < briefTicks + 1400; i++) {
    const before = frames;
    barrage(1);
    assert.equal(frames, before, "Eingaben senden nichts, Takt " + game.tick);
    game.step();
    assert.equal(frames, before + 1, "genau ein Frame je Takt " + game.tick);
    assert.equal(game.round, 1, "Eine Eingabe hat die Runde nicht verändert");
  }
  assert.equal(game.phase, "chase");
  // In jeder Pause sind es nur Wechsel und Sekundenzähler, nie mehr als sonst.
  for (const gone of [[0], [1], [2, 3, 4, 5]]) {
    for (const seat of gone) offline.add(seat);
    game.step();
    let counted = 0;
    for (let i = 0; i < 100; i++) {
      const before = frames;
      barrage(1);
      assert.equal(frames, before);
      game.step();
      counted += frames - before;
    }
    assert(counted <= 6, `Pause ${gone}: ${counted} Frames in 100 Takten, Phase ${game.phase}, ${game.paused}, Läufer ${game.runner}`);
    offline.clear();
    game.step();
  }
  // Abbruch: kein eigener Frame, die Auflösung geht mit dem nächsten Takt hinaus.
  const before = frames;
  game.command(0, game.id, 1, { type: "abort" });
  assert.equal(frames, before);
  game.step();
  assert.equal(frames, before + 1);
  assert.equal(game.outcome, "aborted");
  // Auch in der Auflösung erzeugen Läufer-, Fänger- und Zuschauereingaben nichts.
  for (let i = 0; i < 30; i++) {
    const was = frames;
    for (let seat = 1; seat <= 8; seat++) {
      game.command(seat, game.id, 1, { type: "leap" });
      game.stick(seat, game.id, 1, 1, 0);
    }
    assert.equal(frames, was);
    game.step();
  }
});

test("Frequenz mit echtem Takt: ein Frame je 50 ms trotz Eingabeflut aller Rollen", { timeout: 6000 }, async () => {
  const people = Array.from({ length: 4 }, (_, i) => ({ seat: i + 1, name: "S" + (i + 1), character: i }));
  let frames = 0;
  const game = new Hunt(people, () => frames++, () => true, { runner: 1, rng: seeded(4), rotation: false }, [], () => people);
  game.command(0, game.id, 1, { type: "begin" });
  const flood = setInterval(() => {
    for (let seat = 0; seat <= 4; seat++) {
      game.stick(seat, game.id, 1, Math.cos(seat), Math.sin(seat));
      game.command(seat, game.id, 1, { type: "leap" });
      game.command(seat, game.id, 1, { type: "here" });
    }
  }, 1);
  const started = performance.now();
  await new Promise((done) => setTimeout(done, 1600));
  clearInterval(flood);
  const seconds = (performance.now() - started) / 1000;
  game.dispose();
  assert.equal(frames, game.tick + 1, "ein Frame für den Start, danach genau einer je Takt");
  assert(game.tick >= 20 * seconds - 6 && game.tick <= 20 * seconds + 3, `Takte: ${game.tick} in ${seconds.toFixed(2)} s`);
});
