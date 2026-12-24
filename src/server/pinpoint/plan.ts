// Punktlandung: Reihenfolge der Disziplinen und Werte jeder Runde (Spec 1.1 und 2.1). Zuerst wird die ideale Zeit gezogen,
// das Ziel folgt daraus. So ist jede Runde lösbar und etwa gleich lang.
import {
  glassMl,
  inputOf,
  pinDisciplines,
  type PinDemo,
  type PinDiscipline,
  type PinFacts,
  type PinRounds,
} from "../../shared/pinpoint.ts";
import { shuffle, type Rng } from "../tavern/rng.ts";

export type Course = { discipline: PinDiscipline; facts: PinFacts; demo: PinDemo; target: number };

const between = (rng: Rng, min: number, max: number) => min + rng.int(max - min + 1);

// Ohne Wiederholung und immer mit mindestens einer Tipp- und einer Halte-Disziplin.
export function planOrder(rng: Rng, rounds: PinRounds): PinDiscipline[] {
  const order = shuffle(rng, pinDisciplines).slice(0, rounds);
  for (const input of ["tap", "hold"] as const) {
    if (order.some((d) => inputOf[d] === input)) continue;
    const fitting = pinDisciplines.filter((d) => inputOf[d] === input);
    order[rng.int(order.length)] = fitting[rng.int(fitting.length)];
  }
  return order;
}

export function planCourse(rng: Rng, discipline: PinDiscipline): Course {
  if (discipline === "cliff") {
    const v = between(rng, 240, 340) / 10;
    const wet = rng.int(2) === 1;
    const skid = (v * v) / (2 * (wet ? 8.5 : 12));
    const ideal = between(rng, 2_400, 3_600);
    return {
      discipline,
      facts: { kind: "cliff", kmh: Math.round((v * 3.6) / 5) * 5, wet },
      demo: { kind: "cliff", v, skid },
      target: (v * ideal) / 1000 + skid,
    };
  }
  const target = between(rng, 300, 500);
  const ideal = between(rng, 2_000, 3_600);
  const flow = target / glassMl(1, ideal);
  const holdMs = between(rng, 900, Math.min(1_500, Math.floor(ideal * 0.8)));
  return {
    discipline,
    facts: { kind: "glass", strong: flow >= 135 },
    demo: { kind: "glass", holdMs, ml: glassMl(flow, holdMs) },
    target,
  };
}
