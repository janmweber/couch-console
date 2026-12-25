// Blinde Stoppuhr: Bildschleife der Uhr. Die Zeit kommt aus dem Uhrenabgleich, nicht aus dem Eintreffen der Ansichten.
import { useEffect, useRef } from "react";
import type { SwTvView } from "../../shared/stopwatch.ts";
import type { Clock } from "../pinpoint/clock.ts";
import { paint, stageH, stageW } from "./paint.ts";

export function Stage({ game, clock, online }: { game: SwTvView; clock: Clock; online: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ game, online });
  latest.current = { game, online };
  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d");
    if (!c) return;
    let id = 0;
    function draw() {
      id = requestAnimationFrame(draw);
      const { game, online } = latest.current;
      const time = clock.now();
      const width = el.clientWidth,
        height = el.clientHeight;
      // In der Pause und ohne Verbindung bleibt das letzte Bild stehen.
      if (!online || game.paused || time === undefined || !width || !height || !game.clock || !game.targetMs) return;
      const ratio = Math.min(2, devicePixelRatio);
      const w = Math.round(width * ratio),
        h = Math.round(height * ratio);
      if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h });
      c!.setTransform(1, 0, 0, 1, 0, 0);
      c!.clearRect(0, 0, w, h);
      const s = Math.min(width / stageW, height / stageH);
      c!.setTransform(ratio * s, 0, 0, ratio * s, (w - stageW * s * ratio) / 2, (h - stageH * s * ratio) / 2);
      const { startAt, phaseAt } = game.clock;
      // Bis die Ansicht von `run` da ist, läuft die Uhr schon mit der Startzeit aus dem Countdown.
      paint({ c: c!, targetMs: game.targetMs, t: time - startAt, sinceCard: time - phaseAt, noise: game.noise ?? [] });
    }
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [clock]);
  return <canvas ref={canvas} className="sw-stage" aria-hidden="true" />;
}
