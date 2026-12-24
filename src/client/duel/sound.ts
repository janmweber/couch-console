import { brass, sigh, tone } from "../show/sound.ts";
import type { DuelCue } from "./cues.ts";

// Nur „JETZT“ ist hell und laut. Alles, was vorher klingt, bleibt tief, damit es niemand für das Signal hält.
export const duelSounds: Record<DuelCue, () => void> = {
  // Runde beginnt: zwei dumpfe Pauken
  ready() {
    tone({ length: 0.22, from: 130, to: 82, volume: 0.24, type: "sine" });
    tone({ at: 0.2, length: 0.34, from: 110, to: 65, volume: 0.24, type: "sine" });
  },
  // Frühstart: schnarrender Summer
  early() {
    tone({ length: 0.32, from: 116, to: 98, volume: 0.17, type: "sawtooth", cutoff: 900 });
    tone({ length: 0.32, from: 123, to: 104, volume: 0.12, type: "square", cutoff: 700 });
  },
  // Das Signal, ohne Anlauf
  go() {
    for (const from of [880, 1318.5, 1760]) tone({ length: 0.5, from, volume: 0.17, attack: 0.002 });
    tone({ length: 0.16, from: 880, volume: 0.12, type: "square", cutoff: 3500, attack: 0.002 });
  },
  // Treffer: Schlag auf den Buzzer, dann eine kurze Fanfare
  win() {
    tone({ length: 0.16, from: 240, to: 70, volume: 0.32, type: "sine", attack: 0.002 });
    [392, 493.9, 587.3].forEach((from, i) => brass(from, 0.16 + i * 0.11, 0.16, 0.085));
    for (const from of [392, 587.3, 784]) brass(from, 0.52, 0.8, 0.07);
  },
  // Kein Treffer; kurz warten, falls eben noch der Summer lief
  none: () => sigh(0.25),
};
