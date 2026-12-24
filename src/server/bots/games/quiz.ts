import type { QuizState } from "../../../shared/protocol.ts";
import type { Rng } from "../../tavern/rng.ts";
import type { TurnAdapter } from "../types.ts";

// Jahreszahlen bleiben glaubhaft, alles andere streut gleichmäßig über die Größenordnungen von 10 bis 500 000.
function guess(question: string, rng: Rng) {
  if (question.startsWith("In welchem Jahr")) return 1900 + rng.int(121);
  return Math.round(10 * 50_000 ** (rng.int(1_001) / 1_000));
}

// Quizduell und Schätzspiel: eine zufällige gültige Antwort. Die Lösung steht vor der Auflösung nicht in der Ansicht.
export const quiz: TurnAdapter<QuizState> = {
  memory: () => undefined,
  cue({ game, seat }) {
    const me = game.scores.find((p) => p.seat === seat);
    if (game.phase === "question" && me && !me.answered) return { key: String(game.round), delay: "think" };
  },
  act: ({ game, rng }) => [
    "answer",
    game.id,
    game.round,
    game.mode === "estimate" ? guess(game.question, rng) : rng.int(game.options.length),
  ],
};
