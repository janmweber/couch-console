// Heiße Kartoffel: 2D-Ersatz, wenn der Fernseher kein WebGL kann (Spec 4.3). Bühne und Köpfe stehen im DOM, Kartoffel,
// Bogen, Rauch und Explosion zeichnet eine Canvas darüber. Abläufe kommen wie in 3D aus motion.ts und bits.ts.
import { useEffect, useRef } from "react";
import { flightMs, type Heat, type PotatoView } from "../../shared/potato.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { place } from "../three/anchors.ts";
import { createBits, sizeOf } from "./bits.ts";
import { faces, ink, outline, paint, skins, spikes, sprout } from "./face.ts";
import { arcPoint, blastS, cheerS, clamp, cloudAt, clouds, createTimeline, dropAt, fidgets, fireAt, popAt, quakeAt, spotOf } from "./motion.ts";
import { seatColor, seatStyle } from "./parts.tsx";

type C = CanvasRenderingContext2D;
type Point = { x: number; y: number; z: number };

const rise = 0.8; // so stark hebt die Höhe y einen Punkt im Bild
const flat = (p: Point) => [p.x, p.z - p.y * rise] as const;

function disc(c: C, x: number, y: number, r: number, fill: string) {
  if (r <= 0) return;
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, r, 0, 2 * Math.PI);
  c.fill();
}

function drawPotato(c: C, at: Point, heat: Heat, turn: number) {
  const [x, y] = flat(at);
  if (heat) disc(c, x, y, 0.62 + 0.08 * heat, "#ff5a1f33");
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(0.0118, 0.0118);
  c.translate(-60, -50);
  paint(c, [
    ...sprout,
    { d: outline, fill: skins[heat], line: 5 },
    ...faces[heat],
  ]);
  c.restore();
}

