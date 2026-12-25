import type { LookView } from "../../shared/lookaway.ts";
import type { Beat } from "./timeline.ts";

// Welche Klänge gehören zu einem Übergang am Fernseher? Reine Funktion ohne Web Audio (Spec 7.1).
// Ein Stand ist die Ansicht samt Abschnitt. Eine einzelne Wahl klingt nie, sonst verriete der Ton, wer gerade tippt.
export type LookMoment = { game: LookView; beat: Beat };
export type LookCue = "blocked" | "one" | "two" | "three" | "caught" | "safe" | "tie" | "round" | "finale";

export function lookCues(last: LookMoment, now: LookMoment): LookCue[] {
  const { game, beat } = now;
  if (game.paused || last.game.id !== game.id) return [];
  if (last.game.step === game.step && last.beat === beat) return [];
  switch (beat) {
    case "lead": {
      // Beginnt ein Takt nach einer Pause neu, gelten dieselben Sperren weiter.
      const fresh = last.game.takt !== game.takt || last.game.round !== game.round;
      return fresh && game.blocked.length ? ["blocked"] : [];
    }
    case "one":
    case "two":
      return [beat];
    case "snap":
      return ["three"];
    case "hit":
      if (game.look?.spared) return ["tie"];
      return [game.look?.seats.some((l) => l.caught) ? "caught" : "safe"];
    case "rest":
      if (last.game.phase === game.phase) return [];
      return game.phase === "roundEnd" ? ["round"] : game.phase === "finished" ? ["finale"] : [];
    default:
      return [];
  }
}
