// Blinde Stoppuhr: Was eine Runde ausmacht, rein aus dem Rng (Spec 1.3 und 4.2).
import {
  lagMs,
  noiseLanes,
  noiseTexts,
  nowText,
  overMs,
  targets,
  visibleMs,
  type SwNoise,
} from "../../shared/stopwatch.ts";
import type { Rng } from "../tavern/rng.ts";

export type SwPlan = { targetMs: number; noise: SwNoise[] };

const liePast = 620; // Fake-Ziffern bleiben mindestens 0,6 s neben der echten Zeit, dazu etwas Luft fürs Runden
const nowGap = 600; // so weit hält „JETZT!“ Abstand vom Ziel
const flashMs = 800;
// Schläge pro Minute, alle deutlich neben dem Sekundentakt
const tempos = [...range(44, 54), ...range(66, 86)];
const tempoStep = 8; // so stark ändert sich das Tempo bei jedem Wechsel mindestens

function range(from: number, to: number) {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}
const between = (rng: Rng, min: number, max: number) => min + rng.int(max - min + 1);
const pick = <T>(rng: Rng, list: readonly T[]) => list[rng.int(list.length)];

// Falsche Uhren. Ihr Gang meidet auch das echte Tempo, sonst ließen sich an ihnen Sekunden ablesen.
function planDigits(rng: Rng, end: number): SwNoise[] {
  const out: SwNoise[] = [];
  let lane = -1;
  for (let at = visibleMs + between(rng, 250, 1_200); at < end; at += between(rng, 1_200, 2_200)) {
    const ms = between(rng, 700, 1_100);
    const rate = (rng.int(2) ? between(rng, 112, 140) : between(rng, 70, 88)) / 100;
    const gap = liePast + rng.int(1_300);
    const drift = (rate - 1) * ms; // so weit wandert der Abstand, solange sie zu sehen ist
    lane = pick(rng, range(0, noiseLanes - 1).filter((n) => n !== lane));
    // Der Mindestabstand gilt an der engsten Stelle, die Uhr läuft also nie an der echten Zeit vorbei. Früh in der Runde
    // läge eine stark nachgehende Uhr unter null, dort beginnt sie bei 0.
    const from = rng.int(2) ? at + gap + Math.max(0, -drift) : Math.max(0, at - gap - Math.max(0, drift));
    out.push({ kind: "digits", at, ms, from: Math.round(from), rate, lane });
  }
  return out;
}

function planTempo(rng: Rng, end: number): SwNoise[] {
  const out: SwNoise[] = [];
  let bpm = 0;
  for (let at = visibleMs; at < end; ) {
    const ms = between(rng, 2_000, 3_500);
    bpm = pick(rng, tempos.filter((n) => Math.abs(n - bpm) >= tempoStep));
    out.push({ kind: "tempo", at, ms, bpm });
    at += ms;
  }
  return out;
}

// Rund ums Ziel steht statt „JETZT!“ ein anderer Text. So wird es dort weder dichter noch auffällig still.
function planFlashes(rng: Rng, targetMs: number, end: number): SwNoise[] {
  const out: SwNoise[] = [];
  let text = -1;
  for (let at = visibleMs + between(rng, 400, 1_600); at < end; at += between(rng, 1_600, 2_600)) {
    const close = at <= targetMs + nowGap && at + flashMs >= targetMs - nowGap;
    text = pick(rng, range(0, noiseTexts.length - 1).filter((n) => n !== text && !(close && n === nowText)));
    out.push({ kind: "flash", at, ms: flashMs, text });
  }
  return out;
}

// Zielzeiten ohne Wiederholung, solange es noch unbenutzte gibt. Neustarts nach Ausfällen verbrauchen auch welche.
export function planRound(rng: Rng, used: readonly number[]): SwPlan {
  const left = targets.filter((t) => !used.includes(t));
  const targetMs = pick(rng, left.length ? left : targets);
  // Der letzte Störer darf überhängen, damit bis zum Zeitablauf nichts abreißt.
  const end = targetMs + overMs + lagMs;
  return { targetMs, noise: [...planDigits(rng, end), ...planTempo(rng, end), ...planFlashes(rng, targetMs, end)] };
}
