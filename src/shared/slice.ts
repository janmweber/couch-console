// Perfect Slice (Spec: docs/perfect-slice-spec.md): Typen, Spielwerte und die Lage der Figur für Server, Fernseher und
// Handy. Die Flächenrechnung steht absichtlich nur am Server (`server/slice/geometry.ts`).
import { sliceShapes, type SliceShapeId } from "./sliceShapes.ts";

export const minPlayers = 2;
export const roundOptions = [1, 3, 5] as const;
export type SliceRounds = (typeof roundOptions)[number];

export const countdownMs = 3_000;
export const cutMs = 10_000;
export const lateMs = 300; // Nachlauf nach Anzeige 0
export const graceMs = 3_000; // so lange hält ein getrenntes Handy die anderen in cut höchstens auf
export const resumeMs = 3_000; // so viel Zeit bleibt nach einer Pause in cut mindestens
export const rushMs = 3_000; // Restzeit, ab der es drängt
export const roundEndMs = 4_000;

// Auflösung (Spec 1.4)
export const firstMs = 1_200; // Trommelwirbel bis zur ersten Klinge
export const gapMs = 450; // Abstand der Klingen
export const settleMs = 900; // nach der letzten Klinge gelten die Punkte
export const lingerMs = 3_000;

export const field = 1000; // Kantenlänge des Felds
export const reach = 440; // so weit liegt der fernste Eckpunkt von der Feldmitte entfernt
export const minLength = 150; // kürzere Striche sind versehentliche Tipps
const bounds = [-2000, 3000] as const; // Striche dürfen neben dem Feld beginnen

export type Pt = readonly [x: number, y: number];
export type SliceLine = readonly [x1: number, y1: number, x2: number, y2: number];
export type SliceFigure = { shape: SliceShapeId; angle: number }; // angle in Grad, im Uhrzeigersinn

export type SlicePhase = "setup" | "countdown" | "cut" | "reveal" | "roundEnd" | "finished";
export type SliceAction =
  | { type: "setup"; rounds: SliceRounds }
  | { type: "begin" }
  | { type: "cut"; line: SliceLine };

export type SliceResult = {
  seat: number;
  outcome: "cut" | "miss" | "none"; // none: gar nicht geschnitten
  line?: SliceLine;
  share?: number; // Promille der positiven Seite (siehe sideOf), die andere hat 1000 − share
  points: number;
  perfect: boolean;
  winner: boolean; // beste Wertung der Runde
};
export type SliceSeat = { seat: number; name: string; character: number; online: boolean; points: number; locked: boolean };

export type SliceView = {
  id: string;
  step: number; // steigt mit jedem Phasenwechsel, jede Aktion nennt ihn
  phase: SlicePhase;
  round: number;
  rounds: SliceRounds;
  paused?: "tv" | "players";
  clock?: { left: number; total: number }; // countdown und cut
  seats: SliceSeat[];
  problem?: string; // setup: warum „Los geht’s“ gesperrt ist
  me?: { locked: boolean }; // fehlt bei Zuschauern
  figure?: SliceFigure; // ab cut
  elapsed?: number; // nur Fernseher in reveal: Einstieg in die Animation
  results?: SliceResult[]; // Fernseher ab reveal, Handys ab settled
  settled?: boolean;
};

// Lage einer Figur im Feld: gedreht um die Mitte ihres Begrenzungsrechtecks und so skaliert, dass keine Drehung übersteht.
// Einzige Quelle dafür, sonst sähe man eine andere Figur, als gewertet wird.
export function poseOf({ shape, angle }: SliceFigure) {
  const { outline } = sliceShapes[shape];
  const xs = outline.filter((_, i) => i % 2 === 0);
  const ys = outline.filter((_, i) => i % 2 === 1);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2;
  const y = (Math.min(...ys) + Math.max(...ys)) / 2;
  const scale = reach / Math.max(...xs.map((_, i) => Math.hypot(xs[i] - x, ys[i] - y)));
  return { x, y, scale, turn: (angle * Math.PI) / 180 };
}
export function posed(figure: SliceFigure): Pt[] {
  const { x, y, scale, turn } = poseOf(figure);
  const outline: readonly number[] = sliceShapes[figure.shape].outline;
  const cos = Math.cos(turn) * scale;
  const sin = Math.sin(turn) * scale;
  const out: Pt[] = [];
  for (let i = 0; i < outline.length; i += 2) {
    const dx = outline[i] - x;
    const dy = outline[i + 1] - y;
    out.push([field / 2 + dx * cos - dy * sin, field / 2 + dx * sin + dy * cos]);
  }
  return out;
}

// Seite eines Punkts: positiv, negativ oder 0 auf der Geraden durch beide Enden des Strichs.
export const sideOf = ([x1, y1, x2, y2]: SliceLine, [x, y]: Pt) => (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1);

export const longEnough = ([x1, y1, x2, y2]: SliceLine) => Math.hypot(x2 - x1, y2 - y1) >= minLength;

// Einzige Prüfung einer Schnittlinie. Eine Nachkommastelle ist nötig, sonst stimmte der Anteil nicht auf 0,1 %.
export function readLine(value: unknown): SliceLine | undefined {
  if (!Array.isArray(value) || value.length !== 4) return;
  if (!value.every((n) => typeof n === "number" && n >= bounds[0] && n <= bounds[1])) return;
  const [x1, y1, x2, y2] = value.map((n: number) => Math.round(n * 10) / 10);
  const line: SliceLine = [x1, y1, x2, y2];
  return longEnough(line) ? line : undefined;
}

// Punkte und Abzeichen rechnen mit den angezeigten Promille: Gleiche Anzeige heißt gleiche Punkte. Der Exponent ist so
// gewählt, dass ein gutes Augenmaß im Schnitt rund 800 und ein schwaches rund 600 Punkte bringt (Spec 1.3).
export const pointsFor = (share: number) => Math.round(1000 * (1 - Math.abs(share - 500) / 500) ** 6);
export const isPerfect = (share: number) => Math.abs(share - 500) < 5;

// Zeitplan der Auflösung für Bild und Ton: vom schlechtesten zum besten Schnitt, bei Gleichstand nach Platz.
export function revealPlan(results: readonly Pick<SliceResult, "seat" | "points">[]) {
  const order = [...results]
    .sort((a, b) => a.points - b.points || a.seat - b.seat)
    .map(({ seat }, i) => ({ seat, at: firstMs + gapMs * i }));
  const settleAt = firstMs + gapMs * Math.max(0, results.length - 1) + settleMs;
  return { order, settleAt, total: settleAt + lingerMs };
}
