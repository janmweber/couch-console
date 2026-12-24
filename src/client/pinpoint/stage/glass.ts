// Randvoll: Gläser nebeneinander auf der Theke. Bis zur Auflösung stehen sie hinter Milchglas (Spec 4.5 und 5.2).
import { demoAt, flowOf, pour, pourMs, valueText } from "../../../shared/pinpoint.ts";
import { seatColor } from "../../draw/util.ts";
import {
  alarm,
  box,
  clamp,
  columns,
  gauge,
  grey,
  ink,
  measuring,
  mint,
  paper,
  resultOf,
  statusOf,
  sun,
  thumb,
  write,
  type C,
  type Frame,
  type Painter,
} from "./craft.ts";
import { chaos, confetti, emit, sinceSettled, spray, stamp } from "./fx.ts";
import { replays } from "./timing.ts";

const scale = 0.72; // px je ml, beim Messbecher wie beim Glas
const base = 586;
const spout = base - 500 * scale - 34;

function bar(f: Frame) {
  const { c, left, right } = f;
  const width = right - left;
  const wall = c.createLinearGradient(0, 0, 0, base);
  wall.addColorStop(0, "#1f5f6b");
  wall.addColorStop(1, "#3aa394");
  c.fillStyle = wall;
  c.fillRect(left, -400, width, base + 400);
  c.fillStyle = "#ffffff12";
  for (let x = Math.floor(left / 160) * 160; x < right; x += 160) c.fillRect(x, -400, 80, base + 400);
  c.fillStyle = "#8a4b2c";
  c.fillRect(left, base, width, 900);
  c.fillStyle = "#c9824f";
  c.fillRect(left, base, width, 14);
}

function nozzle(c: C, x: number) {
  box(c, x - 26, spout - 34, 52, 18, 6, "#d7dce6", 3);
  box(c, x - 9, spout - 20, 18, 20, 4, "#d7dce6", 3);
}

type Vessel = { x: number; w: number; height: number; ml: number; jet: number; flow: number; color: string; spilled?: number };

function vessel(c: C, { x, w, height, ml, jet, flow, color, spilled = 0 }: Vessel) {
  const level = Math.min(height, ml * scale);
  const y = base - 5;
  if (spilled > 0) {
    c.fillStyle = color;
    for (const side of [-1, 1]) {
      const length = Math.min(height, spilled * scale * 9);
      c.fillRect(x + side * (w / 2 + 5) - 4, y - height, 8, length);
    }
    c.beginPath();
    c.ellipse(x, base + 3, w / 2 + Math.min(34, spilled * 1.2), 8, 0, 0, 7);
    c.fill();
  }
  if (jet > 0) {
    c.fillStyle = color;
    const wide = clamp(flow / 16, 5, 14) * (0.35 + 0.65 * jet);
    c.fillRect(x - wide / 2, spout, wide, y - level - spout);
  }
  c.fillStyle = "#ffffff30";
  c.fillRect(x - w / 2, y - height, w, height);
  if (level > 0) {
    c.fillStyle = color;
    c.fillRect(x - w / 2, y - level, w, level);
    c.fillStyle = "#ffffff80";
    c.fillRect(x - w / 2, y - level, w, Math.min(6, level));
  }
  c.beginPath();
  c.moveTo(x - w / 2, y - height);
  c.lineTo(x - w / 2, y);
  c.lineTo(x + w / 2, y);
  c.lineTo(x + w / 2, y - height);
  c.strokeStyle = ink;
  c.lineWidth = 9;
  c.lineJoin = "round";
  c.lineCap = "round";
  c.stroke();
  c.strokeStyle = "#e9fbff";
  c.lineWidth = 4;
  c.stroke();
}

function demo(f: Frame, holdMs: number, flow: number) {
  const { c, elapsed } = f;
  const x = 900;
  const t = elapsed - demoAt;
  nozzle(c, x);
  const poured = pour(flow, holdMs, t);
  vessel(c, { x, w: 130, height: 500 * scale, flow, color: grey, ...poured });
  if (poured.jet > 0 && !f.calm) bubbles(c, x, 130, base - 5 - poured.ml * scale, t);
  thumb(c, x + 170, 430, t, holdMs);
}

