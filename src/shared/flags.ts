// Shy Guy Says: Typen, Spielwerte und Wertung (Spec docs/shy-guy-says-spec.md). Zeiten in ms.
export const minPlayers = 2;
export const roundOptions = [1, 3, 5] as const;
export type FlagsRounds = (typeof roundOptions)[number];
export type FlagsPhase = "setup" | "countdown" | "play" | "roundEnd" | "finished";

// left ist immer links aus Sicht der Zuschauer und immer rot, right immer blau.
export const sides = ["left", "right"] as const;
export type Side = (typeof sides)[number];
export const isSide = (value: unknown): value is Side => (sides as readonly unknown[]).includes(value);

// --- Tempo (Spec 1.5) ----------------------------------------------------------------------------
export type FlagsKind = "echt" | "zuck" | "wechsel" | "doppel";
export type Tempo = {
  beats: number; // Takte je Stufe
  window: number; // Zeit ab der letzten Bewegung
  rest: number; // Pause nach dem Urteil
  feints: number; // Anteil der Finten in Prozent
  mix: readonly Exclude<FlagsKind, "echt">[]; // welche Finten vorkommen, alle gleich oft
  hold: number; // so lange steht die erste Flagge bei `zuck` und `wechsel`; länger ist schwerer
};
export const tempos: readonly Tempo[] = [
  { beats: 3, window: 1400, rest: 900, feints: 0, mix: [], hold: 0 },
  { beats: 3, window: 1150, rest: 800, feints: 0, mix: [], hold: 0 },
  { beats: 4, window: 950, rest: 700, feints: 20, mix: ["zuck"], hold: 140 },
  { beats: 4, window: 800, rest: 620, feints: 25, mix: ["zuck", "doppel"], hold: 160 },
  { beats: 4, window: 680, rest: 560, feints: 30, mix: ["zuck", "doppel", "wechsel"], hold: 180 },
  { beats: 4, window: 570, rest: 500, feints: 35, mix: ["zuck", "doppel", "wechsel"], hold: 200 },
  { beats: 12, window: 480, rest: 460, feints: 40, mix: ["zuck", "doppel", "wechsel"], hold: 220 },
];

export const lagMs = 100, // Kulanz für WLAN und Fernseher, auf jedes Fenster
  countMs = 3000,
  ruleMs = 2000, // Regelkarte vor der ersten Runde
  fallMs = 900, // längere Ruhe, wenn jemand fliegt
  fasterMs = 600, // vor einer neuen Stufe
  suddenMs = 1200, // Ansage vor dem Stechen
  closeMs = 1400, // so lange bleibt der letzte Sturz zu sehen
  endMs = 3500,
  dryLimit = 3; // ergebnislose Takte hintereinander, dann ist das Stechen geteilt

// --- Wertung (Spec 1.4) --------------------------------------------------------------------------
export type FlagsVerdict = "ok" | "wrong" | "feint" | "late";

// `side` ist bei `wechsel` die zweite Seite.
export function answerOf(kind: FlagsKind, side: Side): Side | "none" {
  return kind === "zuck" || kind === "doppel" ? "none" : side;
}

export function judge(kind: FlagsKind, side: Side, press?: Side): FlagsVerdict {
  const answer = answerOf(kind, side);
  if (answer === "none") return press ? "feint" : "ok";
  if (!press) return "late";
  if (press === answer) return "ok";
  return kind === "wechsel" ? "feint" : "wrong";
}

export type FlagsOut = "wrong" | "feint" | "late" | "slow" | "gone"; // slow: Stechen, gone: getrennt
export const outTexts: Record<FlagsOut, string> = {
  wrong: "Falsche Flagge!",
  feint: "Reingefallen!",
  late: "Zu langsam!",
  slow: "Am langsamsten!",
  gone: "Verbindung weg",
};

// --- Protokoll (Spec 2.4) ------------------------------------------------------------------------
export type FlagsAction =
  | { type: "setup"; rounds: FlagsRounds }
  | { type: "begin" }
  | { type: "press"; side: Side };

export type FlagsSeat = {
  seat: number;
  name: string;
  character: number;
  online: boolean;
  points: number;
  alive: boolean; // steht in dieser Runde noch
  out?: FlagsOut;
  place?: number; // Platz in dieser Runde, sobald er feststeht
  gain?: number; // Punkte dieser Runde, sobald sie entschieden ist
  press?: Side; // TV: im laufenden Takt sofort. Handys: erst ab dem Urteil
};
export type FlagsBeat = {
  n: number; // zählt in der Runde hoch
  moves: number; // Bewegungen bisher, 1 ab dem Signal
  left: boolean; // welche Flaggen gerade oben sind
  right: boolean;
  open: boolean; // false ab dem Urteil
  answer?: Side | "none"; // ab dem Urteil
};
type Shared = {
  id: string;
  step: number; // steigt mit jeder Phase, nicht mit jedem Takt
  phase: FlagsPhase;
  paused?: "tv" | "players";
  rounds: FlagsRounds;
  round: number; // 0 im Setup
  tempo: number; // 1 bis 7
  sudden?: true; // Stechen
  seats: FlagsSeat[];
  beat?: FlagsBeat;
  clock?: { left: number; total: number }; // Countdown, Fenster ohne Kulanz oder Ruhe
  winners?: number[]; // sobald die Runde entschieden ist
  champions?: number[]; // finished
};
export type FlagsTvView = Shared & { role: "tv" };
// me fehlt im Setup und bei Zuschauern. Das Handy zeigt `beat` nie an, nur Bots lesen es.
export type FlagsPadView = Shared & { role: "pad"; me?: { alive: boolean; press?: Side } };
export type FlagsView = FlagsTvView | FlagsPadView;
