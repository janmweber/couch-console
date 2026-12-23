import test from "node:test";
import assert from "node:assert/strict";
import { seeded } from "../src/server/tavern/rng.ts";
import { Tavern } from "../src/server/tavern/tavern.ts";
import { fullRanks } from "../src/shared/tavern/deck.ts";
import type { TavernView } from "../src/shared/tavern/types.ts";

const games = 1_000;

// Kartenbluff mit echtem 52er-Deck: viele Partien mit 2–6 Spielern, mit und ohne Joker, zufällige gültige und
// ungültige Eingaben und Zeitabläufe. Prüft, dass jede Partie endet, die Kartenzahl stimmt und nichts leckt.
test("Simulation echtes Deck: 1.000 Partien, 2–6 Spieler, kein Deadlock, keine ungültigen Zustände", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  let rounds = 0,
    forced = 0,
    timeouts = 0,
    truths = 0,
    lies = 0;
  const sizes = new Set<number>();
  const ranks = new Set<string>();
  for (let g = 0; g < games; g++) {
    const n = 2 + (g % 5);
    const jokers = g % 10 >= 5;
    const seats = Array.from({ length: n }, (_, i) => i + 1);
    const players = seats.map((seat) => ({ seat, name: "P" + seat, character: seat - 1 }));
    const bar = new Tavern(players, () => {}, () => true, undefined, seeded(5000 + g));
    const pick = seeded(70_000 + g);
    bar.act(0, 0, {
      type: "setup",
      setup: { mode: "deck", variant: "basic", seats, clock: 30, cards: "full", jokers },
    });
    bar.act(0, 0, { type: "begin" });
    assert.equal(bar.view(0).phase, "deal");
    let steps = 0;
    let judged = -1;
    while (bar.phase !== "finished") {
      assert(++steps < 20_000, "Partie " + g + " endet nicht");
      const host = bar.view(0);
      check(bar, host, seats, jokers);
      ranks.add(host.deck!.tableRank!);
      const reveal = host.deck?.reveal;
      if (reveal?.truthful !== undefined && judged !== host.turn) {
        judged = host.turn;
        if (reveal.truthful) truths++;
        else lies++;
      }
      if (host.phase === "turn" && host.actors.length) {
        const actor = host.actors[0];
        const me = bar.view(actor).me!;
        sizes.add(me.hand!.length);
        const roll = pick.int(100);
        if (me.legal.forcedLiar) forced++;
        if (roll < 2) {
          timeouts++;
          t.mock.timers.tick(31_000);
        } else if (roll < 8) {
          const other = seats[pick.int(n)];
          bar.act(other === actor ? 0 : other, host.turn, { type: "liar" });
          bar.act(actor, host.turn - 1, { type: "liar" });
          bar.act(actor, host.turn, { type: "play", cards: me.hand!.slice(0, 4).map((c) => c.id) });
          bar.act(actor, host.turn, { type: "play", cards: [me.hand![0].id, me.hand![0].id] });
          bar.act(actor, host.turn, { type: "play", cards: ["1.999"] });
          bar.act(actor, host.turn, { type: "trigger" });
          bar.act(actor, host.turn, { type: "bid", count: 1, face: 2 });
        } else if (me.legal.liar && (me.legal.forcedLiar || roll < 25)) {
          bar.act(actor, host.turn, { type: "liar" });
        } else if (me.legal.play) {
          const hand = [...me.hand!];
          // Mal ehrlich mit echten Treffern, mal zufällig.
          const hits = hand.filter((c) => c.rank === host.deck!.tableRank || c.rank === "joker");
          const pool = hits.length && pick.int(2) ? hits : hand;
          const count = 1 + pick.int(Math.min(me.legal.play.max, pool.length));
          const cards = Array.from({ length: count }, () => pool.splice(pick.int(pool.length), 1)[0].id);
          bar.act(actor, host.turn, { type: "play", cards });
        } else assert.fail("Am Zug ohne erlaubte Aktion");
      } else if (host.phase === "trigger") {
        for (const s of host.actors) if (pick.int(10)) bar.act(s, host.turn, { type: "trigger" });
        if (bar.phase === "trigger") t.mock.timers.tick(10_000);
      } else {
        if (host.phase === "roundEnd") rounds++;
        t.mock.timers.tick(2_500);
      }
    }
    const end = bar.view(0);
    const alive = end.seats.filter((s) => s.alive);
    assert.equal(alive.length, 1, "genau ein Sieger");
    assert.equal(end.winner, alive[0].seat);
  }
  assert.equal(ranks.size, fullRanks.length, "alle 13 Tischwerte kommen vor");
  assert(sizes.has(26) && sizes.has(9), "große Hände kommen vor");
  assert(forced > 30, "Pflichtanklagen: " + forced);
  assert(timeouts > 100, "Zeitabläufe: " + timeouts);
  assert(truths > 200 && lies > 200, "wahr " + truths + " / gelogen " + lies);
  assert(rounds > games, "mehrere Runden je Partie");
});

function check(bar: Tavern, host: TavernView, seats: number[], jokers: boolean) {
  const total = 52 + (jokers ? 2 : 0);
  const json = JSON.stringify(host);
  assert(!("me" in host) && !json.includes('"hand"') && !json.includes('"suit"'), "Host sieht keine Hände");
  assert(!json.includes("chambers") && !json.includes("revolver"));
  assert.deepEqual(host.deck?.full, { hits: 4, jokers: jokers ? 2 : 0 });
  const alive = host.seats.filter((s) => s.alive);
  assert(alive.length >= 1);
  assert(host.seats.every((s) => s.pulls <= 6 && (s.alive || s.out === "shot") && (s.alive || s.cards === 0)));
  if (host.phase === "deal") {
    const sizes = alive.map((s) => s.cards);
    assert.equal(sizes.reduce((a, b) => a + b, 0), total, "komplett verteilt");
    assert(Math.max(...sizes) - Math.min(...sizes) <= 1, "Differenz höchstens 1");
  }
  if (host.phase === "turn" && host.actors.length) {
    assert.equal(host.actors.length, 1);
    const actor = host.seats.find((s) => s.seat === host.actors[0])!;
    assert(actor.alive && actor.cards > 0, "am Zug ist ein Lebender mit Karten");
    if (host.deck?.last) assert.notEqual(host.deck.last.seat, actor.seat);
    const cards = host.seats.reduce((sum, s) => sum + s.cards, 0) + host.deck!.pile;
    assert.equal(cards, total, "keine Karte verschwindet");
  }
  const reveal = host.deck?.reveal;
  if (reveal?.cards) assert.equal(reveal.suits?.length, reveal.cards.length);
  else if (reveal) assert.equal(reveal.suits, undefined, "Farben erst beim Umdrehen");
  // Stichprobe Lecks: jede Hand gehört nur ihrem Platz; Ränge passen zum Deck.
  if (host.turn % 7) return;
  const hands = new Map<number, string[]>();
  for (const s of seats) {
    const v = bar.view(s);
    const hand = v.me?.hand ?? [];
    assert.equal(hand.length, host.seats.find((x) => x.seat === s)!.cards);
    assert(hand.every((c) => (c.rank === "joker" ? c.suit === undefined : !!c.suit)));
    hands.set(s, hand.map((c) => c.id));
  }
  for (const s of seats) {
    const own = JSON.stringify(bar.view(s));
    for (const [other, ids] of hands)
      if (other !== s) for (const id of ids) assert(!own.includes('"' + id + '"'), "Platz " + s + " sieht Karte von " + other);
  }
}
