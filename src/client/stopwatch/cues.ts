// Blinde Stoppuhr: Wann schlägt das Metronom, und welche Klänge gehören zu einer Runde oder einem Übergang der
// Host-Ansicht? Reine Funktionen ohne Web Audio (Spec Kapitel 6).
import { visibleMs, type SwNoise, type SwResult, type SwTvView } from "../../shared/stopwatch.ts";

export type SwSound = "beat" | "tick" | "tock" | "shut" | "stray" | "click" | "pop" | "drum" | "fanfare" | "exact";
export type SwCue = { sound: SwSound; at: number; length?: number }; // in ms

// --- Metronom --------------------------------------------------------------------------------------
type Tempo = Extract<SwNoise, { kind: "tempo" }>;
const isTempo = (n: SwNoise): n is Tempo => n.kind === "tempo";
const beatMs = (n: Tempo) => 60_000 / n.bpm;
const firstSwing = 0.5; // beginnt in der Mitte, der erste Schlag fällt also nie mit der Blende zusammen

// Schläge seit Beginn, auch über Tempowechsel hinweg ohne Sprung. Ganze Zahlen sind die Anschläge des Pendels.
export function swingAt(noise: readonly SwNoise[], t: number): number {
  return noise
    .filter(isTempo)
    .reduce((sum, n) => sum + Math.min(n.ms, Math.max(0, t - n.at)) / beatMs(n), firstSwing);
}

// Zeitpunkte aller Anschläge in ms ab dem Start der Uhr.
export function beatsOf(noise: readonly SwNoise[]): number[] {
  const beats: number[] = [];
  let swing = firstSwing;
  for (const n of noise.filter(isTempo)) {
    const end = swing + n.ms / beatMs(n);
    while (beats.length + 1 < end) beats.push(n.at + (beats.length + 1 - swing) * beatMs(n));
    swing = end;
  }
  return beats;
}

// --- Runde: alles, was schon im Countdown feststeht, in ms ab dem Start der Uhr ----------------------
export function roundCues({ noise = [] }: SwTvView): SwCue[] {
  return [
    ...[-3_000, -2_000, -1_000].map((at): SwCue => ({ sound: "beat", at })),
    ...[0, 500, 1_000, 1_500].map((at): SwCue => ({ sound: at % 1_000 ? "tock" : "tick", at })),
    { sound: "shut", at: visibleMs },
    ...beatsOf(noise).map((at): SwCue => ({ sound: "stray", at })),
  ];
}

// Solange dieser Schlüssel gleich bleibt, gelten die geplanten Klänge weiter, also auch von `countdown` nach `run`.
export function roundKey({ id, phase, paused, round, clock }: SwTvView): string | undefined {
  if (paused || !clock || (phase !== "countdown" && phase !== "run")) return;
  return [id, round, clock.startAt].join();
}

// --- Auflösung (Spec 4.3) in ms ab Beginn von `reveal` ------------------------------------------------
const dropFrom = 800;
const dropTo = 3_400;
export const winnerAt = 4_200;

// Marker vom schlechtesten zum zweitbesten, „Nicht gestoppt“ zuerst. Die Rundensieger fehlen, sie kommen bei `winnerAt`.
export function dropsOf(results: readonly SwResult[]): { seat: number; at: number }[] {
  const distance = (r: SwResult) => (r.offMs === undefined ? Infinity : Math.abs(r.offMs));
  const rest = results
    .filter((r) => !r.winner)
    .sort((a, b) => (distance(a) === distance(b) ? a.seat - b.seat : distance(b) - distance(a)));
  const gap = Math.min(650, (dropTo - dropFrom) / Math.max(1, rest.length - 1));
  return rest.map(({ seat }, i) => ({ seat, at: dropFrom + i * gap }));
}

// --- Übergänge in ms ab jetzt -----------------------------------------------------------------------
export function changeCues(last: SwTvView, now: SwTvView): SwCue[] {
  if (now.paused) return [];
  const same = last.id === now.id && last.step === now.step;
  if (now.phase === "run") {
    const stopped = (game: SwTvView) => game.seats.filter((s) => s.stopped).length;
    return same && stopped(now) > stopped(last) ? [{ sound: "click", at: 0 }] : [];
  }
  if (now.phase !== "reveal") return [];
  const results = now.results ?? [];
  if (same)
    return now.settled && !last.settled && results.some((r) => r.exact) ? [{ sound: "exact", at: 0 }] : [];
  const drops = dropsOf(results);
  const cues = drops.map(({ at }): SwCue => ({ sound: "pop", at }));
  if (!results.some((r) => r.winner)) return cues;
  const drumAt = Math.max(winnerAt - 1_400, (drops.at(-1)?.at ?? 0) + 200);
  return [
    ...cues,
    { sound: "drum", at: drumAt, length: winnerAt - drumAt },
    { sound: "fanfare", at: winnerAt },
  ];
}
