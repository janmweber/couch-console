import type { RouletteView } from "./roulette.ts";

// Sofa-Casino: Ansicht, Aktionen und Konstanten (Spec docs/casino-spec.md). Alle Beträge sind ganze Chips.
export type TableKind = "roulette";
export type TableView = RouletteView;
export type TableMove = { type: "hit" | "stand" | "double"; turn: number } | { type: "cashout" };

export type CasinoPhase = "setup" | "lounge" | "table" | "summary";
export type TableStage = "bet" | "play" | "payout";
export type Exit = "lounge" | "summary";
export type Slip = readonly { spot: string; amount: number }[];

export const credits = [500, 1000, 2500] as const;
export type CasinoSetup = { credit: (typeof credits)[number]; auto: boolean };

export type CasinoAccount = {
  seat: number;
  name: string;
  character: number;
  online: boolean;
  chips: number; // Guthaben einschließlich gebundener Einsätze
  inPlay: number; // in der laufenden Runde gebunden, Teil von chips
  startingCredit: number;
  extraCreditTaken: number;
  creditCount: number;
  totalCredit: number;
  net: number;
  roundsPlayed: number;
  biggestWin: number; // größter Reingewinn einer Runde
  totalWagered: number;
};

export type CasinoTable = {
  round: number;
  stage: TableStage;
  clock?: { left: number; total: number }; // bet; payout nur mit automatischem Folgeschritt
  ready: number[]; // Plätze, nie Beträge
  limit: number;
  exit?: Exit; // vorgemerkter Wechsel
  voidable: boolean;
  stakes?: { seat: number; slip: Slip }[]; // ab play
  outcome?: "played" | "empty" | "void"; // nur payout
  results?: CasinoResult[]; // nur payout
  game: TableView;
};
export type CasinoResult = { seat: number; stake: number; payout: number };

export type CasinoMe = {
  seat: number;
  spectator: boolean;
  slip?: Slip; // nur der eigene, nur in bet
  repeat?: number; // Summe des letzten gewerteten Zettels an diesem Tisch
};

export type CasinoSummary = { ranks: { seat: number; rank: number }[]; house: number };

export type CasinoView = {
  id: string;
  step: number;
  phase: CasinoPhase;
  setup: CasinoSetup;
  accounts: CasinoAccount[]; // im Setup leer
  table?: CasinoTable;
  summary?: CasinoSummary;
  me?: CasinoMe; // nur Handy
};

export type CasinoAction =
  // Host
  | { type: "setup"; setup: CasinoSetup }
  | { type: "open" }
  | { type: "table"; table: TableKind }
  | { type: "next" }
  | { type: "exit"; to: Exit | null } // null nimmt die Vormerkung zurück
  | { type: "void" }
  // Spieler
  | { type: "place"; spot: string; amount: number | "max" }
  | { type: "undo" | "clear" | "repeat" }
  | { type: "ready"; ready: boolean }
  | { type: "join" } // Nachzügler ohne Konto
  | { type: "play"; move: TableMove };

// Taktgeber eines Teilabschnitts von `play`: Szene, HUD und Ton rechnen daraus weiter.
export type Beat<Name extends string> = { name: Name; elapsed: number; total: number };

export const minStake = 10; // zugleich Schrittweite
export const limitFactor = 10; // Hauslimit je Runde als Vielfaches des Startkredits
export const autoMs = 10_000; // nächste Runde startet von selbst
export const exitMs = 5_000; // vorgemerkter Wechsel nach der Auszahlung

export const slipSum = (slip: Slip) => slip.reduce((sum, bet) => sum + bet.amount, 0);

// Quoten in Hundertsteln und inklusive Einsatz. Das Haus behält Bruchteile.
export const payoutOf = (stake: number, quote100: number) => Math.floor((stake * quote100) / 100);

// Was auf einen Zettel mit der Summe `placed` noch passt, auf die Schrittweite abgerundet.
export const roomFor = (chips: number, limit: number, placed: number) => {
  const room = Math.min(chips, limit) - placed;
  return Math.max(0, room - (room % minStake));
};

const chipValues = [10, 50, 100, 500, 1000, 5000];
// Jetonleiste am Handy: die bis zu fünf größten Werte, die ins Guthaben passen.
export const chipRow = (chips: number, limit: number) =>
  chipValues.filter((value) => value <= Math.min(chips, limit)).slice(-5);
