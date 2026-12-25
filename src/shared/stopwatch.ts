// Blinde Stoppuhr (Spec: docs/blind-stopwatch-spec.md): Typen, alle Spielwerte und die Wertung für Server, Fernseher und Handy.
import { pointsFor } from "./pinpoint.ts";

export const minPlayers = 2;
export const roundOptions = [1, 3, 5] as const;
export type SwRounds = (typeof roundOptions)[number];

// --- Zeiten in ms ----------------------------------------------------------------------------------
export const targets: readonly number[] = Array.from({ length: 12 }, (_, i) => 5_500 + 500 * i); // 5,50 bis 11,00 s
export const cardMs = 1_500; // Zielzeit groß im Bild, danach 3 – 2 – 1
export const countdownMs = cardMs + 3_000;
export const visibleMs = 2_000; // so lange läuft die Uhr sichtbar mit, vorher ist der Buzzer gesperrt
export const overMs = 4_500; // so lange nach der Zielzeit darf noch gestoppt werden
export const lagMs = 150; // so viel WLAN-Verzögerung gleicht der Server aus
export const restMs = 700; // kurze Ruhe nach dem letzten Stopp
export const settleAt = 4_800; // Punkte in der Auflösung
export const revealMs = 7_500;
export const roundEndMs = 3_500;

// --- Störfeuer (Spec 4.2) ---------------------------------------------------------------------------
// Der Server zieht den ganzen Plan vorab, Bild und Ton am Fernseher lesen beide daraus. `at` ist ms ab dem Start der Uhr.
export type SwNoise =
  | { kind: "digits"; at: number; ms: number; from: number; rate: number; lane: number } // falsche Uhr huscht vorbei
  | { kind: "tempo"; at: number; ms: number; bpm: number } // Metronom und Takt der Stör-Ticks, lückenlos
  | { kind: "flash"; at: number; ms: number; text: number }; // falsches Signal
export const noiseLanes = 4; // Plätze der Fake-Ziffern neben der Uhr
export const noiseTexts = ["JETZT!", "Schon vorbei?", "Noch lange nicht!", "Worauf wartest du?"] as const;
export const nowText = 0; // „JETZT!“, nie in der Nähe der Zielzeit

// --- Wertung ---------------------------------------------------------------------------------------
export const halfMs = 500; // Abweichung, bei der es noch 500 Punkte gibt; ab dem Vierfachen 0
export const exactMs = 100; // darunter ist es eine „Punktlandung!“

// Auf die angezeigten Hundertstel gerundet, damit gleiche Anzeige auch gleiche Punkte heißt.
export function judge(targetMs: number, ms?: number): Omit<SwResult, "seat" | "winner"> {
  if (ms === undefined) return { points: 0, exact: false };
  const stoppedMs = Math.round(ms / 10) * 10;
  const offMs = stoppedMs - targetMs;
  const distance = Math.abs(offMs);
  return { stoppedMs, offMs, points: pointsFor(distance, halfMs), exact: distance < exactMs };
}

// --- Protokoll -------------------------------------------------------------------------------------
export type SwPhase = "setup" | "countdown" | "run" | "reveal" | "roundEnd" | "finished";

export type SwAction =
  | { type: "setup"; rounds: SwRounds } // nur Host
  | { type: "begin" } // nur Host
  | { type: "stop"; at?: number }; // Zeitpunkt der Berührung in Serverzeit

export type SwResult = {
  seat: number;
  stoppedMs?: number; // fehlt ohne Stopp
  offMs?: number; // negativ heißt zu früh
  points: number;
  exact: boolean;
  winner: boolean;
};

export type SwSeat = {
  seat: number;
  name: string;
  character: number;
  online: boolean;
  points: number;
  stopped: boolean; // mehr erfährt vor der Auflösung niemand
};

type Shared = {
  id: string;
  step: number;
  phase: SwPhase;
  paused?: "tv" | "players";
  rounds: number;
  round: number;
  targetMs?: number; // ab countdown
  blind?: true; // nur run: Die Uhr ist verdeckt, der Buzzer offen
  settled?: true; // Punkte dieser Runde gebucht
  seats: SwSeat[];
  results?: SwResult[]; // Fernseher ab reveal, Handys erst mit den Punkten; bleiben bis zum Endstand
};
export type SwTvView = Shared & {
  role: "tv";
  // Serverzeit in ms. In run fehlt `now`, sonst stünde bei jedem Stopp sein Zeitpunkt in der Ansicht.
  clock?: { now?: number; phaseAt: number; startAt: number };
  noise?: SwNoise[]; // nur countdown und run
};
export type SwPadView = Shared & { role: "pad"; playing: boolean }; // false: schaut zu
export type SwView = SwTvView | SwPadView;

// --- Texte -----------------------------------------------------------------------------------------
const twoDigits = (ms: number) =>
  (ms / 1000).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const timeText = (ms: number) => twoDigits(ms) + "\u00a0s";
export function offText({ offMs }: Pick<SwResult, "offMs">) {
  if (offMs === undefined) return "Nicht gestoppt";
  return (offMs < 0 ? "−" : offMs > 0 ? "+" : "±") + timeText(Math.abs(offMs));
}
