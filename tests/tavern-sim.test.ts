import test from "node:test";
import assert from "node:assert/strict";
import { seeded } from "../src/server/tavern/rng.ts";
import { Tavern } from "../src/server/tavern/tavern.ts";
import { variantRules } from "../src/shared/tavern/deck.ts";
import type { RevolverVariant } from "../src/shared/tavern/deck.ts";
import type { TavernView } from "../src/shared/tavern/types.ts";

const games = 900;
const variants: RevolverVariant[] = ["basic", "devil", "chaos"];

// Simuliert viele Partien mit zufälligen gültigen und ungültigen Eingaben.
// Prüft nach jedem Schritt Invarianten und dass keine Ansicht fremde Geheimnisse enthält.
test("Simulation: jede Partie endet, Invarianten halten, keine Lecks", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  let rounds = 0,
    forced = 0,
    timeouts = 0;
  const effects = { devil: 0, master: 0, chaos: 0 };
  let house = 0;
  for (let g = 0; g < games; g++) {
    const variant = variants[g % 3];
    const n = 2 + (Math.floor(g / 3) % 3);
    const seats = Array.from({ length: n }, (_, i) => i + 1);
    const players = seats.map((seat) => ({ seat, name: "P" + seat, character: seat - 1 }));
    const bar = new Tavern(players, () => {}, () => true, undefined, seeded(1000 + g));
    const pick = seeded(9000 + g);
    bar.act(0, 0, { type: "setup", setup: { mode: "deck", variant, seats, clock: 30 } });
    bar.act(0, 0, { type: "begin" });
    let steps = 0;
    let effectSeen = -1;
    while (bar.phase !== "finished") {
      assert(++steps < 4000, "Partie " + g + " endet nicht");
      check(bar, seats, variant);
      const host = bar.view(0);
      const effect = host.deck?.reveal?.effect;
      if (effect && host.turn !== effectSeen && host.phase !== "reveal") {
        effects[effect]++;
        effectSeen = host.turn;
      }
      if (host.phase === "turn" && host.deck?.reveal === undefined && host.actors.length) {
        const actor = host.actors[0];
        const me = bar.view(actor).me!;
        const roll = pick.int(100);
        if (me.legal.forcedLiar) forced++;
        if (roll < 3) {
          timeouts++;
          t.mock.timers.tick(31_000);
        } else if (roll < 12) {
          // Unsinn: falscher Platz, fremde Karten, alter Zug, kaputte Payloads.
          const other = seats[pick.int(n)];
          bar.act(other === actor ? 0 : other, host.turn, { type: "liar" });
          bar.act(actor, host.turn - 1, { type: "liar" });
          bar.act(actor, host.turn, { type: "play", cards: ["x", "y"] });
          bar.act(actor, host.turn, { type: "play", cards: null });
          bar.act(actor, host.turn, null);
          bar.act(actor, host.turn, { type: "trigger" });
          bar.act(actor, host.turn, { type: "aim", target: actor });
        } else if (me.legal.liar && (me.legal.forcedLiar || roll < 35)) {
          bar.act(actor, host.turn, { type: "liar" });
        } else if (me.legal.play) {
          const hand = [...me.hand!];
          const count = 1 + pick.int(me.legal.play.max);
          const cards = Array.from({ length: count }, () => hand.splice(pick.int(hand.length), 1)[0].id);
          bar.act(actor, host.turn, { type: "play", cards });
        } else assert.fail("Am Zug ohne erlaubte Aktion");
      } else if (host.phase === "trigger") {
        for (const s of host.actors) if (pick.int(10)) bar.act(s, host.turn, { type: "trigger" });
        if (bar.phase === "trigger") t.mock.timers.tick(10_000);
      } else if (host.phase === "aim") {
        for (const s of host.actors) {
          const legal = bar.view(s).me!.legal.aim!;
          assert(legal.length && !legal.includes(s), "erlaubte Ziele ohne sich selbst");
          bar.act(s, bar.turn, { type: "aim", target: s }); // ungültig
          if (pick.int(10)) bar.act(s, bar.turn, { type: "aim", target: legal[pick.int(legal.length)] });
        }
        if (bar.phase === "aim") t.mock.timers.tick(10_000);
      } else {
        if (host.phase === "roundEnd") rounds++;
        t.mock.timers.tick(2_500);
      }
    }
    const end = bar.view(0);
    const left = end.seats.filter((s) => s.alive).length;
    if (left === 0) {
      assert.equal(variant, "chaos", "nur Chaos kann alle treffen");
      assert.equal(end.winner, null);
      house++;
    } else {
      assert.equal(left, 1);
      assert.equal(typeof end.winner, "number");
      assert(end.seats.find((s) => s.seat === end.winner)?.alive);
    }
  }
  assert(effects.devil > 20 && effects.master > 20 && effects.chaos > 20, JSON.stringify(effects));
  assert(house > 0, "„Das Haus gewinnt“ kommt vor");
  assert(forced > 50, "Pflichtanklagen kommen vor: " + forced);
  assert(rounds > games, "mehrere Runden je Partie");
  assert(timeouts > 50);
});

function check(bar: Tavern, seats: number[], variant: RevolverVariant) {
  const host = bar.view(0);
  const json = JSON.stringify(host);
  assert(!("me" in host) && !json.includes('"hand"'), "Host sieht keine Hände");
  assert(!json.includes("chambers") && !json.includes("revolver"));
  const hands = new Map<number, string[]>();
  for (const s of seats) {
    const v = bar.view(s);
    hands.set(s, (v.me?.hand ?? []).map((c) => c.id));
    assert.equal(v.me?.hand?.length ?? 0, host.seats.find((x) => x.seat === s)!.cards);
  }
  // Gewählte Ziele bleiben bis zum eigenen Beat „aim“ geheim; jeder sieht nur sein eigenes.
  if (host.phase === "aim") assert(host.deck!.shots!.every((x) => x.target === undefined), "Ziele geheim");
  for (const s of seats) {
    const view = bar.view(s);
    const own = JSON.stringify(view);
    assert(!own.includes("chambers"));
    if (host.phase === "aim") {
      assert(view.deck!.shots!.every((x) => x.target === undefined));
      assert(view.me!.aim === undefined || host.deck!.shots!.some((x) => x.shooter === s));
    }
    for (const [other, ids] of hands)
      if (other !== s)
        for (const id of ids) assert(!own.includes('"' + id + '"'), "Platz " + s + " sieht Karte von " + other);
  }
  invariants(host, variant);
}

function invariants(v: TavernView, variant: RevolverVariant) {
  const alive = v.seats.filter((s) => s.alive);
  assert(alive.length >= (variant === "chaos" ? 0 : 1));
  assert(v.seats.every((s) => s.pulls <= 6 && (s.alive || s.out === "shot")));
  if (v.phase === "turn" && v.actors.length) {
    assert.equal(v.actors.length, 1);
    const actor = v.seats.find((s) => s.seat === v.actors[0])!;
    assert(actor.alive && actor.cards > 0, "Am Zug ist ein Lebender mit Karten");
    if (v.deck?.last) assert.notEqual(v.deck.last.seat, actor.seat);
    const cards = v.seats.reduce((sum, s) => sum + s.cards, 0) + v.deck!.pile;
    assert.equal(cards, alive.length * variantRules[variant].hand, "keine Karte verschwindet");
  }
}
