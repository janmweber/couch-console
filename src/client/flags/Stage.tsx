// Shy Guy Says am Fernseher: Canvas über die ganze Fläche, Köpfe und Namen liegen als DOM darüber und bleiben so scharf.
import { useEffect, useRef, type CSSProperties } from "react";
import { outTexts, sides, type FlagsTvView, type Side } from "../../shared/flags.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { clamp, stageH, stageW } from "../pinpoint/stage/craft.ts";
import { hue } from "../show/parts.tsx";
import { hostX, hostY, raised, slotOf, toward } from "./motion.ts";
import { paintBackdrop } from "./stage/backdrop.ts";
import { drawCrew } from "./stage/crew.ts";
import { drawHost } from "./stage/host.ts";

const fallTime = 600;

export function Stage({ game, online }: { game: FlagsTvView; online: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ game, online, at: performance.now() });
  if (latest.current.game !== game) latest.current = { game, online, at: performance.now() };
  latest.current.online = online;
  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d");
    if (!c) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const arms: Record<Side, number> = { left: 0, right: 0 };
    const crew = new Map<string, number>();
    // Beim ersten Bild liegen frühere Stürze schon hinter uns.
    const fell = new Map(latest.current.game.seats.filter((s) => s.out).map((s) => [s.seat, -Infinity]));
    let closed = { n: 0, at: -Infinity };
    let scene: { key: string; canvas: HTMLCanvasElement } | undefined;
    let last = performance.now(),
      id = 0;

    function draw(now: number) {
      id = requestAnimationFrame(draw);
      const { game, online, at } = latest.current;
      const width = el.clientWidth,
        height = el.clientHeight;
      const dt = Math.min(100, Math.max(0, now - last));
      last = now;
      if (!width || !height) return;
      const ratio = Math.min(2, devicePixelRatio);
      const w = Math.round(width * ratio),
        h = Math.round(height * ratio);
      if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h });
      const s = Math.min(width / stageW, height / stageH);
      const ox = (width - stageW * s) / 2,
        oy = (height - stageH * s) / 2;
      root.current!.style.setProperty("--place", `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px) scale(${s.toFixed(4)})`);

      const key = [w, h].join();
      if (scene?.key !== key) {
        const copy = document.createElement("canvas");
        copy.width = w;
        copy.height = h;
        const paint = copy.getContext("2d");
        if (paint) {
          paint.setTransform(ratio * s, 0, 0, ratio * s, ratio * ox, ratio * oy);
          paintBackdrop(paint, -ox / s, stageW + ox / s, -oy / s, stageH + oy / s);
        }
        scene = { key, canvas: copy };
      }
      c!.setTransform(1, 0, 0, 1, 0, 0);
      c!.drawImage(scene.canvas, 0, 0);
      c!.setTransform(ratio * s, 0, 0, ratio * s, ratio * ox, ratio * oy);

      const { beat, clock } = game;
      if (beat && !beat.open && closed.n !== beat.n) closed = { n: beat.n, at: now };
      if (beat?.open) closed = { n: 0, at: -Infinity };
      const since = now - closed.at;
      for (const side of sides) arms[side] = toward(arms[side], raised(game, side, since), dt);
      for (const p of game.seats) {
        if (!p.out) fell.delete(p.seat);
        else if (!fell.has(p.seat)) fell.set(p.seat, now);
        for (const side of sides) {
          const name = p.seat + side;
          const target = beat && p.press === side && (beat.open || since < 700) ? 1 : 0;
          crew.set(name, toward(crew.get(name) ?? 0, target, dt));
        }
      }

      const wave = still.matches ? 0 : now / 210;
      const frozen = !online || !!game.paused;
      const left = clock ? clamp((clock.left - (frozen ? 0 : now - at)) / Math.max(1, clock.total)) : 0;
      drawHost(c!, {
        up: arms,
        bob: still.matches || beat?.open ? 0 : 0.5 - 0.5 * Math.cos(now / 170),
        wave,
        look: arms.right - arms.left,
      });
      // Das Fenster des Takts läuft als Balken ab
      if (beat?.open) {
        const wide = 320 * left;
        c!.fillStyle = "#0b2733b3";
        c!.beginPath();
        c!.roundRect(hostX - 164, hostY + 34, 328, 14, 7);
        c!.fill();
        c!.fillStyle = left > 0.35 ? "#ffd23f" : "#ff8a4c";
        c!.beginPath();
        c!.roundRect(hostX - wide / 2, hostY + 37, wide, 8, 4);
        c!.fill();
      }
      drawCrew(
        c!,
        game,
        (seat, side) => crew.get(seat + side) ?? 0,
        (seat) => (fell.has(seat) ? clamp((now - fell.get(seat)!) / fallTime) : 0),
        wave,
      );
    }
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div ref={root} className="fl-stage">
      <canvas ref={canvas} aria-hidden="true" />
      <div className="fl-crew">
        {game.seats.map((s, i) => {
          const { x, wide } = slotOf(i, game.seats.length);
          return (
            <div
              key={s.seat}
              className="fl-seat"
              data-out={!!s.out || undefined}
              data-off={!s.online || undefined}
              data-won={game.winners?.includes(s.seat) || undefined}
              style={{ ...hue(s.seat), left: x, width: wide, "--chars": s.name.length, "--wide": wide } as CSSProperties}
            >
              <div className="fl-head">
                <Avatar id={s.character} />
              </div>
              {s.out && (
                <div className="fl-out">
                  {s.place && <strong>{s.place}.</strong>}
                  {outTexts[s.out]}
                </div>
              )}
              <div className="fl-plate">
                <span className="show-name">{s.name}</span>
                <span className="fl-line">
                  {game.rounds > 1 && <strong aria-label={s.points + " Punkte"}>{s.points}</strong>}
                  {!s.online && <small>offline</small>}
                  <BotTag seat={s.seat} />
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
