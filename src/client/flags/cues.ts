// Shy Guy Says: Welche Klänge gehören zu einem Übergang der Host-Ansicht? Reine Funktion ohne Web Audio (Spec Kapitel 5).
import { countMs, sides, type FlagsTvView, type Side } from "../../shared/flags.ts";
import { tickGap } from "./motion.ts";

export type FlagsSound =
  | "count"
  | "go"
  | "tick"
  | Side // Flagge geht hoch
  | "squeak"
  | "pling"
  | "toot"
  | "faster"
  | "roll"
  | "fanfare"
  | "finale";
export type FlagsCue = { sound: FlagsSound; at: number }; // ms ab jetzt

export const fasterLead = 450; // so lange vor den Ticks beginnen Aufwärtslauf und Trommelwirbel
export const rollLead = 950;

// Bewegung im offenen Takt. Klingt allein nach dem, was schon zu sehen ist: Eine Finte beginnt wie ein echtes Kommando.
function moveCues(last: FlagsTvView, now: FlagsTvView): FlagsCue[] {
  const beat = now.beat!;
  const before = last.step === now.step && last.beat?.n === beat.n ? last.beat : undefined;
  if (before?.moves === beat.moves) return [];
  const raised = sides.filter((side) => beat[side] && !before?.[side]);
  return [...(beat.moves > 1 ? (["squeak"] as const) : []), ...raised].map((sound) => ({ sound, at: 0 }));
}

// Urteil: ein gemeinsames Pling, wenn jemand richtig lag, und je Ausgeschiedenem eine Tröte.
function verdictCues(last: FlagsTvView, now: FlagsTvView): FlagsCue[] {
  const fallen = now.seats.filter((s) => s.out && !last.seats.some((o) => o.seat === s.seat && o.out));
  const right = [...now.seats.filter((s) => s.alive), ...fallen].some((s) => (s.press ?? "none") === now.beat!.answer);
  return [
    ...(right ? [{ sound: "pling", at: 0 } as const] : []),
    ...fallen.map((_, i) => ({ sound: "toot", at: 140 + i * 130 }) as const),
  ];
}

export function flagsCues(last: FlagsTvView, now: FlagsTvView): FlagsCue[] {
  const { phase, beat, clock, winners } = now;
  if (now.paused) return [];
  const fresh = last.id !== now.id || last.step !== now.step;
  if (phase === "finished") return fresh ? [{ sound: "finale", at: 0 }] : [];
  if (phase === "roundEnd") return fresh ? [{ sound: "fanfare", at: 0 }] : [];
  if (!clock) return [];
  if (phase === "countdown") {
    // Nach einer Pause ohne Mitspieler läuft derselbe Countdown erst jetzt los.
    if (!fresh && !last.paused) return [];
    const cues: FlagsCue[] = [];
    for (let left = countMs; left > 0; left -= 1000)
      if (left <= clock.left + 50) cues.push({ sound: "count", at: Math.max(0, clock.left - left) });
    return cues;
  }
  if (beat?.open) return moveCues(last, now);

  const judged = !!beat && (last.beat?.n !== beat.n || last.beat.open);
  if (!fresh && !judged) return [];
  const cues: FlagsCue[] = judged ? verdictCues(last, now) : [{ sound: "go", at: 0 }];
  if (winners) return cues;
  // Zwei Holz-Ticks holen zum Signal aus, in jeder Ruhe gleich. Ihr Abstand folgt nur der Stufe.
  const gap = tickGap(now.tempo);
  const ticks = Math.max(0, clock.left - 2 * gap);
  if (judged && now.sudden && !last.sudden) cues.push({ sound: "roll", at: Math.max(0, ticks - rollLead) });
  else if (judged && now.tempo > last.tempo) cues.push({ sound: "faster", at: Math.max(0, ticks - fasterLead) });
  return [...cues, { sound: "tick", at: ticks }, { sound: "tick", at: ticks + gap }];
}
