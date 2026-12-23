import { useEffect, useRef, useState } from "react";
import type { DrawAction, DrawView } from "../../shared/draw.ts";
import { colors } from "../duel/Booths.tsx";

// Weniger Bewegung gewünscht: Bilder erscheinen dann sofort fertig.
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export type Send = (action: DrawAction) => void;

// Farbe je Spielerplatz, gleich auf Fernseher und Handy.
export const seatColor = (seat: number) => colors[(seat - 1) % colors.length];
export const seatOf = (game: DrawView, seat?: number) => game.seats.find((p) => p.seat === seat);
export const letter = (index: number) => String.fromCharCode(65 + index);
export const time = (ms: number) => {
  const seconds = Math.ceil(ms / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
};

// Restzeit in ms. Der Server schickt sie nur bei Änderungen, dazwischen läuft sie hier weiter.
export function useClock(game: DrawView): number | undefined {
  const at = useRef({ game, time: performance.now() });
  if (at.current.game !== game) at.current = { game, time: performance.now() };
  const running = !!game.clock;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, [running]);
  return game.clock && Math.max(0, game.clock.left - (performance.now() - at.current.time));
}
