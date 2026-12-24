import { useEffect, useRef, useState } from "react";
import type { DrawAction, DrawView } from "../../shared/draw.ts";
import { colors } from "../duel/Booths.tsx";
import { text } from "./i18n.ts";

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

// Überschrift der laufenden Phase bzw. des Takts, gleich für Fernseher und Zuschauer.
export function headOf(game: DrawView): string {
  const t = text(game.lang);
  switch (game.phase) {
    case "setup":
      return t.title;
    case "draw":
      return t.drawHead;
    case "bluff":
      return t.bluffHead;
    case "vote":
      return t.voteHead;
    case "finished":
      return t.lostTitle;
    case "reveal":
      return {
        trap: t.trapHead,
        truth: t.truthHead,
        laughs: t.laughsHead,
        scores: t.scoresHead,
      }[game.reveal?.beat ?? "scores"];
  }
}

// Restzeit in ms. Der Server schickt sie nur bei Änderungen, dazwischen läuft sie hier weiter. Sie steht, wenn
// auch der Server anhält; `frozen` hält zusätzlich den letzten Wert, solange der Fernseher selbst getrennt ist.
export function useClock(game: DrawView, frozen = false): number | undefined {
  const at = useRef({ game, time: performance.now() });
  const last = useRef<number>(undefined);
  if (at.current.game !== game) at.current = { game, time: performance.now() };
  const halted = game.paused || game.waiting;
  const running = !!game.clock && !halted && !frozen;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, [running]);
  if (!frozen) {
    const spent = halted ? 0 : performance.now() - at.current.time;
    last.current = game.clock && Math.max(0, game.clock.left - spent);
  }
  return last.current;
}
