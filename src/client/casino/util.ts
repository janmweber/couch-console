import { useEffect, useRef, useState, type CSSProperties } from "react";
import type {
  CasinoAccount,
  CasinoAward,
  CasinoTable,
  CasinoView,
  TableKind,
  TableView,
} from "../../shared/casino/types.ts";
import { colors } from "../duel/Booths.tsx";
import { clock, smoothClock } from "./clock.ts";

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
export const nameOf = (game: CasinoView, seat: number) => accountOf(game, seat)?.name ?? "";
// Ansicht des Tisches, wenn er von dieser Art ist.
export const viewOf = <K extends TableKind>(view: TableView, kind: K) =>
  view.kind === kind ? (view as Extract<TableView, { kind: K }>) : undefined;
export const accountOf = (game: CasinoView, seat: number) => game.accounts.find((a) => a.seat === seat);

// Aufteilung der Nachkredite in ausgezahltes Geld und Zins.
export function creditParts(game: CasinoView, account: CasinoAccount) {
  const drawn = account.creditCount * game.setup.extra;
  return { drawn, interest: account.extraCreditTaken - drawn };
}
export const awardName: Record<CasinoAward["kind"], string> = {
  roller: "High Roller",
  debt: "Schuldenkönig",
  lucky: "Glückspilz",
};

// Zeitpunkt, zu dem die aktuelle Ansicht eintraf: Uhren und Szene laufen bis zur nächsten Ansicht lokal weiter.
export function useArrival(view: CasinoView) {
  const at = useRef({ view, at: clock.now() });
  if (at.current.view !== view) at.current = { view, at: clock.now() };
  return at;
}

// Restzeit in ganzen Sekunden, solange der Tisch eine Frist hat.
export function useSeconds(view: CasinoView) {
  const arrival = useArrival(view);
  const limit = view.table?.clock;
  const running = !!limit;
  const [, draw] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => draw((n) => n + 1), 200);
    return () => clearInterval(id);
  }, [running]);
  return limit && Math.max(0, Math.ceil((limit.left - (clock.now() - arrival.current.at)) / 1000));
}

const calmMs = 250;

// Laufzeit des Teilabschnitts für HUD und Handy, zeichnet mit jedem Bild neu, bei „Bewegung reduzieren“ viermal je Sekunde.
export function useElapsed(key: string, beat?: { elapsed: number }) {
  const [smooth] = useState(smoothClock);
  const arrival = useRef({ beat, at: 0 });
  if (arrival.current.beat !== beat || !arrival.current.at) arrival.current = { beat, at: clock.now() };
  const [, draw] = useState(0);
  const running = !!beat;
  useEffect(() => {
    if (!running) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let last = -Infinity;
    let id = requestAnimationFrame(function step(now) {
      id = requestAnimationFrame(step);
      if (still.matches && now - last < calmMs) return; // ruhige Schritte statt flirrender Ziffern
      last = now;
      draw((n) => n + 1);
    });
    return () => cancelAnimationFrame(id);
  }, [running]);
  return beat ? smooth(key, beat.elapsed, arrival.current.at, clock.now()) : 0;
}

export const clockText = (seconds: number) =>
  Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