// Schaum und Bläschen dort, wo der Strahl auftrifft.
function bubbles(c: C, x: number, w: number, y: number, now: number) {
  emit(now, { from: 0, to: now, every: 80, life: 420 }, (age, k) => {
    const px = x + (chaos(k) - 0.5) * w * 0.7;
    c.beginPath();
    c.arc(px, Math.min(base - 10, y + 4 + 26 * chaos(k + 60) * (1 - age / 420)), 3 + 3 * chaos(k + 30), 0, 7);
    c.fillStyle = "#ffffffa0";
    c.fill();
  });
}

export function glass(): Painter {
  return (f) => {
    const { c, game, elapsed } = f;
    if (game.demo?.kind !== "glass") return;
    const flow = flowOf(game.demo);
    bar(f);
    const { target } = game;
    if (target === undefined) return demo(f, game.demo.holdMs, flow);
    const n = game.seats.length;
    const { width: column, at } = columns(n);
    const w = Math.min(112, column * 0.6);
    const height = target * scale;
    const rim = base - 5 - height;
    const finish = game.phase === "reveal";
    const progress = measuring(game, elapsed);
    const party = sinceSettled(game, elapsed);
    const shots = finish ? replays(game) : undefined;

    game.seats.forEach((s, i) => {
      const x = at(i);
      const color = seatColor(s.seat);
      const result = resultOf(game, s.seat);
      nozzle(c, x);
      f.plate(s.seat, x - column / 2 + 6, base + 64, column - 12);
      f.head(s.seat, { x: x - column / 2 + 43, y: base + 77, size: 44 });
      if (!finish) {
        vessel(c, { x, w, height, ml: 0, jet: 0, flow, color });
        // Milchglas: Was dahinter passiert, erfährt auch der Fernseher erst mit der Auflösung.
        box(c, x - w / 2 - 8, spout + 4, w + 16, base - 10 - spout, 12, "#e9fbffb8", 3);
        c.setLineDash([10, 8]);
        c.strokeStyle = alarm;
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(x - w / 2 - 8, rim);
        c.lineTo(x + w / 2 + 8, rim);
        c.stroke();
        c.setLineDash([]);
        write(c, s.done ? "✓" : s.online ? "?" : "…", x, (rim + base) / 2, { size: 64, color: s.done ? mint : paper });
        write(c, statusOf(s), x, base - 40, { size: 24, max: w + 6 });
        return;
      }
      const shot = shots?.get(s.seat);
      const poured = shot ? pour(flow, shot.hold, (elapsed * pourMs(shot.hold)) / shot.ms) : { ml: 0, jet: 0 };
      vessel(c, { x, w, height, flow, color, ...poured, spilled: result?.bust ? poured.ml - target : 0 });
      if (shot && !f.calm) {
        if (poured.jet > 0) bubbles(c, x, w, base - 5 - Math.min(target, poured.ml) * scale, elapsed);
        // Über den Rand: Es spritzt nach beiden Seiten, solange noch etwas nachläuft.
        if (result?.bust && result.value !== undefined)
          emit(elapsed, { from: (shot.ms * 100) / result.value, to: shot.ms + 60, every: 60, life: 520 }, (age, k) => {
            const side = k % 2 ? 1 : -1;
            spray(c, { x: x + (side * w) / 2, y: rim, age, seed: s.seat * 41 + k * 3, tints: [color, "#e9fbff"], n: 3, life: 520, angle: -Math.PI / 2 + side * 0.7, spread: 0.5, speed: 190, gravity: 900, size: 6 });
          });
      }
      const k = progress(s.seat);
      if (!k || !result) return;
      const wide = column - 18;
      if (result.value !== undefined && !result.bust) {
        const level = base - 5 - Math.min(target, poured.ml) * scale;
        gauge(c, [x + w / 2 + 16, level], [x + w / 2 + 16, rim], k);
      }
      const color2 = result.bust ? alarm : result.bullseye ? sun : paper;
      write(c, valueText("glass", result), x, rim - 26, { size: result.bust || result.value === undefined ? 28 : 34, color: color2, max: wide });
      if (!game.settled) return;
      write(c, `+${result.points}`, x, rim - 64, { size: 30, color: result.winner ? sun : paper, max: wide });
      if (result.bullseye) stamp(c, x, base - 40, party, f.calm, { max: wide });
      if (result.winner && !f.calm) confetti(c, x, rim - 40, party, s.seat);
      if (result.winner) {
        c.strokeStyle = sun;
        c.lineWidth = 6;
        c.strokeRect(x - column / 2 + 4, rim - 88, column - 8, base + 116 - rim + 88);
      }
    });
  };
}
