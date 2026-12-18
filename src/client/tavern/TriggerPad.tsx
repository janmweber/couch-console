import { useEffect, useRef, useState } from "react";
import { triggerHoldMs } from "../../shared/tavern/timing.ts";
import { Drum, odds } from "./Drum.tsx";

// Abdrücken: gedrückt halten, damit nichts aus Versehen auslöst.
export function TriggerPad({
  pulls,
  enabled,
  fire,
  caption,
  label = "Gedrückt halten zum Abdrücken",
  loaded,
  danger = true,
}: {
  pulls: number;
  loaded?: number; // Kugelpoker: so viele Kugeln stecken in der Trommel
  danger?: boolean; // false: ruhiger Knopf (z. B. Aussteigen im Setzbereich)
  enabled: boolean;
  fire: () => void;
  caption?: string;
  label?: string;
}) {
  const [progress, setProgress] = useState(0);
  const start = useRef<number>(undefined);
  const frame = useRef(0);
  const fired = useRef(false);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  function begin() {
    if (!enabled || fired.current) return;
    start.current = performance.now();
    navigator.vibrate?.(20);
    const step = () => {
      if (start.current === undefined) return;
      const p = Math.min(1, (performance.now() - start.current) / triggerHoldMs);
      setProgress(p);
      if (p >= 1) {
        start.current = undefined;
        fired.current = true;
        navigator.vibrate?.([40, 30, 80]);
        fire();
        return;
      }
      frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }
  function end() {
    start.current = undefined;
    cancelAnimationFrame(frame.current);
    if (!fired.current) setProgress(0);
  }
  return (
    <div className={"trigger-pad" + (danger ? "" : " calm")}>
      <Drum pulls={pulls} loaded={loaded} />
      <p>{caption ?? "Kammer " + Math.min(6, pulls + 1) + " von 6 · Risiko " + odds(pulls)}</p>
      <button
        className="trigger"
        disabled={!enabled}
        style={{ "--p": progress } as React.CSSProperties}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          begin();
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onKeyDown={(e) => {
          if ((e.key === " " || e.key === "Enter") && !e.repeat) begin();
        }}
        onKeyUp={end}
        onContextMenu={(e) => e.preventDefault()}
      >
        {fired.current ? "Abgedrückt – schau zum Fernseher" : label}
      </button>
    </div>
  );
}
