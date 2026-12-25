// Perfect Slice: Hintergrund am Fernseher und Papierschnipsel für den Sieg.
import { useEffect, useRef, type CSSProperties } from "react";
import { colors } from "../duel/Booths.tsx";
import { fillBench } from "./bench.ts";

export function Atelier() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const observer = new ResizeObserver(() => fillBench(canvas));
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);
  return <canvas ref={ref} className="sl-room" aria-hidden="true" />;
}

// Fällt einmal herab. Bei `prefers-reduced-motion` blendet slice.css die Schnipsel aus.
export function Scraps() {
  return (
    <div className="sl-scraps" aria-hidden="true">
      {Array.from({ length: 36 }, (_, i) => (
        <span
          key={i}
          style={
            {
              left: ((i * 37) % 100) + "%",
              background: colors[i % colors.length],
              animationDelay: ((i * 7) % 18) / 10 + "s",
              "--spin": (i % 2 ? 1 : -1) * (300 + ((i * 53) % 400)) + "deg",
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
