import type { DuelState } from "../../shared/protocol.ts";

// Welche Klänge gehören zu einem Übergang der Host-Ansicht? Reine Funktion ohne Web Audio, siehe tests/show-cues.test.ts.
export type DuelCue = "ready" | "early" | "go" | "win" | "none";

const early = (game: DuelState) => game.scores.filter((p) => p.early).length;

export function duelCues(last: DuelState, now: DuelState): DuelCue[] {
  if (now.phase === "waiting" && last.phase !== "waiting") return ["ready"];
  if (last.id !== now.id) return [];
  const cues: DuelCue[] = [];
  if (last.phase === "waiting" && early(now) > early(last)) cues.push("early");
  if (last.phase === now.phase) return cues;
  if (now.phase === "go") cues.push("go");
  // Der Endstand nach einem Rundenergebnis ist kein neuer Treffer.
  else if ((now.phase === "result" || now.phase === "finished") && last.phase !== "result")
    cues.push(now.winner === undefined ? "none" : "win");
  return cues;
}
