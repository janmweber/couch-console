// Punktlandung: Reihenfolge der Disziplinen und Werte jeder Runde (Spec 1.1 und 2.1). Zuerst wird die ideale Zeit gezogen,
// das Ziel folgt daraus. So ist jede Runde lösbar und etwa gleich lang.
import {
  glassMl,
  gravity,
  inputOf,
  pinDisciplines,
  windShift,
  type PinCourse,
  type PinDiscipline,
  type PinRounds,
} from "../../shared/pinpoint.ts";
import { shuffle, type Rng } from "../tavern/rng.ts";

export type Course = PinCourse & { discipline: PinDiscipline };

const between = (rng: Rng, min: number, max: number) => min + rng.int(max - min + 1);

// Kurz genug für das Intro und deutlich unter der idealen Dauer, sonst wäre sie verraten.
const demoHold = (rng: Rng, ideal: number) => between(rng, 900, Math.min(1_500, Math.floor(ideal * 0.8)));

// Ohne Wiederholung und immer mit mindestens einer Tipp- und einer Halte-Disziplin.
export function planOrder(rng: Rng, rounds: PinRounds): PinDiscipline[] {
  const order = shuffle(rng, pinDisciplines).slice(0, rounds);
  for (const input of ["tap", "hold"] as const) {
    if (order.some((d) => inputOf[d] === input)) continue;
    // Von dieser Art ist noch keine dabei, eine Wiederholung kann also nicht entstehen.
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
  if (discipline === "parachute") {
    const brake = between(rng, 1_800, 3_400) / 100;
    const ideal = between(rng, 3_200, 4_400) / 1000;
    return {
      discipline,
      facts: { kind: "parachute", big: brake < 26 },
      demo: { kind: "parachute", brake },
      target: (gravity * ideal ** 2) / 2 + brake,
    };
  }
  if (discipline === "bowling") {
    const target = between(rng, 1_200, 2_200) / 100;
    const ideal = between(rng, 1_500, 2_600);
    const holdMs = demoHold(rng, ideal);
    return {
      discipline,
      facts: { kind: "bowling", fast: target / (ideal / 1000) ** 2 >= 4.2 },
      demo: { kind: "bowling", holdMs, reach: target * (holdMs / ideal) ** 2 },
      target,
    };
  }
  if (discipline === "catapult") {
    const target = between(rng, 3_000, 6_000) / 100;
    const ideal = between(rng, 1_500, 2_600);
    const holdMs = demoHold(rng, ideal);
    const wind = between(rng, 3, 12) * (rng.int(2) ? 1 : -1);
    return {
      discipline,
      facts: { kind: "catapult", wind },
      demo: { kind: "catapult", holdMs, reach: (target * (holdMs / ideal) ** 2) / (1 + windShift(wind)) },
      target,
    };
  }
  const target = between(rng, 300, 500);
  const ideal = between(rng, 2_000, 3_600);
  const flow = target / glassMl(1, ideal);
  const holdMs = demoHold(rng, ideal);
  return {
    discipline,
    facts: { kind: "glass", strong: flow >= 135 },
    demo: { kind: "glass", holdMs, ml: glassMl(flow, holdMs) },
    target,
  };
}
