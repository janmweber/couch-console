import type { QuizState } from "../../shared/protocol.ts";

// Welche Klänge gehören zu einem Übergang der Host-Ansicht? Reine Funktion ohne Web Audio, siehe tests/show-cues.test.ts.
export type QuizCue = "question" | "answer" | "tick" | "right" | "wrong" | "final";

export const rushSeconds = 5; // ab hier tickt die Uhr, wie die Musik in music.ts

const answered = (game: QuizState) => game.scores.filter((p) => p.answered).length;

export function quizCues(last: QuizState, now: QuizState): QuizCue[] {
  if (now.phase === "question") {
    if (last.phase !== "question") return ["question"];
    if (last.id !== now.id || last.round !== now.round) return [];
    const cues: QuizCue[] = [];
    // Nur neue Antworten klingen. Ändern bleibt still, sonst verriete der Fernseher das Zögern.
    if (answered(now) > answered(last)) cues.push("answer");
    if (now.seconds < last.seconds && now.seconds > 0 && now.seconds <= rushSeconds) cues.push("tick");
    return cues;
  }
  if (last.id !== now.id || last.phase === now.phase) return [];
  if (now.phase === "reveal") return [now.scores.some((p) => p.right) ? "right" : "wrong"];
  if (now.phase === "finished") return ["final"];
  return [];
}
