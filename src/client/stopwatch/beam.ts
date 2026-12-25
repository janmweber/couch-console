// Blinde Stoppuhr: der Zeitstrahl der Auflösung (Spec 4.3). `beamOf` legt Skala, Plätze und Einsätze rein aus den
// Ergebnissen fest, `paintBeam` zeichnet Strahl und Striche. Die Marker selbst liegen als DOM darüber (Stage.tsx).
import { exactMs, offText, type SwResult } from "../../shared/stopwatch.ts";
import { clamp, ease, glow, grey, ink, mix, paper, shade, sun, type C } from "../pinpoint/stage/craft.ts";
import { dropsOf, winnerAt } from "./cues.ts";

export type Mark = {
  result: SwResult;
  at: number; // Aufprall in ms ab Beginn von `reveal`, genau auf dem Plopp
  x: number; // Mitte des Markers
  y: number;
  point?: number; // genaue Stelle auf dem Strahl; fehlt bei „Nicht gestoppt“
  beyond: number; // −1 oder 1: liegt außerhalb der Skala
};
export type Beam = { left: number; right: number; scale: number; marks: Mark[] };

const beamY = 322;
const scales = [1_000, 1_500, 2_000, 2_500];
export const wide = 240; // Breite eines Markers
export const stampWide = 216; // so viel mehr braucht einer mit „Punktlandung!“
const edge = 16;
const asideX = 1_135; // Spalte „Nicht gestoppt“ rechts neben dem Strahl
const rowGap = 52;
const firstRow = 68;
// Erst dicht am Strahl, dann abwechselnd weiter nach oben und unten. Acht Reihen reichen immer, es sind höchstens acht Marker.
const rows = [0, 1, 2, 3].flatMap((n) => [-(firstRow + n * rowGap), firstRow + n * rowGap]);

export const dropMs = 300; // so lange fällt ein Marker

export function beamOf(results: readonly SwResult[]): Beam {
  const away = (r: SwResult) => Math.abs(r.offMs ?? 0);
  const missing = results.filter((r) => r.offMs === undefined);
  const timed = results.filter((r) => r.offMs !== undefined).sort((a, b) => away(a) - away(b) || a.seat - b.seat);
  const left = 70;
  const right = missing.length ? 950 : 1_210;
  const limit = missing.length ? asideX - wide / 2 - edge : 1_280 - edge;
  const farthest = Math.max(0, ...timed.map(away));
  const scale = scales.find((s) => s >= farthest) ?? scales.at(-1)!;
  const drops = new Map(dropsOf(results).map((d) => [d.seat, d.at]));
  const at = ({ seat }: SwResult) => drops.get(seat) ?? winnerAt;

  // Die Genauesten zuerst, sie bekommen die Plätze direkt am Strahl.
  const taken: [from: number, to: number][][] = rows.map(() => []);
  const marks = timed.map((result): Mark => {
    const share = result.offMs! / scale;
    const point = mix(left, right, (clamp(share, -1, 1) + 1) / 2);
    const half = (wide + (result.exact ? stampWide : 0)) / 2;
    const x = clamp(point, edge + half, limit - half);
    const free = taken.findIndex((row) => row.every(([from, to]) => x + half + 8 <= from || x - half - 8 >= to));
    const row = free < 0 ? rows.length - 1 : free;
    taken[row].push([x - half, x + half]);
    return { result, at: at(result), x, y: beamY + rows[row], point, beyond: Math.abs(share) > 1 ? Math.sign(share) : 0 };
  });
  const aside = missing.map((result, i): Mark => {
    return { result, at: at(result), x: asideX, y: beamY + (i - (missing.length - 1) / 2) * rowGap, beyond: 0 };
  });
  return { left, right, scale, marks: [...marks, ...aside] };
}

// Wie weit ein Marker gefallen ist: 0 noch unsichtbar, 1 gelandet.
export const landed = (mark: Mark, since: number) => clamp((since - mark.at) / dropMs + 1);

