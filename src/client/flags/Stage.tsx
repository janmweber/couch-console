// Shy Guy Says am Fernseher: Canvas über die ganze Fläche, Köpfe und Namen liegen als DOM darüber und bleiben so scharf.
import { useEffect, useRef, type CSSProperties } from "react";
import { outTexts, sides, type FlagsTvView, type Side } from "../../shared/flags.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { clamp, stageH, stageW } from "../pinpoint/stage/craft.ts";
import { hue } from "../show/parts.tsx";
import { fallPose, fooled, giggleMs, hostX, hostY, pulse, raised, slotOf, toward } from "./motion.ts";
import { paintBackdrop } from "./stage/backdrop.ts";
import { drawCrew } from "./stage/crew.ts";
import { beatGlow, dusk } from "./stage/fx.ts";
import { drawHost } from "./stage/host.ts";

export function Stage({ game, online }: { game: FlagsTvView; online: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const heads = useRef(new Map<number, HTMLDivElement>());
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
    const seen = latest.current.game.beat;
    let closed = { n: seen && !seen.open ? seen.n : 0, at: -Infinity };
    let won = latest.current.game.winners ? -Infinity : undefined;
    let mood = latest.current.game.sudden ? 1 : 0;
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

      if (!game.winners) won = undefined;
      else won ??= now;

      const calm = still.matches;
      const wave = calm ? 0 : now / 210;
      const frozen = !online || !!game.paused;
      const rest = clock ? Math.max(0, clock.left - (frozen ? 0 : Math.max(0, now - at))) : 0;
      const left = clock ? clamp(rest / Math.max(1, clock.total)) : 0;
      const hop = calm ? 0 : pulse(game, rest);
      const [west, east, north, south] = [-ox / s, stageW + ox / s, -oy / s, stageH + oy / s];
      mood = toward(mood, game.sudden ? 1 : 0, dt, 300);
      dusk(c!, mood, west, east, north, south);
      beatGlow(c!, hop, west, east);
      const giggle = fooled(game) ? clamp(Math.min(since / 120, (giggleMs - since) / 200)) : 0;
      drawHost(c!, {
        up: arms,
        bob: hop,
        wave,
        look: arms.right - arms.left,
        giggle,
        shake: calm ? 0 : giggle * Math.sin(now / 27),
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
      const age = (seat: number) => (fell.has(seat) ? Math.max(0, now - fell.get(seat)!) : -1);
      drawCrew(c!, game, {
        up: (seat, side) => crew.get(seat + side) ?? 0,
        age,
        wave,
        hop,
        since,
        decided: won === undefined ? -1 : now - won,
        calm,
      });
      for (const [seat, head] of heads.current) {
        const gone = age(seat);
        const cheers = game.winners?.includes(seat);
        const leap = calm ? 0 : cheers ? 20 * Math.abs(Math.sin(now / 170 + seat)) : 7 * hop;
        const { y, turn, size, alpha, grey } =
          gone < 0
            ? { y: (cheers ? -12 : 0) - leap, turn: 0, size: cheers ? 1.1 : 1, alpha: 1, grey: false }
            : fallPose(gone, calm);
        head.style.transform = `translateY(${y.toFixed(1)}px) rotate(${turn.toFixed(1)}deg) scale(${size.toFixed(3)})`;
        head.style.opacity = alpha.toFixed(2);
        head.style.filter = grey ? "grayscale(1)" : "";
      }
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
              style={{ ...hue(s.seat), left: x, width: wide, "--chars": s.name.length, "--wide": wide } as CSSProperties}
            >
              <div className="fl-head" ref={(el) => void (el ? heads.current.set(s.seat, el) : heads.current.delete(s.seat))}>
                <Avatar id={s.character} seat={s.seat} />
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
