// Shy Guy Says: Maße der Bühne (1280 × 720) und Bewegungen, ohne DOM und ohne Canvas.
import type { FlagsTvView, Side } from "../../shared/flags.ts";

export const hostX = 640;
export const hostY = 384; // Standfläche des Ansagers
export const floorY = 566; // Oberkante der Plattformen
export const sinkMs = 350; // so lange bleiben die Flaggen nach dem Urteil noch oben

const settle = 26; // Zeitkonstante: nach rund 80 ms ist eine Flagge oben

// Platz einer Plattform in Sitzreihenfolge. Zusammen passen acht zwischen x = 50 und x = 1230.
export function slotOf(index: number, count: number) {
  const wide = Math.min(190, 1180 / count);
  return { x: hostX + (index - (count - 1) / 2) * wide, wide };
}

export const toward = (from: number, to: number, dt: number) => to + (from - to) * Math.exp(-dt / settle);

// Folgt allein der gemeldeten Stellung, nie einer Vorausberechnung. closed: ms seit dem Urteil.
export function raised(game: FlagsTvView, side: Side, closed: number): number {
  const { beat } = game;
  return beat?.[side] && (beat.open || closed < sinkMs) ? 1 : 0;
}
