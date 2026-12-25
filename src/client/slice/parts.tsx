// Perfect Slice: was Fernseher und Handy gemeinsam zeigen.
import { useEffect, useRef } from "react";
import type { SliceFigure, SliceResult, SliceView } from "../../shared/slice.ts";
import { colors } from "../duel/Booths.tsx";
import { cutEndMs } from "./motion.ts";
import { axes } from "./paint.ts";
import { createScene, type Scene } from "./scene.ts";

export const seatColor = (seat: number) => colors[(seat - 1) % colors.length];
export const roundOf = ({ round, rounds }: SliceView) => (rounds === 1 ? "Eine Runde" : `Runde ${round} von ${rounds}`);

const percent = (share: number) =>
  (share / 10).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " %";

// Beide Anteile so, wie die Hälften im Bild liegen: links vor rechts, bei waagerechtem Schnitt oben vor unten.
export function verdictOf({ outcome, line, share }: SliceResult) {
  if (outcome === "miss") return "Daneben!";
  if (outcome === "none" || !line || share === undefined) return "Kein Schnitt";
  const { nx, ny } = axes(line);
  const positiveFirst = Math.abs(nx) >= Math.abs(ny) ? nx < 0 : ny < 0;
  const [a, b] = positiveFirst ? [share, 1000 - share] : [1000 - share, share];
  return `${percent(a)} / ${percent(b)}`;
}

// Weniger Bewegung gewünscht: Schnitte erscheinen dann sofort fertig.
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Figur in der Größe ihres Kastens. Mit `result` samt Schnitt: `at` ist der Fall der Klinge auf der Uhr `now`, ohne beide
// steht das fertige Bild.
export function Figure({
  figure: { shape, angle },
  result,
  at = 0,
  now,
  color = "#fff",
  className = "",
}: {
  figure: SliceFigure;
  result?: Pick<SliceResult, "line" | "outcome">;
  at?: number;
  now?: () => number;
  color?: string;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const clock = useRef(now);
  clock.current = now;
  const { line, outcome = "none" } = result ?? {};
  const key = line?.join();
  useEffect(() => {
    const canvas = ref.current!;
    const still = calm();
    let scene: Scene | undefined;
    let frame = 0;
    let waiting = false; // die ganze Figur steht schon, bis die Klinge fällt, ändert sich nichts
    const draw = () => {
      cancelAnimationFrame(frame);
      if (!scene) return;
      if (!line) return scene.whole();
      let t = clock.current ? clock.current() - at : Infinity;
      if (still && t >= 0) t = Infinity;
      if (t >= 0) scene.cut(line, outcome, t);
      else if (!waiting) scene.whole();
      waiting = t < 0;
      if (t < cutEndMs) frame = requestAnimationFrame(draw);
    };
    const observer = new ResizeObserver(() => {
      scene = createScene(canvas, { shape, angle }, color);
      waiting = false;
      draw();
    });
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [shape, angle, key, outcome, at, color]);
  return <canvas ref={ref} className={"sl-figure " + className} aria-hidden="true" />;
}
