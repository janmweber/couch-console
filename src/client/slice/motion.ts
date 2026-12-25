// Perfect Slice: Haltung eines Schnitts, rein aus der Zeit seit dem Fallen seiner Klinge in ms (Spec 4.2).
export const bladeMs = 120; // so lange fährt die Klinge durch
export const driftMs = 700; // danach gleiten die Hälften auseinander
export const cutEndMs = bladeMs + driftMs;
const glowMs = 240;

export const apart = 36; // Endabstand jeder Hälfte von der Schnittlinie in Feldeinheiten
export const tilt = (3 * Math.PI) / 180; // höchstens so weit kippt eine Hälfte, dabei berühren sich beide nie

const between = (n: number) => Math.min(1, Math.max(0, n));

export type CutPose = {
  blade?: number; // 0..1 entlang der Linie, fehlt vor und nach dem Hieb
  glow: number; // Nachleuchten der Schnittlinie, 1..0
  open: number; // 0 geschlossen, 1 ganz auseinander
};
export function poseAt(t: number): CutPose {
  if (t < 0) return { glow: 0, open: 0 };
  if (t < bladeMs) return { blade: t / bladeMs, glow: 1, open: 0 };
  const since = t - bladeMs;
  return { glow: between(1 - since / glowMs), open: 1 - (1 - between(since / driftMs)) ** 3 };
}
