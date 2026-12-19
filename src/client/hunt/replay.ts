// Lampionjagd: Fang-Zeitlupe (Spec 3.2). Dauer und Abtastung der letzten Takte, gemeinsam für Szene, Ergebniskarte und
// Ton. Bei prefers-reduced-motion entfällt sie, dann erscheint sofort die Auflösung.
import { angleDiff, tps, type HuntHostView } from "../../shared/hunt.ts";

export const cheerSeconds = 1.3; // Konfetti und Jubel nach dem Treffer, vor der Gesamtkarte
const pace = 0.5; // halbes Tempo

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Sekunden bis zum Treffer, 0 ohne Zeitlupe.
export function slowMotion(g: HuntHostView) {
  const n = (g.replay?.runner.length ?? 0) / 3;
  return g.phase !== "result" || n < 2 || calm() ? 0 : n / tps / pace;
}

// Lage zum Zeitpunkt `time` (Sekunden seit Beginn der Zeitlupe), zwischen den Takten interpoliert.
export function sample(at: number[], time: number) {
  const n = at.length / 3;
  const k = Math.max(0, Math.min(n - 1, time * tps * pace - 1));
  const i = Math.min(n - 2, Math.floor(k)),
    t = k - i;
  const [x, z, yaw, x2, z2, yaw2] = at.slice(i * 3, i * 3 + 6);
  return {
    x: x + (x2 - x) * t,
    z: z + (z2 - z) * t,
    yaw: yaw + angleDiff(yaw2, yaw) * t,
    speed: Math.hypot(x2 - x, z2 - z) * tps, // Tempo im Spiel, unabhängig von der Zeitlupe
  };
}
