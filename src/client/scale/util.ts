import { useEffect, useRef, useState } from "react";
import { box, type ScaleAward, type ScaleView } from "../../shared/scale.ts";
import { objectOf, type ScaleId } from "../../shared/scaleCatalog.ts";
import { colors } from "../duel/Booths.tsx";
import { frame } from "./art/draw.ts";

export const title = "Augenmaß";

// Farbe je Spielerplatz, gleich auf Fernseher und Handy.
export const seatColor = (seat: number) => colors[(seat - 1) % colors.length];
export const nameOf = (game: ScaleView, seat: number) => game.seats.find((s) => s.seat === seat)?.name ?? "?";
export const ranking = (game: ScaleView) => [...game.seats].sort((a, b) => b.points - a.points || a.seat - b.seat);
export const placeOf = (game: ScaleView, points: number) => 1 + game.seats.filter((s) => s.points > points).length;

// Banner zum Rundentyp. In der Kette nur die Runde, aus der die Referenz bekannt ist, nie noch einmal ihr Maß.
export const kindLabel = ({ kind, round }: ScaleView) =>
  kind === "zoom"
    ? "Zoom-Schock · doppelte Punkte"
    : kind === "chain"
      ? `Kette: bekannt aus Runde ${round - 1}`
      : undefined;

export const awardTitle: Record<ScaleAward["kind"], string> = {
  laser: "Laser-Auge",
  mega: "Größenwahnsinnig",
  mini: "Minimalist",
};

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const number = (value: number, digits: number) => value.toLocaleString("de-DE", { maximumFractionDigits: digits });

export function lengthText(mm: number, approx: boolean) {
  const text =
    mm < 10
      ? number(mm, 1) + " mm"
      : mm < 1_000
        ? number(mm / 10, 1) + " cm"
        : number(mm / 1_000, mm < 10_000 ? 2 : mm < 100_000 ? 1 : 0) + " m";
  return approx ? "≈ " + text : text;
}

// Abweichung immer in Prozent des wahren Maßes, nie als Faktor.
export const deviation = (tip: number, ratio: number) => Math.round(Math.abs(tip / ratio - 1) * 100);
export function deviationText(tip: number, ratio: number) {
  const percent = deviation(tip, ratio);
  return percent ? number(percent, 0) + " % zu " + (tip > ratio ? "groß" : "klein") : "0 % · Punktlandung!";
}

export const ratioText = (ratio: number) => number(ratio, ratio < 1 ? 2 : ratio < 10 ? 1 : 0) + "-mal so groß";

// Lage eines Objekts auf der Bühne. `size` = Pixel auf der Bezugsachse, `base` = Standlinie oder Mittellinie.
export function spot(id: ScaleId, left: number, base: number, centered: boolean, size: number) {
  const { w, h } = box(objectOf(id));
  const [width, height] = [size * w, size * h];
  const y = base - (centered ? height / 2 : height);
  const scale = width / frame(objectOf(id).aspectRatio).width;
  return { x: left, y, width, height, transform: `translate(${left} ${y}) scale(${scale})` };
}
export const isCentered = (a: ScaleId, b: ScaleId) => [a, b].some((id) => objectOf(id).anchor === "center");

// Raster aus Zehnteln der Referenzachse. Unter 14 px werden je zwei Kästchen zusammengefasst, sonst verschwimmt es.
// Die Zwischenlinien (`minor`) blenden vorher weich aus, so springt beim Zoomen nichts.
export function gridPaths(width: number, height: number, unit: number, x0: number, y0: number) {
  let cell = Math.max(unit, 1) / 10;
  while (cell < 14) cell *= 2;
  const lines = (shift: number) => {
    const step = 2 * cell;
    let d = "";
    for (let x = (((x0 + shift) % step) + step) % step; x < width; x += step) d += `M${x.toFixed(1)} 0V${height}`;
    for (let y = (((y0 + shift) % step) + step) % step; y < height; y += step) d += `M0 ${y.toFixed(1)}H${width}`;
    return d;
  };
  return { major: lines(0), minor: lines(cell), fade: Math.min(1, cell / 14 - 1) };
}

// Zeitpunkt, zu dem die aktuelle Ansicht eintraf: Uhr und Auflösung laufen bis zur nächsten Ansicht lokal weiter.
function useArrival(game: ScaleView) {
  const at = useRef({ game, time: performance.now() });
  if (at.current.game !== game) at.current = { game, time: performance.now() };
  return at;
}

// Restzeit der Tipprunde in ms.
export function useClock(game: ScaleView) {
  const at = useArrival(game);
  const { clock, paused } = game;
  const running = !!clock && !paused;
  const [, draw] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => draw((n) => n + 1), 100);
    return () => clearInterval(id);
  }, [running]);
  if (!clock) return;
  const left = Math.max(0, clock.left - (running ? performance.now() - at.current.time : 0));
  return { left, seconds: Math.ceil(left / 1000), share: left / clock.total };
}

// Verstrichene Zeit der Auflösung in ms, je Bild neu gezeichnet, bis die letzte Bewegung vorbei ist.
export function useBeat(game: ScaleView, settleMs: number) {
  const at = useArrival(game);
  const { beat, paused } = game;
  const end = beat ? beat.snapAt + settleMs : 0;
  const running = !!beat && !paused && beat.elapsed < end;
  const [, draw] = useState(0);
  useEffect(() => {
    if (!running) return;
    let id = requestAnimationFrame(function step() {
      draw((n) => n + 1);
      if (at.current.game.beat!.elapsed + performance.now() - at.current.time < end) id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [running, end, at]);
  if (!beat) return 0;
  return beat.elapsed + (paused ? 0 : performance.now() - at.current.time);
}

// Punkte zählen zum neuen Stand hoch; mit „Bewegung reduzieren“ springen sie direkt.
export function useCountUp(value: number, ms = 900) {
  const [shown, set] = useState(value);
  const current = useRef(value);
  useEffect(() => {
    const from = current.current;
    if (from === value) return;
    if (calm()) {
      set((current.current = value));
      return;
    }
    const start = performance.now();
    let id = requestAnimationFrame(function step(now) {
      const p = Math.max(0, Math.min(1, (now - start) / ms));
      set((current.current = Math.round(from + (value - from) * (1 - (1 - p) ** 3))));
      if (p < 1) id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [value, ms]);
  return calm() ? value : shown;
}
