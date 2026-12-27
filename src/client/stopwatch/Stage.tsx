// Blinde Stoppuhr: Canvas über die ganze Fläche, die Marker der Auflösung liegen als DOM darüber und bleiben so scharf.
// Die Zeit kommt aus dem Uhrenabgleich, nicht aus dem Eintreffen der Ansichten.
import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import { offText, timeText, type SwTvView } from "../../shared/stopwatch.ts";
import { Avatar } from "../Character.tsx";
import type { Clock } from "../pinpoint/clock.ts";
import { stageH, stageW } from "../pinpoint/stage/craft.ts";
import { hue } from "../show/parts.tsx";
import { beamOf, landed } from "./beam.ts";
import { createPainter } from "./paint.ts";

const fallFrom = 240; // Bühnenpunkte über dem Platz

export function Stage({ game, clock, online }: { game: SwTvView; clock: Clock; online: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const results = game.phase === "reveal" ? game.results : undefined;
  // Ansichten kommen neu, die Ergebnisse einer Runde bleiben gleich.
  const beam = useMemo(() => results && beamOf(results), [game.step, !!results]);
  const latest = useRef({ game, online, beam });
  latest.current = { game, online, beam };

  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d");
    if (!c) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const paint = createPainter();
    let time: number | undefined; // Serverzeit; steht in der Pause und ohne Verbindung
    let id = 0;
    function draw() {
      id = requestAnimationFrame(draw);
      const { game, online, beam } = latest.current;
      const width = el.clientWidth,
        height = el.clientHeight;
      if (time === undefined || (online && !game.paused)) time = clock.now() ?? time;
      if (time === undefined || !width || !height || !game.clock || !game.targetMs) return;
      const ratio = Math.min(2, devicePixelRatio);
      const w = Math.round(width * ratio),
        h = Math.round(height * ratio);
      if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h });
      c!.setTransform(1, 0, 0, 1, 0, 0);
      c!.clearRect(0, 0, w, h);
      const s = Math.min(width / stageW, height / stageH);
      const ox = (width - stageW * s) / 2,
        oy = (height - stageH * s) / 2;
      c!.setTransform(ratio * s, 0, 0, ratio * s, ratio * ox, ratio * oy);
      const { startAt, phaseAt } = game.clock;
      const calm = still.matches;
      const since = time - phaseAt;
      // Bis die Ansicht von `run` da ist, läuft die Uhr schon mit der Startzeit aus dem Countdown.
      paint({
        c: c!,
        targetMs: game.targetMs,
        t: time - startAt,
        sinceCard: game.phase === "countdown" ? since : Infinity,
        noise: game.noise ?? [],
        reveal: beam && { since, beam },
        calm,
        left: -ox / s,
        right: stageW + ox / s,
        top: -oy / s,
        bottom: stageH + oy / s,
      });
      for (const mark of beam?.marks ?? []) {
        const e = root.current?.querySelector<HTMLElement>(`.sw-mark[data-seat="${mark.result.seat}"]`);
        if (!e) continue;
        const k = landed(mark, since);
        const after = (since - mark.at) / 180;
        // Fällt beschleunigt herein und federt einmal kurz nach.
        const lift = calm ? 0 : k < 1 ? fallFrom * (1 - k * k) : after < 1 ? 9 * Math.sin(Math.PI * after) : 0;
        e.style.opacity = String(calm ? k : Math.min(1, k * 3));
        e.style.transform = `translate(-50%, -50%) translateY(${(-lift * s).toFixed(1)}px)`;
      }
    }
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [clock]);

  return (
    <>
      <canvas ref={canvas} className="sw-stage" aria-hidden="true" />
      <div ref={root} className="sw-plane" aria-hidden="true">
        {beam?.marks.map(({ result, x, y }) => (
          <div
            key={result.seat}
            className="sw-mark"
            data-seat={result.seat}
            data-winner={result.winner || undefined}
            style={{ ...hue(result.seat), "--x": x, "--y": y, opacity: 0 } as CSSProperties}
          >
            <Avatar id={game.seats.find((s) => s.seat === result.seat)?.character ?? 0} seat={result.seat} />
            {result.stoppedMs !== undefined && <span>{timeText(result.stoppedMs)}</span>}
            <strong>{offText(result)}</strong>
            {game.settled && result.exact && <span className="sw-exact">Punktlandung!</span>}
          </div>
        ))}
      </div>
    </>
  );
}