function write(c: C, text: string, x: number, y: number, color: string, align: CanvasTextAlign = "center") {
  c.font = "800 24px system-ui, sans-serif";
  c.textAlign = align;
  c.textBaseline = "middle";
  c.lineJoin = "round";
  c.lineWidth = 6;
  c.strokeStyle = ink;
  c.strokeText(text, x, y);
  c.fillStyle = color;
  c.fillText(text, x, y);
}

export function paintBeam(c: C, { left, right, scale, marks }: Beam, since: number, calm: boolean, colorOf: (seat: number) => string) {
  const shown = clamp((since - 300) / 300);
  if (!shown) return;
  const mid = (left + right) / 2;
  const half = (right - left) / 2;
  c.save();
  c.globalAlpha = shown;
  // Vor dem Rundensieger sammelt sich das Licht am Ziel.
  const tension = calm ? 0.3 : 0.15 + 0.45 * ease((since - 2_000) / (winnerAt - 2_000));
  glow(c, mid, beamY, 190, sun, tension, 0.7);

  const reach = calm ? half : half * ease((since - 300) / 450);
  c.fillStyle = shade(c, beamY - 9, beamY + 9, ["#fbe3a4", "#b98235", "#7a4a22"]);
  c.beginPath();
  c.roundRect(mid - reach, beamY - 8, 2 * reach, 16, 8);
  c.fill();
  const zone = (half * exactMs) / scale;
  c.fillStyle = "#2fbf71";
  c.fillRect(mid - zone, beamY - 8, 2 * zone, 16);

  for (let off = -scale; off <= scale; off += 500) {
    const x = mid + (half * off) / scale;
    if (Math.abs(x - mid) > reach + 1) continue;
    c.fillStyle = off ? paper : sun;
    c.fillRect(x - (off ? 2 : 4), beamY - (off ? 13 : 24), off ? 4 : 8, off ? 26 : 38);
  }

  for (const mark of marks) {
    if (mark.point === undefined || landed(mark, since) < 1) continue;
    const color = colorOf(mark.result.seat);
    const { point, beyond } = mark;
    c.lineCap = "round";
    for (const [width, tint] of [[8, ink], [4, color]] as const) {
      c.strokeStyle = tint;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(mark.x, mark.y);
      c.lineTo(point, beamY);
      c.stroke();
    }
    c.beginPath();
    if (beyond) {
      // Außerhalb der Skala: ein Pfeil zeigt weiter hinaus.
      c.moveTo(point + beyond * 34, beamY);
      c.lineTo(point + beyond * 6, beamY - 18);
      c.lineTo(point + beyond * 6, beamY + 18);
      c.closePath();
    } else c.arc(point, beamY, 10, 0, 7);
    c.fillStyle = color;
    c.fill();
    c.strokeStyle = ink;
    c.lineWidth = 3;
    c.stroke();
    const burst = (since - mark.at) / 600;
    if (calm || !mark.result.winner || burst >= 1) continue;
    c.save();
    c.globalAlpha = 1 - burst;
    c.strokeStyle = sun;
    c.lineWidth = 7;
    c.beginPath();
    c.arc(point, beamY, 14 + 90 * ease(burst), 0, 7);
    c.stroke();
    c.restore();
  }
  // Die Beschriftung kommt zuletzt, sonst streichen die Stiele sie durch.
  for (let off = -scale; off <= scale; off += 500) {
    const x = mid + (half * off) / scale;
    if (Math.abs(x - mid) > reach + 1) continue;
    if (off) write(c, offText({ offMs: off }).replace(/(,\d)\d.*$/, "$1"), x, beamY + 28, "#d9cdf5");
    else write(c, "ZIEL", x, beamY + 30, sun);
  }
  write(c, "zu früh", left, beamY - 27, "#d9cdf5", "left");
  write(c, "zu spät", right, beamY - 27, "#d9cdf5", "right");
  if (!marks.some((m) => m.point !== undefined)) write(c, "Niemand hat gestoppt.", mid, beamY - 70, grey);
  c.restore();
}
