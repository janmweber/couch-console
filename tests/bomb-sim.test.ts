import test from "node:test";
import assert from "node:assert/strict";
import { Bomb } from "../src/server/bomb.ts";
import { answer, moves, rng } from "../src/server/bombGen.ts";
import type { Badge, BombMove, BombView } from "../src/shared/bomb.ts";

// Erlaubte Phasenwechsel (Spec 6.3).
const allowed: Record<BombView["phase"], BombView["phase"][]> = {
  setup: [],
  intro: ["armed"],
  armed: ["cleared", "finale", "finished"],
  cleared: ["intro"],
  finale: ["finished"],
  finished: [],
};
const games = 1000;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

test(
  `Simulation: ${games} Bomben mit 2–8 Bots, Verbindungsabbrüchen und Fehlbedienung`,
  { timeout: 120000 },
  (t) => {
    t.mock.timers.enable({ apis: ["setInterval"] });
    let now = 0;
    t.mock.method(performance, "now", () => now);
    const stats = { defused: 0, exploded: 0, strikes: 0, bypassed: 0, paused: 0, ticks: 0 };
    for (let game = 0; game < games; game++) {
      const r = rng(game * 2654435761 + 17);
      const n = 2 + (game % 7);
      const hard = game % 2 === 1;
      const seats = Array.from({ length: n }, (_, i) => i + 1);
      const offline = new Set<number>();
      // Manche Partien mit wackligem WLAN, manche stabil.
      const flaky = [0, 0.002, 0.01][game % 3];
      const bomb = new Bomb(
        () => seats.map((seat) => ({ seat, name: "Bot" + seat })),
        () => {},
        (seat) => !offline.has(seat),
        hard,
        game,
      );
      bomb.begin();
      let phase: BombView["phase"] = "intro";
      let ticks = 0;
      const bypassed = new Set<string>();
      while (bomb.phase !== "finished") {
        assert(++ticks < 6000, `Partie ${game} endet nicht`);
        for (const s of seats)
          if (r() < (offline.has(s) ? 0.05 : flaky)) {
            if (offline.has(s)) offline.delete(s);
            else offline.add(s);
          }
        if (offline.has(0) ? r() < 0.1 : r() < flaky / 4) {
          if (offline.has(0)) offline.delete(0);
          else offline.add(0);
        }
        now += 100;
        t.mock.timers.tick(100);

        const host = bomb.view(0);
        assert(
          host.phase === phase || allowed[phase].includes(host.phase),
          `Partie ${game}: ${phase} → ${host.phase}`,
        );
        phase = host.phase;
        // Projektion: TV ohne Modul und Plakette, Lösungen erst nach der Explosion.
        assert.equal(host.module, undefined);
        assert.equal(host.badge, undefined);
        if (host.outcome !== "exploded") assert.equal(host.solutions, undefined);
        assert(host.strikes <= 3);
        if (host.paused) {
          stats.paused++;
          continue;
        }
        const views = new Map(seats.map((s) => [s, bomb.view(s)]));
        for (const [s, v] of views) {
          assert(v.module && v.badge, "Jeder Teilnehmer hat Modul und Plakette");
          assert.equal(v.rules, undefined, "Regeln nur am TV");
          assert.equal(v.open, undefined);
          assert.equal(v.solutions, undefined);
          assert.equal(v.team.find((m) => m.seat === s)!.online, !offline.has(s));
        }
        for (const m of host.team) if (m.bypassed) bypassed.add(host.stage + ":" + m.seat);

        if (phase === "finale") {
          for (const s of seats)
            if (!offline.has(s) && !host.team.find((m) => m.seat === s)!.holding && r() < 0.5)
              bomb.move(s, bomb.id, host.stage, { kind: "hold", down: true });
          continue;
        }
        if (phase !== "armed") continue;

        // Invariante I1: jede Plakette ist auf einem verbundenen Handy oder offen am TV.
        const visible = new Map<number, Badge>(host.open!.map((o) => [o.seat, o.badge]));
        for (const s of seats) {
          if (!offline.has(s)) {
            assert(!visible.has(s) || host.team.find((m) => m.seat === s)!.bypassed);
            visible.set(s, views.get(s)!.badge!);
          } else assert(visible.has(s), `I1 verletzt: Plakette von Platz ${s} unsichtbar`);
        }
        assert.equal(visible.size, n);

        for (const s of seats) {
          if (offline.has(s) || bomb.phase !== "armed") continue;
          const me = bomb.view(0).team.find((m) => m.seat === s)!;
          if (me.solved || me.bypassed || r() > 0.15) continue;
          const module = views.get(s)!.module!;
          const rule = host.rules!.find((x) => x.seat === s)!.rule;
          // Der Bot rechnet nur mit sichtbarer Information – und kommt aufs selbe Ergebnis.
          const mine = answer({ seat: s, rule, module }, visible);
          assert(mine, `Partie ${game}: Platz ${s} kann nicht lösen`);
          assert.deepEqual(mine, bomb.solution(s));
          const before = bomb.view(0).strikes;
          if (r() < 0.12) {
            const wrong = moves(module).filter(
              (m: BombMove) =>
                !same(m, mine) && !(m.kind === "cut" && module.kind === "wires" && module.wires[m.wire].cut),
            );
            bomb.move(s, bomb.id, host.stage, wrong[Math.floor(r() * wrong.length)]);
            const after = bomb.view(0).strikes;
            assert(after - before <= 1, "Höchstens ein Strike pro Fehlbedienung");
            stats.strikes += after - before;
          } else {
            bomb.move(s, bomb.id, host.stage, mine);
            assert.equal(bomb.view(0).strikes, before, "Richtige Eingabe erzeugt keinen Strike");
          }
        }
      }
      stats.ticks += ticks;
      stats.bypassed += bypassed.size;
      stats[bomb.outcome!]++;
    }
    console.log("Simulation:", stats);
    assert(stats.defused > games / 2, "Fehlerfreie Teams entschärfen meistens");
    assert(stats.exploded > 0 && stats.bypassed > 0 && stats.paused > 0, "Alle Pfade kommen vor");
  },
);