export function Plan({ game, read }: { game: PotatoView; read: () => PotatoView }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d");
    if (!c) return;
    // Die Teilnehmer stehen fest, solange die Bühne lebt.
    const seats = read().seats;
    const cast = seats.map(({ seat }, i) => ({
      seat,
      spot: spotOf(i, seats.length),
      chip: root.current!.querySelector<HTMLElement>(`[data-seat="${seat}"]`)!,
    }));
    const hand = (seat?: number): Point | undefined => {
      const spot = cast.find((s) => s.seat === seat)?.spot;
      return spot && { x: spot.x, y: 0, z: spot.z + 0.75 };
    };
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const timeline = createTimeline();
    const bits = createBits();
    let boomed = Infinity,
      center: Point = { x: 0, y: 0, z: 0 },
      last = performance.now(),
      id = 0;

    function draw(now: number) {
      id = requestAnimationFrame(draw);
      const width = el.clientWidth,
        height = el.clientHeight;
      if (!width || !height) return;
      const view = read();
      const { phase, heat, flight } = view;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const t = now / 1000,
        moving = !still.matches,
        pace = view.paused ? 0 : dt;
      const { since, hit } = timeline.advance(view, dt);
      boomed += pace;

      const scale = Math.min(width / 13, height / 9.6);
      const cx = width / 2,
        cy = height / 2;
      root.current!.style.setProperty("--s", scale.toFixed(1) + "px");
      for (const { spot, chip } of cast) place(chip, { x: cx + spot.x * scale, y: cy + spot.z * scale, visible: true });

      const over = phase === "boom" || phase === "finished";
      const goal = hand(view.holder ?? flight?.to);
      let potato: Point | undefined;
      let turn = 0;
      if (!over && goal) {
        const from = flight && hand(flight.from);
        if (from) {
          const k = clamp((since * 1000) / flightMs);
          potato = arcPoint(from, goal, k);
          turn = moving ? k * 4 * Math.PI : 0;
        } else {
          const { juggle, shake, rate } = fidgets[heat];
          const live = moving && !view.paused;
          potato = { ...goal, y: phase === "countdown" ? dropAt(since) : 0 };
          if (live) potato.x += 0.2 * juggle * Math.sin(t * rate);
          turn = live ? 0.2 * shake * Math.sin(t * 27) : 0;
        }
        bits.steam(potato, heat, !!flight, pace, moving);
      }
      const struck = hand(hit);
      if (struck) {
        boomed = 0;
        center = { ...struck, y: 0.7 };
        bits.burst(center, moving);
      }
      if (phase === "finished" && boomed > cheerS && boomed < 7) {
        const happy = cast.filter((s) => !view.out.includes(s.seat));
        const { spot } = happy[Math.floor(Math.random() * happy.length)];
        bits.party({ x: spot.x, y: 1.2, z: spot.z }, pace, moving);
      }
      bits.update(pace);

      const ratio = Math.min(2, devicePixelRatio);
      const w = Math.round(width * ratio),
        h = Math.round(height * ratio);
      if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h });
      c!.setTransform(1, 0, 0, 1, 0, 0);
      c!.clearRect(0, 0, w, h);
      const power = 0.15 * quakeAt(boomed, moving) * scale;
      const unit = ratio * scale;
      c!.setTransform(unit, 0, 0, unit, ratio * (cx + Math.sin(t * 61) * power), ratio * (cy + Math.sin(t * 73) * power));

      const from = flight && hand(flight.from);
      if (from && goal)
        for (let i = 1; i < 18; i++) disc(c!, ...flat(arcPoint(from, goal, i / 18)), 0.06, seatColor(flight.to));
      if (potato) drawPotato(c!, potato, heat, turn);
      for (const b of bits.all) if (b.life) disc(c!, ...flat(b), sizeOf(b), b.color);
      if (boomed < blastS) {
        const at = (dx: number, dy: number, dz: number) => flat({ x: center.x + dx, y: center.y + dy, z: center.z + dz });
        for (let i = 0; i < clouds; i++) {
          const cloud = cloudAt(i, boomed, moving);
          c!.globalAlpha = cloud.opacity;
          disc(c!, ...at(cloud.x, cloud.y, cloud.z), cloud.size, i % 3 ? "#b3aaa4" : "#857c77");
        }
        const fire = fireAt(boomed, moving);
        c!.globalAlpha = fire.opacity;
        disc(c!, ...at(0, 0, 0), fire.size, fire.hot < 0.5 ? "#ffe680" : "#ff8a2e");
        const pop = popAt(boomed, moving);
        if (pop.opacity > 0 && pop.size > 0) {
          c!.save();
          c!.globalAlpha = pop.opacity;
          c!.translate(...at(0, 0, 0));
          c!.scale(0.026 * pop.size, 0.026 * pop.size);
          c!.translate(-60, -46);
          paint(c!, [{ d: spikes, fill: "#ffc93c", line: 5, color: ink }]);
          c!.font = "900 30px system-ui, sans-serif";
          c!.textAlign = "center";
          c!.textBaseline = "middle";
          c!.lineWidth = 8;
          c!.strokeStyle = ink;
          c!.strokeText("BUMM!", 60, 47);
          c!.fillStyle = "#fff";
          c!.fillText("BUMM!", 60, 47);
          c!.restore();
        }
        c!.globalAlpha = 1;
      }
    }
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div ref={root} className="pt-plan" aria-hidden="true">
      <div className="pt-floor" />
      {game.seats.map((s) => (
        <div
          key={s.seat}
          className="pt-chip"
          data-seat={s.seat}
          data-out={game.out.includes(s.seat) || undefined}
          style={seatStyle(s.seat)}
        >
          <Avatar compact id={s.character} seat={s.seat} />
          <div className="pt-tag" data-off={!s.online || undefined} data-out={game.out.includes(s.seat) || undefined}>
            {s.name}
            <BotTag seat={s.seat} />
          </div>
        </div>
      ))}
      <canvas ref={canvas} />
    </div>
  );
}
