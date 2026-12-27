// UNO: kleine Helfer für Fernseher und Handy.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { nextSeat, type Can, type ColorId, type PublicEdition, type UnoEvent, type UnoView } from "../../shared/uno.ts";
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
export const askedBy = (can?: Can) => !!can && (can.draw !== undefined || !!can.keep || !!can.colors || !!can.targets);

// Was gerade passiert, in einer Zeile.
export function statusOf(game: UnoView): string {
  const { phase, actor, penalty, seats, direction, rules, choosing, log } = game;
  const name = nameOf(game, actor);
  switch (phase) {
    case "setup":
      return "Gleich geht es los";
    case "deal":
      return "Die Karten werden ausgeteilt";
    case "turn":
      return penalty ? `${name}: kontern oder ${penalty} nehmen` : `${name} ist dran`;
    case "drawn":
      return `${name} hat gezogen`;
    case "choose":
      return choosing === "target" ? `${name} sucht jemanden aus …` : `${name} wählt eine Farbe …`;
    case "settle": {
      if (actor === undefined) return "";
      if (penalty) {
        const victim = nextSeat(seats.map((s) => s.seat), actor, direction);
        // Mit der letzten Karte gibt es kein Kontern mehr.
        return rules.stacking && seatOf(game, actor)?.handCount
          ? `${nameOf(game, victim)} muss kontern oder nehmen`
          : `${nameOf(game, victim)} zieht ${cardsText(penalty)}`;
      }
      const last = log.filter((e) => moves.has(e.kind)).at(-1);
      if (last?.kind === "penalty") return `${nameOf(game, last.seat)} zieht ${cardsText(last.amount ?? 0)}`;
      if (last?.kind === "swap") return `${nameOf(game, last.seat)} und ${nameOf(game, last.other)} tauschen`;
      if (last?.kind === "rotate") return "Die Hände wandern weiter";
      if (last?.kind === "jump") return `${nameOf(game, last.seat)} warf dazwischen`;
      return `${name} hat ${last?.kind === "draw" ? "gezogen" : "gelegt"}`;
    }
    case "finished":
      return "Endstand";
  }
}
const moves: ReadonlySet<UnoEvent["kind"]> = new Set(["play", "jump", "draw", "penalty", "swap", "rotate"]);

export type Banner = { title: string; sub?: string; pair?: [number, number] }; // pair: wer mit wem tauscht

// Ein Ereignis als Banner unten vor dem Tisch. Was der Kartenflug schon zeigt, bekommt keines.
export function bannerOf(game: UnoView, event: UnoEvent): Banner | undefined {
  const { edition } = game;
  const { labels } = edition;
  const name = nameOf(game, event.seat);
  switch (event.kind) {
    case "play": {
      const card = edition.cards[event.card ?? ""];
      return card?.custom ? { title: card.name, sub: card.flavorText } : undefined;
    }
    case "jump":
      return { title: `${labels.jump}!`, sub: name };
    case "penalty":
      return { title: `+${event.amount} für ${name}!` };
    case "skip":
      return { title: labels.skip, sub: nameOf(game, event.other) };
    case "reverse":
      return { title: labels.reverse };
    case "color":
      return event.color && { title: edition.colors[event.color].name, sub: `gewählt von ${name}` };
    case "swap":
      return { title: labels.swap, sub: `${name} ⇄ ${nameOf(game, event.other)}`, pair: [event.seat, event.other!] };
    case "rotate":
      return { title: labels.rotate, sub: "Alle Hände wandern weiter" };
    case "discard":
      return event.color && { title: `−${cardsText(event.amount ?? 0)}`, sub: `${name} räumt ${edition.colors[event.color].name} ab` };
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

// Ein Ereignis als kurze Zeile für die Zuschauer-Ansicht. Es nennt nur, was am Tisch offen liegt.
export function logText(game: UnoView, event: UnoEvent): string | undefined {
  const { edition } = game;
  const name = nameOf(game, event.seat);
  const color = event.color && edition.colors[event.color].name;
  const card = edition.cards[event.card ?? ""]?.name;
  switch (event.kind) {
    case "play":
      return `${name} legt ${color ? color + " " : ""}${card}`;
    case "jump":
      return `${name} wirft ${color ? color + " " : ""}${card} dazwischen`;
    case "draw":
    case "penalty":
      return `${name} zieht ${cardsText(event.amount ?? 0)}`;
    case "skip":
      return `${nameOf(game, event.other)} setzt aus`;
    case "color":
      return `${name} wählt ${color}`;
    case "swap":
      return `${name} und ${nameOf(game, event.other)} tauschen`;
    case "discard":
      return `${name} räumt ${color} ab`;
    case "uno":
      return `${name}: ${edition.labels.uno}`;
    case "caught":
      return `${name} erwischt, +${event.amount}`;
    default:
      return bannerOf(game, event)?.title;
  }
}

const listed = new Intl.ListFormat("de", { type: "conjunction" });
export function verdict(game: UnoView) {
  const names = (game.results ?? []).filter((r) => r.rank === 1).map((r) => nameOf(game, r.seat));
  return names.length === 1 ? names[0] + " gewinnt!" : listed.format(names) + " teilen sich den Sieg!";
}
