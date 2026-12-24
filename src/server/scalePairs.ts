// Augenmaß: Paarungen einer Partie und Slider-Fenster einer Runde (Spec 1.4 und 3.3). Alles hier bleibt am Server.
import { box, fit, kindOf, limit, span, type ScalePair, type ScaleRounds, type ScaleWindow } from "../shared/scale.ts";
import { objectOf, scaleObjects, type ScaleId } from "../shared/scaleCatalog.ts";
import { scaleSizes } from "./scaleData.ts";
import type { Rng } from "./tavern/rng.ts";

export const ratioOf = ({ ref, target }: ScalePair) => scaleSizes[target].sizeMm / scaleSizes[ref].sizeMm;

// Gleichverteilt in [0, 1) mit 2^32 Stufen. Ein grobes Raster würde die Lösung über runde Größen verraten.
const uniform = (rng: Rng) => rng.int(2 ** 32) / 2 ** 32;
const round4 = (x: number) => Number(x.toPrecision(4));

// Verschobenes Fenster um das wahre Verhältnis und eine davon unabhängige Startstellung.
export function makeWindow(ratio: number, rng: Rng): { window: ScaleWindow; start: number } {
  const width = Math.log(span);
  const r = Math.log(ratio);
  const lo = Math.max(0.18, 1 - (Math.log(limit) - r) / width);
  const hi = Math.min(0.82, (r + Math.log(limit)) / width);
  const truth = lo + (hi - lo) * uniform(rng);
  const fMin = round4(ratio * span ** -truth);
  return { window: { fMin, fMax: round4(fMin * span) }, start: 0.1 + 0.8 * uniform(rng) };
}

const tolerance = 1e-9;
type Band = { min: number; max: number }; // Grenzen für |ln r|
const classic: Band = { min: Math.log(1.1), max: Math.log(5) };
const zoom: Band = { min: Math.log(3), max: Math.log(12) };
const nearTie = Math.log(1.25);
const phone = { w: 358, h: 400 }; // Referenzbühne: Hier muss auch das kleinere Objekt erkennbar bleiben.
const minPixels = 12;

const logRatio = (pair: ScalePair) => Math.log(ratioOf(pair));
const isNear = (pair: ScalePair) => Math.abs(logRatio(pair)) < nearTie;
const isBuildings = ({ ref, target }: ScalePair) =>
  objectOf(ref).category === "bauwerke" && objectOf(target).category === "bauwerke";

function playable(pair: ScalePair, band: Band) {
  if (pair.ref === pair.target) return false;
  const size = Math.abs(logRatio(pair));
  if (size < band.min - tolerance || size > band.max + tolerance) return false;
  if (objectOf(pair.ref).category === objectOf(pair.target).category && !isBuildings(pair)) return false;
  const ratio = ratioOf(pair);
  const unit = fit(phone, 20, box(objectOf(pair.ref)), box(objectOf(pair.target)), ratio);
  return Math.min(unit, unit * ratio) >= minPixels;
}

const allPairs: ScalePair[] = scaleObjects.flatMap((a) =>
  scaleObjects.map((b) => ({ ref: a.id, target: b.id }) as ScalePair),
);
const classicPairs = allPairs.filter((p) => playable(p, classic)); // auch für die Kette
const zoomPairs = allPairs.filter((p) => playable(p, zoom));

const samePair = (a: ScalePair, b: ScalePair) =>
  (a.ref === b.ref && a.target === b.target) || (a.ref === b.target && a.target === b.ref);

// Ein Anlauf. Je höher die Stufe, desto weniger Regeln gelten (Spec 3.3).
function attempt(rounds: ScaleRounds, rng: Rng, level: number, recent: ReadonlySet<ScaleId>) {
  const seen = new Map<ScaleId, number>(); // Objekt → Runde, in der es vorkommt
  const plan: ScalePair[] = [];
  // Das Finale zieht zuerst, damit es die größte Auswahl hat.
  for (const round of [rounds, ...Array.from({ length: rounds - 1 }, (_, i) => i + 1)]) {
    const kind = kindOf(round, rounds);
    // In der Kette wandert das Ziel der Vorrunde nach links, es ist dann absichtlich nicht neu.
    const carried = kind === "chain" ? plan[round - 2].target : undefined;
    const free = (id: ScaleId) => {
      if (level === 0 && recent.has(id)) return false;
      const other = seen.get(id);
      return other === undefined || level === 3 || (level === 2 && Math.abs(round - other) >= 4);
    };
    const placed = plan.filter(Boolean);
    const choices = (kind === "zoom" ? zoomPairs : classicPairs).filter(
      (p) =>
        (carried ? p.ref === carried : free(p.ref)) &&
        free(p.target) &&
        !placed.some((q) => samePair(p, q)) &&
        (level > 0 ||
          (!(isNear(p) && placed.some(isNear)) && !(isBuildings(p) && placed.filter(isBuildings).length >= 2))),
    );
    if (!choices.length) return;
    const pair = choices[rng.int(choices.length)];
    seen.set(pair.ref, round);
    seen.set(pair.target, round);
    plan[round - 1] = pair;
  }
  if (level === 0) {
    const larger = plan.filter((p) => logRatio(p) > 0).length;
    // Bei einer einzelnen Runde gibt es nichts auszugleichen.
    if (rounds > 1 && Math.min(larger, rounds - larger) < Math.ceil(rounds / 3)) return;
  }
  return plan;
}

// Plant die ganze Partie im Voraus. Der Plan bleibt geheim, nur das aktuelle Paar verlässt den Server.
export function planGame(rounds: ScaleRounds, rng: Rng, recent: ReadonlySet<ScaleId> = new Set()): ScalePair[] {
  for (let level = 0; level <= 3; level++)
    for (let i = 0; i < 60; i++) {
      const plan = attempt(rounds, rng, level, recent);
      if (plan) return plan;
    }
  throw Error("Augenmaß: Der Katalog reicht nicht für " + rounds + " Runden.");
}
