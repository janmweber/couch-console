import { useEffect, useRef, useState } from "react";
import { categoryNames, type KniffelView } from "../../shared/kniffel.ts";
import { colors } from "../duel/Booths.tsx";

export const title = "Klau-Kniffel";

// Farbe je Tischplatz – auf TV und Handy gleich.
export function seatColor(game: KniffelView, seat: number) {
  const i = game.setup.seats.indexOf(seat);
  return i < 0 ? "#b9976a" : colors[i % colors.length];
}

export const guestOf = (game: KniffelView, seat?: number) => game.seats.find((s) => s.seat === seat);
export const nameOf = (game: KniffelView, seat?: number) => guestOf(game, seat)?.name ?? "?";

export const ranking = (game: KniffelView) =>
  [...game.seats].sort((a, b) => b.points - a.points || b.fields - a.fields);

// Würfeln und Entscheiden zeigt die Kamera von nahem, sonst die ganze Runde.
export const closeUp = (game: KniffelView) =>
  game.phase === "rolling" || (game.phase === "turn" && game.rolls > 0);

// Restzeit des Zugs in ms, zwischen den Ansichten weitergezählt.
export function useClock(game: KniffelView) {
  const { clock, paused, phase } = game;
  const at = useRef({ game, time: performance.now() });
  if (at.current.game !== game) at.current = { game, time: performance.now() };
  const running = !!clock && !paused && phase === "turn";
  const [, draw] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => draw((n) => n + 1), 200);
    return () => clearInterval(id);
  }, [running]);
  if (!clock) return;
  const left = Math.max(0, clock.left - (running ? performance.now() - at.current.time : 0));
  return { seconds: Math.ceil(left / 1000), share: left / clock.total };
}

// Was zuletzt eingetragen wurde, als Überschrift und Punktezeile.
export function news(game: KniffelView) {
  const last = game.last;
  if (!last) return;
  const name = nameOf(game, last.seat);
  const field = last.category ? categoryNames[last.category] : "";
  const victim = nameOf(game, last.from);
  switch (last.kind) {
    case "dud":
      return { big: "Niete!", line: name + " geht leer aus" };
    case "free":
      return { big: field, line: `${name} +${last.points}` };
    case "improve":
      return { big: field + " verbessert", line: `${name} +${last.points - (last.old ?? 0)}` };
    case "steal":
      return { big: "Geklaut!", line: `${field}: ${name} +${last.points} · ${victim} −${last.old}` };
    case "crack":
      return { big: "Siegel geknackt!", line: `${field}: ${name} +${last.points} · ${victim} −${last.old}` };
  }
}
