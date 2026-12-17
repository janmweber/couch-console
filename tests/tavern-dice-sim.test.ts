import test from "node:test";
import assert from "node:assert/strict";
import { seeded } from "../src/server/tavern/rng.ts";
import { Tavern } from "../src/server/tavern/tavern.ts";
import { countDice, startLives } from "../src/shared/tavern/dice.ts";
import type { DiceVariant, TavernView } from "../src/shared/tavern/types.ts";

const games = 400;
const variants: DiceVariant[] = ["basic", "traditional"];

// Würfelbluff mit zufälligen gültigen und ungültigen Eingaben, zwei bis sechs am Tisch.
// Nach jedem Schritt: keine fremden Würfel in Ansichten, Zählung stimmt, Gift nur abwärts, jede Partie endet.
test("Würfel-Simulation: Partien enden, Invarianten halten, keine Lecks", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  let calls = 0,
    spotOns = 0,
    timeouts = 0,
    multi = 0,
    house = 0;
  for (let g = 0; g < games; g++) {
    const variant = variants[g % 2];
    const n = 2 + (Math.floor(g / 2) % 5);
    const seats = Array.from({ length: n }, (_, i) => i + 1);
    const players = seats.map((seat) => ({ seat, name: "P" + seat, character: seat - 1 }));
    const bar = new Tavern(players, () => {}, () => true, undefined, seeded(3000 + g));
    const pick = seeded(7000 + g);
    bar.act(0, 0, { type: "setup", setup: { mode: "dice", variant, seats, clock: 30 } });
    bar.act(0, 0, { type: "begin" });
    let steps = 0;
    let judged = -1;
    const lives = new Map(seats.map((s) => [s, startLives]));
    while (bar.phase !== "finished") {
      assert(++steps < 5000, "Partie " + g + " endet nicht");
      const host = bar.view(0);
      check(bar, host, seats, variant, lives);
      const r = host.dice?.reveal;
      if (r?.drinkers && host.turn !== judged) {
        judged = host.turn;
        if (r.drinkers.length > 1) multi++;
      }
      if (host.phase === "turn" && host.actors.length) {
        const actor = host.actors[0];
        const me = bar.view(actor).me!;
        const roll = pick.int(100);
        if (roll < 3) {
          timeouts++;
          t.mock.timers.tick(31_000);
        } else if (roll < 12) {
          const other = seats[pick.int(n)];
          bar.act(other === actor ? 0 : other, host.turn, { type: "bid", count: 99, face: 6 });
          bar.act(actor, host.turn - 1, { type: "liar" });
          bar.act(actor, host.turn, { type: "bid", count: 0, face: 3 });
          bar.act(actor, host.turn, { type: "bid", count: "4", face: 3 });
          bar.act(actor, host.turn, { type: "bid", count: 1, face: 1 });
          bar.act(actor, host.turn, { type: "play", cards: ["x"] });
          bar.act(actor, host.turn, { type: "aim", target: other });
          if (variant === "basic") bar.act(actor, host.turn, { type: "spotOn" });
          bar.act(actor, host.turn, null);
        } else if (me.legal.spotOn && roll < 18) {
          spotOns++;
          bar.act(actor, host.turn, { type: "spotOn" });
        } else if (me.legal.liar && (!me.legal.bid || roll < 40)) {
          calls++;
          bar.act(actor, host.turn, { type: "liar" });
        } else if (me.legal.bid) {
          const { min, maxCount } = me.legal.bid;
          const count = Math.min(maxCount, min.count + (pick.int(3) === 0 ? 1 : 0));
          const face = count > min.count ? 1 + pick.int(6) : min.face + pick.int(7 - min.face);
          bar.act(actor, host.turn, { type: "bid", count, face });
        }
        if (bar.view(0).turn === host.turn && bar.phase === "turn") t.mock.timers.tick(50);
      } else t.mock.timers.tick(300);
    }
    const end = bar.view(0);
    if (end.winner === null) house++;
    else assert.equal(end.seats.filter((s) => s.alive).length, 1);
  }
  t.mock.timers.reset();
  assert(calls > 500 && spotOns > 100 && timeouts > 50, JSON.stringify({ calls, spotOns, timeouts }));
  assert(multi > 20, "PUNKTGENAU-Treffer mit mehreren Trinkenden: " + multi);
  assert(house < games, "Haus " + house);
});

function check(
  bar: Tavern,
  host: TavernView,
  seats: number[],
  variant: DiceVariant,
  lives: Map<number, number>,
) {
  const table = host.dice!;
  assert(!host.me, "TV hat keine eigene Sicht");
  const lifted = !!table.reveal?.dice;
  assert.equal(JSON.stringify(host).includes('"faces"'), lifted, "Würfel nur nach dem Heben öffentlich");
  for (const s of host.seats) {
    assert(s.lives! <= lives.get(s.seat)!, "Gift nur abwärts");
    lives.set(s.seat, s.lives!);
    if (s.lives === 0) assert.equal(s.alive, false, "leere Flaschen = raus");
    if (s.alive) assert(s.lives! > 0);
    // Wer gerade vergiftet wurde, behält seine Würfel bis zum nächsten Wurf auf dem Tisch.
    if (!s.alive && host.phase === "turn") assert.equal(s.dice, 0);
  }
  assert.equal(table.total, host.seats.reduce((n, s) => n + s.dice!, 0));
  if (table.reveal?.result !== undefined && table.reveal.dice) {
    const all = table.reveal.dice.flatMap((d) => d.faces);
    assert.equal(table.reveal.result, countDice(all, table.reveal.bid.face, variant));
    assert(table.reveal.counted! <= table.reveal.result);
  }
  if (table.bid) assert(table.bid.count <= Math.max(table.total, table.history.at(-1)!.count));
  for (const seat of seats) {
    const view = bar.view(seat);
    const json = JSON.stringify(view);
    assert.equal(json.includes('"faces"'), lifted, "Spieler " + seat + " sieht fremde Würfel");
    assert.equal(json.includes("chambers"), false);
    const mine = view.me?.dice;
    if (mine) assert.equal(mine.length, host.seats.find((s) => s.seat === seat)!.dice);
  }
}
