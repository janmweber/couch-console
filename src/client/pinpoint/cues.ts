// Punktlandung: Welche Klänge gehören zu einem Übergang der Host-Ansicht? Reine Funktion ohne Web Audio (Spec 7.1).
import {
  demoAt,
  inputOf,
  revealTiming,
  tapDrop,
  tapRest,
  tapValue,
  type PinDiscipline,
  type PinTvView,
} from "../../shared/pinpoint.ts";
import { courseOf, demoPlan, replays } from "./stage/timing.ts";

export type PinSound =
  | "card"
  | "go"
  | "engine"
  | "screech"
  | "plunge"
  | "wind"
  | "plop"
  | "crash"
  | "gurgle"
  | "splash"
  | "roll"
  | "stretch"
  | "fling"
  | "thud"
  | "drum"
  | "bullseye"
  | "fanfare"
  | "sigh"
  | "finale";
export type PinCue = { sound: PinSound; at: number; length?: number }; // ms ab jetzt

const moving: Partial<Record<PinDiscipline, PinSound>> = { cliff: "engine", parachute: "wind" };
const pulled: Partial<Record<PinDiscipline, PinSound>> = { cliff: "screech", parachute: "plop" };
const fallen: Partial<Record<PinDiscipline, PinSound>> = { cliff: "plunge", parachute: "crash" };

function demoCues(game: PinTvView): PinCue[] {
  const { demo } = game;
  const cues: PinCue[] = [{ sound: "card", at: 0 }];
  if (!demo) return cues;
  const { lead, move } = demoPlan(demo);
  const then = demoAt + lead;
  switch (demo.kind) {
    case "cliff":
      return [...cues, { sound: "engine", at: demoAt, length: lead }, { sound: "screech", at: then, length: move }];
    case "parachute":
      return [...cues, { sound: "wind", at: demoAt, length: lead }, { sound: "plop", at: then }];
    case "glass":
      return [...cues, { sound: "gurgle", at: demoAt, length: lead + move }];
    case "bowling":
      return [...cues, { sound: "stretch", at: demoAt, length: lead }, { sound: "roll", at: then, length: move }];
    case "catapult":
      return [
        ...cues,
        { sound: "stretch", at: demoAt, length: lead },
        { sound: "fling", at: then },
        { sound: "thud", at: then + move },
      ];
  }
}

// Halten: Erst in der Auflösung ist zu hören, was vorher niemand wissen durfte.
function replayCues(game: PinTvView): PinCue[] {
  const plan = replays(game);
  const shots = [...plan];
  if (!shots.length) return [];
  const length = Math.max(...shots.map(([, s]) => s.ms));
  if (game.discipline === "bowling") return [{ sound: "roll", at: 0, length }];
  if (game.discipline === "catapult")
    return [{ sound: "fling", at: 0 }, ...shots.map(([, s]): PinCue => ({ sound: "thud", at: s.ms }))];
  const spilled = (game.results ?? []).filter((r) => r.bust && r.value !== undefined);
  return [
    { sound: "gurgle", at: 0, length },
    ...spilled.map((r): PinCue => {
      return { sound: "splash", at: ((plan.get(r.seat)?.ms ?? length) * 100) / (r.value ?? 100) };
    }),
  ];
}

export function pinCues(last: PinTvView, now: PinTvView): PinCue[] {
  const { phase, discipline, clock } = now;
  if (now.paused) return [];
  if (phase === "finished") return last.phase === "finished" ? [] : [{ sound: "finale", at: 0 }];
  if (!discipline || !clock) return [];
  const input = inputOf[discipline];
  const fresh = last.id !== now.id || last.step !== now.step;
  if (phase === "intro") return fresh ? demoCues(now) : [];
  const course = courseOf(now);
  if (!course) return [];

  if (phase === "play") {
    const cues: PinCue[] = [];
    const start = (clock.startAt ?? clock.now) - clock.now;
    if (fresh) {
      cues.push({ sound: "go", at: Math.max(0, start) });
      if (input === "tap") cues.push({ sound: moving[discipline]!, at: Math.max(0, start), length: tapDrop(course) });
    }
    if (input === "hold" || fresh) return cues;
    for (const { seat, t } of now.taps ?? []) {
      if (last.taps?.some((p) => p.seat === seat)) continue;
      const rest = Math.max(0, start + tapRest(course, t));
      cues.push({ sound: pulled[discipline]!, at: 0, length: Math.min(1_800, rest) });
      if (tapValue(course, t) < 0) cues.push({ sound: fallen[discipline]!, at: rest });
    }
    // Wer gar nicht getippt hat, stürzt ab, ohne dass vorher ein Tippen ankam.
    const lost = (game: PinTvView) => game.seats.filter((s) => s.done).length - (game.taps?.length ?? 0);
    if (lost(now) > lost(last)) cues.push({ sound: fallen[discipline]!, at: 0 });
    return cues;
  }

  const results = now.results ?? [];
  if (fresh) {
    const { run, settleAt } = revealTiming[input];
    return [
      ...(input === "hold" ? replayCues(now) : []),
      { sound: "drum", at: run, length: settleAt - run },
    ];
  }
  if (!now.settled || last.settled) return [];
  if (!results.some((r) => r.winner)) return [{ sound: "sigh", at: 0 }];
  const cues: PinCue[] = [{ sound: "fanfare", at: 0 }];
  if (results.some((r) => r.bullseye)) cues.push({ sound: "bullseye", at: 500 });
  return cues;
}
