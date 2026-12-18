import test from "node:test";
import assert from "node:assert/strict";
import { seeded } from "../src/server/tavern/rng.ts";
import { Tavern } from "../src/server/tavern/tavern.ts";
import { maxBullets, streetBoard } from "../src/shared/tavern/poker.ts";
import type { TavernView } from "../src/shared/tavern/types.ts";

const games = 300;

// Kugelpoker mit zufälligen gültigen und ungültigen Eingaben, zwei bis sechs am Tisch.
// Nach jedem Schritt: keine fremden Handkarten in Ansichten, Einsätze stimmen, jede Partie endet mit einem Sieger.
test("Poker-Simulation: Partien enden, Invarianten halten, keine Lecks", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const seen = { folds: 0, cowards: 0, swaps: 0, allins: 0, showdowns: 0, ties: 0, timeouts: 0, shots: 0 };
  for (let g = 0; g < games; g++) {
    const n = 2 + (g % 5);
    const seats = Array.from({ length: n }, (_, i) => i + 1);
    const players = seats.map((seat) => ({ seat, name: "P" + seat, character: seat - 1 }));
    const bar = new Tavern(players, () => {}, () => true, undefined, seeded(5000 + g));
    const pick = seeded(9000 + g);
    bar.act(0, 0, { type: "setup", setup: { mode: "poker", variant: "holdem", seats, clock: 30 } });
    bar.act(0, 0, { type: "begin" });
    let steps = 0;
    let judged = -1;
    while (bar.phase !== "finished") {
      assert(++steps < 20_000, "Partie " + g + " endet nicht");
      const host = bar.view(0);
      check(bar, host, seats);
      const sd = host.poker?.showdown;
      if (sd?.winners && host.turn !== judged) {
        judged = host.turn;
        seen.showdowns++;
        if (sd.winners.length > 1) seen.ties++;
      }
      if (host.phase === "trigger" && host.actors.length) {
        const actor = host.actors[pick.int(host.actors.length)];
        if (pick.int(10) === 0) t.mock.timers.tick(10_500);
        else bar.act(actor, host.turn, { type: "trigger" });
        seen.shots++;
      } else if (host.phase === "turn" && host.actors.length) {
        const actor = host.actors[0];
        const me = bar.view(actor).me!;
        const legal = me.legal.poker!;
        const roll = pick.int(100);
        if (roll < 2) {
          seen.timeouts++;
          t.mock.timers.tick(31_000);
        } else if (roll < 10) {
          // Ungültiges: fremde Sitze, alte Zugzähler, falsche Formen, Aktionen anderer Modi.
          const other = seats[pick.int(n)];
          bar.act(other === actor ? 0 : other, host.turn, { type: "raise" });
          bar.act(actor, host.turn - 1, { type: "check" });
          bar.act(actor, host.turn, { type: "swap", card: "x" });
          bar.act(actor, host.turn, { type: "swap", card: 3 });
          bar.act(actor, host.turn, { type: "play", cards: [me.hand?.[0]?.id] });
          bar.act(actor, host.turn, { type: "bid", count: 2, face: 3 });
          bar.act(actor, host.turn, { type: "liar" });
          if (!legal.check) bar.act(actor, host.turn, { type: "check" });
          if (!legal.raise) bar.act(actor, host.turn, { type: "allin" });
          if (!legal.coward) bar.act(actor, host.turn, { type: "coward" });
          bar.act(actor, host.turn, null);
          assert.equal(bar.view(0).turn, host.turn, "Ungültiges ändert nichts");
        } else if (legal.swap && roll < 16) {
          seen.swaps++;
          bar.act(actor, host.turn, { type: "swap", card: me.hand![pick.int(2)].id });
        } else if (legal.coward && roll < 20) {
          seen.cowards++;
          bar.act(actor, host.turn, { type: "coward" });
        } else if (roll < 30 && legal.fold < 4) {
          seen.folds++;
          bar.act(actor, host.turn, { type: "fold" });
        } else if (legal.allin && roll < 34) {
          seen.allins++;
          bar.act(actor, host.turn, { type: "allin" });
        } else if (legal.raise && roll < 48) bar.act(actor, host.turn, { type: "raise" });
        else bar.act(actor, host.turn, { type: legal.check ? "check" : "call" });
        if (bar.view(0).turn === host.turn && bar.phase === "turn") t.mock.timers.tick(50);
      } else t.mock.timers.tick(250);
    }
    const end = bar.view(0);
    assert.notEqual(end.winner, null, "Der Handgewinner schießt nie – es gibt immer einen Sieger");
    assert.equal(end.seats.filter((s) => s.alive).length, 1);
  }
  t.mock.timers.reset();
  assert(seen.folds > 300 && seen.cowards > 100 && seen.swaps > 300 && seen.allins > 200, JSON.stringify(seen));
  assert(seen.showdowns > 300 && seen.ties > 3 && seen.timeouts > 30, JSON.stringify(seen));
});

function check(bar: Tavern, host: TavernView, seats: number[]) {
  const table = host.poker!;
  assert(!host.me, "TV hat keine eigene Sicht");
  assert.equal(table.board.length, streetBoard[table.street], "Gemeinschaftskarten passen zur Setzrunde");
  const live = host.seats.filter((s) => s.alive && !s.folded);
  if (host.phase !== "finished" && host.phase !== "roundEnd" && host.phase !== "deal")
    assert.equal(Math.max(...live.map((s) => s.stake!)), table.bet, "Höchsteinsatz = höchster Einsatz in der Hand");
  for (const s of host.seats) {
    assert(s.stake! >= 0 && s.stake! <= maxBullets);
    if (!s.alive) assert.equal(s.cards, 0);
    if (s.folded) assert.equal(s.cards, 0, "Karten von Aussteigern gehen in den Stapel");
  }
  if (host.phase === "turn" && host.actors.length) {
    assert.equal(host.actors.length, 1);
    const actor = host.seats.find((s) => s.seat === host.actors[0])!;
    assert(actor.alive && !actor.folded, "nur wer in der Hand ist, setzt");
  }
  const shown = new Set(table.showdown?.hands?.map((h) => h.seat) ?? []);
  const hands = new Map<number, string[]>();
  for (const seat of seats) hands.set(seat, bar.view(seat).me?.hand?.map((c) => c.id) ?? []);
  const hostJson = JSON.stringify(host);
  assert(!hostJson.includes('"hand"') && !hostJson.includes("chambers"));
  for (const seat of seats) {
    const view = bar.view(seat);
    const json = JSON.stringify(view);
    assert(!json.includes("chambers"));
    for (const [other, ids] of hands)
      if (other !== seat) for (const id of ids) assert(!json.includes('"' + id + '"'), "Spieler " + seat + " sieht Karte von " + other);
    const mine = view.me?.hand;
    const me = host.seats.find((s) => s.seat === seat)!;
    if (me.alive && host.phase !== "finished") assert.equal(mine?.length, 2, "zwei Handkarten");
    // Wer nicht am Showdown war, dessen Hand bleibt geheim (auch für TV) – die Ränge kennt nur er selbst.
    if (!shown.has(seat) && mine) assert(!table.showdown?.hands?.some((h) => h.seat === seat));
  }
}
