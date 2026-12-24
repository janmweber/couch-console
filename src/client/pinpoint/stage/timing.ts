// Punktlandung: Zeitpläne, die Bild und Ton teilen. Alle Zeiten in ms ab Beginn der Phase bzw. der Vorführung.
import { holdFor, pourMs, type PinCourse, type PinDemo, type PinTvView } from "../../../shared/pinpoint.ts";

const replayMs = 2_400; // so lange läuft im Foto-Finish der weiteste Versuch

export function courseOf({ facts, demo, target }: PinTvView): PinCourse | undefined {
  return facts && demo && target !== undefined ? { facts, demo, target } : undefined;
}

// Probelauf: erst die Eingabe bzw. der Anlauf, dann die Folge daraus.
export function demoPlan(demo: PinDemo): { lead: number; move: number } {
  switch (demo.kind) {
    case "cliff":
      return { lead: 800, move: Math.min((2_000 * demo.skid) / demo.v, 1_400) }; // lange Bremsungen gerafft
    case "parachute":
      return { lead: 900, move: 1_300 };
    case "glass":
      return { lead: demo.holdMs, move: pourMs(0) };
    default:
      return { lead: demo.holdMs, move: 800 };
  }
}

export type Replay = { hold: number; ms: number }; // Haltedauer und Dauer im Foto-Finish

// Alle Halte-Versuche laufen gleichzeitig ab, mit demselben Zeitraffer für alle.
export function replays(game: PinTvView): Map<number, Replay> {
  const course = courseOf(game);
  const list = new Map<number, Replay>();
  if (!course) return list;
  const glass = course.demo.kind === "glass";
  for (const { seat, value } of game.results ?? []) {
    if (value === undefined) continue;
    const hold = holdFor(course, value);
    list.set(seat, { hold, ms: glass ? pourMs(hold) : hold });
  }
  const longest = Math.max(1, ...[...list.values()].map((r) => r.ms));
  // Rollen und Fliegen dauert so lange, wie das Tempo hoch war, also im Verhältnis zur Haltedauer.
  const factor = glass ? Math.min(1, replayMs / longest) : replayMs / longest;
  for (const r of list.values()) r.ms *= factor;
  return list;
}
