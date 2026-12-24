import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { ScribbleAction, ScribbleView } from "../../shared/scribble.ts";
import { seatColor } from "../draw/util.ts";

export type Send = (action: ScribbleAction) => void;

export const hue = (seat: number) => ({ "--hue": seatColor(seat) }) as CSSProperties;
export const seatOf = (game: ScribbleView, seat?: number) => game.seats.find((p) => p.seat === seat);
export const nameOf = (game: ScribbleView, seat?: number) => seatOf(game, seat)?.name ?? "?";

const slack = 400; // so weit darf die Anzeige vom Server abweichen, ohne neu anzusetzen

// Restzeit in ms, läuft zwischen den Ansichten lokal weiter. Der Server zählt in ganzen Takten und schickt dem
// Fernseher beim Zeichnen viele Ansichten; kleine Abweichungen gelten deshalb nicht, sonst flackerten die Sekunden.
// `frozen` hält den letzten Wert, solange der Fernseher selbst getrennt ist.
export function useClock(game: ScribbleView, frozen = false): number | undefined {
  const halted = game.paused || game.waiting;
  const { step, clock } = game;
  const seen = useRef<ScribbleView>(undefined);
  const anchor = useRef({ step: -1, halted, left: 0, time: 0 });
  const last = useRef<number>(undefined);
  const now = performance.now();
  const remaining = () => {
    const { left, time } = anchor.current;
    return Math.max(0, left - (anchor.current.halted ? 0 : now - time));
  };
  if (seen.current !== game) {
    seen.current = game;
    const same = anchor.current.step === step && anchor.current.halted === halted;
    if (clock && (!same || Math.abs(remaining() - clock.left) >= slack))
      anchor.current = { step, halted, left: clock.left, time: now };
  }
  const running = !!clock && !halted && !frozen;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, [running]);
  if (!frozen) last.current = clock && remaining();
  return last.current;
}
