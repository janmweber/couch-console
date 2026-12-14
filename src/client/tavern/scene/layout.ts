// Geometrie der Kneipe – reine Mathematik ohne Three.js.
// Koordinaten: Tischmitte im Ursprung, Kamera auf +Z, Sitzwinkel 0° liegt gegenüber der Kamera (−Z).
export const tableTop = 1.18;
export const tableRadius = 2.45;
export const seatDistance = 3.3;

// Hufeisen: der Platz vor der Kamera bleibt frei, damit niemand den Tisch verdeckt.
const angles: Record<number, number[]> = {
  1: [0],
  2: [-70, 70],
  3: [-95, 0, 95],
  4: [-105, -35, 35, 105],
  5: [-112, -56, 0, 56, 112],
  6: [-120, -72, -24, 24, 72, 120],
};

export function seatAngle(index: number, count: number) {
  const list = angles[Math.max(1, Math.min(6, count))];
  return ((list[index] ?? 0) * Math.PI) / 180;
}

export function seatSpot(index: number, count: number, distance = seatDistance) {
  const a = seatAngle(index, count);
  return { angle: a, x: Math.sin(a) * distance, z: -Math.cos(a) * distance };
}

// Einheitsvektor vom Platz zur Tischmitte.
export function inward(angle: number) {
  return { x: -Math.sin(angle), z: Math.cos(angle) };
}

// Bühne an der freien Vorderkante (letzter Zug, Aufdecken) und Stapel daneben.
export const stage = { x: 0, z: 1.25 };
export const pile = { x: -0.95, z: 0.95 };
export const tableCard = { x: 0, z: -0.25 };

// Kameraabstand, damit bei gegebenem Seitenverhältnis alle Plätze samt Schildern ins Bild passen.
export function overviewDistance(aspect: number, count: number, fov = 28) {
  const half = (Math.max(3.9, seatDistance + 0.9) * (count > 4 ? 1.08 : 1));
  const h = Math.tan(((fov / 2) * Math.PI) / 180) * aspect;
  return Math.max(9.5, (half / h) * 1.05 + 2.2);
}
