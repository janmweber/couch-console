// Look Away am Fernseher: Bühne, Scheinwerfer und Teilchen auf einem Canvas hinter den Boxen (Spec 5.2 und 5.4).
// Was das Licht tut, steht als reine Funktion der Zeit in timeline.ts, hier wird nur gezeichnet.
import { useEffect, useRef } from "react";
import { foldAt, type LookView } from "../../shared/lookaway.ts";
import { colors } from "../duel/Booths.tsx";
import { clamp, mix, type C } from "../pinpoint/stage/craft.ts";
import { chaos, spray } from "../pinpoint/stage/fx.ts";
import { beamsOf, glowOf, type Spot } from "./timeline.ts";

type Rgb = readonly [number, number, number];
type Point = { x: number; y: number; r: number };

const cool: Rgb = [176, 124, 255];
const hot: Rgb = [255, 138, 66];
const cream: Rgb = [255, 233, 168];
const alarm: Rgb = [255, 59, 78];
const blend = (a: Rgb, b: Rgb, k: number): Rgb => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const rgba = ([r, g, b]: Rgb, alpha: number) => `rgba(${r | 0}, ${g | 0}, ${b | 0}, ${clamp(alpha).toFixed(3)})`;

function pool(c: C, x: number, y: number, rx: number, ry: number, tint: Rgb, alpha: number) {
  c.save();
  c.translate(x, y);
  c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, rgba(tint, alpha));
  g.addColorStop(1, rgba(tint, 0));
  c.fillStyle = g;
  c.fillRect(-rx, -rx, 2 * rx, 2 * rx);
  c.restore();
}

// Lichtkegel von der Lampe am oberen Rand zum Ziel. Staub darin schwebt nur, wenn Bewegung erwünscht ist.
function beam(c: C, lamp: { x: number; y: number }, to: Point, tint: Rgb, seed: number, drift: number | undefined) {
  const dx = to.x - lamp.x,
    dy = to.y - lamp.y;
  const far = Math.hypot(dx, dy) || 1;
  const nx = -dy / far,
    ny = dx / far;
  const near = to.r * 0.12;
  const g = c.createLinearGradient(lamp.x, lamp.y, to.x, to.y);
  g.addColorStop(0, rgba(tint, 0.42));
  g.addColorStop(1, rgba(tint, 0.05));
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(lamp.x - nx * near, lamp.y - ny * near);
  c.lineTo(to.x - nx * to.r, to.y - ny * to.r);
  c.lineTo(to.x + nx * to.r, to.y + ny * to.r);
  c.lineTo(lamp.x + nx * near, lamp.y + ny * near);
  c.fill();
  pool(c, to.x, to.y, to.r * 1.25, to.r * 1.1, tint, 0.34);
  if (drift === undefined) return;
  for (let i = 0; i < 12; i++) {
    const k = (chaos(seed + i) + drift * (0.02 + 0.03 * chaos(seed + i + 20))) % 1;
    const side = (chaos(seed + i + 40) * 2 - 1) * mix(near, to.r, k) * 0.8;
    c.fillStyle = rgba(tint, 0.55 * Math.sin(k * Math.PI));
    c.beginPath();
    c.arc(lamp.x + dx * k + nx * side, lamp.y + dy * k + ny * side, 1.2 + 1.6 * chaos(seed + i + 60), 0, 7);
    c.fill();
  }
}

