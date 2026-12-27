// Bowser's Big Blast: Canvas über die ganze Fläche. Köpfe und Namensschilder liegen als DOM darüber und bleiben so scharf.
import { useEffect, useRef } from "react";
import { isTight, type BlastView } from "../../shared/blast.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import type { Clock } from "../eyes/clock.ts";
import { Soot } from "./parts.tsx";
import { hue } from "../show/parts.tsx";
import {
  arc,
  bomb,
  boomAt,
  cable,
  clamp,
  depthAt,
  ease,
  headGap,
  headHome,
  headSize,
  landAt,
  mix,
  plungerSpot,
  pop,
  pulseAt,
  quakeAt,
  reachAt,
  rebuildAt,
  sparkAt,
  stageH,
  stageW,
  type Point,
} from "./motion.ts";
import { createBackdrop } from "./paint/backdrop.ts";
import { drawBomb, type Mood } from "./paint/bomb.ts";
import { drawBoom, drawPuff, drawScorch } from "./paint/boom.ts";
import { drawEdge, drawSpot, drawTimer } from "./paint/light.ts";
import { drawCable, drawPlunger, drawSpark } from "./paint/plungers.ts";

type C = CanvasRenderingContext2D;

// Bombe, Kabel, Zünder und Explosion. `t` ist die Spielzeit der Phase, `now` nur für Flackern und Zittern.
function drawScene(c: C, game: BlastView, t: number, now: number, calm: boolean) {
  const { phase, plungers, pressed, limit = 1 } = game;
  const n = plungers.length;
  const suspense = phase === "suspense";
  const fresh = phase === "pick" && plungers.every((p) => !p.used);
  const spark = suspense ? sparkAt(t, limit) : 0;
  const lines = plungers.map((_, i) => cable(i, n));
  const grown = (i: number) => (!fresh ? 1 : calm ? ease(t / 300) : pop((t - i * 90) / 420));
  // Ruß bleibt bis zum Rundenende liegen und wird mit jedem Knall dichter.
  drawScorch(c, game.out.length - (phase === "explode" ? 1 - clamp((t - boomAt) / 400) : 0));
  plungers.forEach((p, i) => {
    c.globalAlpha = clamp(grown(i));
    // Das Kabel erlischt erst, wenn der Funke durch ist.
    drawCable(c, lines[i], p.look, p.used && !(suspense && i === pressed));
  });
  c.globalAlpha = 1;

  const mood: Mood = suspense && spark > 0 ? "tense" : phase === "safe" ? "sulk" : "grin";
  const watched = phase === "pick" ? { x: bomb.x, y: stageH } : pressed === undefined ? { x: bomb.x, y: stageH } : plungerSpot(pressed, n);
  let size = 1 + (calm ? 0 : 0.12 * spark ** 2);
  if (phase === "safe") size = calm ? 1 : mix(1.12, 1, ease(t / 350));
  else if (phase === "explode") size = t < boomAt ? (calm ? 1 : mix(1.12, 0.8, t / boomAt)) : calm ? ease((t - rebuildAt) / 300) : pop((t - rebuildAt) / 420);
  else if (phase === "pick" && !calm) size = 1 + 0.012 * Math.sin(now / 420);
  drawBomb(c, {
    mood,
    look: watched,
    heat: suspense ? spark ** 1.5 : phase === "safe" ? 1 - ease(t / 400) : 0,
    size: phase === "explode" && t >= boomAt && t < rebuildAt ? 0 : size,
    shake: calm || !suspense ? 0 : 5 * spark ** 2 * Math.sin(now / 17),
    time: calm ? 0 : now,
    blink: calm || suspense ? 0 : arc(((now % 3_700) - 3_500) / 180),
  });
  const hop = (i: number) => (calm || phase !== "explode" ? 0 : 26 * arc((t - boomAt - 45 * Math.abs(i - (n - 1) / 2)) / 300));

  plungers.forEach((p, i) => {
    const depth = !p.used ? 0 : suspense && i === pressed ? depthAt(t) : 1;
    // Der gerade gedrückte behält in der Spannungspause seine Farbe.
    const { x, y } = plungerSpot(i, n);
    drawPlunger(c, { x, y: y - hop(i) }, p.look, p.used && !(suspense && i === pressed), depth, grown(i));
  });
  if (suspense && spark > 0 && pressed !== undefined) drawSpark(c, lines[pressed], spark, now, calm);
  if (phase === "safe" && pressed !== undefined) drawPuff(c, lines[pressed][0], t, calm);
  if (phase === "explode") drawBoom(c, t, calm);
}

