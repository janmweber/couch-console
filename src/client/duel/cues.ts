import type { DuelState } from "../../shared/protocol.ts";

// Welche Klänge gehören zu einem Übergang der Host-Ansicht? Reine Funktion ohne Web Audio, siehe tests/show-cues.test.ts.
export type DuelCue = "ready" | "early" | "go" | "win" | "none";

const early = (game: DuelState) => game.scores.filter((p) => p.early).length;

export function duelCues(last: DuelState, now: DuelState): DuelCue[] {
  if (now.phase === "waiting" && last.phase !== "waiting") return ["ready"];
  if (last.id !== now.id) return [];
  const cues: DuelCue[] = [];
  if (last.phase === "waiting" && early(now) > early(last)) cues.push("early");
  // Der erste Treffer klingt sofort, die Runde läuft danach für die Zeiten der anderen noch weiter.
  if (now.winner !== undefined && last.winner === undefined) cues.push("win");
  if (last.phase === now.phase) return cues;
  if (now.phase === "go") cues.push("go");
  // Der Endstand nach einem Rundenergebnis ist nichts Neues.
  else if ((now.phase === "result" || now.phase === "finished") && last.phase !== "result" && now.winner === undefined)
    cues.push("none");
  return cues;
}
