import { brass, sigh, tone } from "../show/sound.ts";
import type { QuizCue } from "./cues.ts";

export const quizSounds: Record<QuizCue, () => void> = {
  // Neue Frage: Aufschwung und zwei helle Glocken
  question() {
    tone({ length: 0.22, from: 220, to: 659.3, volume: 0.09, type: "sine", attack: 0.08 });
    tone({ at: 0.18, length: 0.3, from: 659.3, volume: 0.12 });
    tone({ at: 0.3, length: 0.5, from: 987.8, volume: 0.12 });
  },
  // Jemand hat geantwortet: kurzer Klick nach oben
  answer() {
    tone({ length: 0.12, from: 523.3, to: 784, volume: 0.12, type: "sine" });
  },
  // Die letzten Sekunden: Holzklopfer
  tick() {
    tone({ length: 0.07, from: 1100, to: 700, volume: 0.13, attack: 0.002 });
  },
  // Auflösung mit Punkten: aufsteigender Dur-Dreiklang
  right() {
    [523.3, 659.3, 784, 1046.5].forEach((from, i) => tone({ at: i * 0.08, length: 0.55, from, volume: 0.1 }));
  },
  wrong: () => sigh(),
  // Endstand: Fanfare in C-Dur
  final() {
    [523.3, 523.3, 659.3].forEach((from, i) => brass(from, i * 0.14, 0.17, 0.08));
    for (const from of [349.2, 440, 698.5]) brass(from, 0.44, 0.38, 0.06);
    for (const from of [392, 523.3, 659.3, 784]) brass(from, 0.86, 1.4, 0.055);
    [1046.5, 1318.5, 1568, 2093].forEach((from, i) => tone({ at: 0.95 + i * 0.09, length: 0.6, from, volume: 0.04, type: "sine" }));
  },
};
