import type { DuelState } from "../../shared/protocol.ts";
import { champions, verdict } from "../show/parts.tsx";

export const seconds = (ms: number) => (ms / 1000).toLocaleString("de-DE", { minimumFractionDigits: 3 }) + "\u00a0s";

// Überschrift der Phase, gleich für Fernseher und Handy.
export function headline({ phase, scores, winner }: DuelState): string {
  if (phase === "waiting") return "Warten …";
  if (phase === "go") return "JETZT!";
  const missed = scores.every((p) => p.early) ? "Alle zu früh!" : "Zeit vorbei!";
  if (phase === "result") {
    const name = scores.find((p) => p.seat === winner)?.name;
    return name ? name + " war am schnellsten!" : missed;
  }
  return champions(scores).length ? verdict(scores) : missed;
}
