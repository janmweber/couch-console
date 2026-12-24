// Augenmaß (Spec: docs/scale-guess-spec.md): Typen, Konstanten und reine Mathematik für Server, Fernseher und Handy.
import type { ScaleId, ScaleObject } from "./scaleCatalog.ts";

export const minPlayers = 1;
export const roundOptions = [1, 5, 8] as const;
export type ScaleRounds = (typeof roundOptions)[number];

export const introMs = 2_500;
export const guessMs = 20_000;
export const lateMs = 300; // Nachlauf nach Anzeige 0 für letzte Entwürfe
export const graceMs = 3_000; // so lange wartet eine Runde auf ein getrenntes Handy

export const rushMs = 5_000; // Restzeit, ab der getickt wird und die Musik anzieht

export const bonusPoints = 100; // knappster Tipp der Runde
export const zoomFactor = 2; // der Zoom-Schock zählt die Basispunkte doppelt
export const bullseyeError = Math.log(1.03); // „Punktlandung!“

// Slider: fester Umfang des Fensters und äußerste Darstellung (Spec 1.4).
export const span = 24;
export const limit = 60;
export type ScaleWindow = { fMin: number; fMax: number };

// Reglerstellung 0…1 → Faktor Zielachse / Referenzachse. Gleicher Weg bedeutet gleichen Faktor.
export const factor = (s: number, { fMin, fMax }: ScaleWindow) => fMin * (fMax / fMin) ** s;
export const positionOf = (f: number, { fMin, fMax }: ScaleWindow) => Math.log(f / fMin) / Math.log(fMax / fMin);

// Symmetrisch: doppelt so groß ist genauso falsch wie halb so groß.
export const errorOf = (tip: number, ratio: number) => Math.abs(Math.log(tip / ratio));
export const basePoints = (error: number) => Math.round(1000 * Math.exp(-3.5 * error ** 2));

// Abweichung für die Anzeige: immer in Prozent des wahren Maßes, nie als Faktor.
export const deviation = (tip: number, ratio: number) => Math.round(Math.abs(tip / ratio - 1) * 100);
export function deviationText(tip: number, ratio: number) {
  const percent = deviation(tip, ratio);
  if (!percent) return "0 % · Punktlandung!";
  return percent.toLocaleString("de-DE") + " % zu " + (tip > ratio ? "groß" : "klein");
}

// Ablauf der Auflösung bei n Tipps (Spec 1.7).
export const revealLead = 600;
export const revealStep = (tips: number) => Math.min(600, 3_600 / Math.max(1, tips));
export function revealTiming(tips: number) {
  const snapAt = revealLead + tips * revealStep(tips) + 300;
  return { snapAt, total: Math.max(7_000, snapAt + 4_500) };
}

// Box eines Objekts, wenn seine Bezugsachse die Länge 1 hat (Spec 3.2).
export type Size = { w: number; h: number };
export function box({ axis, aspectRatio: a }: ScaleObject): Size {
  if (axis === "height") return { w: a, h: 1 };
  if (axis === "width") return { w: 1, h: 1 / a };
  return { w: 1, h: 1 };
}

// Pixel je Referenzachse. Gilt für Referenz, Ziel und Raster zugleich, das Verhältnis der Achsen bleibt also exakt f.
export function fit(stage: Size, gap: number, ref: Size, target: Size, f: number) {
  const rest = Math.min((0.5 * (stage.w - gap)) / ref.w, (0.62 * stage.h) / ref.h);
  return Math.min(rest, (stage.w - gap) / (ref.w + f * target.w), stage.h / Math.max(ref.h, f * target.h));
}

export type ScalePhase = "setup" | "intro" | "guess" | "reveal" | "finished";
export type ScaleKind = "classic" | "chain" | "zoom";

// Rundentyp hängt nur an der Rundennummer: feste Kettenrunden, zum Schluss der Zoom-Schock. Eine einzelne Runde ist klassisch.
const chainRounds: Record<ScaleRounds, readonly number[]> = { 1: [], 5: [3], 8: [4, 7] };
export const kindOf = (round: number, rounds: ScaleRounds): ScaleKind =>
  rounds === 1 ? "classic" : round === rounds ? "zoom" : chainRounds[rounds].includes(round) ? "chain" : "classic";
export type ScalePair = { ref: ScaleId; target: ScaleId };

export type ScaleTip = {
  seat: number;
  factor: number;
  error: number;
  points: number; // inklusive Rundenbonus
  bonus: boolean;
  bullseye: boolean;
};

// Lösung einer Runde: für den Fernseher ab `reveal`, für Handys erst ab dem Einrasten.
export type ScaleReveal = {
  refMm: number;
  refApprox: boolean;
  targetMm: number;
  targetApprox: boolean;
  ratio: number;
  tips: ScaleTip[]; // größte Abweichung zuerst
};

// Auszeichnung im Endstand (Spec 1.6): der eine Tipp, für den es sie gibt.
export type ScaleAward = {
  kind: "laser" | "mega" | "mini";
  seat: number;
  round: number;
  target: ScaleId;
  factor: number;
  ratio: number;
};

// Nur für das eigene Handy. Nach dem Einloggen fehlen Fenster, Start und Entwurf.
export type ScaleMe = {
  seat: number;
  spectator: boolean;
  window?: ScaleWindow;
  start?: number;
  draft?: number;
};

export type ScaleSeat = {
  seat: number;
  name: string;
  character: number;
  online: boolean;
  points: number;
  locked: boolean;
};

export type ScaleView = {
  id: string;
  step: number;
  phase: ScalePhase;
  paused?: "tv" | "players";
  round: number;
  rounds: ScaleRounds;
  kind?: ScaleKind;
  pair?: ScalePair;
  clock?: { left: number; total: number };
  beat?: { elapsed: number; total: number; snapAt: number };
  seats: ScaleSeat[];
  reveal?: ScaleReveal;
  winners?: number[];
  awards?: ScaleAward[]; // nur finished
  average?: number; // nur im Solo-Endstand: mittlere Abweichung in Prozent
  me?: ScaleMe;
};

export type ScaleAction =
  // Host
  | { type: "setup"; rounds: ScaleRounds }
  | { type: "begin" }
  // Mitspieler: ausschließlich die Reglerstellung, nie eine Größe
  | { type: "draft"; s: number }
  | { type: "lock"; s: number };
