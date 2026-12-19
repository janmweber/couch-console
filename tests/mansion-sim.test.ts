// Spukvilla, Meilenstein 3: Balance-Simulation (Spec 4). Einfache Bots (tests/mansion-bots.ts) spielen über viele
// Seeds komplette Runden mit 2–6 Spielern auf beiden Grundrissen. Die Tabelle landet im Testprotokoll; die
// Skalierung aus Tabelle 1.8 ist so justiert, dass beide Seiten im Mittel beider Karten zwischen 40 und 60 % gewinnen.
import test from "node:test";
import assert from "node:assert/strict";
import { mapKeys, scale, type MansionMap } from "../src/shared/mansion.ts";
import { playRound } from "./mansion-bots.ts";

const seeds = 60;

test("Balance: Jäger gewinnen bei 2–6 Spielern auf beiden Karten etwa jede zweite Runde", (t) => {
  const rows: string[] = ["Spieler | Villa | Bibliothek | Mittel | Ø Dauer (s)"];
  for (let n = 2; n <= 6; n++) {
    const rate = {} as Record<MansionMap, number>;
    let ticks = 0;
    for (const map of mapKeys) {
      let won = 0;
      for (let s = 1; s <= seeds; s++) {
        const r = playRound(n, s, map);
        assert(r.outcome === "gebannt" || r.outcome === "erschreckt" || r.outcome === "ueberstanden", "Runde endet");
        if (r.outcome === "gebannt") won++;
        ticks += r.ticks;
      }
      rate[map] = (100 * won) / seeds;
      // Pro Karte darf die Quote schwanken (die Bots laufen in den Regalflügeln schlechter), aber nie kippen.
      assert(rate[map] >= 25 && rate[map] <= 80, `n=${n} ${map}: Jäger gewinnen ${rate[map].toFixed(0)} %`);
    }
    const mean = (rate.villa + rate.bibliothek) / 2;
    rows.push(
      `${n} | ${rate.villa.toFixed(0)} % | ${rate.bibliothek.toFixed(0)} % | ${mean.toFixed(0)} % | ${(ticks / (2 * seeds) / 20).toFixed(0)}`,
    );
    assert(mean >= 38 && mean <= 62, `n=${n}: im Mittel gewinnen die Jäger ${mean.toFixed(1)} %`);
  }
  t.diagnostic("\n" + rows.join("\n"));
});

test("Skalierung: Tabelle 1.8 wächst mit der Jägerzahl und Randwerte werden geklemmt", () => {
  const rows = [1, 2, 3, 4, 5].map((h) => scale(h));
  for (let i = 1; i < rows.length; i++) {
    assert(rows[i].hp >= rows[i - 1].hp, "Geisterkraft wächst");
    assert(rows[i].speed >= rows[i - 1].speed, "Geist-Tempo wächst");
    assert(rows[i].packs >= rows[i - 1].packs, "Packs wachsen");
    assert(rows[i].respawn >= rows[i - 1].respawn, "Packs werden knapper");
  }
  assert.deepEqual(rows, [
    { hp: 52, speed: 2.7, packs: 2, respawn: 8 },
    { hp: 54, speed: 2.8, packs: 3, respawn: 8 },
    { hp: 125, speed: 3.0, packs: 3, respawn: 10 },
    { hp: 250, speed: 3.1, packs: 3, respawn: 10 },
    { hp: 420, speed: 3.2, packs: 4, respawn: 11 },
  ]);
  assert.deepEqual(scale(0), scale(1));
  assert.deepEqual(scale(9), scale(5));
});
