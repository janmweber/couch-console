import {
  boardSize,
  family,
  isProperty,
  rentOf,
  type MonopolyAction,
  type MonopolyView,
} from "../../../shared/monopoly.ts";
import type { TurnAdapter } from "../types.ts";

const usualRoll = 7;

// Geld, das für die nächsten Felder in der Hinterhand bleiben soll.
function reserve({ edition, deeds, seats }: MonopolyView, seat: number) {
  const from = seats.find((s) => s.seat === seat)!.tile;
  const rents = Array.from({ length: 12 }, (_, i) => {
    const index = (from + 1 + i) % boardSize;
    return deeds[index]?.owner === seat ? 0 : rentOf(edition, deeds, index, usualRoll);
  });
  return Math.max(edition.rules.salary, 0.6 * Math.max(...rents));
}

function wants(game: MonopolyView, seat: number) {
  const { edition, deeds, seats } = game;
  const { tile: index, cash } = seats.find((s) => s.seat === seat)!;
  const tile = edition.tiles[index];
  if (!isProperty(tile)) return false;
  // Die letzte Karte einer Gruppe nimmt er immer.
  if (family(edition, index).every((i) => i === index || deeds[i]?.owner === seat)) return true;
  return cash - tile.price >= reserve(game, seat) / 2;
}

// Solange viel zu kaufen ist, kostet jeder Zug im Gefängnis Grundstücke. Später sitzt er die Strafe ab.
function hurried({ edition, deeds }: MonopolyView) {
  const lots = edition.tiles.flatMap((tile, i) => (isProperty(tile) ? [i] : []));
  return lots.filter((i) => !deeds[i]).length > 0.4 * lots.length;
}

function choose(game: MonopolyView, seat: number): MonopolyAction | undefined {
  const can = game.me?.can;
  if (!can) return;
  if (can.buy) return { type: wants(game, seat) ? "buy" : "decline" };
  if (can.pardon && hurried(game)) return { type: "pardon" };
  if (can.bail && hurried(game)) return { type: "bail" };
  if (can.roll) return { type: "roll" };
  if (can.next) return { type: "next" };
  if (can.end) return { type: "end" };
}

// Monopoly, einfacher Bot: würfeln, kaufen, aus dem Gefängnis kommen, Zug beenden. Sieht nur `view(seat)`.
export const monopoly: TurnAdapter<MonopolyView> = {
  memory: () => undefined,
  cue({ game, seat }) {
    if (game.paused || !choose(game, seat)) return;
    // Karten sollen am Fernseher lesbar bleiben.
    return { key: String(game.step), delay: game.phase === "card" ? "read" : "think" };
  },
  act({ game, seat }) {
    const action = choose(game, seat);
    return action && ["monopoly", game.id, game.step, action];
  },
};
