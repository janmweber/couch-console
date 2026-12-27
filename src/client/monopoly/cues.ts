// Monopoly: Welche Klänge gehören zu einem Übergang der Host-Ansicht? Reine Funktion ohne Web Audio (Spec 8).
import { boardSize, type audioSlots, type LogKind, type MonopolyView, type Move } from "../../shared/monopoly.ts";

export type Sfx = Exclude<(typeof audioSlots)[number], "music">;
// `bid`, `gavel` und `coins` haben keinen eigenen Dateinamen, sie sind immer prozedural.
export type Sound = Sfx | "bid" | "gavel" | "coins";
export type Cue = { sound: Sound; at: number; step?: number }; // at: ms ab jetzt, step: wievielter Hüpfer oder welche Baustufe

const byLog: Partial<Record<LogKind, Sound>> = {
  buy: "buy",
  won: "gavel",
  rent: "rent",
  tax: "rent",
  fee: "rent",
  each: "rent",
  bail: "rent",
  redeem: "rent",
  salary: "coins",
  gain: "coins",
  pot: "coins",
  build: "build",
  sell: "sell",
  mortgage: "sell",
  trade: "trade",
  out: "bankrupt",
};

// Ein Ton je Landung, passend zu `strideAt` in motion.ts
function hops({ from, to, kind, ms }: Move): Cue[] {
  const count = (kind === "back" ? from - to + boardSize : to - from + boardSize) % boardSize || boardSize;
  return Array.from({ length: count }, (_, i) => ({ sound: "hop", at: ((i + 0.86) * ms) / count, step: i }));
}

export function monopolyCues(last: MonopolyView, now: MonopolyView): Cue[] {
  if (last.id !== now.id || now.paused) return [];
  const { phase, move, auction } = now;
  const cues: Cue[] = [];
  if (last.step !== now.step) {
    if (phase === "rolling") cues.push({ sound: "roll", at: 0 });
    else if (phase === "moving" && move && move.n !== last.move?.n)
      cues.push(...(move.kind === "jail" ? [{ sound: "jail" as const, at: 0 }] : hops(move)));
    else if (phase === "card") cues.push({ sound: "card", at: 0 });
    else if (phase === "auction") cues.push({ sound: "auction", at: 0 });
    else if (phase === "finished") cues.push({ sound: "win", at: 0 });
  } else if (auction && last.auction && auction.price > last.auction.price) cues.push({ sound: "bid", at: 0 });

  // Neue Ereignisse, jeder Klang höchstens einmal: Ein Notverkauf bringt viele auf einen Schlag.
  const seen = last.log.at(-1)?.n ?? 0;
  const heard = new Set<Sound>();
  for (const { n, kind, level } of now.log) {
    const sound = byLog[kind];
    if (n <= seen || !sound || heard.has(sound)) continue;
    heard.add(sound);
    cues.push({ sound, at: (heard.size - 1) * 180, step: level });
  }
  return cues;
}
