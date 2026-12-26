// UNO: kleine Helfer für Fernseher und Handy.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Can, ColorId, PublicEdition, UnoEvent, UnoView } from "../../shared/uno.ts";
import { colors } from "../duel/Booths.tsx";

export const seatColor = (seat: number) => colors[(seat - 1) % colors.length];
export const seatStyle = (seat: number) => ({ "--hue": seatColor(seat) }) as CSSProperties;
export const seatOf = (game: UnoView, seat?: number) => game.seats.find((s) => s.seat === seat);
export const nameOf = (game: UnoView, seat?: number) => seatOf(game, seat)?.name ?? "?";
export const cardsText = (n: number) => n + (n === 1 ? " Karte" : " Karten");
export const colorStyle = (edition: PublicEdition, color?: ColorId) =>
  (color ? { "--card": edition.colors[color].hex, "--on-card": inkOn(edition.colors[color].hex) } : {}) as CSSProperties;

// Lesbare Schrift auf einer beliebigen Kartenfarbe
export function inkOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#1c1a24" : "#ffffff";
}

// Restzeit der Phase, zwischen zwei Ansichten weitergezählt.
export function useClock(game: UnoView) {
  const { clock, paused } = game;
  const at = useRef({ game, time: performance.now() });
  if (at.current.game !== game) at.current = { game, time: performance.now() };
  const running = !!clock && !paused;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick((n) => n + 1), 200);
    return () => clearInterval(id);
  }, [running]);
  if (!clock) return;
  const left = Math.max(0, clock.left - (running ? performance.now() - at.current.time : 0));
  return { seconds: Math.ceil(left / 1000), share: clock.total ? left / clock.total : 0 };
}

// Wartet das Spiel auf dieses Handy?
export const askedBy = (can?: Can) => !!can && (can.draw !== undefined || !!can.keep || !!can.colors);

// Was gerade passiert, in einer Zeile.
export function statusOf(game: UnoView): string {
  const { phase, actor, penalty, seats, direction } = game;
  const name = nameOf(game, actor);
  switch (phase) {
    case "setup":
      return "Gleich geht es los";
    case "deal":
      return "Die Karten werden ausgeteilt";
    case "turn":
      return `${name} ist dran`;
    case "drawn":
      return `${name} hat gezogen`;
    case "choose":
      return `${name} wählt eine Farbe …`;
    case "settle": {
      if (actor === undefined) return "";
      if (!penalty) {
        const last = game.log.filter((e) => e.kind === "play" || e.kind === "draw" || e.kind === "penalty").at(-1);
        if (last?.kind === "penalty") return `${nameOf(game, last.seat)} zieht ${cardsText(last.amount ?? 0)}`;
        return `${name} hat ${last?.kind === "draw" ? "gezogen" : "gelegt"}`;
      }
      const at = seats.findIndex((s) => s.seat === actor);
      const victim = seats[(at + direction + seats.length) % seats.length];
      return `${victim.name} zieht ${cardsText(penalty)}`;
    }
    case "finished":
      return "Endstand";
  }
}

// Ein Ereignis als Banner in der Tischmitte. Was der Kartenflug schon zeigt, bekommt keines.
export function bannerOf(game: UnoView, event: UnoEvent): { title: string; sub?: string } | undefined {
  const { edition } = game;
  const { labels } = edition;
  const name = nameOf(game, event.seat);
  switch (event.kind) {
    case "play": {
      const card = edition.cards[event.card ?? ""];
      return card?.custom ? { title: card.name, sub: card.flavorText } : undefined;
    }
    case "penalty":
      return { title: `+${event.amount} für ${name}!` };
    case "skip":
      return { title: labels.skip, sub: nameOf(game, event.other) };
    case "reverse":
      return { title: labels.reverse };
    case "color":
      return event.color && { title: edition.colors[event.color].name, sub: `gewählt von ${name}` };
    case "uno":
      return { title: labels.uno, sub: name };
    case "caught":
      return { title: labels.catch, sub: `${name}: +${event.amount}` };
    case "shuffle":
      return { title: "Neu gemischt" };
    case "win":
      return { title: `${name} ist fertig!` };
    case "draw":
      return;
  }
}

const listed = new Intl.ListFormat("de", { type: "conjunction" });
export function verdict(game: UnoView) {
  const names = (game.results ?? []).filter((r) => r.rank === 1).map((r) => nameOf(game, r.seat));
  return names.length === 1 ? names[0] + " gewinnt!" : listed.format(names) + " teilen sich den Sieg!";
}
