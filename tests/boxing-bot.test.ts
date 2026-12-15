import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { Boxing } from "../src/server/boxing.ts";
import { createBot } from "../src/server/boxingBot.ts";
import { defaultOptions, type AiLevel, type BoxMove } from "../src/shared/boxing.ts";
import { seeded } from "./seeded.ts";

type Policy = (game: Boxing, corner: 0 | 1) => BoxMove[];
const bot = (level: AiLevel, seed: number): Policy => {
  const b = createBot(level, seeded(seed));
  return (game, corner) => b.decide(game.sight(corner));
};
// Drückt stur in jedem Takt eine Gerade (prüft Spam-Bremse und Ausdauer).
function spammer(seed: number): Policy {
  const r = seeded(seed);
  return () => [{ t: "punch", kind: "jab", zone: "head", hand: r(2) ? "left" : "right" }];
}

// Ein Kampf (1 × 60 s) zweier Strategien auf Sitz 1 und 2, Uhr in 10-ms-Schritten.
function bout(t: TestContext, clock: { now: number }, a: Policy, b: Policy, seed: number) {
  const game = new Boxing(
    [
      { seat: 1, name: "A", character: 0 },
      { seat: 2, name: "B", character: 1 },
    ],
    () => {},
    () => true,
    { ...defaultOptions, rounds: 1, seconds: 60 },
    seeded(seed),
  );
  for (const seat of [1, 2]) game.act(seat, game.id, 1, { t: "ready" });
  for (let ms = 10; game.phase !== "finished" && ms < 120000; ms += 10) {
    clock.now += 10;
    t.mock.timers.tick(10);
    if (game.phase === "fight" && ms % 100 === 0)
      for (const [corner, policy] of [[0, a], [1, b]] as const)
        for (const move of policy(game, corner)) game.act(corner + 1, game.id, 1, move);
    for (const c of game.view(0).corners) {
      assert(c.hp >= 0 && c.hp <= 100, "HP in Grenzen");
      assert(c.stamina >= 0 && c.stamina <= 100, "Ausdauer in Grenzen");
    }
  }
  game.stop();
  assert.equal(game.phase, "finished", "jeder Kampf endet");
  return game.view(0).outcome!;
}

test("Simulation: KI-Stufen gegeneinander und gegen Spam", { timeout: 120000 }, (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  const clock = { now: 0 };
  t.mock.method(performance, "now", () => clock.now);
  const n = Number(process.env.BOXING_SIM ?? 10);
  const table: Record<string, [number, number, number]> = {};
  const pairs = [
    ["hard", "easy"],
    ["normal", "easy"],
    ["hard", "normal"],
  ] as const;
  for (const [x, y] of pairs) {
    const wins: [number, number, number] = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      // Ecken abwechselnd tauschen, damit die Ecke nichts entscheidet.
      const swap = i % 2 === 1;
      const p = [bot(x, i * 2 + 1), bot(y, i * 2 + 2)];
      const w = bout(t, clock, swap ? p[1] : p[0], swap ? p[0] : p[1], 100 + i).winner;
      wins[w === undefined ? 2 : (w === 0) !== swap ? 0 : 1]++;
    }
    table[x + " gegen " + y] = wins;
  }
  const spam: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const w = bout(t, clock, spammer(i), bot("normal", 900 + i), 500 + i).winner;
    spam[w === undefined ? 2 : w]++;
  }
  table["spam gegen normal"] = spam;
  t.diagnostic(JSON.stringify(table));
  assert(table["hard gegen easy"][0] >= n * 0.85, "Schwer schlägt Leicht in ≥ 85 %");
  assert(table["normal gegen easy"][0] > table["normal gegen easy"][1], "Normal schlägt Leicht");
  assert(table["hard gegen normal"][0] > table["hard gegen normal"][1], "Schwer schlägt Normal");
  assert(spam[1] >= n * 0.9, "Spam verliert gegen Normal in ≥ 90 %");
});
