// Spukvilla: stufenlose Bewegung als Kreis gegen Kachel-Rechtecke (Spec 2.4). Reine Funktionen.
import { angleDiff, type Solid } from "../shared/mansion.ts";

const maxStep = 0.2; // Teilschritte ≤ 0,2 m: kein Durchtunneln

// Schiebt den Kreis aus allen festen Kacheln im 3×3-Umfeld. An einer Fläche landet der Mittelpunkt genau
// auf Rechteckkante ± r; an einer Ecke wird entlang der Kontaktnormalen geschoben, so gleitet man um
// Ecken und in Türöffnungen, statt an der Zarge hängen zu bleiben.
// Erst Flächen, dann Ecken: Sonst würde an der Naht zweier Wandkacheln die innere Ecke der Nachbarkachel
// seitlich schieben.
function resolve(x: number, z: number, r: number, solid: Solid, axis: "x" | "z") {
  const c0 = Math.floor(x),
    r0 = Math.floor(z);
  for (const corners of [false, true])
    for (let row = r0 - 1; row <= r0 + 1; row++)
      for (let col = c0 - 1; col <= c0 + 1; col++) {
        if (!solid(col, row)) continue;
        const qx = Math.max(col, Math.min(col + 1, x)),
          qz = Math.max(row, Math.min(row + 1, z));
        const dx = x - qx,
          dz = z - qz;
        const d = Math.hypot(dx, dz);
        if (d >= r || (dx !== 0 && dz !== 0) !== corners) continue;
        if (d > 1e-9) {
          x = qx + (dx / d) * r;
          z = qz + (dz / d) * r;
        } else if (axis === "x") x = x < col + 0.5 ? col - r : col + 1 + r;
        else z = z < row + 0.5 ? row - r : row + 1 + r;
      }
  return { x, z };
}

export function move(x: number, z: number, dx: number, dz: number, r: number, solid: Solid) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / maxStep));
  for (let i = 0; i < n; i++) {
    ({ x, z } = resolve(x + dx / n, z, r, solid, "x"));
    ({ x, z } = resolve(x, z + dz / n, r, solid, "z"));
  }
  return { x, z };
}

// Dreht `yaw` höchstens um `maxStep` auf `target` zu; Ergebnis in (−π, π].
export function turn(yaw: number, target: number, maxStep: number) {
  const d = angleDiff(target, yaw);
  return angleDiff(yaw + Math.max(-maxStep, Math.min(maxStep, d)), 0);
}
