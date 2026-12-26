// Punktlandung: Canvas über die ganze Fläche, Avatare und Namensschilder liegen als DOM darüber und bleiben so scharf.
import { useEffect, useRef, type CSSProperties } from "react";
import type { PinDiscipline, PinTvView } from "../../shared/pinpoint.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { hue } from "../show/parts.tsx";
import type { Clock } from "./clock.ts";
import { bowling } from "./stage/bowling.ts";
import { catapult } from "./stage/catapult.ts";
import { cliff } from "./stage/cliff.ts";
import { stageH, stageW, type Painter } from "./stage/craft.ts";
import { glass } from "./stage/glass.ts";
import { parachute } from "./stage/parachute.ts";

const painters: Record<PinDiscipline, () => Painter> = { cliff, glass, parachute, bowling, catapult };

// Breite eines Namens in em. Daraus wählt das Schild die Schriftgröße, damit auch bei acht Personen kein Name abbricht.
const ruler = document.createElement("canvas").getContext("2d");
function widthOf(name: string) {
  if (!ruler) return name.length * 0.6;
  ruler.font = "800 100px system-ui, sans-serif";
  return ruler.measureText(name).width / 100;
}

export function Stage({ game, clock, online }: { game: PinTvView; clock: Clock; online: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ game, online });
  latest.current = { game, online };
  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d");
    if (!c) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const parts = (name: string) =>
      new Map([...root.current!.querySelectorAll<HTMLElement>(name)].map((e) => [Number(e.dataset.seat), e]));
    // Die Teilnehmer stehen fest, solange die Bühne lebt.
    const heads = parts(".pp-head"),
      plates = parts(".pp-plate");
    let painter: { key: string; draw: Painter } | undefined;
    let time = 0, // Serverzeit; steht in der Pause und ohne Verbindung
      last = performance.now(),
      id = 0;

    function draw(now: number) {
      id = requestAnimationFrame(draw);
      const { game, online } = latest.current;
      const width = el.clientWidth,
        height = el.clientHeight;
      const dt = Math.min(100, now - last);
      last = now;
      if (online && !game.paused) time = clock.now() ?? time;
      if (!width || !height || !game.discipline || !game.clock) return;
      const ratio = Math.min(2, devicePixelRatio);
      const w = Math.round(width * ratio),
        h = Math.round(height * ratio);
      if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h });
      const s = Math.min(width / stageW, height / stageH);
      const ox = (width - stageW * s) / 2,
        oy = (height - stageH * s) / 2;
      root.current!.style.setProperty("--s", s.toFixed(4));
      c!.setTransform(ratio * s, 0, 0, ratio * s, ratio * ox, ratio * oy);

      const key = game.discipline + game.round;
      if (painter?.key !== key) painter = { key, draw: painters[game.discipline]() };
      const seen = new Set<HTMLElement>();
      const place = (e: HTMLElement | undefined, transform: string) => {
        if (!e) return;
        seen.add(e);
        e.style.transform = transform;
      };
      painter.draw({
        c: c!,
        game,
        elapsed: time - game.clock.phaseAt,
        run: game.clock.startAt === undefined ? 0 : time - game.clock.startAt,
        dt,
        calm: still.matches,
        left: -ox / s,
        right: stageW + ox / s,
        head(seat, { x, y, size = 44, turn = 0 }) {
          const e = heads.get(seat);
          e?.style.setProperty("--d", (size * s).toFixed(1) + "px");
          place(e, `translate(${(ox + x * s).toFixed(1)}px, ${(oy + y * s).toFixed(1)}px) translate(-50%, -50%) rotate(${turn.toFixed(3)}rad)`);
        },
        plate(seat, x, y, wide) {
          const e = plates.get(seat);
          e?.style.setProperty("--w", (wide * s).toFixed(1) + "px");
          place(e, `translate(${(ox + x * s).toFixed(1)}px, ${(oy + y * s).toFixed(1)}px) translateY(-50%)`);
        },
      });
      for (const e of [...heads.values(), ...plates.values()]) e.hidden = !seen.has(e);
    }
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [clock]);
  return (
    <div ref={root} className="pp-stage" data-kind={game.discipline}>
      <canvas ref={canvas} aria-hidden="true" />
      {game.seats.map((s) => (
        <div key={s.seat} className="pp-plate" data-seat={s.seat} data-off={!s.online || undefined} style={hue(s.seat)} hidden>
          <span className="show-name" style={{ "--em": widthOf(s.name).toFixed(2) } as CSSProperties}>
            {s.name}
          </span>
          <span className="pp-sum">
            <strong>{s.points.toLocaleString("de-DE")}</strong>
            <BotTag seat={s.seat} />
          </span>
        </div>
      ))}
      {game.seats.map((s) => (
        <div key={s.seat} className="pp-head" data-seat={s.seat} data-off={!s.online || undefined} hidden>
          <Avatar id={s.character} seat={s.seat} />
        </div>
      ))}
    </div>
  );
}
