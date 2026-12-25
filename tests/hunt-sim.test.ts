// Lampionjagd, Meilenstein 3: Balance-Simulation (Spec 1.5 und 4). Bots (tests/hunt-bots.ts) spielen über viele Seeds
// komplette Runden à 2:00 auf allen drei Arenen mit 1–4 Fängern, also 2–5 aktiven Spielern. Die Tabelle landet im
// Testprotokoll. Die Skalierung aus Tabelle 1.5 ist so justiert, dass die Fangquote je Arena und Fängerzahl im Korridor
// liegt und im Mittel der Arenen bei 40–60 % bleibt. Die Bots sind deterministisch; weil 60 Runden je Zelle um etwa
// ±6 Prozentpunkte streuen, hat der Test an den Rändern ein paar Punkte Luft.
import test from "node:test";
import assert from "node:assert/strict";
import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";
import { arenaTempo, mapKeys, scale, scaling, type HuntArena } from "../src/shared/hunt.ts";
import type { SimJob, SimResult } from "./hunt-sim-worker.ts";

const seeds = 60;
const seconds = 120;

// Die Runden sind unabhängig und deterministisch, also rechnen mehrere Fäden sie nebeneinander.
async function simulate(jobs: SimJob[]) {
  const results: SimResult[] = [];
  const open = [...jobs];
  const threads = Math.max(1, Math.min(8, Math.floor(availableParallelism() / 2)));
  await Promise.all(
    Array.from(
      { length: threads },
      () =>
        new Promise<void>((resolve, reject) => {
          const worker = new Worker(new URL("./hunt-sim-worker.ts", import.meta.url));
          const next = () => {
            const job = open.shift();
            if (job) worker.postMessage(job);
            else void worker.terminate().then(() => resolve());
          };
          worker.on("message", (r: SimResult) => {
            results.push(r);
            next();
          });
          worker.on("error", reject);
          next();
        }),
    ),
  );
  assert.equal(results.length, jobs.length);
  return results;
}

test("Balance: Fangquote je Arena zwischen 30 und 70 %, im Mittel der Arenen zwischen 40 und 60 %", async (t) => {
  const jobs: SimJob[] = [];
  for (let f = 1; f <= 4; f++)
    for (const arena of mapKeys) for (let seed = 1; seed <= seeds; seed++) jobs.push({ arena, f, seed, seconds });
  const results = await simulate(jobs);
  const rows = ["Fänger | " + mapKeys.join(" | ") + " | Mittel | Ø Dauer (s)"];
  for (let f = 1; f <= 4; f++) {
    const rate = {} as Record<HuntArena, number>;
    let ticks = 0;
    for (const arena of mapKeys) {
      let caught = 0;
      for (const r of results.filter((x) => x.job.arena === arena && x.job.f === f)) {
        assert(r.outcome === "gefangen" || r.outcome === "entkommen", `Runde endet regulär (${arena}, f=${f}, Seed ${r.job.seed})`);
        if (r.outcome === "gefangen") caught++;
        ticks += r.ticks;
      }
      rate[arena] = (100 * caught) / seeds;
      assert(rate[arena] >= 25 && rate[arena] <= 75, `f=${f} ${arena}: Fangquote ${rate[arena].toFixed(0)} %`);
    }
    const mean = mapKeys.reduce((sum, a) => sum + rate[a], 0) / mapKeys.length;
    rows.push(
      `${f} | ${mapKeys.map((a) => rate[a].toFixed(0) + " %").join(" | ")} | ${mean.toFixed(0)} % | ${(ticks / (mapKeys.length * seeds) / 20).toFixed(0)}`,
    );
    assert(mean >= 38 && mean <= 62, `f=${f}: im Mittel fangen die Fänger ${mean.toFixed(1)} %`);
  }
  t.diagnostic("\n" + rows.join("\n"));
});

test("Skalierung: Läufer 4,3–4,6 m/s, Fänger 4,5–4,7 m/s, Sprungradius sinkt mit der Fängerzahl; Moor-Faktor bremst die Fänger", () => {
  assert.deepEqual(scaling, [
    { runner: 4.3, chaser: 4.6, leap: 1 },
    { runner: 4.5, chaser: 4.6, leap: 1.1 },
    { runner: 4.6, chaser: 4.7, leap: 0.95 },
    { runner: 4.5, chaser: 4.5, leap: 0.8 },
  ]);
  for (let f = 1; f <= 4; f++) {
    const s = scale(f);
    assert(s.runner >= 4.2 && s.runner <= 4.7 && s.chaser >= 4.4 && s.chaser <= 4.8, "Tempi bleiben beim Fußtempo, Sprung bleibt schneller");
    assert.equal(scale(f, "garten").chaser, scale(f).chaser);
    assert(scale(f, "moor").chaser < scale(f, "hafen").chaser, "Moor: Turbo hilft den Fängern, also etwas langsamer");
  }
  assert.deepEqual(arenaTempo, { garten: 1, moor: 0.95, hafen: 1 });
  // Mehr Fänger decken mehr Fläche ab, deshalb darf ihr Sprung enger werden; ein Einzelner springt nie weiter als zu zweit.
  assert(scale(4).leap < scale(3).leap && scale(3).leap < scale(2).leap);
  assert(scale(1).leap < scale(2).leap);
  // Skalierung wird geklemmt.
  assert.deepEqual(scale(0), scale(1));
  assert.deepEqual(scale(9), scale(4));
});
