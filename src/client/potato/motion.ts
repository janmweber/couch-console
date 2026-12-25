// Heiße Kartoffel: reine Bewegungen ohne three (Spec 4.1).
import type { Heat, PotatoView } from "../../shared/potato.ts";

export type Spot = { x: number; z: number };

const across = 4.4,
  deep = 2.6;
export const tossHeight = 2.2;
const maxTurn = (50 * Math.PI) / 180;

export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const smooth = (v: number) => {
  const c = clamp(v);
  return c * c * (3 - 2 * c);
};

// Platz i von n im Kreis, ab vorn im Uhrzeigersinn. +z zeigt zur Kamera. Zu zweit: links und rechts.
export function spotOf(i: number, n: number): Spot {
  const angle = ((i + 0.5) / n) * 2 * Math.PI;
  const side = Math.sin(angle),
    front = Math.cos(angle);
  // An den Seiten stehen die Vorderen etwas weiter außen, sonst verdeckt ihr Schild das Gesicht dahinter.
  return { x: -side * across * (1 + 0.3 * front * side * side), z: front * deep };
}

// Drehung einer Figur: Grundrichtung Kamera, höchstens 50° zur Kartoffel, damit vorne niemand den Rücken zeigt.
export function turnTo(from: Spot, to: Spot) {
  if (Math.hypot(to.x - from.x, to.z - from.z) < 0.8) return 0;
  return clamp(Math.atan2(to.x - from.x, to.z - from.z), -maxTurn, maxTurn);
}

// Zeit zwischen zwei Ansichten, gemeinsam für 3D-Bühne und 2D-Ersatz.
export function createTimeline() {
  let step = -1,
    since = 0; // s seit Beginn der Phase
  const hurt = new Map<number, number>(); // Platz → s seit der Explosion; unendlich: hier nicht miterlebt
  return {
    hurt,
    // Liefert, ob in diesem Bild eine neue Phase beginnt und wen es darin erwischt hat.
    advance(game: PotatoView, dt: number): { since: number; fresh: boolean; hit?: number } {
      const fresh = game.step !== step;
      let hit: number | undefined;
      if (!game.paused) {
        since += dt;
        for (const [seat, s] of hurt) hurt.set(seat, s + dt);
      }
      if (fresh) {
        const live = step >= 0;
        for (const seat of game.out)
          if (!hurt.has(seat)) {
            hurt.set(seat, live ? 0 : Infinity);
            if (live) hit = seat;
          }
        // Der Abwurf liegt zwischen zwei Ticks des Servers. Wer ihn miterlebt, sieht den Bogen deshalb immer ab der Hand.
        since = game.flight && live ? 0 : game.elapsed / 1000;
        step = game.step;
      }
      return { since, fresh, hit };
    },
  };
}

type Point = { x: number; y: number; z: number };

// Stelle auf dem Wurfbogen, k von 0 (Abwurf) bis 1 (Hände des Ziels).
export function arcPoint(from: Point, to: Point, k: number): Point {
  const mix = (a: number, b: number) => a + (b - a) * k;
  return { x: mix(from.x, to.x), y: mix(from.y, to.y) + 4 * tossHeight * k * (1 - k), z: mix(from.z, to.z) };
}

// Am Anfang fällt die Kartoffel vom Himmel und liegt deutlich vor dem Ende des Countdowns in den Händen.
export const dropAt = (since: number) => 7 * (1 - clamp(since / 1.2)) ** 2;

// Zappeln je Hitzestufe: Wurf von Hand zu Hand, Treten und Zittern (0..1), Schläge in rad/s.
export const fidgets: Record<Heat, { juggle: number; step: number; shake: number; rate: number }> = {
  0: { juggle: 0, step: 0, shake: 0, rate: 2 },
  1: { juggle: 1, step: 0, shake: 0.05, rate: 5 },
  2: { juggle: 0.8, step: 0.7, shake: 0.35, rate: 8 },
  3: { juggle: 0.5, step: 1, shake: 1, rate: 13 },
};

// Explosion, s in Sekunden. Bei weniger Bewegung steht das Bild und blendet nur aus.
export const blastS = 2.4;
export const clouds = 18;
export function fireAt(s: number, moving: boolean) {
  const hot = clamp(s / 0.45);
  return { hot, size: 0.3 + 1.9 * smooth(hot), opacity: moving ? 1 - hot * hot : 0 };
}
export function cloudAt(i: number, s: number, moving: boolean) {
  const k = clamp(s / blastS);
  const out = moving ? 1 - (1 - k) ** 3 : 0.7;
  const angle = i * 2.4; // goldener Winkel, verteilt gleichmäßig
  const wide = 0.45 + 0.55 * (((i * 5) % 7) / 6);
  return {
    x: Math.cos(angle) * 1.6 * wide * out,
    y: (0.7 + 0.5 * ((i * 7) % 5)) * out,
    z: Math.sin(angle) * 1.1 * wide * out,
    // Erst dicht, dann zieht sich der Rauch zusammen und verblasst: Durchscheinende Kugeln sähen aus wie Blasen.
    size: (0.24 + 0.06 * ((i * 3) % 4)) * (0.5 + out) * (moving ? 1 - 0.8 * smooth((k - 0.3) / 0.7) : 1),
    opacity: moving ? 0.96 * (1 - smooth((k - 0.6) / 0.4)) : 0.9 * (1 - k),
  };
}
// Comic-Stern „BUMM!“: ploppt auf und verschwindet, bevor der Rauch sich lichtet.
export function popAt(s: number, moving: boolean) {
  const k = clamp(s / 0.2);
  return { size: moving ? k * (1 + 0.9 * Math.sin(Math.PI * k) * (1 - k)) : 1, opacity: 1 - smooth((s - 0.75) / 0.35) };
}
// Druckwelle am Boden
export function waveAt(s: number, moving: boolean) {
  const k = clamp(s / 0.7);
  return { size: 1 + 4.5 * (1 - (1 - k) ** 2), opacity: moving ? 0.7 * (1 - k) : 0 };
}
// Kamerawackeln: Stärke 0..1 in der ersten halben Sekunde.
export const quakeAt = (s: number, moving: boolean) => (moving && s < 0.5 ? 1 - smooth(s / 0.5) : 0);
// So tief ducken sich die anderen, danach jubeln sie.
export const duckAt = (s: number) => smooth(s / 0.12) * (1 - smooth((s - 0.8) / 0.4));
export const cheerS = 1.2;
