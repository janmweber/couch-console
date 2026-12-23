import type { Beat } from "./types.ts";

// Stützpunkt eines Läufers: Ort (0 = Start, 1 = Ziel) und Tempo je Abschnitt.
export type TrackPoint = readonly [x: number, v: number];

export type DerbyView = {
  kind: "derby";
  beat?: Beat<"gate" | "race" | "photo">; // nur play
  odds: number[]; // Quote je Läufer in Hundertsteln, sofort öffentlich
  track?: TrackPoint[][]; // nur Fernseher: je Läufer die Stützpunkte bis höchstens 1 s voraus
  winner?: number; // Index 0–5; Fernseher ab photo, Handys ab payout
  last: number[]; // Sieger dieses Tischbesuchs, neueste zuerst
};

export const gateMs = 2_000;
export const sectionMs = 1_000;
export const sections = 12;
export const raceMs = sections * sectionMs;
export const photoMs = 2_500;
export const derbyHistory = 8;

export const runners: readonly { name: string; color: string }[] = [
  { name: "Roter Baron", color: "#e23b3b" },
  { name: "Blaues Wunder", color: "#2f78e0" },
  { name: "Grüne Welle", color: "#2ba85a" },
  { name: "Gelbe Gefahr", color: "#f2c230" },
  { name: "Lila Laune", color: "#8d4fd6" },
  { name: "Weiße Weste", color: "#f5f1e6" },
];
export const derbySpots: readonly string[] = runners.map((_, i) => "r" + (i + 1));
// Index des Läufers zu einem Feld „r1“ … „r6“.
export const runnerOf = (spot: string) => Number(spot.slice(1)) - 1;
export const runnerName = (i: number) => `${i + 1} ${runners[i]?.name ?? ""}`;

// „2,5×“
export const oddsText = (quote100: number) => (quote100 / 100).toLocaleString("de-DE") + "×";

// Ort eines Läufers nach `ms` Rennzeit, mit weichem Tempo zwischen den Stützpunkten. Läuft nie über den letzten hinaus.
export function runnerAt(points: readonly TrackPoint[], ms: number) {
  if (!points.length) return 0;
  const at = Math.min(points.length - 1, Math.max(0, ms / sectionMs));
  const i = Math.min(Math.floor(at), points.length - 2);
  if (i < 0) return points[0][0];
  const [x0, v0] = points[i];
  const [x1, v1] = points[i + 1];
  const s = at - i;
  const s2 = s * s;
  const s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * x0 + (s3 - 2 * s2 + s) * v0 + (3 * s2 - 2 * s3) * x1 + (s3 - s2) * v1;
}
