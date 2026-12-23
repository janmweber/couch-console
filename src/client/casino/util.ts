import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { CasinoTable, CasinoView } from "../../shared/casino/types.ts";
import { colors } from "../duel/Booths.tsx";

export const title = "Sofa-Casino";

// Farbe je Spielerplatz, gleich auf Fernseher und Handy.
export const seatColor = (seat: number) => colors[(seat - 1) % colors.length];
export const hue = (seat: number) => ({ "--hue": seatColor(seat) }) as CSSProperties;

export const money = (value: number) =>
  value >= 1_000_000
    ? (value / 1_000_000).toLocaleString("de-DE", { maximumFractionDigits: 2 }) + " Mio."
    : value.toLocaleString("de-DE");
// Mit Vorzeichen: „+350“, „−50“, „±0“
export const signed = (value: number) => (value > 0 ? "+" : value < 0 ? "−" : "±") + money(Math.abs(value));
export const trend = (value: number) => (value > 0 ? "up" : value < 0 ? "down" : "even");

export const resultOf = (table: CasinoTable, seat: number) => table.results?.find((r) => r.seat === seat);
export const accountOf = (game: CasinoView, seat: number) => game.accounts.find((a) => a.seat === seat);

// Zeitpunkt, zu dem die aktuelle Ansicht eintraf: Uhren und Szene laufen bis zur nächsten Ansicht lokal weiter.
export function useArrival(view: CasinoView) {
  const at = useRef({ view, at: performance.now() });
  if (at.current.view !== view) at.current = { view, at: performance.now() };
  return at;
}

// Restzeit in ganzen Sekunden, solange der Tisch eine Frist hat.
export function useSeconds(view: CasinoView) {
  const arrival = useArrival(view);
  const clock = view.table?.clock;
  const running = !!clock;
  const [, draw] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => draw((n) => n + 1), 200);
    return () => clearInterval(id);
  }, [running]);
  return clock && Math.max(0, Math.ceil((clock.left - (performance.now() - arrival.current.at)) / 1000));
}
export const clockText = (seconds: number) =>
  Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
