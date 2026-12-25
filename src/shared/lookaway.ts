// Look Away: Typen, alle Spielwerte und die Wertung (Spec docs/look-away-spec.md).
export const minPlayers = 2;

export const dirs = ["up", "down", "left", "right"] as const;
export type LookDir = (typeof dirs)[number];
export const isDir = (value: unknown): value is LookDir => dirs.includes(value as LookDir);

export type LookMode = "caller" | "catcher"; // Alle vs. Ansager, 1 vs. Alle
export const modes: readonly LookMode[] = ["caller", "catcher"];
export const modeNames: Record<LookMode, string> = { caller: "Alle vs. Ansager", catcher: "1 vs. Alle" };
export const roundOptions = [1, 3, 5] as const;
export type LookRounds = (typeof roundOptions)[number];

export type LookPhase = "setup" | "choose" | "reveal" | "roundEnd" | "finished";

// Auftakt vor der Wahlzeit: zeigt, was in diesem Takt gilt. Wählen geht noch nicht.
export const leadOf = (takt: number) => (takt === 1 ? 2_500 : 1_000);
export const chooseMs = 3_000;
export const lagMs = 150; // so lange nimmt der Server danach noch Eingaben an
export const beatMs = (chooseMs + lagMs) / 3; // Abstand der Schläge „1 – 2 – 3!“
export const revealMs = 2_400;
export const hitAt = 900; // in reveal: Erwischte leuchten auf
export const foldAt = 1_500; // in reveal: ihre Boxen klappen weg
export const roundEndMs = 4_000;
export const maxTakts = 12; // Notbremse: Wer dann noch steht, gewinnt gemeinsam
// Eskalation: So viele Richtungen sind in einem Takt offen. Die übrigen lost der Server für jeden Takt neu aus.
export const openCount = (takt: number) => (takt < 5 ? dirs.length : 2);

export type LookSeat = {
  seat: number;
  name: string;
  character: number;
  online: boolean;
  alive: boolean;
  locked: boolean; // hat gewählt; was, steht hier nie
  points: number;
  place?: number; // in dieser Runde, ab dem Ausscheiden bzw. Rundenende
};
export type LookResult = {
  caller: LookDir; // Ansager oder Fänger
  // ohne den Fänger; auto: nicht gewählt, der Server hat gezogen
  seats: { seat: number; dir: LookDir; caught: boolean; auto?: true }[];
  spared?: true; // alle erwischt, niemand scheidet aus
};
// Es gibt nur diese eine Ansicht, gleich für Fernseher, Handys, Zuschauer und Bots. Alles darin ist öffentlich.
export type LookView = {
  id: string;
  step: number;
  phase: LookPhase;
  paused?: "tv" | "players";
  mode: LookMode;
  rounds: LookRounds;
  round: number;
  takt: number;
  elapsed: number; // ms seit Beginn der Phase
  blocked: LookDir[]; // in diesem Takt gesperrt
  catcher?: number; // Platz des Fängers, nur im Modus catcher und nur in choose und reveal
  seats: LookSeat[];
  look?: LookResult; // ausschließlich in reveal
  winners?: number[]; // roundEnd: Rundensieger, finished: Gesamtsieger
};
export type LookAction =
  | { type: "setup"; mode?: LookMode; rounds?: LookRounds } // Host, nur setup
  | { type: "begin" }
  | { type: "look"; dir: LookDir }; // Mitspieler im Takt, nur choose nach dem Auftakt

// Einzige Wertung, `looks` ohne den Fänger. `everyone`: Es gibt keinen Fänger, der sicher übrig bleibt. Trifft es dann
// alle, folgt ein Stechen.
export function resolve(
  caller: LookDir,
  looks: readonly { seat: number; dir: LookDir }[],
  everyone: boolean,
): { caught: number[]; spared: boolean } {
  const caught = looks.filter((l) => l.dir === caller).map((l) => l.seat);
  return { caught, spared: everyone && caught.length > 0 && caught.length === looks.length };
}
