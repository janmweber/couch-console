import type { Beat } from "./types.ts";

// Ausgestiegen bei `at100` (Hundertstel), gebucht wird `payout`.
export type CrashOut = { seat: number; at100: number; payout: number };

export type CrashView = {
  kind: "crash";
  beat?: Beat<"countdown" | "flight" | "crashed">; // nur play; `total` im Flug ist immer die Zeit bis zum Mond
  outs: CrashOut[]; // in der Reihenfolge des Absprungs
  // Erst nach dem Flug: boom = abgestürzt, safe = alle vorher ausgestiegen, moon = Mond erreicht
  end?: { how: "boom" | "safe" | "moon"; crash100: number; reached100: number };
  last: number[]; // Absturzwerte dieses Tischbesuchs, neueste zuerst
};

export const countdownMs = 3_000;
export const crashedMs = 2_500;
export const doubleMs = 6_000; // so lange dauert jede Verdopplung
export const moon100 = 5_000;
export const crashHistory = 8;

export const multiplierAt = (ms: number) => Math.min(moon100, Math.floor(100 * 2 ** (Math.max(0, ms) / doubleMs)));
// Flugzeit bis zu einem Multiplikator in Hundertsteln.
export const flightMs = (m100: number) => Math.log2(Math.max(100, m100) / 100) * doubleMs;
export const moonMs = Math.ceil(flightMs(moon100));

// „2,37×“
export const timesText = (m100: number) =>
  (m100 / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "×";
