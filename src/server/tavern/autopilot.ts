import { matches, maxPlay, suits, type TableRank } from "../../shared/tavern/deck.ts";
import { countDice, faces, minCount, type Bid } from "../../shared/tavern/dice.ts";
import type { Card, DiceVariant } from "../../shared/tavern/types.ts";
import type { Rng } from "./rng.ts";

// Zug bei Zeitablauf: bei Pflicht anklagen, sonst genau eine Karte legen – bevorzugt eine passende.
// Klagt nie freiwillig an und legt den Teufel nie freiwillig: Hält er nur noch den Teufel, klagt er an,
// solange das möglich ist, und legt ihn erst sonst.
export function deckAutopilot(
  hand: readonly Card[],
  table: TableRank,
  forced: boolean,
  rng: Rng,
  canAccuse = true,
): { type: "liar" } | { type: "play"; cards: string[] } {
  if (forced || !hand.length) return { type: "liar" };
  const plain = hand.filter((c) => c.rank !== "devil");
  if (!plain.length && canAccuse) return { type: "liar" };
  const pool = plain.length ? plain : hand;
  const good = pool.filter((c) => matches(c.rank, table));
  const from = good.length ? good : pool;
  return { type: "play", cards: [from[rng.int(from.length)].id] };
}

// Lügen ohne Revolver: legt ehrlich, was passt, sonst eine zufällige Karte. Eröffnet mit dem häufigsten Wert.
// Zweifelt nur, wenn die letzte Ansage mit den eigenen Karten unmöglich stimmen kann.
export function liesAutopilot(
  hand: readonly Card[],
  rank: TableRank | undefined,
  lastCount: number,
  rng: Rng,
): { type: "liar" } | { type: "play"; cards: string[]; rank?: TableRank } {
  const of = (r: TableRank) => hand.filter((c) => c.rank === r);
  if (rank) {
    const good = of(rank);
    if (lastCount && good.length + lastCount > suits.length) return { type: "liar" };
    const cards = good.length ? good.slice(0, maxPlay) : [hand[rng.int(hand.length)]];
    return { type: "play", cards: cards.map((c) => c.id) };
  }
  const best = hand
    .map((c) => c.rank as TableRank)
    .reduce((a, b) => (of(b).length > of(a).length ? b : a));
  return { type: "play", cards: of(best).slice(0, maxPlay).map((c) => c.id), rank: best };
}

// Chaos: zufälliges lebendes Ziel.
export function aimAutopilot(targets: readonly number[], rng: Rng): number {
  return targets[rng.int(targets.length)];
}

// Würfelbluff bei Zeitablauf: schätzt die Anzahl je Augenzahl (eigene Würfel + Erwartung für den Rest).
// Ist das stehende Gebot deutlich zu hoch oder nicht mehr zu überbieten, ruft er „Lügner“; sonst bietet er
// das günstigste Gebot auf die Augenzahl mit dem größten Polster.
export function diceAutopilot(
  own: readonly number[],
  bid: Bid | undefined,
  total: number,
  variant: DiceVariant,
): { type: "liar" } | { type: "bid"; bid: Bid } {
  const unknown = total - own.length;
  const estimate = (face: number) =>
    countDice(own, face, variant) + unknown * (variant === "traditional" && face !== 1 ? 1 / 3 : 1 / 6);
  if (bid && estimate(bid.face) < bid.count - 1) return { type: "liar" };
  let best: { bid: Bid; margin: number } | undefined;
  for (const face of faces) {
    const count = minCount(face, bid);
    if (count > total) continue;
    const margin = estimate(face) - count;
    if (!best || margin > best.margin) best = { bid: { count, face }, margin };
  }
  if (!best || (bid && best.margin < -1)) return bid ? { type: "liar" } : { type: "bid", bid: { count: 1, face: 6 } };
  return { type: "bid", bid: best.bid };
}

// Kugelpoker bei Zeitablauf: schieben, wenn möglich, sonst mitgehen. Steigt nie aus, erhöht nie, tauscht nie.
export function pokerAutopilot(canCheck: boolean): { type: "check" } | { type: "call" } {
  return canCheck ? { type: "check" } : { type: "call" };
}