export function Lights({ game, time }: { game: LookView; time: () => number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(game);
  latest.current = game;
  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d");
    if (!c) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    // Ansager und Boxen stehen fest, solange diese Bühne lebt.
    const caller = el.parentElement!.querySelector<HTMLElement>(".la-caller")!;
    const boxes = new Map(
      [...el.parentElement!.querySelectorAll<HTMLElement>(".la-box")].map((box) => [Number(box.dataset.seat), box]),
    );
    let id = 0;

    function draw(now: number) {
      id = requestAnimationFrame(draw);
      const game = latest.current;
      const width = el.clientWidth,
        height = el.clientHeight;
      if (!c || !width || !height) return;
      const moving = !still.matches;
      const t = time();
      const ratio = Math.min(2, devicePixelRatio);
      const w = Math.round(width * ratio),
        h = Math.round(height * ratio);
      if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h });
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      c.clearRect(0, 0, width, height);

      const origin = el.getBoundingClientRect();
      const place = (box: HTMLElement) => {
        const r = box.getBoundingClientRect();
        return { x: r.left - origin.left + r.width / 2, top: r.top - origin.top, width: r.width, height: r.height };
      };
      const stage = place(caller);
      const floor = stage.top + stage.height;
      const { pulse, warm } = glowOf(game.phase, game.takt, t);
      const beat = moving ? pulse : 0;
      const tint = blend(cool, hot, warm);

      // Bühnenlicht und Podest mit Lampenkranz
      pool(c, stage.x, stage.top + stage.height * 0.55, width * 0.46, stage.height * 1.05, tint, 0.3 + 0.28 * beat);
      const rx = stage.width * 0.62,
        ry = stage.height * 0.1;
      for (const [lift, fill] of [
        [ry * 0.55, blend(tint, [23, 11, 46], 0.82)],
        [0, blend(tint, [23, 11, 46], 0.55)],
      ] as const) {
        c.fillStyle = rgba(fill, 1);
        c.beginPath();
        c.ellipse(stage.x, floor + lift, rx, ry, 0, 0, 7);
        c.fill();
      }
      for (let i = 0; i <= 14; i++) {
        const a = Math.PI * (0.06 + (0.88 * i) / 14);
        const x = stage.x + Math.cos(a) * rx,
          y = floor + ry * 0.3 + Math.sin(a) * ry;
        pool(c, x, y, 13, 13, tint, 0.35 + 0.65 * beat);
        c.fillStyle = rgba(blend(tint, [255, 255, 255], 0.55), 0.6 + 0.4 * beat);
        c.beginPath();
        c.arc(x, y, 3.2, 0, 7);
        c.fill();
      }

      // Scheinwerfer
      const beams = beamsOf(game, t);
      const spot = (at: Spot, lamp: number): Point => {
        const box = typeof at === "number" ? boxes.get(at) : undefined;
        if (box) {
          const b = place(box);
          return { x: b.x, y: b.top + b.width / 2, r: b.width * 0.66 };
        }
        if (at === "wings") return { x: lamp, y: floor, r: stage.height * 0.3 };
        return { x: stage.x, y: stage.top + stage.height * 0.56, r: stage.height * 0.42 };
      };
      c.globalCompositeOperation = "lighter";
      beams.forEach(({ from, to, move, red }, i) => {
        const lamp = { x: width * mix(0.14, 0.86, i / (beams.length - 1)), y: -12 };
        // Bei weniger Bewegung springt das Licht, statt zu schwenken.
        const k = moving ? move : Math.ceil(move);
        const a = spot(from, lamp.x),
          b = spot(to, lamp.x);
        const at = { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), r: mix(a.r, b.r, k) };
        beam(c, lamp, at, blend(cream, alarm, moving ? red : Math.ceil(red)), i * 100, moving ? now / 1000 : undefined);
      });
      c.globalCompositeOperation = "source-over";

      // Staub und Funken in der Platzfarbe, wenn eine Box nach hinten klappt
      if (moving && game.look && !game.look.spared)
        for (const { seat, caught } of game.look.seats) {
          const box = caught && boxes.get(seat);
          if (!box) continue;
          const b = place(box);
          spray(c, {
            x: b.x,
            y: b.top + b.width * 0.8,
            age: t - foldAt - 180,
            seed: seat * 31,
            tints: [colors[(seat - 1) % colors.length], "#fff3c4", "#e3cfff"],
            n: 22,
            life: 700,
            spread: 1.25,
            speed: b.width * 3.6,
            gravity: b.width * 6,
            size: b.width * 0.045,
          });
        }
    }
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [time]);
  return <canvas ref={canvas} className="la-lights" aria-hidden="true" />;
}
