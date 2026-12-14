// Würfelbluff: Gebote, Zählung und Grenzen. Rein, ohne IO – Server und Clients nutzen dasselbe.
import type { DiceVariant } from "./types.ts";

export type Bid = { count: number; face: number };
export const diceEach = 5; // Würfel je Spieler, jede Runde neu geworfen
export const startLives = 2; // Giftflaschen: die zweite getrunkene scheidet aus
export const diceSeats = { min: 2, max: 6 };
export const faces = [1, 2, 3, 4, 5, 6] as const;

// Höher ⇔ mehr Würfel (beliebige Augenzahl) oder gleich viele mit höherer Augenzahl.
export function higher(next: Bid, prev: Bid | undefined) {
  if (!prev) return true;
  return next.count > prev.count || (next.count === prev.count && next.face > prev.face);
}

export function validBid(input: unknown, total: number): Bid | undefined {
  if (!input || typeof input !== "object") return;
  const { count, face } = input as Record<string, unknown>;
  if (!Number.isInteger(count) || !Number.isInteger(face)) return;
  const bid = { count: count as number, face: face as number };
  if (bid.face < 1 || bid.face > 6 || bid.count < 1 || bid.count > total) return;
  return bid;
}

// Kleinste Anzahl, mit der man auf `face` noch überbieten kann.
export function minCount(face: number, prev: Bid | undefined) {
  if (!prev) return 1;
  return face > prev.face ? prev.count : prev.count + 1;
}

// Kleinstes gültiges Gebot (für die Vorbelegung am Handy).
export function minBid(prev: Bid | undefined, total: number): Bid | undefined {
  if (!prev) return { count: 1, face: 1 };
  if (prev.face < 6) return { count: prev.count, face: prev.face + 1 };
  if (prev.count < total) return { count: prev.count + 1, face: 1 };
}

// Traditionell: Einsen sind Joker für jede andere Augenzahl; bei einem Gebot auf Einsen zählen nur Einsen.
export function matchesFace(value: number, face: number, variant: DiceVariant) {
  return value === face || (variant === "traditional" && face !== 1 && value === 1);
}

export function countDice(all: readonly number[], face: number, variant: DiceVariant) {
  return all.filter((v) => matchesFace(v, face, variant)).length;
}

// „drei Fünfen“, „eine Sechs“ – für Ansagen am TV und Handy.
export const faceWords = ["", "Einsen", "Zweien", "Dreien", "Vieren", "Fünfen", "Sechsen"];
const faceWord = ["", "Eins", "Zwei", "Drei", "Vier", "Fünf", "Sechs"];
const numberWords = ["null", "eine", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf"];
export function bidText(bid: Bid) {
  const n = numberWords[bid.count] ?? String(bid.count);
  return n + " " + (bid.count === 1 ? faceWord[bid.face] : faceWords[bid.face]);
}
