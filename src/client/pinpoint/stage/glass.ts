// Randvoll: Gläser nebeneinander auf der Theke. Bis zur Auflösung stehen sie hinter Milchglas (Spec 4.5 und 5.2).
import { demoAt, drip, flowOf, pour, pourMs, valueText } from "../../../shared/pinpoint.ts";
import { seatColor } from "../../draw/util.ts";
import {
  alarm,
  box,
  clamp,
  gauge,
  grey,
  ink,
  measuring,
  paper,
  resultOf,
  sun,
  write,
  type C,
  type Frame,
  type Painter,
} from "./craft.ts";

const scale = 0.72; // px je ml, beim Messbecher wie beim Glas
const base = 586;
const spout = base - 500 * scale - 34;
const pourWindow = 2_400; // so lange dauert das Einschenken im Foto-Finish höchstens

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
  vessel(c, { x, w: 130, height: 500 * scale, flow, color: grey, ...pour(flow, holdMs, t) });
  // Der Finger zeigt, wie lange gehalten wird.
  const pressed = t >= 0 && t <= holdMs;
  c.beginPath();
  c.arc(x + 170, 430, pressed ? 34 : 40, 0, 7);
  c.fillStyle = pressed ? sun : "#ffffff40";
  c.fill();
  c.lineWidth = 5;
  c.strokeStyle = ink;
  c.stroke();
  write(c, pressed ? "gedrückt" : t < 0 ? "" : "losgelassen", x + 170, 500, { size: 28 });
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
    const column = Math.min(210, 1120 / n);
    const first = 640 - (column * (n - 1)) / 2 + (n > 6 ? 16 : 0);
    const w = Math.min(112, column * 0.6);
    const height = target * scale;
    const rim = base - 5 - height;
    const finish = game.phase === "reveal";
    const progress = measuring(game, elapsed);
    const holdOf = (value: number) => Math.max(0, ((value / 100) * target / flow - drip) * 1000);
    const longest = Math.max(1, ...(game.results ?? []).map((r) => (r.value === undefined ? 0 : pourMs(holdOf(r.value)))));
    const speed = Math.max(1, longest / pourWindow);

    game.seats.forEach((s, i) => {
      const x = first + i * column;
      const color = seatColor(s.seat);
      const result = resultOf(game, s.seat);
      nozzle(c, x);
      f.plate(s.seat, x - column / 2 + 6, base + 42, column - 12);
      f.head(s.seat, { x: x - column / 2 + 28, y: base + 42, size: 44 });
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
        write(c, s.done ? "✓" : s.online ? "?" : "…", x, (rim + base) / 2, { size: 64, color: s.done ? "#7dffb0" : paper });
        write(c, s.done ? "fertig" : s.online ? "bereit" : "getrennt", x, base - 40, { size: 24, max: w + 6 });
        return;
      }
      const poured = result?.value === undefined ? { ml: 0, jet: 0 } : pour(flow, holdOf(result.value), elapsed * speed);
      vessel(c, { x, w, height, flow, color, ...poured, spilled: result?.bust ? poured.ml - target : 0 });
      const k = progress(s.seat);
      if (!k || !result) return;
      const wide = column - 10;
      if (result.value !== undefined && !result.bust) {
        const level = base - 5 - Math.min(target, poured.ml) * scale;
        gauge(c, [x + w / 2 + 16, level], [x + w / 2 + 16, rim], k);
      }
      const color2 = result.bust ? alarm : result.bullseye ? sun : paper;
      write(c, valueText("glass", result), x, rim - 26, { size: 34, color: color2, max: wide });
      if (!game.settled) return;
      write(c, `+${result.points}`, x, rim - 64, { size: 30, color: result.winner ? sun : paper, max: wide });
      if (result.bullseye) write(c, "Punktlandung!", x, base - 34, { size: 26, color: sun, max: wide });
      if (result.winner) {
        c.strokeStyle = sun;
        c.lineWidth = 6;
        c.strokeRect(x - column / 2 + 4, rim - 88, column - 8, base + 70 - rim + 88);
      }
    });
  };
}
