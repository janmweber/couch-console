// Shy Guy Says: Maße der Bühne (1280 × 720) und Bewegungen, ohne DOM und ohne Canvas. Zeiten in ms.
import { countMs, tempos, type FlagsTvView, type Side } from "../../shared/flags.ts";

export const hostX = 640;
export const hostY = 384; // Standfläche des Ansagers
export const discY = 232; // Mitte der hellen Scheibe hinter ihm
export const floorY = 566; // Oberkante der Plattformen
export const headY = 524; // Mitte der Köpfe, passend zu .fl-head
export const sinkMs = 350; // so lange bleiben die Flaggen nach dem Urteil noch oben
export const dropMs = 900; // Sturz
export const giggleMs = 900;

const settle = 26; // Zeitkonstante: nach rund 80 ms ist eine Flagge oben
const hangMs = 240; // so lange rudert die Figur noch in der Luft
const bumpMs = 170; // Impuls eines Ticks, kürzer als der kleinste Abstand zweier Ticks

const clamp = (n: number) => Math.min(1, Math.max(0, n));

// Platz einer Plattform in Sitzreihenfolge. Zusammen passen acht zwischen x = 50 und x = 1230.
export function slotOf(index: number, count: number) {
  const wide = Math.min(190, 1180 / count);
  return { x: hostX + (index - (count - 1) / 2) * wide, wide };
}

export const toward = (from: number, to: number, dt: number, slow = settle) => to + (from - to) * Math.exp(-dt / slow);

// Folgt allein der gemeldeten Stellung, nie einer Vorausberechnung. closed: ms seit dem Urteil.
export function raised(game: FlagsTvView, side: Side, closed: number): number {
  const { beat } = game;
  return beat?.[side] && (beat.open || closed < sinkMs) ? 1 : 0;
}

// Zwei Ticks holen zum Signal aus, in jeder Ruhe gleich. Bild und Ton (cues.ts) nehmen denselben Abstand.
export const tickGap = (tempo: number) => tempos[tempo - 1].rest * 0.4;

const bump = (age: number) => (age < 0 || age >= bumpMs ? 0 : Math.sin(Math.PI * (age / bumpMs) ** 0.6));

// Impuls 0 bis 1 zu den Ticks der Ruhe und zu den Sekunden des Countdowns. left: Restzeit des Abschnitts.
export function pulse({ phase, beat, tempo, winners }: FlagsTvView, left: number): number {
  if (phase === "countdown") return left > 0 && left <= countMs ? bump((countMs - left) % 1000) : 0;
  if (phase !== "play" || beat?.open || winners) return 0;
  const gap = tickGap(tempo);
  return Math.max(bump(2 * gap - left), bump(gap - left));
}

// Ab dem Urteil: Hat jemand bei einer Finte gedrückt? Dann kichert der Ansager.
export function fooled({ beat, seats }: FlagsTvView): boolean {
  if (!beat || beat.open) return false;
  const feint = beat.answer === "none" || beat.moves > 1;
  return feint && seats.some((s) => s.press && s.press !== beat.answer);
}

// Figur nach dem Ausscheiden: rudert kurz, rutscht nach unten weg und bleibt danach abgedunkelt stehen.
export function fallPose(age: number, calm: boolean) {
  if (calm || age >= dropMs) {
    const k = clamp((calm ? age : age - dropMs) / 300);
    return { y: 0, turn: 0, size: 1 - 0.18 * k, alpha: calm ? 1 - 0.6 * k : 0.4 * k, grey: true };
  }
  const t = clamp((age - hangMs) / (dropMs - hangMs));
  return {
    y: t ? 300 * t * t : -12 * Math.sin((Math.PI * age) / hangMs),
    turn: 9 * Math.sin(age / 28) + 60 * t,
    size: 1,
    alpha: 1 - clamp((t - 0.8) / 0.2),
    grey: false,
  };
}