// Wo steht der Kopf? Wer drückt, tritt an seinen Zünder und hüpft danach zurück in die Reihe. Wen es erwischt, der fliegt.
function headAt(game: BlastView, t: number, i: number, calm: boolean): Point & { size: number; spin: number } {
  const { phase, seats, out, turn, pressed, plungers } = game;
  const home = headHome(i, seats.length);
  const rest = { ...home, size: headSize, spin: 0 };
  if (seats[i].seat !== turn || phase === "roundEnd") {
    // Die übrigen zucken beim Knall zusammen.
    const jolt = calm || phase !== "explode" || out.includes(seats[i].seat) ? 0 : arc((t - boomAt - i * 40) / 420);
    return { ...rest, y: home.y - 20 * jolt, spin: (i % 2 ? 0.2 : -0.2) * jolt };
  }
  const chosen = { x: home.x, y: home.y - 8, size: 74, spin: 0 };
  if (phase === "pick" || pressed === undefined) {
    const k = ease(t / 250);
    return { ...chosen, y: mix(home.y, chosen.y, k) - (calm ? 0 : 10 * arc(t / 260)), size: mix(headSize, 74, k) };
  }
  const box = plungerSpot(pressed, plungers.length);
  const front = { x: box.x, y: box.y + 42, size: 70 };
  const between = (from: typeof rest, near: number, jump: number) => ({
    x: mix(from.x, front.x, near),
    y: mix(from.y, front.y, near) - (calm ? 0 : jump * arc(near)),
    size: mix(from.size, front.size, near),
    spin: 0,
  });
  if (phase === "suspense") return between(chosen, reachAt(t), 26);
  if (phase === "safe") return between(rest, 1 - ease((t - 400) / 420), 34);
  const flown = clamp((t - boomAt) / (landAt - boomAt));
  if (calm) return between(rest, 1 - ease(flown), 0);
  const landed = -9 * arc((t - landAt) / 240); // kleiner Aufpraller
  return { x: mix(front.x, home.x, flown), y: mix(front.y, home.y, flown ** 2) - 250 * arc(flown) + landed, size: mix(front.size, headSize, flown), spin: flown * 4 * Math.PI * (front.x < home.x ? 1 : -1) };
}

export function Stage({ game, clock }: { game: BlastView; clock: Clock }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(game);
  latest.current = game;
  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d");
    if (!c) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const backdrop = createBackdrop();
    // Die Teilnehmer stehen fest, solange die Bühne lebt.
    const parts = (name: string) =>
      new Map([...root.current!.querySelectorAll<HTMLElement>(name)].map((e) => [Number(e.dataset.seat), e]));
    const heads = parts(".bb-head"),
      plates = parts(".bb-plate");
    let dark = isTight(latest.current) ? 1 : 0, // Saallicht, blendet weich um
      last = performance.now(),
      id = 0;
    function draw(now: number) {
      id = requestAnimationFrame(draw);
      const view = latest.current;
      const width = el.clientWidth,
        height = el.clientHeight;
      if (!width || !height) return;
      const t = clock.now();
      const calm = still.matches;
      dark += ((isTight(view) ? 1 : 0) - dark) * (1 - Math.exp((last - now) / 260));
      last = now;
      const ratio = Math.min(2, devicePixelRatio);
      const w = Math.round(width * ratio),
        h = Math.round(height * ratio);
      if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h });
      const s = Math.min(width / stageW, height / stageH);
      const ox = (width - stageW * s) / 2,
        oy = (height - stageH * s) / 2;
      root.current!.style.setProperty("--s", s.toFixed(4));

      c!.setTransform(1, 0, 0, 1, 0, 0);
      backdrop(c!, w, h, ratio * s, ox / s, oy / s);
      const quake = calm || view.phase !== "explode" ? 0 : 14 * quakeAt(t);
      c!.setTransform(ratio * s, 0, 0, ratio * s, ratio * (ox + quake * s * Math.sin(now / 13)), ratio * (oy + quake * s * Math.sin(now / 17)));
      const area = [-ox / s, -oy / s, width / s, height / s] as const;
      const turn = view.seats.findIndex((p) => p.seat === view.turn);
      const actor = turn < 0 ? undefined : headAt(view, t, turn, calm);
      if (dark > 0.01 && actor) drawSpot(c!, area, actor, dark);
      drawScene(c!, view, t, now, calm);
      if (view.phase === "pick" && view.limit && actor) drawTimer(c!, actor, actor.size / 2 + 9, view.limit - t, view.limit);
      if (view.phase === "suspense" && isTight(view)) drawEdge(c!, area, calm ? 0.35 : 0.25 + 0.75 * pulseAt(t, view.limit ?? 0));

      view.seats.forEach(({ seat }, i) => {
        const { x, y, size, spin } = headAt(view, t, i, calm);
        const head = heads.get(seat),
          plate = plates.get(seat);
        const put = (e: HTMLElement | undefined, px: number, py: number, turned = 0) => {
          if (e) e.style.transform = `translate(${(ox + px * s).toFixed(1)}px, ${(oy + py * s).toFixed(1)}px) translate(-50%, -50%)${turned ? ` rotate(${turned.toFixed(3)}rad)` : ""}`;
        };
        head?.style.setProperty("--d", (size * s).toFixed(1) + "px");
        put(head, x, y, spin);
        put(plate, headHome(i, view.seats.length).x, 686);
      });
    }
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [clock]);
  const wide = headGap(game.seats.length) - 8;
  return (
    <div ref={root} className="bb-stage">
      <canvas ref={canvas} aria-hidden="true" />
      {game.seats.map((s) => {
        const state = { "data-out": game.out.includes(s.seat) || undefined, "data-off": !s.online || undefined, "data-turn": s.seat === game.turn || undefined };
        return (
          <div key={s.seat} className="bb-plate" data-seat={s.seat} {...state} style={{ ...hue(s.seat), width: `calc(${wide}px * var(--s, 1))` }}>
            <span className="show-name">{s.name}</span>
            <BotTag seat={s.seat} />
            {!s.online && <small>getrennt</small>}
          </div>
        );
      })}
      {game.seats.map((s) => (
        <div
          key={s.seat}
          className="bb-head"
          data-seat={s.seat}
          data-out={game.out.includes(s.seat) || undefined}
          data-off={!s.online || undefined}
          data-turn={s.seat === game.turn || undefined}
          style={hue(s.seat)}
        >
          <Avatar id={s.character} seat={s.seat} />
          {game.out.includes(s.seat) && <Soot />}
        </div>
      ))}
    </div>
  );
}
