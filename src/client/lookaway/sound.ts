import { brass, tone } from "../show/sound.ts";
import type { LookCue } from "./cues.ts";

// Trommelschlag: kurzer Knall über einem fallenden Bauch
function drum(from: number, volume: number) {
  tone({ length: 0.24, from, to: from * 0.5, volume, type: "sine", attack: 0.002 });
  tone({ length: 0.05, from: from * 4, to: from * 2, volume: volume * 0.35, type: "square", cutoff: 2400, attack: 0.001 });
}

export const lookSounds: Record<LookCue, () => void> = {
  // Neue Sperren: Zwei Riegel fallen zu.
  blocked() {
    [0, 0.13].forEach((at) => {
      tone({ at, length: 0.09, from: 320, to: 150, volume: 0.15, type: "square", cutoff: 1500, attack: 0.002 });
      tone({ at, length: 0.14, from: 120, to: 70, volume: 0.2, type: "sine", attack: 0.002 });
    });
  },
  one: () => drum(150, 0.3),
  two: () => drum(200, 0.33),
  // „3!“: Akzent, dazu wischen die Köpfe herum.
  three() {
    drum(270, 0.36);
    for (const from of [523.3, 784]) tone({ length: 0.3, from, volume: 0.1, attack: 0.003 });
    tone({ length: 0.2, from: 260, to: 1900, volume: 0.09, type: "sawtooth", cutoff: 1700, attack: 0.06 });
  },
  // Buzzer, einmal für alle Erwischten
  caught() {
    tone({ length: 0.5, from: 155, to: 138, volume: 0.17, type: "sawtooth", cutoff: 1100 });
    tone({ length: 0.5, from: 164, to: 146, volume: 0.12, type: "square", cutoff: 800 });
  },
  // Niemand erwischt: Pling
  safe() {
    tone({ length: 0.5, from: 1046.5, volume: 0.15, type: "sine", attack: 0.003 });
    tone({ at: 0.09, length: 0.65, from: 1568, volume: 0.13, type: "sine", attack: 0.003 });
  },
  // Stechen: offene Frage aus drei Stößen
  tie() {
    [311.1, 311.1, 440].forEach((from, i) => brass(from, i * 0.14, i === 2 ? 0.45 : 0.11, 0.085));
  },
  round() {
    [392, 523.3].forEach((from, i) => brass(from, i * 0.12, 0.14, 0.085));
    for (const from of [392, 523.3, 659.3]) brass(from, 0.26, 0.6, 0.06);
  },
  finale() {
    [392, 523.3, 659.3, 784].forEach((from, i) => brass(from, i * 0.13, 0.16, 0.085));
    for (const from of [523.3, 659.3, 784, 1046.5]) brass(from, 0.54, 1.2, 0.055);
    [1568, 2093, 2637].forEach((from, i) => tone({ at: 0.7 + i * 0.12, length: 0.5, from, volume: 0.05, type: "sine" }));
  },
};
