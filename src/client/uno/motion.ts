// UNO: Bewegungen als reine Funktionen der Zeit, ohne `three` (Spec 5.1).
import { dealMs } from "../../shared/uno.ts";

export const playS = 0.42;
export const drawS = 0.3;
export const drawGapS = 0.09;
export const swapS = 1.2; // Handtausch und Karussell: ganze Fächer wandern
const dealFlightS = 0.32;

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const ease = (p: number) => 1 - (1 - clamp01(p)) ** 3;
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

// Flacher Bogen über dem Tisch
export const lift = (p: number, height: number) => Math.sin(Math.PI * clamp01(p)) * height;

// Kleiner Aufprall nach der Landung: 1 → 0 in 0,16 s
export const thud = (sinceS: number) => (sinceS < 0 ? 0 : clamp01(1 - sinceS / 0.16));

// Endlage einer abgelegten Karte, bis ±14° verdreht. Fest aus der Nummer berechnet, damit sie nie springt.
export function resting(n: number): { turn: number; dx: number; dz: number } {
  const noise = (k: number) => {
    const v = Math.sin(n * 127.1 + k * 311.7) * 43758.5453;
    return (v - Math.floor(v)) * 2 - 1;
  };
  return { turn: (noise(1) * 14 * Math.PI) / 180, dx: noise(2) * 0.05, dz: noise(3) * 0.05 };
}

// Austeilen reihum: wie viele Karten je Platz angekommen sind und welche gerade fliegen.
export function dealt(elapsedMs: number, seats: number, hand: number) {
  const total = seats * hand;
  const gap = Math.max(0.001, (dealMs / 1000 - dealFlightS - 0.3) / total);
  const t = elapsedMs / 1000;
  const arrived = Array.from({ length: seats }, () => 0);
  const flying: { seat: number; p: number }[] = [];
  for (let i = 0; i < total; i++) {
    const p = (t - i * gap) / dealFlightS;
    if (p >= 1) arrived[i % seats]++;
    else if (p > 0) flying.push({ seat: i % seats, p });
  }
  return { arrived, flying };
}
