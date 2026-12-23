import type { Beat } from "./types.ts";

export type RouletteView = {
  kind: "roulette";
  beat?: Beat<"spin" | "drop">; // nur play
  number?: number; // Fernseher ab drop, Handys ab payout
  last: number[]; // letzte Zahlen dieses Tischbesuchs, neueste zuerst
};

export const spinMs = 5_000;
export const dropMs = 3_000;
export const historyLength = 10;

// Reihenfolge im Kessel, im Uhrzeigersinn von oben gesehen.
export const wheel: readonly number[] = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7,
  28, 12, 35, 3, 26,
];

const reds = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export type RouletteColor = "green" | "red" | "black";
export const colorOf = (n: number): RouletteColor => (n === 0 ? "green" : reds.has(n) ? "red" : "black");

// Außenfelder. Die 0 verliert auf allen.
const outside: Record<string, { name: string; quote100: number; covers: (n: number) => boolean }> = {
  d1: { name: "1. Dutzend", quote100: 300, covers: (n) => n >= 1 && n <= 12 },
  d2: { name: "2. Dutzend", quote100: 300, covers: (n) => n >= 13 && n <= 24 },
  d3: { name: "3. Dutzend", quote100: 300, covers: (n) => n >= 25 },
  low: { name: "1–18", quote100: 200, covers: (n) => n >= 1 && n <= 18 },
  high: { name: "19–36", quote100: 200, covers: (n) => n >= 19 },
  even: { name: "Gerade", quote100: 200, covers: (n) => n > 0 && n % 2 === 0 },
  odd: { name: "Ungerade", quote100: 200, covers: (n) => n % 2 === 1 },
  red: { name: "Rot", quote100: 200, covers: (n) => colorOf(n) === "red" },
  black: { name: "Schwarz", quote100: 200, covers: (n) => colorOf(n) === "black" },
};
export const outsideSpots = Object.keys(outside);
export const spots: readonly string[] = [...Array.from({ length: 37 }, (_, n) => "n" + n), ...outsideSpots];

// Zahl eines Zahlenfelds, sonst undefined.
export const numberOf = (spot: string) => (spot in outside ? undefined : Number(spot.slice(1)));

export const covers = (spot: string, n: number) => outside[spot]?.covers(n) ?? numberOf(spot) === n;

// Quote in Hundertsteln inklusive Einsatz, 0 bei verlorener Wette.
export const quoteOf = (spot: string, n: number) => (covers(spot, n) ? (outside[spot]?.quote100 ?? 3600) : 0);

export const spotName = (spot: string) => outside[spot]?.name ?? "Zahl " + numberOf(spot);

const colorNames: Record<RouletteColor, string> = { green: "Grün", red: "Rot", black: "Schwarz" };
// „17 · Schwarz · Ungerade“
export const numberText = (n: number) =>
  [String(n), colorNames[colorOf(n)], ...(n ? [n % 2 ? "Ungerade" : "Gerade"] : [])].join(" · ");
