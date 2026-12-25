// Bowser's Big Blast: Plätze und Abläufe der TV-Bühne als reine Funktionen aus Phase, `elapsed` und `limit` (Spec 3.2).
// Ein neu geladener Fernseher steigt dadurch an der richtigen Stelle ein, und in der Pause steht alles.

export const stageW = 1280;
export const stageH = 720;
export const floorY = 424;
export const bomb = { x: 640, y: 222, r: 118 };
export type Point = { x: number; y: number };

export const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const ease = (k: number) => 1 - (1 - clamp(k)) ** 3;
// Schwingt kurz über das Ziel hinaus.
export const pop = (k: number) => {
  const t = clamp(k) - 1;
  return 1 + 2.7 * t ** 3 + 1.7 * t ** 2;
};

// u läuft von −1 (links) bis 1 (rechts).
const across = (i: number, n: number) => (n < 2 ? 0 : (2 * i) / (n - 1) - 1);

// Boden der Zünderkästen, außen etwas weiter hinten.
export function plungerSpot(i: number, n: number): Point {
  const gap = Math.min(158, 1050 / n);
  return { x: stageW / 2 + (across(i, n) * gap * (n - 1)) / 2, y: 512 - 22 * across(i, n) ** 2 };
}

export const headSize = 54;
// Abstand der Köpfe, zugleich Platz für das Namensschild. Links unten bleibt das Zahnrad frei.
export const headGap = (n: number) => Math.min(180, 1050 / n);
export function headHome(i: number, n: number): Point {
  const gap = headGap(n);
  return { x: stageW / 2 + (across(i, n) * gap * (n - 1)) / 2, y: 632 };
}

// Kabel: vom Rand der Bombe nach außen und von oben auf die Rückseite des Kastens.
export function cable(i: number, n: number): [Point, Point, Point, Point] {
  const u = across(i, n);
  const angle = Math.PI / 2 - u * 1.25;
  const rim = (r: number) => ({ x: bomb.x + Math.cos(angle) * r, y: bomb.y + Math.sin(angle) * r });
  const box = plungerSpot(i, n);
  const end = { x: box.x + (u < 0 ? -30 : 30), y: box.y - 58 };
  return [rim(bomb.r - 4), rim(bomb.r + 120 * Math.abs(u) + 10), { x: end.x, y: end.y - 90 }, end];
}
export function along([a, b, c, d]: [Point, Point, Point, Point], t: number): Point {
  const s = 1 - t;
  const at = (k: "x" | "y") => s ** 3 * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t ** 3 * d[k];
  return { x: at("x"), y: at("y") };
}

// Kurzer Hüpfer: 0 am Anfang und Ende, 1 in der Mitte
export const arc = (k: number) => Math.sin(Math.PI * clamp(k));
// Fester Zufall 0–1 je Teilchen. Teilchen rechnen nur aus ihrem Alter, deshalb steht in der Pause alles still.
export function chance(i: number, salt: number) {
  const v = Math.sin(i * 127.1 + salt * 311.7) * 43_758.5453;
  return v - Math.floor(v);
}

// Spannungspause: Schritt an den Zünder, Griff nach unten, danach der Funke bis zum Ende der Phase.
const stepIn = 300;
const slam = 120;
export const sparkFrom = stepIn + slam;
export const reachAt = (t: number) => ease(t / stepIn);
export const depthAt = (t: number) => clamp((t - stepIn) / slam) ** 2;
// 0 am Kasten, 1 an der Bombe. Kommt das Ergebnis über WLAN später, wartet der Funke dort.
export const sparkAt = (t: number, limit: number) => clamp((t - sparkFrom) / (limit - sparkFrom));

// Herzschlag bei den letzten zwei Zündern: wird bis zum Ende der Spannungspause schneller. Bild und Ton teilen sich ihn.
export function heartbeats(limit: number): number[] {
  const beats: number[] = [];
  for (let t = sparkFrom, gap = 560; t < limit - 120; t += gap, gap = Math.max(400, gap * 0.86)) beats.push(t);
  return beats;
}
export function pulseAt(t: number, limit: number) {
  const since = t - (heartbeats(limit).filter((b) => b <= t).at(-1) ?? Infinity);
  return since < 0 ? 0 : clamp(1 - since / 380) ** 2;
}

// Explosion in ms seit Phasenbeginn
export const boomAt = 130; // bis dahin zieht sich die Bombe zusammen
export const rebuildAt = 2_050; // ab hier springt sie aus dem Rauch zurück
export const landAt = 1_150; // so lange fliegt, wen es erwischt hat
export const quakeAt = (t: number) => (t < boomAt ? 0 : clamp(1 - (t - boomAt) / 500) ** 2);
